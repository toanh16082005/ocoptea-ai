"""Hàm điều hướng có điều kiện (Conditional Router) giữa các Agent trong StateGraph
"""
from .state import AgentState

def router_condition(state: AgentState) -> str:
    """Xác định Node tiếp theo cần thực thi:
    - Nếu có handoff_context chuyển sang warehouse_agent -> gọi warehouse_agent_node
    - Nếu đã xử lý xong đơn hàng và cần báo lại cho khách -> gọi sales_agent_node
    - Nếu đạt giới hạn đệ quy -> kết thúc (END)
    - Mặc định giữ nguyên tác tử hiện tại
    """
    turn_count = state.get("turn_count", 0)
    if turn_count >= 10:
        return "__end__"
        
    handoff = state.get("handoff_context")
    if handoff and handoff.get("target_agent") == "warehouse_agent":
        return "warehouse_agent"
        
    current_agent = state.get("current_agent", "sales_agent")
    if current_agent == "warehouse_agent" and state.get("last_order_result"):
        return "sales_agent"
        
    return current_agent
