"""Node xử lý cho Tác tử Thủ kho Thông minh (Smart Warehouse Agent — Quyền ACID READ/WRITE).
Thực thi:
- Tool 3: create_order_tool (Trừ kho FEFO + Giao dịch nguyên tử SQLite ACID + Chống bán âm kho)
- Tool 4: inventory_analytics_tool (Cảnh báo lô lưu kho > 180 ngày, tồn an toàn, doanh thu HTX)
"""
from typing import Any, Dict, List

from ..tools.warehouse_tools import create_order_tool, inventory_analytics_tool
from .state import AgentState


def _fmt_vnd(amount: Any) -> str:
    return f"{int(round(float(amount))):,}đ".replace(",", ".")


def _format_analytics_report(data: Dict[str, Any]) -> str:
    summary = data.get("summary", {})
    lines = [
        "### Báo cáo Quản trị Kho vận & Cảnh báo FEFO — HTX Chè Thái Nguyên",
        f"*Thời điểm trích xuất: `{data.get('generated_at')}` | Ngưỡng cảnh báo hương cốm: `> {data.get('fefo_threshold_days', 180)} ngày`*",
        "",
        "**1. Tổng quan Kho hàng Thời gian thực:**",
        f"- Tổng danh mục sản phẩm OCOP: **{summary.get('total_products', 0)}** dòng trà",
        f"- Tổng lượng tồn khả dụng: **{summary.get('total_remaining_qty', 0)}** kg/hộp (Giá trị ước tính: **{_fmt_vnd(summary.get('total_inventory_value', 0))}**)",
        f"- Số lô lưu kho vượt quá 180 ngày cần xả FEFO: **{summary.get('aging_batches_count', 0)}** lô",
        f"- Số sản phẩm dưới ngưỡng tồn an toàn: **{summary.get('low_stock_count', 0)}** sản phẩm",
        f"- Tổng đơn hàng đã chốt ACID: **{summary.get('total_orders', 0)}** đơn | Doanh thu: **{_fmt_vnd(summary.get('total_revenue', 0))}**",
    ]

    aging = data.get("aging_batches_over_180_days")
    if aging is not None:
        lines.append("")
        lines.append("**2. Cảnh báo Lô sao sấy lưu kho > 180 ngày (Nguy cơ giảm hương cốm non):**")
        if not aging:
            lines.append("- Hiện không có lô nào vượt quá 180 ngày lưu kho.")
        else:
            for b in aging[:10]:
                lines.append(
                    f"- `{b['batch_id']}` — **{b['product_name']}** (`{b['product_id']}`): "
                    f"sao ngày `{b['roast_date']}` (**{b['days_in_stock']} ngày**), tồn **{b['remaining_qty']} {b['unit']}**, HSD `{b['expiry_date']}`."
                )
            if len(aging) > 10:
                lines.append(f"- *...và {len(aging) - 10} lô khác (xem đầy đủ ở tab Dashboard Quản trị Kho).*")
            lines.append("> **Đề xuất Thủ kho:** Ưu tiên xuất trước các lô Vụ Xuân 2026 theo nguyên tắc FEFO và chạy chương trình ưu đãi xả hàng 10–15%.")

    low_stock = data.get("low_stock_warnings")
    if low_stock is not None:
        lines.append("")
        lines.append("**3. Cảnh báo Sản phẩm dưới ngưỡng tồn an toàn:**")
        if not low_stock:
            lines.append("- Tất cả sản phẩm đều đang trên ngưỡng tồn kho an toàn (`safety_stock_kg`).")
        else:
            for item in low_stock:
                lines.append(
                    f"- `{item['product_id']}` — **{item['product_name']}**: còn **{item['remaining_qty']} {item['unit']}** (ngưỡng an toàn: {item['safety_stock']})."
                )

    return "\n".join(lines)


