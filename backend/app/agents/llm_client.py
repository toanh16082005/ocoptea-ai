"""Khách hàng gọi Google Gemini Flash API (hỗ trợ Cloudflare AI Gateway & Function Calling).
Nếu không có API Key hoặc gọi API thất bại, hệ thống tự động chuyển về Local Demo Engine.
"""
from typing import Any, Dict, List, Optional
import httpx

from ..core.config import CLOUDFLARE_AI_GATEWAY_URL, GEMINI_API_KEY, GEMINI_MODEL


def resolve_gemini_key(api_key_override: Optional[str] = None) -> str:
    if api_key_override and api_key_override.strip():
        return api_key_override.strip()
    return GEMINI_API_KEY


def _build_endpoint(model: str, api_key: str) -> str:
    if CLOUDFLARE_AI_GATEWAY_URL:
        base = CLOUDFLARE_AI_GATEWAY_URL.rstrip("/")
        return f"{base}/v1beta/models/{model}:generateContent?key={api_key}"
    return (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={api_key}"
    )


def call_gemini_chat(
    system_prompt: str,
    contents: List[Dict[str, Any]],
    tools: Optional[List[Dict[str, Any]]] = None,
    api_key_override: Optional[str] = None,
    temperature: float = 0.3,
) -> Optional[Dict[str, Any]]:
    """Gọi Gemini generateContent API đồng bộ với Function Calling.
    Trả về dict candidate part đầu tiên hoặc None nếu không có key / gặp lỗi.
    """
    api_key = resolve_gemini_key(api_key_override)
    if not api_key:
        return None

    payload: Dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": 1200,
        },
    }
    if tools:
        payload["tools"] = [{"functionDeclarations": tools}]

    url = _build_endpoint(GEMINI_MODEL, api_key)
    try:
        with httpx.Client(timeout=25.0) as client:
            resp = client.post(url, json=payload)
            if resp.status_code != 200:
                return None
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return None
            content = candidates[0].get("content") or {}
            parts = content.get("parts") or []
            return {"parts": parts, "raw": data}
    except Exception:
        return None


SALES_TOOL_DECLARATIONS: List[Dict[str, Any]] = [
    {
        "name": "search_thai_nguyen_tea_knowledge_tool",
        "description": (
            "Tra cứu tri thức 28 sản phẩm Chè OCOP Thái Nguyên (hương vị, vùng trồng, "
            "hạng OCOP, cách pha chuẩn 80-85°C, quy cách đóng gói)."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Từ khóa hoặc nhu cầu tìm trà"},
                "category_filter": {"type": "STRING", "description": "Lọc theo phân loại (tùy chọn)"},
                "ocop_filter": {"type": "STRING", "description": "Lọc theo hạng sao OCOP (tùy chọn)"},
                "top_k": {"type": "INTEGER", "description": "Số kết quả tối đa (mặc định 3)"},
            },
            "required": ["query"],
        },
    },
    {
        "name": "check_inventory_and_price_tool",
        "description": (
            "Kiểm tra tồn kho khả dụng (Read-Only) và tính báo giá theo khung chiết khấu sỉ "
            "bậc thang (0%, 10%, 15%, 20%)."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "product_id": {"type": "STRING", "description": "Mã sản phẩm (vd TN-NON-01) hoặc tên sản phẩm"},
                "quantity_kg": {"type": "NUMBER", "description": "Số lượng muốn mua (kg hoặc hộp)"},
            },
            "required": ["product_id", "quantity_kg"],
        },
    },
    {
        "name": "handoff_to_warehouse_agent",
        "description": (
            "Chuyển giao quyền xử lý (Agent Handoff) sang Tác tử Thủ kho (warehouse_agent) "
            "khi: (1) Khách hàng đã chốt đơn và cung cấp ĐỦ Tên, SĐT, Địa chỉ + sản phẩm & số lượng; "
            "hoặc (2) Quản trị HTX yêu cầu kiểm tra tồn kho, cảnh báo lô > 180 ngày, doanh thu."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "intent": {
                    "type": "STRING",
                    "description": "'create_order' để chốt đơn trừ kho ACID, hoặc 'inventory_analytics' để xem báo cáo kho",
                },
                "reason": {"type": "STRING", "description": "Lý do chuyển giao"},
                "customer_name": {"type": "STRING", "description": "Tên khách hàng (nếu create_order)"},
                "customer_phone": {"type": "STRING", "description": "Số điện thoại (nếu create_order)"},
                "delivery_address": {"type": "STRING", "description": "Địa chỉ giao hàng (nếu create_order)"},
                "product_id": {"type": "STRING", "description": "Mã sản phẩm (nếu create_order)"},
                "quantity_kg": {"type": "NUMBER", "description": "Số lượng đặt (nếu create_order)"},
                "report_type": {
                    "type": "STRING",
                    "description": "Loại báo cáo kho: 'all', 'expired_batches_warning', 'low_stock_warning', 'revenue_summary'",
                },
            },
            "required": ["intent", "reason"],
        },
    },
]
