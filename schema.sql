-- ============================================================================
-- OCOPTea AI — Lược đồ CSDL Quan hệ chuẩn 3NF (Dùng chung Cloudflare D1 & SQLite Local)
-- Database Name (Cloudflare D1): ocop-tea-db
-- Local SQLite Path: backend/ocop_tea.db
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Bảng Danh mục Sản phẩm Chè OCOP Thái Nguyên (25–30 dòng sản phẩm 3–5 sao)
CREATE TABLE IF NOT EXISTS products (
    product_id        TEXT PRIMARY KEY,
    name              TEXT NOT NULL,
    category          TEXT NOT NULL,
    ocop_star         INTEGER NOT NULL CHECK (ocop_star BETWEEN 3 AND 5),
    origin            TEXT NOT NULL DEFAULT 'Tân Cương, Thái Nguyên',
    harvest_standard  TEXT NOT NULL,
    brew_temp         TEXT NOT NULL DEFAULT '80°C-85°C',
    base_price_vnd    INTEGER NOT NULL CHECK (base_price_vnd > 0),
    unit              TEXT NOT NULL DEFAULT 'kg',
    safety_stock_kg   REAL NOT NULL DEFAULT 5.0 CHECK (safety_stock_kg >= 0),
    image_url         TEXT NOT NULL DEFAULT '',
    description       TEXT NOT NULL
);

-- 2. Bảng Quản lý Mẻ Sao Sấy & Tồn Kho Theo Lô (FEFO — First Expired, First Out)
CREATE TABLE IF NOT EXISTS batches (
    batch_id          TEXT PRIMARY KEY,
    product_id        TEXT NOT NULL,
    harvest_season    TEXT NOT NULL,
    roast_date        TEXT NOT NULL,
    expiry_date       TEXT NOT NULL,
    initial_kg        REAL NOT NULL DEFAULT 0 CHECK (initial_kg >= 0),
    remaining_kg      REAL NOT NULL CHECK (remaining_kg >= 0),
    status            TEXT NOT NULL DEFAULT 'ACTIVE'
                      CHECK (status IN ('ACTIVE', 'AGING_180D', 'LOW_STOCK', 'DEPLETED', 'EXPIRED')),
    FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

-- 3. Bảng Đơn hàng Thương mại (ACID Transactions)
CREATE TABLE IF NOT EXISTS orders (
    order_id          TEXT PRIMARY KEY,
    customer_name     TEXT NOT NULL,
    phone             TEXT NOT NULL,
    address           TEXT NOT NULL,
    total_amount_vnd  INTEGER NOT NULL CHECK (total_amount_vnd >= 0),
    discount_rate     REAL NOT NULL DEFAULT 0.0 CHECK (discount_rate >= 0.0 AND discount_rate <= 0.20),
    discount_vnd      INTEGER NOT NULL DEFAULT 0,
    final_amount_vnd  INTEGER NOT NULL DEFAULT 0,
    status            TEXT NOT NULL DEFAULT 'COMPLETED'
                      CHECK (status IN ('PENDING', 'COMPLETED', 'SHIPPING', 'CANCELLED')),
    is_read           INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
    created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Bảng Chi tiết Đơn hàng gắn Truy xuất Nguồn gốc Lô FEFO
CREATE TABLE IF NOT EXISTS order_items (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id          TEXT NOT NULL,
    product_id        TEXT NOT NULL,
    batch_id          TEXT NOT NULL,
    quantity_kg       REAL NOT NULL CHECK (quantity_kg > 0),
    unit_price_vnd    INTEGER NOT NULL CHECK (unit_price_vnd > 0),
    subtotal_vnd      INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(product_id),
    FOREIGN KEY (batch_id) REFERENCES batches(batch_id)
);

-- Chỉ mục tối ưu thuật toán FEFO & truy vấn quản trị HTX
CREATE INDEX IF NOT EXISTS idx_batches_fefo ON batches(product_id, expiry_date ASC, roast_date ASC);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