def warehouse_agent_node(state: AgentState) -> Dict[str, Any]:
    """Thực thi chu trình xử lý của Tác tử Thủ kho Thông minh (ACID Read/Write)."""
    handoff = state.get("handoff_context")
    turn_count = state.get("turn_count", 0) + 1
    trace_events: List[Dict[str, Any]] = [
        {
            "type": "agent_status",
            "agent": "warehouse_agent",
            "role": "Virtual Warehouse Manager (ACID R/W)",
            "message": "Tiếp nhận bàn giao từ Sales Agent — đang thực thi tác vụ kho vận trên SQLite...",
        }
    ]

    # Luồng 1: Tạo đơn hàng & trừ kho FEFO trong giao dịch ACID
    if handoff and handoff.get("intent") == "create_order" and handoff.get("order_payload"):
        payload = handoff["order_payload"]
        customer = payload.get("customer") or {}
        items = payload.get("items") or []

        order_result = create_order_tool(
            customer_name=customer.get("name", "Khách hàng"),
            customer_phone=customer.get("phone", ""),
            delivery_address=customer.get("delivery_address", ""),
            items=items,
            user_id=(state.get("auth_user") or {}).get("id"),
        )

        trace_events.append(
            {
                "type": "tool_call",
                "agent": "warehouse_agent",
                "tool": "create_order_tool",
                "args": {"customer": customer.get("name"), "items": items},
                "summary": (
                    f"ACID COMMIT thành công — Mã đơn {order_result['order_id']}, trừ {len(order_result.get('deducted_batches', []))} lô FEFO"
                    if order_result.get("status") == "SUCCESS"
                    else f"ACID ROLLBACK — {order_result.get('error_code')}"
                ),
            }
        )

        if order_result.get("status") == "SUCCESS":
            trace_events.append(
                {
                    "type": "guardrail",
                    "name": "FEFO_ACID_TRANSACTION",
                    "message": f"Đã trừ kho theo thứ tự HSD tăng dần (FEFO) và COMMIT an toàn đơn {order_result['order_id']}.",
                }
            )
        else:
            trace_events.append(
                {
                    "type": "guardrail",
                    "name": "ANTI_OVERSELLING_GUARDRAIL",
                    "message": order_result.get("message", "Đã ROLLBACK giao dịch chống bán âm kho."),
                }
            )

        trace_events.append(
            {
                "type": "handoff",
                "from": "warehouse_agent",
                "to": "sales_agent",
                "intent": "order_result_callback",
                "reason": "Trả kết quả giao dịch ACID về Sales Agent để xác nhận trang trọng cho khách hàng.",
            }
        )

        return {
            "current_agent": "warehouse_agent",
            "last_order_result": order_result,
            "handoff_context": None,  # Xóa cờ Handoff ngay để chống lặp giao dịch
            "cart": [] if order_result.get("status") == "SUCCESS" else state.get("cart", []),
            "should_end": False,
            "turn_count": turn_count,
            "trace_events": trace_events,
        }

    # Luồng 2: Báo cáo phân tích tồn kho & cảnh báo lô lưu kho > 180 ngày / đề xuất xả hàng / kế hoạch sao sấy
    report_type = (handoff or {}).get("report_type") or "all"
    user_input = (state.get("user_input") or "").strip()
    lower_in = user_input.lower()
    analytics = inventory_analytics_tool(report_type=report_type)
    trace_events.append(
        {
            "type": "tool_call",
            "agent": "warehouse_agent",
            "tool": "inventory_analytics_tool",
            "args": {"report_type": report_type},
            "summary": (
                f"Phát hiện {analytics['summary']['aging_batches_count']} lô > 180 ngày, "
                f"{analytics['summary']['low_stock_count']} SP dưới tồn an toàn"
            ),
        }
    )

    if "xả hàng" in lower_in and "batch-" in lower_in:
        import re
        bm = re.search(r"(BATCH-[A-Z0-9-]+)", user_input, re.IGNORECASE)
        bid = bm.group(1).upper() if bm else ""
        aging_list = analytics.get("aging_batches_over_180_days") or []
        target = next((b for b in aging_list if b["batch_id"].upper() == bid), None)
        if target:
            reply = (
                f"### Đề xuất Xả hàng Ưu đãi FEFO — Lô `{target['batch_id']}`\n"
                f"- **Sản phẩm:** **{target['product_name']}** (`{target['product_id']}`)\n"
                f"- **Vụ thu hoạch:** {target['harvest_season']} | Ngày sao: `{target['roast_date']}`\n"
                f"- **Thời gian lưu kho:** **{target['days_in_stock']} ngày** *(vượt ngưỡng 180 ngày — nguy cơ suy giảm hương cốm non)*\n"
                f"- **Tồn khả dụng cần xả:** **{target['remaining_qty']} {target['unit']}** (HSD: `{target['expiry_date']}`)\n\n"
                f"**Phương án khuyến nghị từ Smart Warehouse Agent:**\n"
                f"- **Chiến dịch Flash-Sale HTX:** Áp dụng gói ưu đãi **giảm 12% – 15%** cho đơn từ 3kg trở lên hoặc combo quà biếu doanh nghiệp.\n"
                f"- **Ưu tiên FEFO tự động:** Hệ thống đã khóa cờ xuất trước cho `{target['batch_id']}` trên `create_order_tool`.\n"
                f"- **Mục tiêu giải phóng tồn:** Giải phóng toàn bộ **{target['remaining_qty']} {target['unit']}** trong vòng **14 ngày** để bảo toàn uy tín hương vị OCOP Thái Nguyên."
            )
        else:
            reply = _format_analytics_report(analytics)
    elif "kế hoạch sao" in lower_in or "sao sấy" in lower_in:
        low_list = analytics.get("low_stock_warnings") or []
        reply = (
            "### Kế hoạch Sao sấy Bổ sung — Đảm bảo Ngưỡng Tồn An toàn (Safety Stock)\n"
            f"- **Số sản phẩm hiện dưới mức an toàn:** **{len(low_list)}** sản phẩm\n"
            + (
                "\n".join(
                    f"- `{it['product_id']}` — **{it['product_name']}**: tồn **{it['remaining_qty']}** / an toàn **{it['safety_stock']} {it['unit']}** → Đề xuất sao bổ sung **+{round(max(it['safety_stock'] * 2 - it['remaining_qty'], 10), 1)} {it['unit']}**."
                    for it in low_list
                )
                if low_list
                else "- Hiện tại các dòng trà đang trên mức an toàn; đề xuất chuẩn bị nguyên liệu búp non vụ kế tiếp cho các sản phẩm bán chạy nhất."
            )
            + "\n\n> **Lưu ý FEFO:** Mẻ sao mới cần dán mã `BATCH-2026-...` và chỉ xuất kho sau khi đã tiêu thụ hết lô cũ còn hạn."
        )
    else:
        reply = _format_analytics_report(analytics)

    return {
        "current_agent": "warehouse_agent",
        "handoff_context": None,
        "final_response": reply,
        "should_end": True,
        "turn_count": turn_count,
        "messages": [{"role": "assistant", "agent": "warehouse_agent", "content": reply}],
        "trace_events": trace_events,
    }
