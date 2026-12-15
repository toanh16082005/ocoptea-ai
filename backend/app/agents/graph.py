"""Đồ thị Điều phối Đa tác tử LangGraph (StateGraph) cho OCOPTea AI.
Kết nối sales_agent (Read-Only) <-> router_condition <-> warehouse_agent (ACID R/W)
kèm bộ nhớ phiên làm việc theo thread_id.
"""
from typing import Any, Dict, Optional
from langgraph.graph import END, StateGraph

from .router import router_condition
from .sales_agent import sales_agent_node
from .state import AgentState
from .warehouse_agent import warehouse_agent_node


def build_ocoptea_graph():
    """Khởi tạo và biên dịch đồ thị đa tác tử LangGraph StateGraph."""
    workflow = StateGraph(AgentState)

    workflow.add_node("sales_agent", sales_agent_node)
    workflow.add_node("warehouse_agent", warehouse_agent_node)

    workflow.set_entry_point("sales_agent")

    workflow.add_conditional_edges(
        "sales_agent",
        router_condition,
        {
            "warehouse_agent": "warehouse_agent",
            "sales_agent": "sales_agent",
            "__end__": END,
        },
    )
    workflow.add_conditional_edges(
        "warehouse_agent",
        router_condition,
        {
            "sales_agent": "sales_agent",
            "warehouse_agent": "warehouse_agent",
            "__end__": END,
        },
    )
    return workflow.compile()


# Singleton compiled LangGraph app
ocoptea_graph = build_ocoptea_graph()

# Bộ nhớ phiên hội thoại in-memory theo thread_id (cho Demo Local)
_SESSION_STORE: Dict[str, Dict[str, Any]] = {}


def get_session(thread_id: str) -> Dict[str, Any]:
    if thread_id not in _SESSION_STORE:
        _SESSION_STORE[thread_id] = {
            "messages": [],
            "current_agent": "sales_agent",
            "cart": [],
            "customer": None,
            "last_order_result": None,
        }
    return _SESSION_STORE[thread_id]


def reset_session(thread_id: str) -> None:
    _SESSION_STORE.pop(thread_id, None)


def run_agent_turn(
    thread_id: str,
    user_message: str,
    api_key_override: Optional[str] = None,
    auth_user: Optional[Dict[str, Any]] = None,
    cart_items: Optional[list] = None,
) -> Dict[str, Any]:
    """Thực thi 1 lượt tương tác trọn vẹn qua LangGraph StateGraph và lưu lại state phiên.
    Đồng bộ giỏ hàng từ Frontend (cart_items) để không bao giờ mất ngữ cảnh đơn hàng.
    """
    session = get_session(thread_id)
    effective_cart = list(session.get("cart") or [])
    if cart_items and not effective_cart:
        effective_cart = list(cart_items)

    initial_state: AgentState = {
        "messages": list(session["messages"]) + [{"role": "user", "content": user_message}],
        "user_input": user_message,
        "current_agent": "sales_agent",
        "cart": effective_cart,
        "customer": session.get("customer"),
        "handoff_context": None,
        "last_order_result": None,
        "turn_count": 0,
        "trace_events": [],
        "final_response": "",
        "should_end": False,
        "llm_mode": "local_demo",
        "api_key_override": api_key_override,
        "auth_user": auth_user,
        "requires_login": False,
    }

    result = ocoptea_graph.invoke(initial_state)

    # Cập nhật trạng thái bền vững cho phiên
    session["messages"] = result.get("messages", [])[-20:]
    session["current_agent"] = result.get("current_agent", "sales_agent")
    session["cart"] = result.get("cart", [])
    session["customer"] = result.get("customer")
    session["last_order_result"] = result.get("last_order_result")

    return {
        "thread_id": thread_id,
        "final_response": result.get("final_response", ""),
        "current_agent": session["current_agent"],
        "cart": session["cart"],
        "customer": session["customer"],
        "last_order_result": session["last_order_result"],
        "trace_events": result.get("trace_events", []),
        "llm_mode": result.get("llm_mode", "local_demo"),
        "turn_count": result.get("turn_count", 1),
        "requires_login": bool(result.get("requires_login", False)),
    }
