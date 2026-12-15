import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from .config import DB_PATH, FRONTEND_DIR

DEFAULT_CATEGORY_IMAGE_FILES = {
    "Chè Thượng Hạng & Đỉnh Cao": "tea-thuong-hang.jpg",
    "Chè Đặc Sản Truyền Thống": "tea-truyen-thong.jpg",
    "Trà Ướp Hoa Tự Nhiên & Biến Tấu": "tea-uop-hoa.jpg",
    "Bộ Hộp Quà Biếu Cao Cấp": "tea-hop-qua.jpg",
}

DEFAULT_SITE_MEDIA = [
    ("hero_banner", "Ảnh nền Đồi chè Tân Cương (Hero Section)", "hero-tea-hills.jpg"),
    ("cat_thuong_hang", "Phân khu A — Chè Thượng Hạng & Đỉnh Cao", "tea-thuong-hang.jpg"),
    ("cat_truyen_thong", "Phân khu B — Chè Đặc Sản Truyền Thống", "tea-truyen-thong.jpg"),
    ("cat_uop_hoa", "Phân khu C — Trà Ướp Hoa & Biến Tấu", "tea-uop-hoa.jpg"),
    ("cat_hop_qua", "Phân khu D — Bộ Hộp Quà Biếu Cao Cấp", "tea-hop-qua.jpg"),
]


def get_connection():
    """Tạo kết nối tới SQLite CSDL tea_warehouse.db"""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def _read_default_image_bytes(file_name: str) -> bytes | None:
    """Đọc dữ liệu ảnh mặc định từ frontend/public/assets/images hoặc frontend/dist/assets/images."""
    candidates = [
        os.path.join(FRONTEND_DIR, "public", "assets", "images", file_name),
        os.path.join(FRONTEND_DIR, "dist", "assets", "images", file_name),
    ]
    for path in candidates:
        if os.path.isfile(path):
            with open(path, "rb") as f:
                return f.read()
    return None


def ensure_image_storage():
    """Nâng cấp schema SQLite để lưu trực tiếp ảnh sản phẩm (BLOB) và ảnh hệ thống trong CSDL.
    - Bảng `products`: bổ sung cột `image_data BLOB`, `image_mime TEXT`, `image_updated_at TEXT`.
    - Bảng `site_media`: lưu ảnh bìa Hero & 4 ảnh phân khu dưới dạng BLOB.
    - Tự động nạp ảnh nhị phân mặc định cho các bản ghi chưa có ảnh (idempotent).
    """
    conn = get_connection()
    try:
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(products);").fetchall()}
        if "image_data" not in cols:
            conn.execute("ALTER TABLE products ADD COLUMN image_data BLOB;")
        if "image_mime" not in cols:
            conn.execute("ALTER TABLE products ADD COLUMN image_mime TEXT;")
        if "image_updated_at" not in cols:
            conn.execute("ALTER TABLE products ADD COLUMN image_updated_at TEXT;")

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS site_media (
                media_key TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                image_data BLOB NOT NULL,
                image_mime TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )

        now_iso = datetime.now().strftime("%Y%m%d%H%M%S")

        # Nạp ảnh BLOB mặc định cho các sản phẩm chưa có image_data
        missing_products = conn.execute(
            "SELECT id, category FROM products WHERE image_data IS NULL;"
        ).fetchall()
        if missing_products:
            bytes_cache: dict[str, bytes | None] = {}
            for row in missing_products:
                fname = DEFAULT_CATEGORY_IMAGE_FILES.get(row["category"], "tea-thuong-hang.jpg")
                if fname not in bytes_cache:
                    bytes_cache[fname] = _read_default_image_bytes(fname)
                img_bytes = bytes_cache[fname]
                if img_bytes:
                    conn.execute(
                        """
                        UPDATE products
                        SET image_data = ?, image_mime = ?, image_updated_at = ?
                        WHERE id = ?;
                        """,
                        (sqlite3.Binary(img_bytes), "image/jpeg", now_iso, row["id"]),
                    )

        # Nạp ảnh BLOB mặc định cho bảng site_media (Hero banner + 4 phân khu)
        for media_key, title, fname in DEFAULT_SITE_MEDIA:
            exists = conn.execute(
                "SELECT 1 FROM site_media WHERE media_key = ?;", (media_key,)
            ).fetchone()
            if not exists:
                img_bytes = _read_default_image_bytes(fname)
                if img_bytes:
                    conn.execute(
                        """
                        INSERT INTO site_media (media_key, title, image_data, image_mime, updated_at)
                        VALUES (?, ?, ?, ?, ?);
                        """,
                        (media_key, title, sqlite3.Binary(img_bytes), "image/jpeg", now_iso),
                    )

        conn.commit()
    finally:
        conn.close()


