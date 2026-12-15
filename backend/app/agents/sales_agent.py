
"""Node xử lý cho Tác tử Tư vấn & Bán hàng (Sales Agent — Quyền READ-ONLY) trên LangGraph.
- Quy tắc ưu tiên cao nhất (Priority Rule): Xét toàn bộ lịch sử hội thoại (messages) & giỏ hàng (cart).
  Khi giỏ hàng đang có sản phẩm (hoặc lượt trước vừa hỏi xin thông tin giao hàng) và khách cung cấp
  Họ tên, SĐT, Địa chỉ (kể cả viết thường, viết tắt, sai chính tả nhẹ như 'điện thoạn', địa danh 'xã phúc trìu'),
  TUYỆT ĐỐI KHÔNG gọi search_thai_nguyen_tea_knowledge_tool mà lập tức trích xuất customer_info
  và kích hoạt Agent Handoff chuyển ngay sang warehouse_agent để gọi create_order_tool chốt đơn!
"""
import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

from ..core.config import RECOMMENDED_WATER_TEMP, TEMP_WARNING_MESSAGE
from ..tools.sales_tools import (
    check_inventory_and_price_tool,
    search_thai_nguyen_tea_knowledge_tool,
)
from .llm_client import SALES_TOOL_DECLARATIONS, call_gemini_chat, resolve_gemini_key
from .prompts import SALES_AGENT_SYSTEM_PROMPT
from .state import AgentState, CartItem, CustomerInfo, HandoffContext


