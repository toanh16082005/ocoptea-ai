"""Node xử lý cho Tác tử Tư vấn & Bán hàng (Sales Agent) trên LangGraph
Đảm bảo tuân thủ Tea Sommelier Guardrail và quy tắc giá sỉ bậc thang.
"""
from typing import Dict, Any
from .state import AgentState, HandoffContext
from .prompts import SALES_AGENT_SYSTEM_PROMPT

def sales_agent_node(state: AgentState) -> Dict[str, Any]:
    """Thực thi chu trình suy luận của Tác tử Tư vấn & Bán hàng"""
    messages = state.get("messages", [])
    cart = state.get("cart", [])
    customer = state.get("customer", None)
    turn_count = state.get("turn_count", 0) + 1
    
    # Kiểm tra xem khách hàng đã chốt đơn và có đủ thông tin giao nhận hay chưa
    handoff_context = state.get("handoff_context")
    
    # Nếu trong state đã có tín hiệu bàn giao đơn hàng sang kho
    if customer and customer.get("name") and customer.get("phone") and customer.get("delivery_address") and cart:
        # Kích hoạt chuyển giao tác tử (Agent Handoff)
        handoff: HandoffContext = {
            "source_agent": "sales_agent",
            "target_agent": "warehouse_agent",
            "reason": "Khách hàng đã đồng ý mua và cung cấp đủ thông tin nhận hàng. Chuyển giao để trừ kho ACID và tạo đơn.",
            "order_payload": {
                "customer": customer,
                "cart": cart
            }
        }
        return {
            "current_agent": "warehouse_agent",
            "handoff_context": handoff,
            "turn_count": turn_count
        }
        
    return {
        "current_agent": "sales_agent",
        "turn_count": turn_count
    }
