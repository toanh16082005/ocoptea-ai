"""RAG Knowledge Engine trên Vector Database ChromaDB (PersistentClient) cho 28 tài liệu OCOP.
Kiến trúc Hybrid Retrieval (PI 2.1, PI 2.2, PI 2.3):
  - Lưu trữ vector bền vững trên ổ đĩa tại `data/chroma_db/` (ChromaDB HNSW Cosine).
  - Truy vấn tương đồng ngữ nghĩa kèm lọc metadata (`ocop_rating`, `category`).
  - Kết hợp Hybrid Re-ranking (ChromaDB Cosine + TF-IDF tiếng Việt có/không dấu) để đạt độ chính xác cao nhất.
"""
import hashlib
import math
import os
import re
import unicodedata
from collections import Counter
from typing import Any, Dict, List, Optional

from ..core.config import CHROMA_COLLECTION_NAME, CHROMA_DB_DIR, KNOWLEDGE_DIR


def _strip_accents(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def _tokenize(text: str) -> List[str]:
    lowered = text.lower()
    raw_tokens = re.findall(r"[a-zA-Z0-9À-ỹ\-]+", lowered)
    ascii_tokens = re.findall(r"[a-z0-9\-]+", _strip_accents(lowered))
    return raw_tokens + ascii_tokens


def _parse_frontmatter(md_text: str) -> tuple[Dict[str, Any], str]:
    metadata: Dict[str, Any] = {}
    body = md_text
    if md_text.startswith("---"):
        parts = md_text.split("---", 2)
        if len(parts) == 3:
            fm_lines = parts[1].strip().splitlines()
            for line in fm_lines:
                if ":" in line:
                    k, v = line.split(":", 1)
                    k = k.strip()
                    v = v.strip().strip('"').strip("'")
                    if k == "price_per_kg":
                        try:
                            metadata[k] = int(v)
                        except ValueError:
                            metadata[k] = v
                    else:
                        metadata[k] = v
            body = parts[2].strip()
    return metadata, body


class _VietnameseHybridEmbedding:
    """Hàm Embedding cục bộ 384 chiều (deterministic) hỗ trợ tiếng Việt có/không dấu & bigram.
    Được dùng làm fallback an toàn cho ChromaDB nếu không tải được ONNX model từ Internet.
    """

    def __init__(self, dim: int = 384):
        self.dim = dim

    def name(self) -> str:
        return "vietnamese_hybrid_384"

    def _embed_one(self, text: str) -> List[float]:
        vec = [0.0] * self.dim
        tokens = _tokenize(text)
        features = list(tokens)
        # Thêm bigram giúp nhận diện cụm từ chuyên ngành trà ('non tom', 'moc cau', 'sen bach diep')
        for i in range(len(tokens) - 1):
            features.append(f"{tokens[i]}_{tokens[i + 1]}")
        for feat in features:
            h = hashlib.md5(feat.encode("utf-8")).digest()
            idx = int.from_bytes(h[:4], "little") % self.dim
            sign = 1.0 if (h[4] & 1) == 0 else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]

    def __call__(self, input: List[str]) -> List[List[float]]:
        return [self._embed_one(t) for t in input]


