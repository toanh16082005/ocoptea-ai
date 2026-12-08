import json
import sqlite3
import os

# Cấu hình đường dẫn linh hoạt (hỗ trợ cả chạy từ root hoặc từ thư mục backend)
BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATA_DIR = os.path.join(BASE_DIR, "data")

JSON_PATH = os.path.join(DATA_DIR, "04_Du_Lieu_Mau_San_Pham_Che_Thai_Nguyen.json")
DB_PATH = os.path.join(DATA_DIR, "tea_warehouse.db")
KNOWLEDGE_DIR = os.path.join(DATA_DIR, "knowledge_docs")

def init_sqlite_db(products_data):
    """Khởi tạo CSDL SQLite tea_warehouse.db với cấu trúc 4 bảng chuẩn hóa 3NF"""
    print(f"[*] Bắt đầu khởi tạo CSDL SQLite tại: {DB_PATH}")
    
    # Kết nối SQLite
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Bật ràng buộc khóa ngoại (Foreign Keys)
    cursor.execute("PRAGMA foreign_keys = ON;")
    
    # 1. Bảng products (Danh mục 28 sản phẩm Chè Thái Nguyên)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        ocop_rating TEXT NOT NULL,
        origin TEXT NOT NULL,
        picking_standard TEXT NOT NULL,
        price_per_kg INTEGER NOT NULL,
        unit TEXT NOT NULL,
        packaging TEXT NOT NULL
    );
    """)
    
    # 2. Bảng batches (Quản lý các mẻ sao sấy theo hạn dùng FEFO)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS batches (
        batch_id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        harvest_season TEXT NOT NULL,
        roast_date TEXT NOT NULL,
        expiry_date TEXT NOT NULL,
        initial_qty_kg REAL NOT NULL,
        remaining_qty_kg REAL NOT NULL,
        safety_stock_kg REAL NOT NULL,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );
    """)
    
    # 3. Bảng orders (Quản lý đơn đặt hàng)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS orders (
        order_id TEXT PRIMARY KEY,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        delivery_address TEXT NOT NULL,
        total_amount REAL NOT NULL,
        discount_rate REAL NOT NULL,
        discount_amount REAL NOT NULL,
        final_amount REAL NOT NULL,
        order_status TEXT DEFAULT 'COMPLETED',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)
    
    # 4. Bảng order_items (Chi tiết từng món trong đơn, liên kết theo lô batch để trừ kho)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS order_items (
        item_id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        batch_id TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_price REAL NOT NULL,
        subtotal REAL NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id),
        FOREIGN KEY (batch_id) REFERENCES batches(batch_id)
    );
    """)
    
    # Xóa dữ liệu cũ nếu có trước khi nạp mới
    cursor.execute("DELETE FROM order_items;")
    cursor.execute("DELETE FROM orders;")
    cursor.execute("DELETE FROM batches;")
    cursor.execute("DELETE FROM products;")
    
    # Nạp 28 sản phẩm và các lô hàng mẫu
    prod_count = 0
    batch_count = 0
    for p in products_data:
        cursor.execute("""
        INSERT INTO products (id, name, category, ocop_rating, origin, picking_standard, price_per_kg, unit, packaging)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            p["id"],
            p["name"],
            p["category"],
            p["ocop_rating"],
            p["origin"],
            p["picking_standard"],
            p["price_per_kg"],
            p["unit"],
            json.dumps(p["packaging"], ensure_ascii=False)
        ))
        prod_count += 1
        
        # Nạp mẻ sao sấy (batch)
        b = p["batch_info"]
        cursor.execute("""
        INSERT INTO batches (batch_id, product_id, harvest_season, roast_date, expiry_date, initial_qty_kg, remaining_qty_kg, safety_stock_kg)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            b["batch_id"],
            p["id"],
            b["harvest_season"],
            b["roast_date"],
            b["expiry_date"],
            b["initial_qty_kg"],
            b["remaining_qty_kg"],
            b["safety_stock_kg"]
        ))
        batch_count += 1
        
    conn.commit()
    conn.close()
    print(f"[✓] Đã tạo thành công {prod_count} sản phẩm và {batch_count} lô hàng trong CSDL SQLite: {DB_PATH}")

def init_rag_knowledge_docs(products_data):
    """Sinh 28 file Markdown tài liệu tri thức RAG cho ChromaDB"""
    print(f"[*] Bắt đầu sinh tài liệu tri thức RAG tại thư mục: {KNOWLEDGE_DIR}")
    os.makedirs(KNOWLEDGE_DIR, exist_ok=True)
    
    count = 0
    for p in products_data:
        file_name = f"{p['id']}_{p['category'].replace(' ', '_').replace('&', 'va')}.md"
        file_path = os.path.join(KNOWLEDGE_DIR, file_name)
        
        # Định dạng văn bản giàu ngữ nghĩa kèm metadata YAML frontmatter
        md_content = f"""---
id: "{p['id']}"
name: "{p['name']}"
category: "{p['category']}"
ocop_rating: "{p['ocop_rating']}"
origin: "{p['origin']}"
price_per_kg: {p['price_per_kg']}
unit: "{p['unit']}"
---

# {p['name']} — Đặc sản Chè OCOP Thái Nguyên

## 1. Thông tin chung & Chứng nhận OCOP
- **Mã sản phẩm:** `{p['id']}`
- **Phân loại phẩm trà:** {p['category']}
- **Xếp hạng OCOP:** {p['ocop_rating']} (Ủy ban Nhân dân tỉnh Thái Nguyên chứng nhận)
- **Vùng chỉ dẫn địa lý & Thổ nhưỡng:** {p['origin']}
- **Quy chuẩn thu hái:** {p['picking_standard']}
- **Quy cách đóng gói:** {", ".join(p['packaging'])}
- **Giá bán niêm yết:** {p['price_per_kg']:,} VNĐ / {p['unit']}

## 2. Đặc trưng cảm quan (Sắc — Hương — Vị — Hình)
{p['sensory']}

## 3. Kỹ thuật pha trà chuẩn Nghệ nhân (Tea Sommelier Guardrail)
Để giữ trọn tinh chất diệp lục, hương cốm non và hậu vị ngọt sâu của trà Thái Nguyên, người thưởng trà cần tuân thủ nghiêm ngặt các thông số kỹ thuật pha sau:
- **Định lượng trà:** {p['brewing_guide']['tea_amount_grams']}g cho ấm tiêu chuẩn {p['brewing_guide']['water_volume_ml']}ml.
- **Nhiệt độ nước lý tưởng:** **{p['brewing_guide']['water_temp_celsius']}**
- **Thời gian hãm nước:** {p['brewing_guide']['steeping_seconds']} giây.
- **Lưu ý đặc biệt từ chuyên gia ẩm thực trà:** {p['brewing_guide']['warning']}

## 4. Chính sách chiết khấu mua sỉ số lượng lớn (Quà biếu Tết & Đại lý)
Áp dụng theo khung chính sách giá bậc thang của Hợp tác xã Chè Thái Nguyên:
- **Dưới 5kg:** Mua lẻ theo giá niêm yết ({p['price_per_kg']:,} VNĐ/{p['unit']}).
- **Từ 5kg đến dưới 10kg:** **Giảm 10%** tổng giá trị đơn hàng + Miễn phí vận chuyển toàn quốc.
- **Từ 10kg đến dưới 20kg:** **Giảm 15%** + Tặng ấm pha trà Bát Tràng cao cấp.
- **Từ 20kg trở lên:** **Giảm 20%** theo mức giá phân phối đại lý cấp 1.

## 5. Thông tin xuất xứ lô sản xuất & Quản lý bảo quản
- **Mã mẻ sao sấy mẫu:** `{p['batch_info']['batch_id']}` ({p['batch_info']['harvest_season']})
- **Ngày sản xuất & Ngày sao khô:** {p['batch_info']['roast_date']}
- **Hạn sử dụng tối ưu (FEFO):** {p['batch_info']['expiry_date']} (Nên sử dụng trước 12 tháng kể từ ngày sao sấy để giữ nguyên hương cốm).
- **Cách bảo quản:** Để nơi khô ráo, thoáng mát, tránh ánh sáng trực tiếp; cột chặt miệng túi hoặc đậy kín nắp sau khi mở.
"""
        with open(file_path, "w", encoding="utf-8") as f:
            f.write(md_content)
        count += 1
        
    print(f"[✓] Đã tạo thành công {count} file tài liệu tri thức RAG trong: {KNOWLEDGE_DIR}")

if __name__ == "__main__":
    if not os.path.exists(JSON_PATH):
        raise FileNotFoundError(f"Không tìm thấy file JSON: {JSON_PATH}")
        
    with open(JSON_PATH, "r", encoding="utf-8") as f:
        products_data = json.load(f)
        
    init_sqlite_db(products_data)
    init_rag_knowledge_docs(products_data)
    print("\n[SUCCESS] Hoàn thành toàn bộ Bước 1: Khởi tạo CSDL SQLite & Tài liệu tri thức RAG!")
