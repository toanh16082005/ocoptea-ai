"""Tầng 2 — API Gateway Layer (FastAPI + SSE Streaming + RBAC Auth) cho OCOPTea AI.
Phục vụ 2 đối tượng chính:
1. Khách hàng:
   - Khách vãng lai (chưa đăng nhập): Xem sản phẩm, hỏi đáp AI tư vấn trà & tra cứu RAG.
   - Khách hàng đã đăng nhập (role='customer'): Đặt đơn hàng (Agent Handoff FEFO ACID) & xem Đơn hàng của tôi.
2. Chủ Hợp tác xã Quản lý (role='coop_admin'):
   - Cổng Quản trị HTX: Dashboard tồn kho FEFO, cảnh báo >180 ngày, quản lý toàn bộ đơn ACID, Warehouse Agent.
"""
import asyncio
import base64
import json
import os
import re
import sqlite3
import time
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .agents.graph import reset_session, run_agent_turn
from .agents.llm_client import resolve_gemini_key
from .core.auth import (
    get_user_by_token,
    init_auth_tables,
    login_user,
    logout_token,
    register_customer,
)
from .core.config import (
    FEFO_WARNING_DAYS,
    FRONTEND_DIR,
    GEMINI_MODEL,
    RAW_JSON_PATH,
)
from .core.database import apply_enriched_demo_seed, ensure_indexes, get_connection
from .tools.rag_engine import get_rag_engine
from .tools.warehouse_tools import create_order_tool, inventory_analytics_tool

app = FastAPI(
    title="OCOPTea AI — Multi-Agent API Gateway",
    description=(
        "Hệ thống Trợ lý ảo Đa tác tử (LangGraph: Sales Agent Read-Only <-> Warehouse Agent ACID R/W) "
        "tư vấn thương mại & tối ưu tồn kho FEFO đặc sản Chè OCOP Thái Nguyên."
    ),
    version="2.0.0-editorial-rbac",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    ensure_indexes()
    init_auth_tables()


# ==================== SCHEMAS ====================
class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5)
    password: str = Field(..., min_length=6)
    full_name: str = Field(..., min_length=2)
    phone: str = Field(default="")
    address: str = Field(default="")


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=1)


class ChatRequest(BaseModel):
    thread_id: str = Field(default="demo-session-1", description="Mã phiên hội thoại")
    message: str = Field(..., min_length=1, description="Nội dung tin nhắn")
    user_role: str = Field(default="customer")
    gemini_api_key: Optional[str] = Field(default=None)
    cart_items: Optional[list[Dict[str, Any]]] = Field(
        default=None,
        description="Danh sách sản phẩm đang có trong thanh giỏ hàng Frontend để đồng bộ State",
    )


class SessionResetRequest(BaseModel):
    thread_id: str = Field(default="demo-session-1")


class ImageUploadRequest(BaseModel):
    image_base64: str = Field(..., min_length=20, description="Chuỗi ảnh Data URI (base64)")


class DirectOrderItemRequest(BaseModel):
    product_id: str
    quantity: float = Field(..., gt=0)


class DirectOrderRequest(BaseModel):
    customer_name: str = Field(..., min_length=2)
    phone: str = Field(..., min_length=8)
    address: str = Field(..., min_length=3)
    items: list[DirectOrderItemRequest] = Field(..., min_length=1)


class PatchOrderRequest(BaseModel):
    is_read: Optional[bool] = None
    status: Optional[str] = None


