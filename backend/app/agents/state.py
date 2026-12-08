from typing import Annotated, List, Dict, Any, Optional
from typing_extensions import TypedDict
import operator

class CartItem(TypedDict, total=False):
    product_id: str
    product_name: str
    quantity_kg: float
    unit_price: int
    discount_rate: float
    discount_amount: int
    subtotal: int

class CustomerInfo(TypedDict, total=False):
    name: str
    phone: str
    delivery_address: str

class HandoffContext(TypedDict, total=False):
    source_agent: str
    target_agent: str
    reason: str
    order_payload: Optional[Dict[str, Any]]

class AgentState(TypedDict, total=False):
    """Bộ nhớ trạng thái dùng chung (Shared Agent State) cho hệ thống Đa tác tử LangGraph
    Lưu vết toàn bộ tiến trình tương tác, giỏ hàng, thông tin khách hàng và cờ chuyển giao.
    """
    # 1. Lịch sử chuỗi tin nhắn giữa người dùng và các tác tử
    messages: Annotated[list, operator.add]
    
    # 2. Định danh tác tử đang nắm quyền điều khiển hiện tại ("sales_agent" | "warehouse_agent")
    current_agent: str
    
    # 3. Giỏ hàng tạm thời đang tư vấn và đàm phán giá
    cart: List[CartItem]
    
    # 4. Thông tin định danh và giao vận của khách hàng
    customer: Optional[CustomerInfo]
    
    # 5. Ngữ cảnh chuyển giao tác tử (Handoff trigger & reason)
    handoff_context: Optional[HandoffContext]
    
    # 6. Kết quả xử lý đơn hàng gần nhất (chứa Order ID, trạng thái ACID)
    last_order_result: Optional[Dict[str, Any]]
    
    # 7. Số lượt lặp (Turn counter) phòng chống đệ quy vô hạn
    turn_count: int
