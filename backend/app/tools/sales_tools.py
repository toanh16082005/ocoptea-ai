"""Bộ Công cụ Quyền Chỉ Đọc (READ-ONLY) dành riêng cho Sales Agent:
1. search_thai_nguyen_tea_knowledge_tool (RAG 28 sản phẩm OCOP)
2. check_inventory_and_price_tool (Tra cứu tồn kho khả dụng & tính chiết khấu sỉ 0/10/15/20%)
"""
from datetime import date
from typing import Any, Dict, Optional
import unicodedata

from ..core.config import DISCOUNT_TIERS, RECOMMENDED_WATER_TEMP, TEMP_WARNING_MESSAGE
from ..core.database import get_connection
from .rag_engine import get_rag_engine


def _strip_accents(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def calculate_wholesale_discount(quantity_kg: float) -> Dict[str, Any]:
    """Áp dụng ma trận chiết khấu sỉ bậc thang cố định (Price Bargaining Guardrail)."""
    for tier in DISCOUNT_TIERS:
        if quantity_kg >= tier["min_qty_kg"]:
            return tier
    return DISCOUNT_TIERS[-1]


def search_thai_nguyen_tea_knowledge_tool(
    query: str,
    category_filter: Optional[str] = None,
    ocop_filter: Optional[str] = None,
    top_k: int = 3,
) -> Dict[str, Any]:
    """Tool 1 (READ-ONLY): Tra cứu tri thức 28 đặc sản Chè OCOP Thái Nguyên qua RAG."""
    rag = get_rag_engine()
    matches = rag.search(
        query=query,
        category_filter=category_filter,
        ocop_filter=ocop_filter,
        top_k=top_k,
    )
    return {
        "tool": "search_thai_nguyen_tea_knowledge_tool",
        "rag_backend": rag.backend_name,
        "chroma_collection": rag.collection_name,
        "query": query,
        "total_found": len(matches),
        "recommended_water_temp": RECOMMENDED_WATER_TEMP,
        "sommelier_guardrail_note": TEMP_WARNING_MESSAGE,
        "results": matches,
    }


def _resolve_product(conn, product_identifier: str):
    """Tìm sản phẩm theo mã chính xác hoặc khớp gần đúng theo tên (không phân biệt dấu)."""
    cur = conn.cursor()
    ident = product_identifier.strip()
    row = cur.execute(
        "SELECT * FROM products WHERE UPPER(id) = UPPER(?)", (ident,)
    ).fetchone()
    if row:
        return row

    ident_ascii = _strip_accents(ident.lower())
    all_rows = cur.execute("SELECT * FROM products").fetchall()
    best_row = None
    best_score = 0
    for r in all_rows:
        name_ascii = _strip_accents(r["name"].lower())
        id_ascii = r["id"].lower()
        if ident_ascii in id_ascii or ident_ascii in name_ascii:
            return r
        # Đếm số từ khóa trùng khớp
        words = [w for w in ident_ascii.split() if len(w) >= 2]
        score = sum(1 for w in words if w in name_ascii)
        if score > best_score:
            best_score = score
            best_row = r
    return best_row if best_score >= 2 else None


def check_inventory_and_price_tool(
    product_id: str,
    quantity_kg: float = 1.0,
) -> Dict[str, Any]:
    """Tool 2 (READ-ONLY): Kiểm tra tồn kho khả dụng (FEFO) và tính giá sỉ bậc thang."""
    if quantity_kg <= 0:
        return {
            "status": "ERROR",
            "message": "Số lượng đặt mua phải lớn hơn 0.",
        }

    today_str = date.today().isoformat()
    conn = get_connection()
    try:
        product = _resolve_product(conn, product_id)
        if not product:
            return {
                "status": "NOT_FOUND",
                "message": f"Không tìm thấy sản phẩm khớp với '{product_id}' trong danh mục 28 sản phẩm OCOP.",
            }

        # Lấy danh sách lô còn hàng và chưa hết hạn theo thứ tự FEFO
        batches = conn.execute(
            """
            SELECT batch_id, harvest_season, roast_date, expiry_date,
                   remaining_qty_kg, safety_stock_kg
            FROM batches
            WHERE product_id = ? AND remaining_qty_kg > 0 AND expiry_date >= ?
            ORDER BY expiry_date ASC, roast_date ASC
            """,
            (product["id"], today_str),
        ).fetchall()

        total_available = round(sum(b["remaining_qty_kg"] for b in batches), 2)
        unit_price = int(product["price_per_kg"])
        tier = calculate_wholesale_discount(quantity_kg)

        total_amount = int(round(unit_price * quantity_kg))
        discount_rate = float(tier["discount_rate"])
        discount_amount = int(round(total_amount * discount_rate))
        final_amount = total_amount - discount_amount

        return {
            "tool": "check_inventory_and_price_tool",
            "status": "OK",
            "product_id": product["id"],
            "product_name": product["name"],
            "category": product["category"],
            "ocop_rating": product["ocop_rating"],
            "origin": product["origin"],
            "unit": product["unit"],
            "requested_qty": quantity_kg,
            "available_qty": total_available,
            "is_available": total_available >= quantity_kg,
            "unit_price": unit_price,
            "total_amount": total_amount,
            "discount_rate": discount_rate,
            "discount_percent": int(discount_rate * 100),
            "discount_amount": discount_amount,
            "final_amount": final_amount,
            "gift": tier["gift"],
            "fefo_batches": [dict(b) for b in batches],
        }
    finally:
        conn.close()
