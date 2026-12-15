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
    intent: str  # "create_order" | "inventory_analytics"
    reason: str
    order_payload: Optional[Dict[str, Any]]
    report_type: Optional[str]


class AgentState(TypedDict, total=False):
    """Bộ nhớ trạng thái dùng chung (Shared Agent State) cho hệ thống Đa tác tử LangGraph.
    Lưu vết toàn bộ tiến trình tương tác, giỏ hàng, thông tin khách hàng,
    cờ chuyển giao và danh sách sự kiện trace cho SSE Streaming.
    """
    # 1. Lịch sử chuỗi tin nhắn giữa người dùng và các tác tử
    messages: Annotated[list, operator.add]

    # 2. Câu hỏi hiện tại trong lượt gọi
    user_input: str

    # 3. Định danh tác tử đang nắm quyền điều khiển hiện tại ("sales_agent" | "warehouse_agent")
    current_agent: str

    # 4. Giỏ hàng tạm thời đang tư vấn và đàm phán giá
    cart: List[CartItem]

    # 5. Thông tin định danh và giao vận của khách hàng
    customer: Optional[CustomerInfo]

    # 6. Ngữ cảnh chuyển giao tác tử (Handoff trigger & reason)
    handoff_context: Optional[HandoffContext]

    # 7. Kết quả xử lý đơn hàng gần nhất (chứa Order ID, trạng thái ACID)
    last_order_result: Optional[Dict[str, Any]]

    # 8. Số lượt lặp (Turn counter) phòng chống đệ quy vô hạn
    turn_count: int

    # 9. Các trường phục vụ điều khiển vòng chạy, phân quyền & streaming SSE
    trace_events: Annotated[list, operator.add]
    final_response: str
    should_end: bool
    llm_mode: str  # "gemini" | "local_demo"
    api_key_override: Optional[str]
    auth_user: Optional[Dict[str, Any]]  # None = khách vãng lai; {"id", "role", "full_name", ...}
    requires_login: bool