class CreateBatchRequest(BaseModel):
    batch_id: str = Field(..., min_length=3)
    product_id: str = Field(..., min_length=3)
    harvest_season: str = Field(..., min_length=2)
    roast_date: str = Field(..., min_length=8)
    expiry_date: Optional[str] = None
    quantity_kg: float = Field(..., gt=0)
    safety_stock_kg: Optional[float] = None


ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def _decode_base64_image(data_uri: str) -> Tuple[bytes, str]:
    raw_str = (data_uri or "").strip()
    mime = "image/jpeg"
    b64_part = raw_str

    m = re.match(r"^data:([a-zA-Z0-9/+.-]+);base64,(.+)$", raw_str, re.DOTALL)
    if m:
        mime = m.group(1).lower().strip()
        b64_part = m.group(2).strip()
        if mime == "image/jpg":
            mime = "image/jpeg"

    if mime not in ALLOWED_IMAGE_MIMES:
        raise HTTPException(
            status_code=400,
            detail="Định dạng ảnh không hợp lệ. Chỉ hỗ trợ JPG, PNG, WEBP hoặc GIF.",
        )

    try:
        img_bytes = base64.b64decode(b64_part, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Dữ liệu ảnh base64 không hợp lệ.")

    if not img_bytes:
        raise HTTPException(status_code=400, detail="File ảnh trống.")
    if len(img_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Dung lượng ảnh vượt quá giới hạn 5MB.")

    return img_bytes, mime


def _build_product_image_url(product_id: str, updated_at: Optional[str]) -> str:
    ver = updated_at or "1"
    return f"/api/products/{product_id}/image?v={ver}"


# ==================== AUTH HELPERS ====================
def _optional_user(authorization: Optional[str]) -> Optional[Dict[str, Any]]:
    return get_user_by_token(authorization)


def _require_user(authorization: Optional[str]) -> Dict[str, Any]:
    user = get_user_by_token(authorization)
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Vui lòng đăng nhập để sử dụng tính năng này.",
        )
    return user


def _require_coop_admin(authorization: Optional[str]) -> Dict[str, Any]:
    user = _require_user(authorization)
    if user.get("role") != "coop_admin":
        raise HTTPException(
            status_code=403,
            detail="Chức năng này chỉ dành cho tài khoản Chủ Hợp tác xã Quản lý.",
        )
    return user


# ==================== AUTH ENDPOINTS ====================
@app.post("/api/auth/register")
def api_register(req: RegisterRequest) -> Dict[str, Any]:
    try:
        data = register_customer(
            email=req.email,
            password=req.password,
            full_name=req.full_name,
            phone=req.phone,
            address=req.address,
        )
        return {"status": "ok", **data}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/auth/login")
def api_login(req: LoginRequest) -> Dict[str, Any]:
    data = login_user(email=req.email, password=req.password)
    if not data:
        raise HTTPException(status_code=401, detail="Email hoặc mật khẩu không chính xác.")
    return {"status": "ok", **data}


@app.get("/api/auth/me")
def api_me(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    user = _optional_user(authorization)
    return {"authenticated": user is not None, "user": user}


@app.post("/api/auth/logout")
def api_logout(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    if authorization:
        logout_token(authorization)
    return {"status": "ok"}


# ==================== HEALTH & CATALOG (PUBLIC) ====================
CATEGORY_IMAGE_MAP = {
    "Chè Thượng Hạng & Đỉnh Cao": "/assets/images/tea-thuong-hang.jpg",
    "Chè Đặc Sản Truyền Thống": "/assets/images/tea-truyen-thong.jpg",
    "Trà Ướp Hoa Tự Nhiên & Biến Tấu": "/assets/images/tea-uop-hoa.jpg",
    "Bộ Hộp Quà Biếu Cao Cấp": "/assets/images/tea-hop-qua.jpg",
}

_PRODUCT_META_CACHE: Dict[str, Dict[str, Any]] = {}


def _load_product_rich_meta() -> Dict[str, Dict[str, Any]]:
    global _PRODUCT_META_CACHE
    if not _PRODUCT_META_CACHE and os.path.exists(RAW_JSON_PATH):
        with open(RAW_JSON_PATH, "r", encoding="utf-8") as f:
            raw_list = json.load(f)
        for item in raw_list:
            _PRODUCT_META_CACHE[item["id"]] = {
                "sensory": item.get("sensory", ""),
                "brewing_guide": item.get("brewing_guide", {}),
            }
    return _PRODUCT_META_CACHE


@app.get("/health")
@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    conn = get_connection()
    try:
        p_count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        b_count = conn.execute("SELECT COUNT(*) FROM batches").fetchone()[0]
        o_count = conn.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
    finally:
        conn.close()

    rag = get_rag_engine()
    has_key = bool(resolve_gemini_key())
    return {
        "status": "ok",
        "service": "OCOPTea AI Multi-Agent Gateway",
        "runtime": "local_fastapi",
        "database": "sqlite_local",
        "products_count": p_count,
        "batches_count": b_count,
        "orders_count": o_count,
        "rag_backend": rag.backend_name,
        "chroma_collection": rag.collection_name,
        "chroma_docs_count": rag.chroma_count(),
        "default_llm_mode": "gemini" if has_key else "local_demo",
        "gemini_model": GEMINI_MODEL,
    }


@app.get("/api/products")
def list_products(
    category: Optional[str] = None,
    ocop: Optional[str] = None,
    q: Optional[str] = None,
) -> Dict[str, Any]:
    """Danh mục 28 sản phẩm Chè OCOP Thái Nguyên (Công khai cho cả khách vãng lai)."""
    rich_meta = _load_product_rich_meta()
    today_str = date.today().isoformat()
    conn = get_connection()
    try:
        products = conn.execute(
            """
            SELECT id, name, category, ocop_rating, origin, picking_standard,
                   price_per_kg, unit, packaging, image_mime, image_updated_at,
                   LENGTH(image_data) AS image_bytes
            FROM products
            ORDER BY id ASC
            """
        ).fetchall()
        out = []
        for p in products:
            p_dict = dict(p)
            img_bytes = p_dict.pop("image_bytes", 0) or 0
            updated_at = p_dict.pop("image_updated_at", None)
            p_dict.pop("image_mime", None)
            try:
                p_dict["packaging"] = json.loads(p_dict["packaging"])
            except Exception:
                p_dict["packaging"] = []

            batches = conn.execute(
                """
                SELECT batch_id, harvest_season, roast_date, expiry_date,
                       initial_qty_kg, remaining_qty_kg, safety_stock_kg
                FROM batches
                WHERE product_id = ? AND expiry_date >= ?
                ORDER BY expiry_date ASC
                """,
                (p["id"], today_str),
            ).fetchall()

            avail = round(sum(float(b["remaining_qty_kg"]) for b in batches), 2)
            primary_batch = dict(batches[0]) if batches else None
            extra = rich_meta.get(p["id"], {})

            if category and category != "ALL" and p_dict["category"] != category:
                continue
            if ocop and ocop != "ALL" and p_dict["ocop_rating"] != ocop:
                continue
            if q:
                ql = q.lower().strip()
                hay = f"{p_dict['id']} {p_dict['name']} {p_dict['origin']} {p_dict['category']} {extra.get('sensory', '')}".lower()
                if ql not in hay:
                    continue

            p_dict["available_qty_kg"] = avail
            p_dict["primary_batch"] = primary_batch
            p_dict["sensory"] = extra.get("sensory", "")
            p_dict["brewing_guide"] = extra.get("brewing_guide", {})
            p_dict["image_url"] = (
                _build_product_image_url(p_dict["id"], updated_at)
                if img_bytes > 0
                else CATEGORY_IMAGE_MAP.get(p_dict["category"], "/assets/images/tea-thuong-hang.jpg")
            )
            out.append(p_dict)

        return {
            "total": len(out),
            "categories": list(CATEGORY_IMAGE_MAP.keys()),
            "products": out,
        }
    finally:
        conn.close()


@app.get("/api/products/{product_id}")
def get_product_detail(product_id: str) -> Dict[str, Any]:
    conn = get_connection()
    try:
        prod = conn.execute(
            """
            SELECT id, name, category, ocop_rating, origin, picking_standard,
                   price_per_kg, unit, packaging, image_updated_at,
                   LENGTH(image_data) AS image_bytes
            FROM products
            WHERE UPPER(id) = UPPER(?)
            """,
            (product_id,),
        ).fetchone()
        if not prod:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy sản phẩm {product_id}")
        batches = conn.execute(
            "SELECT * FROM batches WHERE product_id = ? ORDER BY expiry_date ASC",
            (prod["id"],),
        ).fetchall()
        p_dict = dict(prod)
        img_bytes = p_dict.pop("image_bytes", 0) or 0
        updated_at = p_dict.pop("image_updated_at", None)
        try:
            p_dict["packaging"] = json.loads(p_dict["packaging"])
        except Exception:
            pass
        p_dict["image_url"] = (
            _build_product_image_url(p_dict["id"], updated_at)
            if img_bytes > 0
            else CATEGORY_IMAGE_MAP.get(p_dict["category"], "/assets/images/tea-thuong-hang.jpg")
        )
        p_dict["batches"] = [dict(b) for b in batches]
        return p_dict
    finally:
        conn.close()


@app.get("/api/products/{product_id}/image")
def get_product_image(product_id: str):
    """Đọc ảnh nhị phân (BLOB) của sản phẩm trà trực tiếp từ bảng `products` trong SQLite."""
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT image_data, image_mime FROM products WHERE UPPER(id) = UPPER(?)",
            (product_id,),
        ).fetchone()
        if not row or not row["image_data"]:
            raise HTTPException(status_code=404, detail=f"Sản phẩm {product_id} chưa có ảnh trong CSDL.")
        return Response(
            content=bytes(row["image_data"]),
            media_type=row["image_mime"] or "image/jpeg",
            headers={"Cache-Control": "public, max-age=3600"},
        )
    finally:
        conn.close()


@app.post("/api/products/{product_id}/image")
def upload_product_image(
    product_id: str,
    req: ImageUploadRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Cập nhật ảnh sản phẩm trực tiếp vào cột `image_data BLOB` trong SQLite (Chỉ Chủ HTX)."""
    _require_coop_admin(authorization)
    img_bytes, mime = _decode_base64_image(req.image_base64)
    now_ver = datetime.now().strftime("%Y%m%d%H%M%S%f")

    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT id, name FROM products WHERE UPPER(id) = UPPER(?)", (product_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy sản phẩm {product_id}")

        conn.execute(
            """
            UPDATE products
            SET image_data = ?, image_mime = ?, image_updated_at = ?
            WHERE id = ?
            """,
            (sqlite3.Binary(img_bytes), mime, now_ver, row["id"]),
        )
        conn.commit()
        return {
            "status": "ok",
            "product_id": row["id"],
            "product_name": row["name"],
            "image_mime": mime,
            "size_bytes": len(img_bytes),
            "size_kb": round(len(img_bytes) / 1024.0, 1),
            "image_url": _build_product_image_url(row["id"], now_ver),
        }
    finally:
        conn.close()


@app.get("/api/media/{media_key}")
def get_site_media(media_key: str):
    """Đọc ảnh bìa Hero / ảnh phân khu lưu dạng BLOB trong bảng `site_media` (SQLite)."""
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT image_data, image_mime FROM site_media WHERE media_key = ?",
            (media_key,),
        ).fetchone()
        if not row or not row["image_data"]:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy ảnh hệ thống '{media_key}'.")
        return Response(
            content=bytes(row["image_data"]),
            media_type=row["image_mime"] or "image/jpeg",
            headers={"Cache-Control": "no-cache"},
        )
    finally:
        conn.close()


@app.post("/api/media/{media_key}")
def upload_site_media(
    media_key: str,
    req: ImageUploadRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Cập nhật ảnh bìa Hero / phân khu trực tiếp vào bảng `site_media` (BLOB) trong SQLite."""
    _require_coop_admin(authorization)
    img_bytes, mime = _decode_base64_image(req.image_base64)
    now_ver = datetime.now().strftime("%Y%m%d%H%M%S%f")

    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO site_media (media_key, title, image_data, image_mime, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(media_key) DO UPDATE SET
                image_data = excluded.image_data,
                image_mime = excluded.image_mime,
                updated_at = excluded.updated_at
            """,
            (media_key, media_key, sqlite3.Binary(img_bytes), mime, now_ver),
        )
        conn.commit()
        return {
            "status": "ok",
            "media_key": media_key,
            "image_mime": mime,
            "size_bytes": len(img_bytes),
            "size_kb": round(len(img_bytes) / 1024.0, 1),
            "image_url": f"/api/media/{media_key}?v={now_ver}",
        }
    finally:
        conn.close()


@app.get("/api/knowledge")
def list_knowledge_docs(q: Optional[str] = None) -> Dict[str, Any]:
    """Thư viện Tri thức Trà OCOP (28 tài liệu RAG chuẩn hóa)."""
    rag = get_rag_engine()
    items = []
    ql = (q or "").lower().strip()
    for doc in rag.documents:
        meta = doc["metadata"]
        if ql:
            hay = f"{meta.get('id', '')} {meta.get('name', '')} {meta.get('category', '')} {meta.get('origin', '')} {doc['body']}".lower()
            if ql not in hay:
                continue
        items.append(
            {
                "id": meta.get("id"),
                "name": meta.get("name"),
                "category": meta.get("category"),
                "ocop_rating": meta.get("ocop_rating"),
                "origin": meta.get("origin"),
                "price_per_kg": meta.get("price_per_kg"),
                "unit": meta.get("unit", "kg"),
                "source_file": f"data/knowledge_docs/{doc['file_name']}",
                "excerpt": doc["body"][:500],
            }
        )
    return {
        "total": len(items),
        "rag_backend": rag.backend_name,
        "chroma_collection": rag.collection_name,
        "chroma_docs_count": rag.chroma_count(),
        "documents": items,
    }


@app.post("/api/knowledge/sync")
def sync_knowledge_vector_db(
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Đồng bộ lại toàn bộ tài liệu OCOP vào Vector Database ChromaDB (Chỉ Chủ HTX)."""
    _require_coop_admin(authorization)
    rag = get_rag_engine()
    rag._load_documents()
    rag._init_chromadb()
    return {
        "status": "ok",
        "rag_backend": rag.backend_name,
        "chroma_collection": rag.collection_name,
        "synced_documents": len(rag.documents),
        "chroma_docs_count": rag.chroma_count(),
        "synced_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


# ==================== CHAT ENRICHMENT (RELATED PRODUCT CARDS + DYNAMIC SUGGESTIONS) ====================
_SKU_PATTERN = re.compile(r"\bTN-[A-Z0-9]+-[A-Z0-9-]+\b", re.IGNORECASE)


def _extract_related_products_and_suggestions(
    user_message: str,
    final_response: str,
    traces: List[Dict[str, Any]],
    cart: List[Dict[str, Any]],
    last_order_result: Optional[Dict[str, Any]],
    current_agent: str,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Trích xuất 1–2 thẻ sản phẩm trà liên quan (hiển thị ngay trong khung chat) và 3 câu hỏi gợi ý tiếp theo."""
    guardrail_names = {
        str(t.get("name", "")) for t in traces if t.get("type") == "guardrail"
    }
    is_oos = "OUT_OF_SCOPE_GUARDRAIL" in guardrail_names
    is_temp_guard = "TEA_SOMMELIER_GUARDRAIL" in guardrail_names
    is_bargain = "PRICE_BARGAINING_GUARDRAIL" in guardrail_names
    is_wh_analytics = current_agent == "warehouse_agent" and any(
        t.get("tool") == "inventory_analytics_tool" for t in traces
    )

    ordered_pids: List[str] = []
    if not is_oos and not is_wh_analytics:
        # 1) Ưu tiên mã SKU xuất hiện trực tiếp trong phản hồi cuối cùng
        for m in _SKU_PATTERN.findall(final_response or ""):
            pid = m.upper()
            if pid not in ordered_pids:
                ordered_pids.append(pid)
        # 2) Khớp tên dòng trà trong văn phong tự nhiên của LLM (khi không ghi rõ mã SKU)
        if len(ordered_pids) < 2 and final_response:
            resp_low = final_response.lower()
            name_rules = [
                (("đinh tiến vua",), "TN-DINH-02"),
                (("đinh tâm trà",), "TN-DINH-03"),
                (("đinh ngậm sương", "đinh hữu cơ"), "TN-DINH-04"),
                (("đinh ngọc", "chè đinh", "trà đinh"), "TN-DINH-01"),
                (("nõn tôm thượng hạng",), "TN-NON-02"),
                (("nõn tôm cánh hạc", "cánh hạc"), "TN-NON-03"),
                (("nõn tôm phúc trìu",), "TN-NON-04"),
                (("nõn tôm thượng ty",), "TN-NON-05"),
                (("nõn tôm",), "TN-NON-01"),
                (("móc câu phúc xuân",), "TN-MOC-02"),
                (("móc câu cổ truyền",), "TN-MOC-03"),
                (("móc câu",), "TN-MOC-01"),
                (("trà sen", "sen bách diệp"), "TN-HOA-SEN-01"),
                (("hoa nhài",), "TN-HOA-NHAI-01"),
                (("hoa bưởi",), "TN-HOA-BUOI-01"),
                (("hồng trà",), "TN-HONGTRA-01"),
                (("matcha",), "TN-MATCHA-01"),
                (("long vân",), "TN-LONGVAN-01"),
                (("cành lai",), "TN-LAI-01"),
                (("cổ thụ",), "TN-COTHU-01"),
                (("trà búp", "chè búp"), "TN-BUP-01"),
                (("song hỷ",), "TN-BOX-SONGHY-01"),
                (("trống đồng",), "TN-BOX-TRONGDONG-01"),
                (("tứ quý",), "TN-BOX-TUQUY-01"),
                (("tri kỷ",), "TN-BOX-TRIKY-01"),
                (("bát giác", "phú quý"), "TN-BOX-PHUQUY-01"),
            ]
            for keys, pid in name_rules:
                if any(k in resp_low for k in keys) and pid not in ordered_pids:
                    ordered_pids.append(pid)
                    if len(ordered_pids) >= 2:
                        break
        # 3) Bổ sung từ giỏ hàng hiện tại nếu phản hồi nhắc giá/đơn hàng
        for c in cart or []:
            pid = str(c.get("product_id", "")).upper()
            if pid and pid not in ordered_pids:
                ordered_pids.append(pid)
        # 4) Bổ sung từ tool args nếu chưa có
        if not ordered_pids:
            for t in traces:
                if t.get("type") == "tool_call":
                    args = t.get("args") or {}
                    pid = str(args.get("product_id", "")).upper()
                    if pid and pid not in ordered_pids:
                        ordered_pids.append(pid)

    related_products: List[Dict[str, Any]] = []
    if ordered_pids:
        conn = get_connection()
        try:
            for pid in ordered_pids[:2]:
                row = conn.execute(
                    """
                    SELECT id, name, category, ocop_rating, origin, price_per_kg, unit,
                           image_updated_at, LENGTH(image_data) AS image_bytes
                    FROM products
                    WHERE UPPER(id) = UPPER(?)
                    """,
                    (pid,),
                ).fetchone()
                if not row:
                    continue
                img_bytes = row["image_bytes"] or 0
                img_url = (
                    _build_product_image_url(row["id"], row["image_updated_at"])
                    if img_bytes > 0
                    else CATEGORY_IMAGE_MAP.get(row["category"], "/assets/images/tea-thuong-hang.jpg")
                )
                price_fmt = f"{int(round(float(row['price_per_kg']))):,}đ".replace(",", ".")
                related_products.append(
                    {
                        "product_id": row["id"],
                        "name": row["name"],
                        "subtitle": f"OCOP {row['ocop_rating']} • {price_fmt}/{row['unit']}",
                        "ocop_rating": row["ocop_rating"],
                        "origin": row["origin"],
                        "price_per_kg": row["price_per_kg"],
                        "unit": row["unit"],
                        "image_url": img_url,
                    }
                )
        finally:
            conn.close()

    # Sinh 3 câu hỏi gợi ý tiếp theo động theo ngữ cảnh hội thoại
    order_ok = isinstance(last_order_result, dict) and last_order_result.get("status") == "SUCCESS"
    if is_wh_analytics:
        suggestions = [
            "Lập đề xuất xả kho ưu đãi 15% cho các lô tồn > 180 ngày",
            "Kiểm tra các dòng trà dưới mức tồn an toàn (Safety Stock)",
            "Thống kê doanh thu và tổng số đơn hàng thành công",
        ]
    elif is_oos:
        suggestions = [
            "Giới thiệu các dòng Chè OCOP 5 sao nổi bật nhất",
            "Chính sách chiết khấu giá sỉ theo mốc 5kg, 10kg, 20kg?",
            "Gợi ý hộp quà trà biếu Sếp / Đối tác sang trọng",
        ]
    elif is_temp_guard:
        suggestions = [
            "Định lượng trà và thời gian hãm chuẩn cho ấm 200ml?",
            "Nên dùng ấm tử sa hay ấm sứ Bát Tràng để pha trà?",
            "Cách bảo quản chè Thái Nguyên giữ trọn hương cốm?",
        ]
    elif order_ok:
        suggestions = [
            "Hướng dẫn pha trà chuẩn 80°C–85°C cho đơn hàng vừa đặt",
            "Cách bảo quản chè sau khi mở túi hút chân không?",
            "Xem thêm các bộ hộp quà biếu Chè OCOP 5 sao",
        ]
    elif is_bargain:
        suggestions = [
            "Báo giá sỉ 10kg Chè Nõn Tôm Đặc Biệt (giảm 15%)",
            "Báo giá đại lý 20kg Chè Móc Câu 4 sao (giảm 20%)",
            "Quà tặng kèm khi đặt đơn sỉ từ 5kg trở lên là gì?",
        ]
    elif len(related_products) >= 2:
        p1, p2 = related_products[0], related_products[1]
        suggestions = [
            f"Báo giá sỉ 5kg {p1['name']} ({p1['product_id']})",
            f"Báo giá sỉ 5kg {p2['name']} ({p2['product_id']})",
            f"So sánh hương vị giữa {p1['name']} và {p2['name']}?",
        ]
    elif len(related_products) == 1:
        p1 = related_products[0]
        suggestions = [
            f"Cách pha {p1['name']} chuẩn 80°C–85°C?",
            f"Báo giá sỉ 10kg {p1['name']} ({p1['product_id']})",
            "Đặt mua sản phẩm này giao về Hà Nội" if not cart else "Tôi muốn chốt đơn giao hàng ngay",
        ]
    else:
        suggestions = [
            "Phân biệt Chè Đinh Ngọc, Nõn Tôm và Móc Câu?",
            "Báo giá sỉ 12kg Chè Móc Câu 4 sao",
            "Nhiệt độ nước pha chuẩn cho chè Thái Nguyên là bao nhiêu?",
        ]

    return related_products, suggestions[:3]


# ==================== MULTI-AGENT CHAT (GUEST = HỎI ĐÁP, LOGIN = ĐẶT ĐƠN) ====================
@app.post("/api/chat")
def chat_sync(
    req: ChatRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    auth_user = _optional_user(authorization)
    out = run_agent_turn(
        thread_id=req.thread_id,
        user_message=req.message,
        api_key_override=req.gemini_api_key,
        auth_user=auth_user,
        cart_items=req.cart_items,
    )
    traces = out.get("trace_events", [])
    related_products, suggestions = _extract_related_products_and_suggestions(
        user_message=req.message,
        final_response=out.get("final_response", ""),
        traces=traces,
        cart=out.get("cart", []),
        last_order_result=out.get("last_order_result"),
        current_agent=out.get("current_agent", "sales_agent"),
    )
    out["active_agent"] = out.get("current_agent", "sales_agent")
    out["reasoning_steps"] = traces
    out["tool_calls"] = [t for t in traces if t.get("type") == "tool_call"]
    out["related_products"] = related_products
    out["suggestions"] = suggestions
    out["latency_ms"] = int((time.perf_counter() - t0) * 1000)
    return out


def _sse_pack(event: str, data: Any) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.post("/api/chat/stream")
async def chat_stream(
    req: ChatRequest,
    authorization: Optional[str] = Header(default=None),
):
    auth_user = _optional_user(authorization)

    async def event_generator():
        t0 = time.perf_counter()
        result = await asyncio.to_thread(
            run_agent_turn,
            req.thread_id,
            req.message,
            req.gemini_api_key,
            auth_user,
            req.cart_items,
        )
        latency_ms = int((time.perf_counter() - t0) * 1000)
        related_products, suggestions = _extract_related_products_and_suggestions(
            user_message=req.message,
            final_response=result.get("final_response", ""),
            traces=result.get("trace_events", []),
            cart=result.get("cart", []),
            last_order_result=result.get("last_order_result"),
            current_agent=result.get("current_agent", "sales_agent"),
        )

        for ev in result.get("trace_events", []):
            ev_type = ev.get("type", "agent_status")
            yield _sse_pack(ev_type, ev)
            await asyncio.sleep(0.06)

        text = result.get("final_response", "")
        chunk_size = 28
        for i in range(0, len(text), chunk_size):
            yield _sse_pack("token", {"text": text[i : i + chunk_size]})
            await asyncio.sleep(0.012)

        yield _sse_pack(
            "done",
            {
                "thread_id": result["thread_id"],
                "current_agent": result["current_agent"],
                "cart": result["cart"],
                "customer": result["customer"],
                "last_order_result": result["last_order_result"],
                "llm_mode": result["llm_mode"],
                "turn_count": result["turn_count"],
                "requires_login": result.get("requires_login", False),
                "related_products": related_products,
                "suggestions": suggestions,
                "latency_ms": latency_ms,
            },
        )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/session/reset")
def api_reset_session(req: SessionResetRequest) -> Dict[str, Any]:
    reset_session(req.thread_id)
    return {"status": "ok", "thread_id": req.thread_id}


# ==================== CUSTOMER ORDERS (YÊU CẦU ĐĂNG NHẬP) ====================
@app.get("/api/my-orders")
def get_my_orders(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    user = _require_user(authorization)
    conn = get_connection()
    try:
        orders = conn.execute(
            "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
            (user["id"],),
        ).fetchall()
        out = []
        for o in orders:
            o_dict = dict(o)
            o_dict["is_read"] = bool(o_dict.get("is_read", 0))
            items = conn.execute(
                """
                SELECT oi.*, p.name AS product_name, p.unit
                FROM order_items oi
                JOIN products p ON p.id = oi.product_id
                WHERE oi.order_id = ?
                """,
                (o["order_id"],),
            ).fetchall()
            o_dict["items"] = [dict(i) for i in items]
            out.append(o_dict)
        return {"orders": out, "total": len(out)}
    finally:
        conn.close()


@app.post("/api/orders")
def create_direct_order(
    req: DirectOrderRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Tạo đơn hàng trực tiếp qua create_order_tool (SQLite ACID + FEFO)."""
    user = _optional_user(authorization)
    res = create_order_tool(
        customer_name=req.customer_name,
        customer_phone=req.phone,
        delivery_address=req.address,
        items=[{"product_id": it.product_id, "quantity": it.quantity} for it in req.items],
        user_id=user["id"] if user else None,
    )
    if res.get("status") != "SUCCESS":
        raise HTTPException(status_code=409, detail=res)
    return res


@app.patch("/api/orders/{order_id}")
def patch_order(
    order_id: str,
    req: PatchOrderRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Đánh dấu đã đọc (`is_read`) hoặc cập nhật trạng thái đơn hàng (Chỉ Chủ HTX)."""
    _require_coop_admin(authorization)
    conn = get_connection()
    try:
        exists = conn.execute("SELECT 1 FROM orders WHERE order_id = ?", (order_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy đơn hàng {order_id}")
        if req.is_read is not None:
            conn.execute(
                "UPDATE orders SET is_read = ? WHERE order_id = ?",
                (1 if req.is_read else 0, order_id),
            )
        if req.status:
            conn.execute(
                "UPDATE orders SET order_status = ? WHERE order_id = ?",
                (req.status.strip().upper(), order_id),
            )
        conn.commit()
        return {"status": "ok", "order_id": order_id, "is_read": req.is_read, "order_status": req.status}
    finally:
        conn.close()


@app.get("/api/batches")
def list_batches_fefo() -> Dict[str, Any]:
    """Danh sách toàn bộ mẻ sao sấy sắp xếp theo nguyên tắc FEFO (Dual-Runtime API)."""
    today = date.today()
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT p.id AS product_id, p.name, p.category, p.ocop_rating, p.origin,
                   p.price_per_kg, p.unit, p.image_updated_at, LENGTH(p.image_data) AS image_bytes,
                   b.batch_id, b.harvest_season, b.roast_date, b.expiry_date,
                   b.initial_qty_kg, b.remaining_qty_kg, b.safety_stock_kg
            FROM batches b
            JOIN products p ON p.id = b.product_id
            ORDER BY b.expiry_date ASC, b.roast_date ASC, p.id ASC
            """
        ).fetchall()
        seen = set()
        out = []
        for r in rows:
            roast_dt = date.fromisoformat(r["roast_date"])
            expiry_dt = date.fromisoformat(r["expiry_date"])
            days_in_stock = (today - roast_dt).days
            days_to_expiry = (expiry_dt - today).days
            rem = float(r["remaining_qty_kg"])
            safety = float(r["safety_stock_kg"])
            is_next = False
            if rem > 0 and r["product_id"] not in seen:
                is_next = True
                seen.add(r["product_id"])
            status = (
                "OUT_OF_STOCK" if rem <= 0
                else ("LOW_STOCK" if rem <= safety else ("AGING_180D" if days_in_stock >= FEFO_WARNING_DAYS else "HEALTHY"))
            )
            out.append(
                {
                    "product_id": r["product_id"],
                    "name": r["name"],
                    "category": r["category"],
                    "ocop_rating": r["ocop_rating"],
                    "origin": r["origin"],
                    "price_per_kg": r["price_per_kg"],
                    "unit": r["unit"],
                    "batch_id": r["batch_id"],
                    "harvest_season": r["harvest_season"],
                    "roast_date": r["roast_date"],
                    "expiry_date": r["expiry_date"],
                    "days_in_stock": days_in_stock,
                    "days_to_expiry": days_to_expiry,
                    "initial_qty_kg": r["initial_qty_kg"],
                    "remaining_qty_kg": rem,
                    "safety_stock_kg": safety,
                    "status": status,
                    "is_fefo_next": is_next,
                    "image_url": _build_product_image_url(r["product_id"], r["image_updated_at"])
                    if (r["image_bytes"] or 0) > 0
                    else f"/assets/images/products/{r['product_id']}.jpg",
                }
            )
        return {"total": len(out), "batches": out}
    finally:
        conn.close()


@app.post("/api/batches")
def create_roast_batch(
    req: CreateBatchRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Nhập mẻ sao sấy mới vào bảng `batches` (Chỉ Chủ HTX)."""
    _require_coop_admin(authorization)
    roast_dt = date.fromisoformat(req.roast_date.strip())
    exp_str = (
        req.expiry_date.strip()
        if req.expiry_date
        else roast_dt.replace(year=roast_dt.year + 1).isoformat()
    )
    conn = get_connection()
    try:
        prod = conn.execute(
            "SELECT id, name FROM products WHERE UPPER(id) = UPPER(?)", (req.product_id.strip(),)
        ).fetchone()
        if not prod:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy sản phẩm {req.product_id}")

        safety_row = conn.execute(
            "SELECT safety_stock_kg FROM batches WHERE product_id = ? LIMIT 1", (prod["id"],)
        ).fetchone()
        safety = (
            float(req.safety_stock_kg)
            if req.safety_stock_kg is not None
            else (float(safety_row["safety_stock_kg"]) if safety_row else 5.0)
        )
        bid = req.batch_id.strip().upper()
        conn.execute(
            """
            INSERT INTO batches (
                batch_id, product_id, harvest_season, roast_date, expiry_date,
                initial_qty_kg, remaining_qty_kg, safety_stock_kg
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                bid,
                prod["id"],
                req.harvest_season.strip(),
                roast_dt.isoformat(),
                exp_str,
                float(req.quantity_kg),
                float(req.quantity_kg),
                safety,
            ),
        )
        conn.commit()
        return {
            "status": "ok",
            "batch_id": bid,
            "product_id": prod["id"],
            "product_name": prod["name"],
            "harvest_season": req.harvest_season.strip(),
            "roast_date": roast_dt.isoformat(),
            "expiry_date": exp_str,
            "quantity_kg": float(req.quantity_kg),
        }
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail=f"Mã lô {req.batch_id} đã tồn tại trong kho.")
    finally:
        conn.close()


# ==================== COOPERATIVE ADMIN PORTAL (CHỈ CHỦ HTX) ====================
@app.get("/api/inventory/dashboard")
@app.get("/api/analytics")
def get_inventory_dashboard(
    period: str = "all",
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    _require_coop_admin(authorization)
    analytics = inventory_analytics_tool(report_type="all")
    today = date.today()
    conn = get_connection()
    try:
        # Lọc thống kê đơn hàng & doanh thu theo khoảng thời gian (SQL SUM / COUNT)
        period_clause = ""
        if period == "7d":
            period_clause = " AND datetime(created_at) >= datetime('now', '-7 days')"
        elif period == "30d":
            period_clause = " AND datetime(created_at) >= datetime('now', '-30 days')"
        elif period == "quarter":
            period_clause = " AND datetime(created_at) >= datetime('now', '-90 days')"

        period_stats = conn.execute(
            f"""
            SELECT COUNT(*) AS total_orders,
                   COALESCE(SUM(final_amount), 0) AS total_revenue,
                   COALESCE(SUM(discount_amount), 0) AS total_discount
            FROM orders
            WHERE order_status = 'COMPLETED' {period_clause}
            """
        ).fetchone()

        # Truy vấn kết hợp batches + products sắp xếp theo nguyên tắc FEFO (HSD / ngày sao cũ nhất lên đầu)
        rows = conn.execute(
            """
            SELECT p.id, p.name, p.category, p.ocop_rating, p.origin,
                   p.price_per_kg, p.unit, p.packaging,
                   p.image_updated_at, LENGTH(p.image_data) AS image_bytes,
                   b.batch_id, b.harvest_season, b.roast_date, b.expiry_date,
                   b.initial_qty_kg, b.remaining_qty_kg, b.safety_stock_kg
            FROM batches b
            JOIN products p ON p.id = b.product_id
            ORDER BY b.expiry_date ASC, b.roast_date ASC, p.id ASC
            """
        ).fetchall()

        seen_fefo_products = set()
        inventory_rows = []
        for r in rows:
            roast_dt = date.fromisoformat(r["roast_date"])
            expiry_dt = date.fromisoformat(r["expiry_date"])
            days_in_stock = (today - roast_dt).days
            days_to_expiry = (expiry_dt - today).days
            rem = float(r["remaining_qty_kg"])
            safety = float(r["safety_stock_kg"])

            is_fefo_next = False
            if rem > 0 and r["id"] not in seen_fefo_products:
                is_fefo_next = True
                seen_fefo_products.add(r["id"])

            if rem <= 0:
                status = "OUT_OF_STOCK"
            elif rem <= safety:
                status = "LOW_STOCK"
            elif days_in_stock >= FEFO_WARNING_DAYS:
                status = "AGING_180D"
            else:
                status = "HEALTHY"

            img_bytes = r["image_bytes"] or 0
            inventory_rows.append(
                {
                    "product_id": r["id"],
                    "name": r["name"],
                    "category": r["category"],
                    "ocop_rating": r["ocop_rating"],
                    "origin": r["origin"],
                    "price_per_kg": r["price_per_kg"],
                    "unit": r["unit"],
                    "batch_id": r["batch_id"],
                    "harvest_season": r["harvest_season"],
                    "roast_date": r["roast_date"],
                    "expiry_date": r["expiry_date"],
                    "days_in_stock": days_in_stock,
                    "days_to_expiry": days_to_expiry,
                    "initial_qty_kg": r["initial_qty_kg"],
                    "remaining_qty_kg": rem,
                    "safety_stock_kg": safety,
                    "status": status,
                    "is_fefo_next": is_fefo_next,
                    "image_url": (
                        _build_product_image_url(r["id"], r["image_updated_at"])
                        if img_bytes > 0
                        else CATEGORY_IMAGE_MAP.get(r["category"], "/assets/images/tea-thuong-hang.jpg")
                    ),
                    "image_size_kb": round(img_bytes / 1024.0, 1) if img_bytes > 0 else 0.0,
                }
            )

        rev_rows = conn.execute(
            f"""
            SELECT substr(created_at, 1, 10) AS day_label,
                   COUNT(*) AS order_cnt,
                   COALESCE(SUM(final_amount), 0) AS rev_sum
            FROM orders
            WHERE order_status = 'COMPLETED' {period_clause}
            GROUP BY substr(created_at, 1, 10)
            ORDER BY day_label ASC
            LIMIT 12
            """
        ).fetchall()
        daily_revenue = [
            {
                "label": r["day_label"],
                "orders": int(r["order_cnt"]),
                "revenue": int(round(r["rev_sum"])),
            }
            for r in rev_rows
        ]

        summary = dict(analytics["summary"])
        summary["total_orders"] = int(period_stats["total_orders"])
        summary["total_revenue"] = int(round(period_stats["total_revenue"]))
        summary["total_discount"] = int(round(period_stats["total_discount"]))
        summary["overselling_count"] = 0

        return {
            "period": period,
            "summary": summary,
            "daily_revenue": daily_revenue,
            "fefo_threshold_days": FEFO_WARNING_DAYS,
            "generated_at": analytics["generated_at"],
            "items": inventory_rows,
        }
    finally:
        conn.close()


@app.get("/api/orders")
def list_orders(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    _require_coop_admin(authorization)
    conn = get_connection()
    try:
        orders = conn.execute(
            "SELECT * FROM orders ORDER BY created_at DESC LIMIT 50"
        ).fetchall()
        out = []
        for o in orders:
            o_dict = dict(o)
            o_dict["is_read"] = bool(o_dict.get("is_read", 0))
            items = conn.execute(
                """
                SELECT oi.*, p.name AS product_name, p.unit
                FROM order_items oi
                JOIN products p ON p.id = oi.product_id
                WHERE oi.order_id = ?
                """,
                (o["order_id"],),
            ).fetchall()
            o_dict["items"] = [dict(i) for i in items]
            out.append(o_dict)
        return {"orders": out, "total": len(out)}
    finally:
        conn.close()


@app.post("/api/orders")
def create_direct_order(
    req: DirectOrderRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Tạo đơn hàng trực tiếp qua create_order_tool (SQLite ACID + FEFO)."""
    user = _optional_user(authorization)
    res = create_order_tool(
        customer_name=req.customer_name,
        customer_phone=req.phone,
        delivery_address=req.address,
        items=[{"product_id": it.product_id, "quantity": it.quantity} for it in req.items],
        user_id=user["id"] if user else None,
    )
    if res.get("status") != "SUCCESS":
        raise HTTPException(status_code=409, detail=res)
    return res


@app.patch("/api/orders/{order_id}")
def patch_order(
    order_id: str,
    req: PatchOrderRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    """Đánh dấu đã đọc (`is_read`) hoặc cập nhật trạng thái đơn hàng (Chỉ Chủ HTX)."""
    _require_coop_admin(authorization)
    conn = get_connection()
    try:
        exists = conn.execute("SELECT 1 FROM orders WHERE order_id = ?", (order_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy đơn hàng {order_id}")
        if req.is_read is not None:
            conn.execute(
                "UPDATE orders SET is_read = ? WHERE order_id = ?",
                (1 if req.is_read else 0, order_id),
            )
        if req.status:
            conn.execute(
                "UPDATE orders SET order_status = ? WHERE order_id = ?",
                (req.status.strip().upper(), order_id),
            )
        conn.commit()
        return {"status": "ok", "order_id": order_id, "is_read": req.is_read, "order_status": req.status}
    finally:
        conn.close()


@app.post("/api/demo/reset-db")
def reset_demo_database(
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, Any]:
    _require_coop_admin(authorization)
    if not os.path.exists(RAW_JSON_PATH):
        raise HTTPException(status_code=500, detail="Không tìm thấy file dữ liệu gốc JSON.")

    with open(RAW_JSON_PATH, "r", encoding="utf-8") as f:
        products_data = json.load(f)

    conn = get_connection()
    try:
        # Lưu tạm ảnh sản phẩm đang lưu trong SQLite để không bị mất ảnh đã tải lên khi reset số liệu tồn kho/đơn hàng
        saved_images: Dict[str, Tuple[Any, Any, Any]] = {}
        try:
            for row in conn.execute(
                "SELECT id, image_data, image_mime, image_updated_at FROM products WHERE image_data IS NOT NULL;"
            ).fetchall():
                saved_images[row["id"]] = (
                    row["image_data"],
                    row["image_mime"],
                    row["image_updated_at"],
                )
        except Exception:
            saved_images = {}

        cur = conn.cursor()
        cur.execute("DELETE FROM order_items;")
        cur.execute("DELETE FROM orders;")
        cur.execute("DELETE FROM batches;")
        cur.execute("DELETE FROM products;")
        for p in products_data:
            img_tuple = saved_images.get(p["id"])
            cur.execute(
                """
                INSERT INTO products (
                    id, name, category, ocop_rating, origin, picking_standard,
                    price_per_kg, unit, packaging, image_data, image_mime, image_updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"],
                    p["name"],
                    p["category"],
                    p["ocop_rating"],
                    p["origin"],
                    p["picking_standard"],
                    p["price_per_kg"],
                    p["unit"],
                    json.dumps(p["packaging"], ensure_ascii=False),
                    img_tuple[0] if img_tuple else None,
                    img_tuple[1] if img_tuple else None,
                    img_tuple[2] if img_tuple else None,
                ),
            )
            b = p["batch_info"]
            cur.execute(
                """
                INSERT INTO batches (batch_id, product_id, harvest_season, roast_date, expiry_date, initial_qty_kg, remaining_qty_kg, safety_stock_kg)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    b["batch_id"],
                    p["id"],
                    b["harvest_season"],
                    b["roast_date"],
                    b["expiry_date"],
                    b["initial_qty_kg"],
                    b["remaining_qty_kg"],
                    b["safety_stock_kg"],
                ),
            )
        apply_enriched_demo_seed(conn)
        conn.commit()
    finally:
        conn.close()
    ensure_indexes()
    init_auth_tables()
    return {"status": "ok", "message": "Đã khôi phục 28 sản phẩm, 31 lô FEFO và 6 đơn mẫu ban đầu!"}


FRONTEND_DIST_DIR = os.path.join(FRONTEND_DIR, "dist")
FRONTEND_ASSETS_DIR = os.path.join(FRONTEND_DIST_DIR, "assets")

if os.path.isdir(FRONTEND_ASSETS_DIR):
    app.mount("/assets", StaticFiles(directory=FRONTEND_ASSETS_DIR), name="assets")


@app.get("/")
def serve_frontend():
    dist_index = os.path.join(FRONTEND_DIST_DIR, "index.html")
    if os.path.exists(dist_index):
        return FileResponse(dist_index)
    return {
        "message": "OCOPTea AI Backend đang chạy. Chạy `cd frontend && npm run build` để sinh giao diện React."
    }
