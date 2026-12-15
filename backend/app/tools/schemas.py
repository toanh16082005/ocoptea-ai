"""Đặc tả Pydantic BaseModel JSON Schema cho Bộ 04 Công cụ Cốt lõi (PI 2.2)."""
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class SearchTeaKnowledgeInput(BaseModel):
    query: str = Field(
        ...,
        description="Câu truy vấn tìm kiếm về giống chè, hương vị, vùng trồng, quà biếu hoặc cách pha trà Thái Nguyên.",
    )
    category_filter: Optional[str] = Field(
        default=None,
        description="Lọc theo nhóm sản phẩm (ví dụ: 'Chè Thượng Hạng', 'Bộ Hộp Quà Biếu', 'Trà Ướp Hoa').",
    )
    ocop_filter: Optional[str] = Field(
        default=None,
        description="Lọc theo hạng sao OCOP (ví dụ: '5 sao', '4 sao', '3 sao').",
    )
    top_k: int = Field(default=3, ge=1, le=10, description="Số tài liệu tối đa trả về.")


class CheckInventoryAndPriceInput(BaseModel):
    product_id: str = Field(
        ...,
        description="Mã sản phẩm (ví dụ: 'TN-NON-01', 'TN-DINH-01') hoặc tên sản phẩm cần tra cứu tồn kho & giá.",
    )
    quantity_kg: float = Field(
        default=1.0,
        gt=0,
        description="Số lượng muốn mua (tính theo kg hoặc hộp đối với hộp quà).",
    )


class OrderItemInput(BaseModel):
    product_id: str = Field(..., description="Mã sản phẩm cần đặt (ví dụ: 'TN-NON-01').")
    quantity: float = Field(..., gt=0, description="Số lượng đặt mua (> 0).")


class CreateOrderInput(BaseModel):
    customer_name: str = Field(..., min_length=2, description="Họ tên đầy đủ của người nhận hàng.")
    customer_phone: str = Field(..., min_length=8, description="Số điện thoại liên hệ giao hàng.")
    delivery_address: str = Field(..., min_length=5, description="Địa chỉ giao hàng chi tiết.")
    items: List[OrderItemInput] = Field(..., min_length=1, description="Danh sách các sản phẩm đặt mua.")


class InventoryAnalyticsInput(BaseModel):
    report_type: Literal[
        "all", "expired_batches_warning", "low_stock_warning", "revenue_summary"
    ] = Field(
        default="all",
        description="Loại báo cáo kho vận cần truy xuất.",
    )