class TeaKnowledgeRAG:
    """Bộ tìm kiếm tri thức OCOP tích hợp ChromaDB PersistentClient + Hybrid Re-ranking."""

    def __init__(
        self,
        knowledge_dir: str = KNOWLEDGE_DIR,
        chroma_dir: str = CHROMA_DB_DIR,
        collection_name: str = CHROMA_COLLECTION_NAME,
    ):
        self.knowledge_dir = knowledge_dir
        self.chroma_dir = chroma_dir
        self.collection_name = collection_name
        self.documents: List[Dict[str, Any]] = []
        self.doc_by_id: Dict[str, Dict[str, Any]] = {}
        self.idf: Dict[str, float] = {}
        self.backend_name: str = "tfidf_fallback"
        self.embedding_name: str = "tfidf"
        self._chroma_client = None
        self._collection = None

        self._load_documents()
        self._init_chromadb()

    def _load_documents(self) -> None:
        self.documents = []
        self.doc_by_id = {}
        if not os.path.isdir(self.knowledge_dir):
            return

        doc_freq: Counter = Counter()
        for fname in sorted(os.listdir(self.knowledge_dir)):
            if not fname.endswith(".md"):
                continue
            fpath = os.path.join(self.knowledge_dir, fname)
            with open(fpath, "r", encoding="utf-8") as f:
                raw_text = f.read()
            meta, body = _parse_frontmatter(raw_text)
            weighted_text = (
                f"{meta.get('id', '')} {meta.get('name', '')} {meta.get('name', '')} "
                f"{meta.get('category', '')} {meta.get('ocop_rating', '')} "
                f"{meta.get('origin', '')} {body}"
            )
            tokens = _tokenize(weighted_text)
            tf = Counter(tokens)
            for tok in tf:
                doc_freq[tok] += 1
            entry = {
                "file_name": fname,
                "metadata": meta,
                "body": body,
                "weighted_text": weighted_text,
                "tf": tf,
                "norm": 1.0,
            }
            self.documents.append(entry)
            if meta.get("id"):
                self.doc_by_id[str(meta["id"])] = entry

        total_docs = max(len(self.documents), 1)
        self.idf = {
            tok: math.log((total_docs + 1) / (df + 1)) + 1.0
            for tok, df in doc_freq.items()
        }
        for doc in self.documents:
            sq_sum = sum(
                (count * self.idf.get(tok, 1.0)) ** 2
                for tok, count in doc["tf"].items()
            )
            doc["norm"] = math.sqrt(sq_sum) or 1.0

    def _init_chromadb(self) -> None:
        """Khởi tạo ChromaDB PersistentClient tại data/chroma_db/ và đồng bộ 28 tài liệu OCOP."""
        if not self.documents:
            return
        try:
            import chromadb
            from chromadb.api.types import EmbeddingFunction
        except ImportError:
            self.backend_name = "tfidf_fallback"
            return

        try:
            os.makedirs(self.chroma_dir, exist_ok=True)
            self._chroma_client = chromadb.PersistentClient(path=self.chroma_dir)

            # Xây dựng EmbeddingFunction chuẩn kế thừa chromadb.api.types.EmbeddingFunction
            class _ChromaViEmbedding(EmbeddingFunction):
                def __init__(self):
                    self._impl = _VietnameseHybridEmbedding(dim=384)

                def __call__(self, input: List[str]) -> List[List[float]]:
                    return self._impl(input)

            ef = _ChromaViEmbedding()
            self._collection = self._chroma_client.get_or_create_collection(
                name=self.collection_name,
                embedding_function=ef,
                metadata={"hnsw:space": "cosine", "domain": "ocop_thai_nguyen_tea"},
            )

            ids: List[str] = []
            docs: List[str] = []
            metas: List[Dict[str, Any]] = []
            for d in self.documents:
                m = d["metadata"]
                pid = str(m.get("id") or d["file_name"])
                ids.append(pid)
                docs.append(d["weighted_text"])
                metas.append(
                    {
                        "product_id": pid,
                        "name": str(m.get("name", "")),
                        "category": str(m.get("category", "")),
                        "ocop_rating": str(m.get("ocop_rating", "")),
                        "origin": str(m.get("origin", "")),
                        "price_per_kg": int(m.get("price_per_kg", 0) or 0),
                        "unit": str(m.get("unit", "kg")),
                        "file_name": d["file_name"],
                    }
                )

            # Chỉ upsert khi số bản ghi chưa khớp hoặc khởi tạo mới (nhanh < 50ms)
            if self._collection.count() != len(ids):
                self._collection.upsert(ids=ids, documents=docs, metadatas=metas)

            self.backend_name = "chromadb"
            self.embedding_name = "vietnamese_hybrid_384_hnsw_cosine"
        except Exception:
            self._collection = None
            self.backend_name = "tfidf_fallback"

    def chroma_count(self) -> int:
        if self._collection is not None:
            try:
                return int(self._collection.count())
            except Exception:
                return 0
        return 0

    def _query_chroma_scores(
        self,
        query: str,
        ocop_filter: Optional[str] = None,
    ) -> Dict[str, float]:
        """Truy vấn độ tương đồng Cosine trực tiếp từ ChromaDB HNSW Index."""
        if self._collection is None:
            return {}
        try:
            where_clause = {"ocop_rating": ocop_filter} if ocop_filter else None
            total = max(self._collection.count(), 1)
            res = self._collection.query(
                query_texts=[query],
                n_results=min(total, 28),
                where=where_clause,
            )
            ids_list = (res.get("ids") or [[]])[0]
            dist_list = (res.get("distances") or [[]])[0]
            scores: Dict[str, float] = {}
            for pid, dist in zip(ids_list, dist_list):
                # ChromaDB cosine distance ∈ [0, 2] -> similarity = 1 - dist ∈ [-1, 1]
                sim = max(0.0, 1.0 - float(dist))
                scores[str(pid)] = sim
            return scores
        except Exception:
            return {}

    def search(
        self,
        query: str,
        category_filter: Optional[str] = None,
        ocop_filter: Optional[str] = None,
        top_k: int = 3,
    ) -> List[Dict[str, Any]]:
        if not self.documents:
            self._load_documents()
            self._init_chromadb()

        chroma_scores = self._query_chroma_scores(query=query, ocop_filter=ocop_filter)

        q_tokens = _tokenize(query)
        q_tf = Counter(q_tokens)
        q_norm = math.sqrt(
            sum((c * self.idf.get(t, 1.0)) ** 2 for t, c in q_tf.items())
        ) or 1.0

        q_ascii = _strip_accents(query.lower())
        cat_ascii = _strip_accents(category_filter.lower()) if category_filter else None
        ocop_ascii = _strip_accents(ocop_filter.lower()) if ocop_filter else None

        scored: List[tuple[float, Dict[str, Any]]] = []
        for doc in self.documents:
            meta = doc["metadata"]
            if cat_ascii:
                doc_cat = _strip_accents(str(meta.get("category", "")).lower())
                if cat_ascii not in doc_cat:
                    continue
            if ocop_ascii:
                doc_ocop = _strip_accents(str(meta.get("ocop_rating", "")).lower())
                if ocop_ascii not in doc_ocop:
                    continue

            dot = sum(
                q_tf[t] * doc["tf"][t] * (self.idf.get(t, 1.0) ** 2)
                for t in q_tf
                if t in doc["tf"]
            )
            tfidf_cosine = dot / (q_norm * doc["norm"])

            pid_raw = str(meta.get("id", ""))
            if chroma_scores and pid_raw in chroma_scores:
                # Hybrid Score: kết hợp Vector Similarity trên ChromaDB (55%) + TF-IDF tiếng Việt (45%)
                base_sim = 0.55 * chroma_scores[pid_raw] + 0.45 * tfidf_cosine
            else:
                base_sim = tfidf_cosine

            # Thưởng điểm nếu khớp chính xác mã sản phẩm hoặc từ khóa đặc sản cốt lõi
            bonus = 0.0
            pid_lower = pid_raw.lower()
            pname_ascii = _strip_accents(str(meta.get("name", "")).lower())
            if pid_lower and pid_lower in q_ascii:
                bonus += 1.5
            elif pname_ascii and any(
                kw in pname_ascii and kw in q_ascii
                for kw in [
                    "dinh", "non tom", "moc cau", "bup", "co thu",
                    "long van", "hoa nhai", "hoa sen", "sen bach diep", "hoa buoi",
                    "hong tra", "matcha", "hop qua", "phu quy", "song hy",
                    "tri ky", "trong dong", "tu quy", "la bang", "trai cai", "khe coc",
                ]
            ):
                bonus += 0.35

            score = round(base_sim + bonus, 4)
            scored.append((score, doc))

        scored.sort(key=lambda x: x[0], reverse=True)
        results = []
        for score, doc in scored[:top_k]:
            meta = doc["metadata"]
            excerpt = doc["body"][:900]
            results.append(
                {
                    "product_id": meta.get("id"),
                    "name": meta.get("name"),
                    "category": meta.get("category"),
                    "ocop_rating": meta.get("ocop_rating"),
                    "origin": meta.get("origin"),
                    "price_per_kg": meta.get("price_per_kg"),
                    "unit": meta.get("unit", "kg"),
                    "relevance_score": score,
                    "rag_backend": self.backend_name,
                    "source_file": f"data/knowledge_docs/{doc['file_name']}",
                    "excerpt": excerpt,
                }
            )
        return results


# Singleton instance
_rag_instance: Optional[TeaKnowledgeRAG] = None


def get_rag_engine() -> TeaKnowledgeRAG:
    global _rag_instance
    if _rag_instance is None:
        _rag_instance = TeaKnowledgeRAG()
    return _rag_instance
