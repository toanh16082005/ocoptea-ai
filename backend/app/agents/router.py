"""Hàm điều hướng có điều kiện (Conditional Router) giữa các Agent trong StateGraph.
Kèm Recursion Guard (turn_count >= MAX_RECURSION_LIMIT) chống lặp vô hạn.
"""
from ..core.config import MAX_RECURSION_LIMIT
from .state import AgentState


def router_condition(state: AgentState) -> str:
    """Xác định Node tiếp theo cần thực thi:
    - Nếu đã đánh dấu kết thúc lượt (should_end) hoặc đạt giới hạn đệ quy -> __end__
    - Nếu có handoff_context chuyển sang warehouse_agent -> warehouse_agent
    - Nếu warehouse_agent vừa xử lý xong đơn hàng (last_order_result) -> sales_agent
    - Mặc định kết thúc lượt để trả phản hồi về cho người dùng
    """
    turn_count = state.get("turn_count", 0)
    if turn_count >= MAX_RECURSION_LIMIT:
        return "__end__"

    if state.get("should_end", False):
        return "__end__"

    handoff = state.get("handoff_context")
    if handoff and handoff.get("target_agent") == "warehouse_agent":
        return "warehouse_agent"

    current_agent = state.get("current_agent", "sales_agent")
    if current_agent == "warehouse_agent" and state.get("last_order_result"):
        return "sales_agent"

    return "__end__"
