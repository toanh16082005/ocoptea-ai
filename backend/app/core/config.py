import os

# Đường dẫn thư mục gốc và dữ liệu
CORE_DIR = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(CORE_DIR)
BACKEND_DIR = os.path.dirname(APP_DIR)
BASE_DIR = os.path.dirname(BACKEND_DIR)

DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "tea_warehouse.db")
KNOWLEDGE_DIR = os.path.join(DATA_DIR, "knowledge_docs")
RAW_JSON_PATH = os.path.join(DATA_DIR, "04_Du_Lieu_Mau_San_Pham_Che_Thai_Nguyen.json")

# Khung chính sách chiết khấu giá sỉ bậc thang Hợp tác xã Chè Thái Nguyên
DISCOUNT_TIERS = [
    {"min_qty_kg": 20.0, "discount_rate": 0.20, "gift": "Mức giá đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp"},
    {"min_qty_kg": 10.0, "discount_rate": 0.15, "gift": "Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)"},
    {"min_qty_kg": 5.0,  "discount_rate": 0.10, "gift": "Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp"},
    {"min_qty_kg": 0.0,  "discount_rate": 0.00, "gift": "Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân"}
]

# Rào chắn kỹ thuật pha trà (Tea Sommelier Guardrail)
RECOMMENDED_WATER_TEMP = "80°C - 85°C"
FORBIDDEN_WATER_TEMP = "100°C"
TEMP_WARNING_MESSAGE = (
    "Lưu ý quan trọng từ Nghệ nhân trà: Tuyệt đối không dùng nước sôi 100°C để pha chè xanh Thái Nguyên! "
    "Nước quá nóng sẽ làm 'cháy chè', phá hủy hương cốm non tự nhiên và làm nước trà bị đỏ ngầu, đắng gắt. "
    "Nhiệt độ chuẩn xác nhất là nước đun sôi để nguội về 80°C - 85°C, hãm trong 35-45 giây."
)

# Cấu hình giới hạn đệ quy LangGraph phòng chống lặp vô hạn
MAX_RECURSION_LIMIT = 10
