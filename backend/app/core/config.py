import os
from dotenv import load_dotenv

# Đường dẫn thư mục gốc và dữ liệu
CORE_DIR = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(CORE_DIR)
BACKEND_DIR = os.path.dirname(APP_DIR)
BASE_DIR = os.path.dirname(BACKEND_DIR)

# Nạp biến môi trường từ .env (nếu có)
load_dotenv(os.path.join(BASE_DIR, ".env"))

DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "tea_warehouse.db")
KNOWLEDGE_DIR = os.path.join(DATA_DIR, "knowledge_docs")
CHROMA_DB_DIR = os.path.join(DATA_DIR, "chroma_db")
CHROMA_COLLECTION_NAME = "ocop_thai_nguyen_tea_knowledge"
RAW_JSON_PATH = os.path.join(DATA_DIR, "04_Du_Lieu_Mau_San_Pham_Che_Thai_Nguyen.json")
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")

# Cấu hình LLM (Google Gemini Flash / Cloudflare AI Gateway)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
CLOUDFLARE_AI_GATEWAY_URL = os.getenv("CLOUDFLARE_AI_GATEWAY_URL", "").strip()

# Ngưỡng cảnh báo lưu kho FEFO (180 ngày = 6 tháng)
FEFO_WARNING_DAYS = 180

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