def ensure_indexes():
    """Khởi tạo chỉ mục FEFO trên bảng batches (PI 2.3), cột is_read trên orders và lưu ảnh BLOB."""
    conn = get_connection()
    try:
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_batches_fefo ON batches(product_id, expiry_date);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);"
        )
        order_cols = {row["name"] for row in conn.execute("PRAGMA table_info(orders);").fetchall()}
        if "is_read" not in order_cols:
            conn.execute("ALTER TABLE orders ADD COLUMN is_read INTEGER NOT NULL DEFAULT 0;")
        conn.commit()
    finally:
        conn.close()
    ensure_image_storage()


@contextmanager
def transaction_scope():
    """Context manager bảo toàn giao dịch nguyên tử ACID (Atomicity, Consistency, Isolation, Durability)
    Tự động COMMIT khi không có lỗi, tự động ROLLBACK khi có ngoại lệ xảy ra.
    """
    conn = get_connection()
    try:
        conn.execute("BEGIN IMMEDIATE;")
        yield conn
        conn.commit()
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()


def apply_enriched_demo_seed(conn: sqlite3.Connection) -> None:
    """Làm giàu dữ liệu kho mẫu (FIX 3) phục vụ đầy đủ kịch bản bảo vệ & kiểm thử PI 1.1, 2.2, 4.1:
    - 3 sản phẩm có 2 lô khác vụ (Vụ Xuân/Thu/Đông) để trình diễn trừ kho đa lô FEFO.
    - 3 sản phẩm dưới ngưỡng Safety Stock (TN-HOA-BUOI-01, TN-DINH-03, TN-DINH-04).
    - 1 sản phẩm tạm hết hàng (TN-XANH-01 = 0 kg) để kiểm thử ROLLBACK + gợi ý SP thay thế.
    - 6 đơn hàng mẫu đã COMMIT rải theo các mốc 7 ngày / 30 ngày / quý cho Dashboard HTX.
    """
    cur = conn.cursor()

    # 1. Chia 2 lô khác vụ cho 3 sản phẩm chủ lực (giữ nguyên tổng tồn kho tương thích 100% test)
    cur.execute(
        "UPDATE batches SET remaining_qty_kg = 10.0 WHERE batch_id = 'BATCH-NON-2026-XUAN01'"
    )
    cur.execute(
        """
        INSERT OR REPLACE INTO batches (
            batch_id, product_id, harvest_season, roast_date, expiry_date,
            initial_qty_kg, remaining_qty_kg, safety_stock_kg
        ) VALUES ('BATCH-NON-2026-THU01', 'TN-NON-01', 'Vụ Thu 2026', '2026-09-20', '2027-09-20', 25.0, 18.5, 8.0)
        """
    )

    cur.execute(
        "UPDATE batches SET remaining_qty_kg = 25.0 WHERE batch_id = 'BATCH-MOC-2026-THU01'"
    )
    cur.execute(
        """
        INSERT OR REPLACE INTO batches (
            batch_id, product_id, harvest_season, roast_date, expiry_date,
            initial_qty_kg, remaining_qty_kg, safety_stock_kg
        ) VALUES ('BATCH-MOC-2026-DONG01', 'TN-MOC-01', 'Vụ Thu Muộn 2026', '2026-11-10', '2027-11-10', 25.0, 20.0, 15.0)
        """
    )

    cur.execute(
        "UPDATE batches SET remaining_qty_kg = 6.0 WHERE batch_id = 'BATCH-DINH-2026-THU01'"
    )
    cur.execute(
        """
        INSERT OR REPLACE INTO batches (
            batch_id, product_id, harvest_season, roast_date, expiry_date,
            initial_qty_kg, remaining_qty_kg, safety_stock_kg
        ) VALUES ('BATCH-DINH-2026-DONG01', 'TN-DINH-02', 'Vụ Thu Muộn 2026', '2026-11-05', '2027-11-05', 10.0, 8.0, 4.0)
        """
    )

    # 2. 3 sản phẩm dưới ngưỡng Safety Stock để hiển thị cảnh báo thực tế trên Dashboard & Warehouse Agent
    cur.execute(
        "UPDATE batches SET remaining_qty_kg = 3.0 WHERE batch_id = 'BATCH-BUOI-2026-XUAN01'"
    )
    cur.execute(
        "UPDATE batches SET remaining_qty_kg = 2.0 WHERE batch_id = 'BATCH-TAMTRA-2026-THU01'"
    )
    cur.execute(
        "UPDATE batches SET remaining_qty_kg = 1.5 WHERE batch_id = 'BATCH-ORGANIC-2026-XUAN01'"
    )

    # 3. 1 sản phẩm tạm hết hàng (0 kg) để demo ROLLBACK + gợi ý SP OCOP thay thế
    cur.execute(
        "UPDATE batches SET remaining_qty_kg = 0.0 WHERE batch_id = 'BATCH-XANH-2026-XUAN02'"
    )

    # 4. 6 đơn hàng mẫu đã COMMIT rải theo mốc thời gian (7d / 30d / quarter)
    sample_orders = [
        (
            "ORD-DEMO-001", "Nguyễn Minh Khang", "0912456789", "28 Phan Đình Phùng, TP. Thái Nguyên",
            10000000, 0.10, 1000000, 9000000, "-2 days",
            "TN-DINH-01", "BATCH-DINH-2026-XUAN01", 5.0, 2000000, 10000000,
        ),
        (
            "ORD-DEMO-002", "Công ty CP Thương mại An Phát", "0988112233", "115 Trần Duy Hưng, Cầu Giấy, Hà Nội",
            9000000, 0.15, 1350000, 7650000, "-5 days",
            "TN-NON-01", "BATCH-NON-2026-XUAN01", 10.0, 900000, 9000000,
        ),
        (
            "ORD-DEMO-003", "Trần Thu Hà", "0903224466", "45 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội",
            7200000, 0.00, 0, 7200000, "-14 days",
            "TN-BOX-SONGHY-01", "BATCH-BOX-SONGHY-2026-THU01", 4.0, 1800000, 7200000,
        ),
        (
            "ORD-DEMO-004", "Đại lý Trà Việt Bắc Ninh", "0977556677", "82 Ngô Gia Tự, TP. Bắc Ninh",
            10000000, 0.20, 2000000, 8000000, "-24 days",
            "TN-MOC-01", "BATCH-MOC-2026-THU01", 20.0, 500000, 10000000,
        ),
        (
            "ORD-DEMO-005", "Lê Quang Vinh", "0936889900", "19 Nguyễn Văn Cừ, TP. Hải Phòng",
            8400000, 0.00, 0, 8400000, "-45 days",
            "TN-HOA-SEN-01", "BATCH-SEN-2026-HA01", 2.0, 4200000, 8400000,
        ),
        (
            "ORD-DEMO-006", "Ngân hàng TMCP — CN Thái Nguyên", "0918665544", "02 Hoàng Văn Thụ, TP. Thái Nguyên",
            12000000, 0.15, 1800000, 10200000, "-72 days",
            "TN-BOX-TUQUY-01", "BATCH-BOX-TUQUY-2026-THU02", 10.0, 1200000, 12000000,
        ),
    ]

    for (
        oid, cname, cphone, addr, total_amt, disc_rate, disc_amt, final_amt,
        days_offset, pid, bid, qty, uprice, sub
    ) in sample_orders:
        cur.execute(
            """
            INSERT OR IGNORE INTO orders (
                order_id, customer_name, customer_phone, delivery_address,
                total_amount, discount_rate, discount_amount, final_amount,
                order_status, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', datetime('now', ?))
            """,
            (oid, cname, cphone, addr, total_amt, disc_rate, disc_amt, final_amt, days_offset),
        )
        cur.execute(
            """
            INSERT INTO order_items (order_id, product_id, batch_id, quantity, unit_price, subtotal)
            SELECT ?, ?, ?, ?, ?, ?
            WHERE NOT EXISTS (
                SELECT 1 FROM order_items WHERE order_id = ? AND batch_id = ?
            )
            """,
            (oid, pid, bid, qty, uprice, sub, oid, bid),
        )