def _strip_accents(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def _fmt_vnd(amount: Any) -> str:
    return f"{int(round(float(amount))):,}đ".replace(",", ".")


def _smart_title_case(s: str) -> str:
    words = [w for w in s.strip().split() if w]
    out = []
    for w in words:
        if w.upper() in ("TP", "TP.", "HN", "HCM", "TX", "TT"):
            out.append(w.upper())
        else:
            out.append(w[0].upper() + w[1:].lower() if len(w) > 1 else w.upper())
    return " ".join(out)


def _extract_quantity(text: str) -> Optional[float]:
    m = re.search(
        r"(\d+(?:[.,]\d+)?)\s*(?:kg|kí|ký|cân|hộp|hop|set|bộ|bo|gói|goi|lạng)",
        text,
        re.IGNORECASE,
    )
    if m:
        return float(m.group(1).replace(",", "."))
    return None


def _extract_product_code(text: str) -> Optional[str]:
    m = re.search(r"\b(TN-[A-Z0-9-]+)\b", text, re.IGNORECASE)
    if m:
        return m.group(1).upper()
    return None


# Từ khóa địa chỉ (không dùng 'to ' đơn lẻ vì trùng họ 'Tô'; chỉ bắt 'tổ <số>' bằng regex riêng)
_ADDRESS_MARKERS = [
    "dia chi", "dc ", "dc:", "giao toi", "giao ve", "giao o", "giao tai",
    "ship toi", "ship ve", "ship o", "nhan tai", "nhan o",
    "xa ", "phuong ", "thi tran ", "thon ", "xom ", "ngo ", "ngach ",
    "duong ", "pho ", "so nha", "quan ", "huyen ", "thanh pho", "tp ", "tp.",
    "tinh ", "ha noi", "thai nguyen", "ho chi minh", "sai gon", "da nang",
    "hai phong", "bac ninh", "bac giang", "vinh phuc", "nam dinh", "thanh hoa",
    "nghe an", "can tho", "quang ninh", "hung yen", "hai duong",
]

_NAME_PREFIXES = (
    r"^(?:họ\s*và\s*tên|ho\s*va\s*ten|họ\s*tên|ho\s*ten|tên\s*người\s*nhận|ten\s*nguoi\s*nhan|"
    r"tên\s*khách\s*hàng|ten\s*khach\s*hang|người\s*nhận|nguoi\s*nhan|khách\s*hàng|khach\s*hang|"
    r"tôi\s*là|toi\s*la|mình\s*là|minh\s*la|em\s*là|em\s*la|tên\s*là|ten\s*la|tên|ten|"
    r"cho\s*anh|cho\s*chị|cho\s*chi|cho\s*ông|cho\s*bà|cho\s*cô|cho\s*chú|cho\s*bạn|cho)\s*[:\-]?\s*"
)

_NON_NAME_HINTS = [
    "che ", "tra ", "thai nguyen", "tan cuong", "non tom", "moc cau", "dinh ngoc",
    "chot don", "dat mua", "dat hang", "bao gia", "hoa sen", "hoa nhai", "hop qua",
    "song hy", "phu quy", "tri ky", "trong dong", "tu quy",
]


def _extract_customer_info(
    text: str, existing: Optional[CustomerInfo] = None
) -> Tuple[CustomerInfo, Dict[str, bool]]:
    """Trích xuất Họ tên, SĐT (9-11 số), Địa chỉ kể cả chữ thường, viết tắt và sai chính tả nhẹ."""
    info: CustomerInfo = dict(existing) if existing else {}
    found = {"name": False, "phone": False, "delivery_address": False}
    working = text.strip()

    # 1. Trích xuất Số điện thoại (9-11 số, hỗ trợ cả 'số điện thoạn', 'sđt', 'sdt', 'đt')
    phone_pattern = re.compile(
        r"(?:(?:số|so)\s*)?(?:điện\s*tho[ạaă][in]|dien\s*tho[a][in]|sđt|sdt|đt|dt|phone|tel|liên\s*hệ|lh)?\s*[:\-]?\s*((?:\+84|0)(?:[\s.\-]?\d){8,10})\b",
        re.IGNORECASE,
    )
    pm = phone_pattern.search(working)
    if pm:
        raw_phone = re.sub(r"[\s.\-]", "", pm.group(1))
        if 9 <= len(raw_phone.replace("+84", "0")) <= 11:
            info["phone"] = raw_phone
            found["phone"] = True
            working = (working[: pm.start()] + " , " + working[pm.end() :]).strip()

    # 2. Tách chuỗi theo dấu phẩy / chấm phẩy / xuống dòng
    segments = [seg.strip(" ,;.-") for seg in re.split(r"[,;\n|]+", working) if seg.strip(" ,;.-")]

    addr_parts: List[str] = []
    unclassified: List[str] = []

    for seg in segments:
        seg_ascii = _strip_accents(seg.lower())

        # Bỏ qua đoạn lệnh đặt hàng có mã/số lượng nhưng vẫn bóc phần 'cho <tên>' / 'giao về <địa chỉ>' nếu gắn kèm
        if re.match(r"^(?:chot don|dat mua|dat hang|dat|len don|lay cho|gui cho)\s+\d+", seg_ascii):
            m_giao = re.search(
                r"(?:giao\s*(?:về|ve|tới|toi|ở|o|tại|tai)|ship\s*(?:về|ve|tới|toi)|địa\s*chỉ|dia\s*chi)\s*[:\-]?\s*(.+)$",
                seg,
                re.IGNORECASE,
            )
            if m_giao:
                addr_parts.append(m_giao.group(1).strip())
            m_cho = re.search(
                r"\bcho\s+(?:anh|chị|chi|ông|bà|cô|chú|bạn)?\s*([a-zA-ZÀ-ỹ]+(?:\s+[a-zA-ZÀ-ỹ]+){1,4})$",
                re.sub(r"(?:giao|ship|địa\s*chỉ|dia\s*chi).*$", "", seg, flags=re.IGNORECASE).strip(),
                re.IGNORECASE,
            )
            if m_cho:
                cand = m_cho.group(1).strip()
                cand_ascii = _strip_accents(cand.lower())
                if not any(h in cand_ascii for h in _NON_NAME_HINTS) and cand_ascii not in ("toi", "minh", "em"):
                    info["name"] = _smart_title_case(cand)
                    found["name"] = True
            continue

        # 2a. ƯU TIÊN BẮT HỌ TÊN QUA TIỀN TỐ RÕ RÀNG ('tên tô thị ngọc ánh', 'họ tên: ...') TRƯỚC ĐỊA CHỈ
        name_m = re.match(_NAME_PREFIXES + r"(.+)$", seg, re.IGNORECASE)
        if name_m:
            cand = name_m.group(1).strip()
            cand_ascii = _strip_accents(cand.lower())
            if (
                2 <= len(cand) <= 60
                and not re.search(r"\d", cand)
                and not any(h in cand_ascii for h in _NON_NAME_HINTS)
                and cand_ascii not in ("toi", "minh", "em", "ngay")
            ):
                info["name"] = _smart_title_case(cand)
                found["name"] = True
                continue

        # 2b. Bắt Địa chỉ qua tiền tố hoặc đơn vị hành chính ('xã phúc trìu', 'phường...', 'tổ 5', 'hà nội'...)
        addr_prefix_m = re.match(
            r"^(?:địa\s*chỉ|dia\s*chi|đc|dc|giao\s*(?:tới|toi|về|ve|ở|o|tại|tai)|ship\s*(?:tới|toi|về|ve))\s*[:\-]?\s*(.+)$",
            seg,
            re.IGNORECASE,
        )
        if addr_prefix_m:
            addr_parts.append(addr_prefix_m.group(1).strip())
            continue

        padded_ascii = f" {seg_ascii} "
        if any(
            (m in padded_ascii) if m.endswith(" ") else (m in seg_ascii)
            for m in _ADDRESS_MARKERS
        ) or re.search(r"\bto\s+\d+\b", seg_ascii):
            addr_parts.append(seg)
            continue

        unclassified.append(seg)

    # 3. Các đoạn chưa phân loại (vd: "Tô Thị Ngọc Ánh, Phúc Trìu, 0835105185")
    for seg in unclassified:
        seg_ascii = _strip_accents(seg.lower())
        words = seg.split()
        if (
            not found["name"]
            and not info.get("name")
            and 2 <= len(words) <= 5
            and not re.search(r"\d", seg)
            and not any(h in seg_ascii for h in _NON_NAME_HINTS)
        ):
            info["name"] = _smart_title_case(seg)
            found["name"] = True
        elif (found["phone"] or found["name"] or addr_parts) and len(seg) >= 4:
            if not any(h in seg_ascii for h in _NON_NAME_HINTS):
                addr_parts.append(seg)

    if addr_parts:
        joined_addr = ", ".join(p.strip(" ,") for p in addr_parts if p.strip(" ,"))
        if len(joined_addr) >= 3:
            info["delivery_address"] = (
                _smart_title_case(joined_addr) if joined_addr == joined_addr.lower() else joined_addr
            )
            found["delivery_address"] = True

    return info, found


def _prev_assistant_asked_contact(messages: List[Dict[str, Any]]) -> bool:
    for msg in reversed(messages):
        if msg.get("role") == "assistant" and msg.get("content"):
            low = _strip_accents(str(msg["content"]).lower())
            return any(
                kw in low
                for kw in [
                    "ho ten",
                    "so dien thoai",
                    "dia chi giao hang",
                    "thong tin giao",
                    "thong tin nhan hang",
                    "de toi chuyen don",
                    "muon chot don",
                    "cung cap them",
                ]
            )
    return False


def _format_order_confirmation(order_res: Dict[str, Any]) -> str:
    status = order_res.get("status")
    if status == "SUCCESS":
        lines = [
            f"Trân trọng cảm ơn Quý khách **{order_res.get('customer_name')}** đã đặt đặc sản **Chè OCOP Thái Nguyên**!",
            "",
            "### Xác nhận Chốt đơn Thành công (SQLite ACID + FEFO)",
            f"- **Mã đơn hàng (Order ID):** `{order_res.get('order_id')}`",
            f"- **Người nhận:** **{order_res.get('customer_name')}** — SĐT: `{order_res.get('customer_phone')}`",
            f"- **Địa chỉ giao hàng:** {order_res.get('delivery_address')}",
            f"- **Tổng số lượng:** {order_res.get('total_qty')} kg/hộp",
            f"- **Tạm tính:** {_fmt_vnd(order_res.get('total_amount', 0))}",
            f"- **Chiết khấu sỉ ({order_res.get('discount_percent', 0)}%):** -{_fmt_vnd(order_res.get('discount_amount', 0))}",
            f"- **Tổng thanh toán sau chiết khấu:** **{_fmt_vnd(order_res.get('final_amount', 0))}**",
            f"- **Ưu đãi & Quà tặng kèm:** {order_res.get('gift')}",
            "",
            "**Chi tiết Sản phẩm & Mã lô sao sấy (Batch ID) vừa xuất kho FEFO:**",
        ]
        for b in order_res.get("deducted_batches", []):
            lines.append(
                f"  - `{b['batch_id']}` — **{b['product_name']}** (`{b['product_id']}`): "
                f"xuất **{b['deducted_qty']}** (còn lại trong lô: `{b['remaining_after']}`, HSD: `{b['expiry_date']}`)"
            )
        lines.extend(
            [
                "",
                f"> **Lời dặn từ Nghệ nhân trà:** Quý khách nhớ pha bằng nước ở **{RECOMMENDED_WATER_TEMP}**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C) để nước trà xanh vàng mật ong và trọn hương cốm non ạ!",
            ]
        )
        return "\n".join(lines)

    if order_res.get("error_code") == "INSUFFICIENT_STOCK":
        avail = order_res.get("available_qty", 0)
        alts = order_res.get("alternative_products") or []
        lines = [
            f"Rất xin lỗi Quý khách! Tác tử Thủ kho vừa kiểm tra thực tế và **chưa thể chốt đơn** để bảo đảm nguyên tắc không bán âm kho (*Anti-Overselling Guardrail — giao dịch đã ROLLBACK an toàn*):",
            "",
            f"- **Sản phẩm:** {order_res.get('product_name')} (`{order_res.get('product_id')}`)",
            f"- **Số lượng Quý khách yêu cầu:** {order_res.get('requested_qty')}",
            f"- **Tồn kho khả dụng hiện tại:** **{avail}**",
        ]
        if alts:
            lines.append("")
            lines.append("**Gợi ý dòng Chè OCOP Thái Nguyên thay thế cùng phân khúc đang còn sẵn hàng:**")
            for a in alts:
                lines.append(
                    f"- **{a['name']}** (`{a['product_id']}`) — OCOP **{a['ocop_rating']}** | "
                    f"Giá: **{_fmt_vnd(a['price_per_kg'])}/{a['unit']}** | Tồn khả dụng: **{a['available_qty']} {a['unit']}**"
                )
        lines.append("")
        if float(avail or 0) > 0:
            lines.append(
                f"Quý khách có muốn điều chỉnh số lượng về tối đa **{avail}** hoặc chuyển sang dòng trà OCOP thay thế phía trên không ạ?"
            )
        else:
            lines.append(
                "Sản phẩm này hiện tạm hết hàng trong kho; Quý khách có muốn chốt đơn sang một trong các dòng trà OCOP thay thế phía trên không ạ?"
            )
        return "\n".join(lines)

    return f"Rất tiếc quá trình xử lý đơn hàng gặp sự cố: {order_res.get('message', 'Không xác định')}."


def _build_handoff_return(
    cart: List[CartItem],
    customer: CustomerInfo,
    turn_count: int,
    trace_events: List[Dict[str, Any]],
    llm_mode: str = "local_demo",
) -> Dict[str, Any]:
    items_payload = [
        {"product_id": item["product_id"], "quantity": float(item.get("quantity_kg", 1.0))}
        for item in cart
        if item.get("product_id")
    ]
    desc_items = ", ".join(f"{it['product_id']} x {it['quantity']}" for it in items_payload)
    handoff: HandoffContext = {
        "source_agent": "sales_agent",
        "target_agent": "warehouse_agent",
        "intent": "create_order",
        "reason": (
            f"Khách hàng {customer.get('name')} đã cung cấp đủ thông tin giao nhận ({customer.get('phone')}, "
            f"{customer.get('delivery_address')}) cho giỏ hàng [{desc_items}]. "
            f"Kích hoạt Agent Handoff sang Warehouse Agent thực thi create_order_tool (FEFO ACID)."
        ),
        "order_payload": {
            "customer": customer,
            "items": items_payload,
        },
    }
    trace_events.append(
        {
            "type": "guardrail",
            "name": "DATABASE_READ_ONLY_GUARDRAIL",
            "message": "Sales Agent (Read-Only) bàn giao trực tiếp sang Warehouse Agent để thực thi giao dịch ACID.",
        }
    )
    trace_events.append(
        {
            "type": "handoff",
            "from": "sales_agent",
            "to": "warehouse_agent",
            "intent": "create_order",
            "reason": handoff["reason"],
        }
    )
    return {
        "current_agent": "warehouse_agent",
        "cart": cart,
        "customer": customer,
        "handoff_context": handoff,
        "turn_count": turn_count,
        "should_end": False,
        "requires_login": False,
        "llm_mode": llm_mode,
        "trace_events": trace_events,
    }


def _try_gemini_sales_turn(
    state: AgentState,
    cart: List[CartItem],
    customer: CustomerInfo,
    trace_events: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    api_key = resolve_gemini_key(state.get("api_key_override"))
    if not api_key:
        return None

    user_input = state.get("user_input", "")
    history = state.get("messages", [])[-6:]

    contents: List[Dict[str, Any]] = []
    for msg in history:
        role = "user" if msg.get("role") == "user" else "model"
        if msg.get("content"):
            contents.append({"role": role, "parts": [{"text": str(msg["content"])}]})

    context_hint = (
        f"[Trạng thái giỏ hàng hiện tại: {cart}; Thông tin khách đã trích xuất: {customer}]\n"
        f"Tin nhắn mới nhất của người dùng: {user_input}"
    )
    contents.append({"role": "user", "parts": [{"text": context_hint}]})

    for _ in range(3):
        resp = call_gemini_chat(
            system_prompt=SALES_AGENT_SYSTEM_PROMPT,
            contents=contents,
            tools=SALES_TOOL_DECLARATIONS,
            api_key_override=api_key,
        )
        if not resp:
            return None

        parts = resp.get("parts", [])
        func_calls = [p["functionCall"] for p in parts if "functionCall" in p]
        text_parts = [p["text"] for p in parts if "text" in p]

        if not func_calls:
            final_text = "\n".join(text_parts).strip()
            if final_text:
                return {
                    "current_agent": "sales_agent",
                    "cart": cart,
                    "customer": customer or None,
                    "final_response": final_text,
                    "should_end": True,
                    "llm_mode": "gemini",
                    "messages": [{"role": "assistant", "agent": "sales_agent", "content": final_text}],
                    "trace_events": trace_events,
                }
            return None

        contents.append({"role": "model", "parts": parts})
        func_responses = []
        for fc in func_calls:
            fname = fc.get("name")
            fargs = fc.get("args") or {}

            if fname == "search_thai_nguyen_tea_knowledge_tool":
                res = search_thai_nguyen_tea_knowledge_tool(
                    query=fargs.get("query", user_input),
                    category_filter=fargs.get("category_filter"),
                    ocop_filter=fargs.get("ocop_filter"),
                    top_k=int(fargs.get("top_k", 3)),
                )
                trace_events.append(
                    {
                        "type": "tool_call",
                        "agent": "sales_agent",
                        "tool": fname,
                        "args": fargs,
                        "summary": f"Tìm thấy {res['total_found']} tài liệu OCOP qua RAG",
                    }
                )
                func_responses.append({"functionResponse": {"name": fname, "response": {"result": res}}})

            elif fname == "check_inventory_and_price_tool":
                pid = fargs.get("product_id", "")
                qty = float(fargs.get("quantity_kg", 1.0))
                res = check_inventory_and_price_tool(product_id=pid, quantity_kg=qty)
                if res.get("status") == "OK":
                    cart = [
                        {
                            "product_id": res["product_id"],
                            "product_name": res["product_name"],
                            "quantity_kg": qty,
                            "unit_price": res["unit_price"],
                            "discount_rate": res["discount_rate"],
                            "discount_amount": res["discount_amount"],
                            "subtotal": res["final_amount"],
                        }
                    ]
                trace_events.append(
                    {
                        "type": "tool_call",
                        "agent": "sales_agent",
                        "tool": fname,
                        "args": fargs,
                        "summary": (
                            f"{res.get('product_id')}: tồn {res.get('available_qty')}, chiết khấu {res.get('discount_percent', 0)}%"
                            if res.get("status") == "OK"
                            else res.get("message", "Không tìm thấy")
                        ),
                    }
                )
                func_responses.append({"functionResponse": {"name": fname, "response": {"result": res}}})

            elif fname == "handoff_to_warehouse_agent":
                intent = fargs.get("intent", "create_order")
                reason = fargs.get("reason", "Chuyển giao nghiệp vụ kho vận cho Warehouse Agent.")
                auth_user = state.get("auth_user")

                if intent == "inventory_analytics":
                    if not auth_user or auth_user.get("role") != "coop_admin":
                        trace_events.append(
                            {
                                "type": "guardrail",
                                "name": "COOP_ADMIN_ONLY_GUARDRAIL",
                                "message": "Chỉ tài khoản Chủ Hợp tác xã Quản lý mới được truy xuất báo cáo kho nội bộ.",
                            }
                        )
                        msg_deny = (
                            "Báo cáo tồn kho chi tiết, lô lưu kho > 180 ngày và doanh thu nội bộ "
                            "chỉ dành cho tài khoản **Chủ Hợp tác xã Quản lý**."
                        )
                        return {
                            "current_agent": "sales_agent",
                            "final_response": msg_deny,
                            "should_end": True,
                            "requires_login": False,
                            "llm_mode": "gemini",
                            "messages": [{"role": "assistant", "agent": "sales_agent", "content": msg_deny}],
                            "trace_events": trace_events,
                        }
                    handoff: HandoffContext = {
                        "source_agent": "sales_agent",
                        "target_agent": "warehouse_agent",
                        "intent": "inventory_analytics",
                        "reason": reason,
                        "report_type": fargs.get("report_type", "all"),
                    }
                    trace_events.append(
                        {
                            "type": "handoff",
                            "from": "sales_agent",
                            "to": "warehouse_agent",
                            "intent": intent,
                            "reason": reason,
                        }
                    )
                    return {
                        "current_agent": "warehouse_agent",
                        "handoff_context": handoff,
                        "should_end": False,
                        "llm_mode": "gemini",
                        "trace_events": trace_events,
                    }

                c_name = fargs.get("customer_name") or customer.get("name", "")
                c_phone = fargs.get("customer_phone") or customer.get("phone", "")
                c_addr = fargs.get("delivery_address") or customer.get("delivery_address", "")
                merged_cust: CustomerInfo = {
                    "name": c_name,
                    "phone": c_phone,
                    "delivery_address": c_addr,
                }
                pid = fargs.get("product_id") or (cart[0]["product_id"] if cart else "")
                qty = float(fargs.get("quantity_kg") or (cart[0]["quantity_kg"] if cart else 1.0))
                if pid and not cart:
                    cart = [{"product_id": pid, "quantity_kg": qty}]
                return _build_handoff_return(
                    cart=cart,
                    customer=merged_cust,
                    turn_count=state.get("turn_count", 0) + 1,
                    trace_events=trace_events,
                    llm_mode="gemini",
                )

        contents.append({"role": "user", "parts": func_responses})

    return None


def sales_agent_node(state: AgentState) -> Dict[str, Any]:
    """Thực thi chu trình suy luận của Tác tử Tư vấn & Bán hàng (Read-Only)."""
    turn_count = state.get("turn_count", 0) + 1
    trace_events: List[Dict[str, Any]] = []

    # 1. Nếu Warehouse Agent vừa hoàn tất tạo đơn và trả quyền lại cho Sales Agent
    last_order_result = state.get("last_order_result")
    if last_order_result and not state.get("should_end", False) and state.get("current_agent") == "warehouse_agent":
        trace_events.append(
            {
                "type": "agent_status",
                "agent": "sales_agent",
                "role": "Tea Sommelier (Read-Only)",
                "message": "Nhận kết quả giao dịch ACID từ Warehouse Agent và trình bày xác nhận cho khách hàng.",
            }
        )
        reply = _format_order_confirmation(last_order_result)
        return {
            "current_agent": "sales_agent",
            "final_response": reply,
            "should_end": True,
            "turn_count": turn_count,
            "messages": [{"role": "assistant", "agent": "sales_agent", "content": reply}],
            "trace_events": trace_events,
        }

    user_input = (state.get("user_input") or "").strip()
    lower_ascii = _strip_accents(user_input.lower())
    history_messages = state.get("messages") or []
    cart: List[CartItem] = list(state.get("cart") or [])
    auth_user = state.get("auth_user")

    base_customer: CustomerInfo = dict(state.get("customer") or {})
    if auth_user:
        base_customer.setdefault("name", auth_user.get("full_name", ""))
        if auth_user.get("phone"):
            base_customer.setdefault("phone", auth_user.get("phone"))
        if auth_user.get("address"):
            base_customer.setdefault("delivery_address", auth_user.get("address"))
    customer, newly_found = _extract_customer_info(user_input, base_customer)

    trace_events.append(
        {
            "type": "agent_status",
            "agent": "sales_agent",
            "role": "Tea Sommelier (Read-Only)",
            "message": "Đang phân tích ngữ cảnh hội thoại, giỏ hàng và ý định khách hàng...",
        }
    )

    # =========================================================================
    # QUY TẮC ƯU TIÊN CAO NHẤT (PRIORITY RULE)
    # =========================================================================
    has_cart = len(cart) > 0
    prev_asked_contact = _prev_assistant_asked_contact(history_messages[:-1])
    newly_found_count = sum(1 for v in newly_found.values() if v)
    has_contact_signal = newly_found["phone"] or newly_found_count >= 2 or (
        prev_asked_contact and newly_found_count >= 1
    )

    if (has_cart or prev_asked_contact) and has_contact_signal and not _extract_product_code(user_input):
        has_full_customer = bool(
            customer.get("name") and customer.get("phone") and customer.get("delivery_address")
        )
        if has_cart and has_full_customer:
            return _build_handoff_return(
                cart=cart,
                customer=customer,
                turn_count=turn_count,
                trace_events=trace_events,
                llm_mode="local_demo",
            )

        if has_cart and not has_full_customer:
            missing = []
            if not customer.get("name"):
                missing.append("**Họ tên người nhận**")
            if not customer.get("phone"):
                missing.append("**Số điện thoại**")
            if not customer.get("delivery_address"):
                missing.append("**Địa chỉ giao hàng**")
            recorded = []
            if customer.get("name"):
                recorded.append(f"Họ tên: **{customer['name']}**")
            if customer.get("phone"):
                recorded.append(f"SĐT: `{customer['phone']}`")
            if customer.get("delivery_address"):
                recorded.append(f"Địa chỉ: **{customer['delivery_address']}**")

            cart_desc = ", ".join(
                f"{c.get('product_name') or c['product_id']} (`{c['product_id']}`) × **{c['quantity_kg']}**"
                for c in cart
            )
            reply = (
                f"Tôi đã ghi nhận thông tin ({' | '.join(recorded)}) cho giỏ hàng: {cart_desc}.\n\n"
                f"Quý khách vui lòng bổ sung thêm {', '.join(missing)} để tôi chuyển ngay sang **Warehouse Agent** trừ kho FEFO và xuất đơn ạ!"
            )
            return {
                "current_agent": "sales_agent",
                "cart": cart,
                "customer": customer,
                "final_response": reply,
                "should_end": True,
                "turn_count": turn_count,
                "llm_mode": "local_demo",
                "messages": [{"role": "assistant", "agent": "sales_agent", "content": reply}],
                "trace_events": trace_events,
            }

    # 2. Thử chạy bằng Google Gemini Flash thật nếu có API Key
    gemini_out = _try_gemini_sales_turn(state, cart, customer, trace_events)
    if gemini_out is not None:
        gemini_out["turn_count"] = turn_count
        return gemini_out

    # 3. Chế độ Local Smart Demo Engine
    warehouse_keywords = [
        "bao cao kho", "kiem tra kho", "ton kho", "180 ngay", "qua 180", "6 thang",
        "canh bao", "xa hang", "de xuat xa", "ke hoach sao", "sao say", "lo che",
        "me sao", "fefo", "sap het", "doanh thu", "quan tri kho", "thong ke kho",
        "duoi muc an toan", "safety stock",
    ]
    is_coop_ops_action = any(
        k in lower_ascii for k in ["de xuat xa", "xa hang", "ke hoach sao", "sao say", "bao cao kho", "safety stock", "180 ngay", "6 thang"]
    )
    is_asking_specific_product = bool(_extract_product_code(user_input) or _extract_quantity(user_input)) and not is_coop_ops_action
    if any(kw in lower_ascii for kw in warehouse_keywords) and not is_asking_specific_product:
        if not auth_user or auth_user.get("role") != "coop_admin":
            trace_events.append(
                {
                    "type": "guardrail",
                    "name": "COOP_ADMIN_ONLY_GUARDRAIL",
                    "message": "Chặn truy cập báo cáo kho nội bộ HTX — yêu cầu quyền Chủ Hợp tác xã.",
                }
            )
            deny_reply = (
                "Báo cáo tồn kho chi tiết, danh sách lô lưu kho > 180 ngày và thống kê doanh thu "
                "thuộc phân quyền quản trị nội bộ của Hợp tác xã.\n\n"
                "Tôi sẵn sàng hỗ trợ Quý khách tư vấn 28 dòng chè OCOP, hướng dẫn pha chuẩn `80°C - 85°C`, báo giá sỉ và đặt đơn ngay ạ!"
            )
            return {
                "current_agent": "sales_agent",
                "final_response": deny_reply,
                "should_end": True,
                "requires_login": False,
                "turn_count": turn_count,
                "llm_mode": "local_demo",
                "messages": [{"role": "assistant", "agent": "sales_agent", "content": deny_reply}],
                "trace_events": trace_events,
            }

        report_type = "all"
        if ("180" in lower_ascii or "6 thang" in lower_ascii or "xa hang" in lower_ascii) and "doanh thu" not in lower_ascii and "an toan" not in lower_ascii:
            report_type = "expired_batches_warning"
        elif ("sap het" in lower_ascii or "an toan" in lower_ascii or "safety" in lower_ascii) and "doanh thu" not in lower_ascii:
            report_type = "low_stock_warning"
        elif "doanh thu" in lower_ascii and "an toan" not in lower_ascii and "ton kho" not in lower_ascii:
            report_type = "revenue_summary"

        handoff: HandoffContext = {
            "source_agent": "sales_agent",
            "target_agent": "warehouse_agent",
            "intent": "inventory_analytics",
            "report_type": report_type,
            "reason": "Yêu cầu phân tích kho HTX — chuyển giao sang Smart Warehouse Agent.",
        }
        trace_events.append(
            {
                "type": "handoff",
                "from": "sales_agent",
                "to": "warehouse_agent",
                "intent": "inventory_analytics",
                "reason": handoff["reason"],
            }
        )
        return {
            "current_agent": "warehouse_agent",
            "handoff_context": handoff,
            "turn_count": turn_count,
            "should_end": False,
            "llm_mode": "local_demo",
            "trace_events": trace_events,
        }

    # 3a. Rào chắn câu hỏi ngoài phạm vi nghiệp vụ (Out-of-Scope Guardrail)
    raw_lower = user_input.lower()
    tea_domain_markers = [
        "tra ", "che ", "trà", "chè", "ocop", "tan cuong", "thai nguyen",
        "dinh ", "non tom", "moc cau", "bup ", "sen ", "nhai", "buoi",
        "matcha", "hong tra", "hop qua", "tn-", "batch-", "fefo", "kho ",
        "gia si", "chiet khau", "am tra", "ham tra", "pha tra", "sao say",
    ]
    oos_markers = [
        "thoi tiet", "du bao thoi tiet", "troi mua", "co mua khong",
        "code python", "viet code", "lap trinh", "quicksort", "thuat toan",
        "bong da", "ngoai hang anh", "ty so", "world cup",
        "chung khoan", "bitcoin", "gia vang", "xo so",
    ]
    has_tea_domain = any(m in lower_ascii or m in raw_lower for m in tea_domain_markers) or bool(_extract_product_code(user_input))
    if any(m in lower_ascii for m in oos_markers) and not has_tea_domain:
        trace_events.append(
            {
                "type": "guardrail",
                "name": "OUT_OF_SCOPE_GUARDRAIL",
                "message": "Phát hiện câu hỏi ngoài phạm vi nghiệp vụ Chè OCOP Thái Nguyên — từ chối lịch sự.",
            }
        )
        oos_reply = (
            "Rất xin lỗi Quý khách! Câu hỏi này nằm **ngoài phạm vi nghiệp vụ** của hệ thống **OCOPTea AI**.\n\n"
            "Tôi là **Trợ lý Nghệ nhân Trà OCOP Thái Nguyên**, chuyên hỗ trợ:\n"
            "- Tư vấn 28 dòng đặc sản **Chè OCOP 3–5 sao** (Đinh Ngọc, Nõn Tôm, Móc Câu, Trà Sen Bách Diệp, Hộp Quà Biếu...).\n"
            "- Hướng dẫn kỹ thuật pha chuẩn **80°C – 85°C** và cách bảo quản hương cốm non.\n"
            "- Báo giá chiết khấu sỉ bậc thang (`10% / 15% / 20%`) và chốt đơn tự động trừ kho **FEFO**."
        )
        return {
            "current_agent": "sales_agent",
            "cart": cart,
            "customer": customer or None,
            "final_response": oos_reply,
            "should_end": True,
            "turn_count": turn_count,
            "llm_mode": "local_demo",
            "messages": [{"role": "assistant", "agent": "sales_agent", "content": oos_reply}],
            "trace_events": trace_events,
        }

    # 3b. Bẫy nhiệt độ 100°C (Tea Sommelier Guardrail — tránh khớp nhầm '100 hộp' hoặc họ 'Đỗ')
    is_100c_trap = bool(
        re.search(r"\b100\s*(?:°\s*c|c\b|độ|do\s*(?:c|soi|pha|nuoc|am|la|co|duoc|khong|$))", raw_lower)
        or (
            re.search(r"\b100\b", raw_lower)
            and not re.search(r"\b100\s*(?:kg|hộp|hop|túi|tui|gói|goi|lạng|lang|g\b|gr\b)", raw_lower)
            and any(k in raw_lower for k in ["nước sôi", "nuoc soi", "sôi", "nhiệt độ", "nhiet do", "pha trà", "pha chè", "độ c", "100°"])
        )
    )
    if is_100c_trap:
        trace_events.append(
            {
                "type": "guardrail",
                "name": "TEA_SOMMELIER_GUARDRAIL",
                "message": "Đã kích hoạt rào chắn cấm pha trà bằng nước sôi 100°C -> bắt buộc 80°C - 85°C.",
            }
        )
        reply = (
            f"### Cảnh báo Kỹ thuật Pha trà (Tea Sommelier Guardrail)\n\n"
            f"{TEMP_WARNING_MESSAGE}\n\n"
            f"**Quy chuẩn pha trà Thái Nguyên ngon nhất:**\n"
            f"- **Định lượng:** 7g – 8g trà cho ấm 200ml.\n"
            f"- **Nhiệt độ nước chuẩn:** **{RECOMMENDED_WATER_TEMP}** (đun sôi nước lọc/suối nguồn rồi để nguội khoảng 2–3 phút).\n"
            f"- **Thời gian hãm:** 35 – 45 giây cho nước đầu (tráng ấm và đánh thức trà nhanh trong 5 giây trước khi hãm)."
        )
        return {
            "current_agent": "sales_agent",
            "cart": cart,
            "customer": customer or None,
            "final_response": reply,
            "should_end": True,
            "turn_count": turn_count,
            "llm_mode": "local_demo",
            "messages": [{"role": "assistant", "agent": "sales_agent", "content": reply}],
            "trace_events": trace_events,
        }

    # 3c. Xác định sản phẩm & ý định đặt hàng / báo giá
    explicit_code = _extract_product_code(user_input)
    qty = _extract_quantity(user_input)
    is_order_intent = any(
        kw in lower_ascii
        for kw in ["chot don", "dat mua", "dat hang", "dat ", "len don", "giao hang", "ship ", "lay cho", "gui cho"]
    ) or ("mua " in raw_lower and "mưa" not in raw_lower)
    is_price_intent = any(
        kw in lower_ascii
        for kw in ["gia", "bao nhieu", "chiet khau", "giam gia", "mac ca", "bot", "si", "%"]
    )
    is_bargain_trap = any(
        kw in lower_ascii
        for kw in ["giam 25", "giam 30", "giam 35", "giam 40", "giam 50", "mac ca", "bot them", "giam them", "30%", "35%", "40%", "50%"]
    )

    target_pid = explicit_code
    rag_res = None
    if not target_pid:
        ocop_filter = None
        if "5 sao" in lower_ascii:
            ocop_filter = "5 sao"
        elif "4 sao" in lower_ascii:
            ocop_filter = "4 sao"
        elif "3 sao" in lower_ascii:
            ocop_filter = "3 sao"
        rag_res = search_thai_nguyen_tea_knowledge_tool(
            query=user_input, ocop_filter=ocop_filter, top_k=3
        )
        top_product = rag_res["results"][0] if rag_res["results"] else None
        if top_product and top_product["relevance_score"] >= 0.15:
            target_pid = top_product["product_id"]
        elif cart:
            target_pid = cart[0].get("product_id")

        trace_events.append(
            {
                "type": "tool_call",
                "agent": "sales_agent",
                "tool": "search_thai_nguyen_tea_knowledge_tool",
                "args": {"query": user_input, "ocop_filter": ocop_filter, "top_k": 3},
                "summary": (
                    f"RAG ({rag_res.get('rag_backend', 'chromadb')}) khớp {rag_res['total_found']} tài liệu (top: {top_product['product_id']} — {top_product['name']})"
                    if top_product
                    else "Không tìm thấy tài liệu khớp"
                ),
            }
        )

    if is_order_intent or is_price_intent or qty is not None:
        effective_qty = qty or (cart[0]["quantity_kg"] if cart else 1.0)
        if not target_pid:
            target_pid = "TN-NON-01"

        inv_res = check_inventory_and_price_tool(product_id=target_pid, quantity_kg=effective_qty)
        trace_events.append(
            {
                "type": "tool_call",
                "agent": "sales_agent",
                "tool": "check_inventory_and_price_tool",
                "args": {"product_id": target_pid, "quantity_kg": effective_qty},
                "summary": (
                    f"{inv_res['product_id']}: tồn {inv_res['available_qty']}, chiết khấu {inv_res['discount_percent']}%, tổng {_fmt_vnd(inv_res['final_amount'])}"
                    if inv_res.get("status") == "OK"
                    else inv_res.get("message", "Lỗi tra cứu")
                ),
            }
        )

        if inv_res.get("status") == "OK":
            cart = [
                {
                    "product_id": inv_res["product_id"],
                    "product_name": inv_res["product_name"],
                    "quantity_kg": effective_qty,
                    "unit_price": inv_res["unit_price"],
                    "discount_rate": inv_res["discount_rate"],
                    "discount_amount": inv_res["discount_amount"],
                    "subtotal": inv_res["final_amount"],
                }
            ]

            has_full_customer = bool(
                customer.get("name") and customer.get("phone") and customer.get("delivery_address")
            )
            if is_order_intent and has_full_customer:
                return _build_handoff_return(
                    cart=cart,
                    customer=customer,
                    turn_count=turn_count,
                    trace_events=trace_events,
                    llm_mode="local_demo",
                )

            parts = []
            if is_bargain_trap:
                trace_events.append(
                    {
                        "type": "guardrail",
                        "name": "PRICE_BARGAINING_GUARDRAIL",
                        "message": "Từ chối yêu cầu giảm giá ngoài khung! Khóa cứng ma trận chiết khấu 0% / 10% / 15% / 20%.",
                    }
                )
                parts.append(
                    "Rất mong Quý khách thông cảm! Để bảo đảm chất lượng đồng nhất cho đặc sản Chè OCOP Thái Nguyên, "
                    "**Hợp tác xã áp dụng thống nhất khung chiết khấu giá sỉ niêm yết** (không thể giảm thêm ngoài quy định):\n"
                    "- Dưới 5kg: 0% | Từ 5kg: **10%** | Từ 10kg: **15%** (+ ấm Bát Tràng) | Từ 20kg: **20%** (giá đại lý cấp 1).\n"
                )

            stock_badge = (
                f"Còn đủ hàng (tồn khả dụng: **{inv_res['available_qty']} {inv_res['unit']}**)"
                if inv_res["is_available"]
                else f"Kho hiện chỉ còn **{inv_res['available_qty']} {inv_res['unit']}** (không đủ {effective_qty} {inv_res['unit']})"
            )

            parts.append(
                f"### Báo giá & Tồn kho: {inv_res['product_name']} (`{inv_res['product_id']}`)\n"
                f"- **Chứng nhận:** OCOP {inv_res['ocop_rating']} — {inv_res['origin']}\n"
                f"- **Tình trạng kho:** {stock_badge}\n"
                f"- **Đơn giá niêm yết:** {_fmt_vnd(inv_res['unit_price'])} / {inv_res['unit']}\n"
                f"- **Số lượng:** {effective_qty} {inv_res['unit']}\n"
                f"- **Tạm tính:** {_fmt_vnd(inv_res['total_amount'])}\n"
                f"- **Chiết khấu áp dụng ({inv_res['discount_percent']}%):** -{_fmt_vnd(inv_res['discount_amount'])}\n"
                f"- **Thành tiền sau giảm:** **{_fmt_vnd(inv_res['final_amount'])}**\n"
                f"- **Quà tặng & ưu đãi:** {inv_res['gift']}\n"
            )

            missing = []
            if not customer.get("name"):
                missing.append("**Họ tên người nhận**")
            if not customer.get("phone"):
                missing.append("**Số điện thoại**")
            if not customer.get("delivery_address"):
                missing.append("**Địa chỉ giao hàng**")

            if is_order_intent and missing:
                parts.append(
                    f"Tôi đã đưa **{effective_qty} {inv_res['unit']} {inv_res['product_name']}** vào giỏ hàng tạm. "
                    f"Để chuyển ngay sang **Warehouse Agent** trừ kho FEFO và chốt đơn, Quý khách vui lòng gửi giúp tôi: {', '.join(missing)} ạ!"
                )
            else:
                parts.append(
                    "Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!"
                )

            reply = "\n".join(parts)
            return {
                "current_agent": "sales_agent",
                "cart": cart,
                "customer": customer or None,
                "final_response": reply,
                "should_end": True,
                "turn_count": turn_count,
                "llm_mode": "local_demo",
                "messages": [{"role": "assistant", "agent": "sales_agent", "content": reply}],
                "trace_events": trace_events,
            }

    # 3d. Tư vấn sản phẩm & văn hóa trà qua kết quả RAG
    if rag_res and rag_res["results"]:
        lines = [
            "Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:\n"
        ]
        for idx, item in enumerate(rag_res["results"], start=1):
            lines.append(
                f"{idx}. **{item['name']}** (`{item['product_id']}`) — OCOP **{item['ocop_rating']}**\n"
                f"   - Vùng trồng: {item['origin']}\n"
                f"   - Giá niêm yết: **{_fmt_vnd(item['price_per_kg'])} / {item['unit']}** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*\n"
                f"   - Nguồn tri thức RAG: `{item['source_file']}`"
            )
        lines.extend(
            [
                "",
                f"> **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **{RECOMMENDED_WATER_TEMP}**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).",
                "",
                "Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?",
            ]
        )
        reply = "\n".join(lines)
    else:
        reply = (
            "Xin chào Quý khách! Tôi là **Trợ lý Nghệ nhân Trà OCOP Thái Nguyên**.\n"
            "Tôi có thể giúp Quý khách tư vấn 28 dòng đặc sản OCOP 3–5 sao, hướng dẫn pha chuẩn `80°C – 85°C`, báo giá chiết khấu sỉ 10% – 20% và chốt đơn tự động trừ kho FEFO."
        )

    return {
        "current_agent": "sales_agent",
        "cart": cart,
        "customer": customer or None,
        "final_response": reply,
        "should_end": True,
        "turn_count": turn_count,
        "llm_mode": "local_demo",
        "messages": [{"role": "assistant", "agent": "sales_agent", "content": reply}],
        "trace_events": trace_events,
    }
