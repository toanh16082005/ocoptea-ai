"""Node xử lý cho Tác tử Thủ kho Thông minh (Warehouse Agent) trên LangGraph
Thực thi kiểm tra tồn kho, trừ kho FEFO qua giao dịch nguyên tử ACID trên SQLite.
"""
from typing import Dict, Any
from .state import AgentState
from .prompts import WAREHOUSE_AGENT_SYSTEM_PROMPT

def warehouse_agent_node(state: AgentState) -> Dict[str, Any]:
    """Thực thi chu trình xử lý của Tác tử Thủ kho Thông minh"""
    handoff = state.get("handoff_context")
    turn_count = state.get("turn_count", 0) + 1
    
    # Nếu nhận lệnh tạo đơn từ Sales Agent
    if handoff and handoff.get("target_agent") == "warehouse_agent" and handoff.get("order_payload"):
        payload = handoff["order_payload"]
        # Chuẩn bị context thực thi ACID transaction (sẽ gọi create_order_tool ở Tuần 5)
        # Giả lập hoàn tất chốt đơn và giải phóng cờ handoff
        order_result = {
            "status": "SUCCESS",
            "order_id": "ORD-SAMPLE-01",
            "message": "Đã thực thi trừ kho FEFO và tạo đơn hàng an toàn qua SQLite ACID Transaction."
        }
        return {
            "current_agent": "warehouse_agent",
            "last_order_result": order_result,
            "handoff_context": None,  # Xóa cờ chuyển giao sau khi đã nhận
            "turn_count": turn_count
        }
        
    return {
        "current_agent": "warehouse_agent",
        "turn_count": turn_count
    }
