"""Sinh đồng bộ bộ tài nguyên Dual-Runtime (Cloudflare D1 + Worker + Pages + SQLite Local):
1. seed.sql (28 sản phẩm Chè OCOP 3–5 sao + 31 lô sao sấy FEFO + 6 đơn hàng mẫu)
2. frontend/worker/ocopTeaKnowledge.json (Kho tri thức RAG đóng gói tĩnh cho Cloudflare Worker)
3. frontend/public/assets/images/products/{product_id}.jpg (28 ảnh thật xuất từ SQLite BLOB cho CDN Cloudflare Pages)
4. backend/ocop_tea.db (CSDL SQLite chuẩn 3NF khởi tạo từ schema.sql + seed.sql)
"""
import json
import os
import re
import sqlite3

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW_JSON = os.path.join(ROOT_DIR, "data", "04_Du_Lieu_Mau_San_Pham_Che_Thai_Nguyen.json")
LEGACY_DB = os.path.join(ROOT_DIR, "data", "tea_warehouse.db")
SCHEMA_SQL = os.path.join(ROOT_DIR, "schema.sql")
SEED_SQL = os.path.join(ROOT_DIR, "seed.sql")
WORKER_KNOWLEDGE_JSON = os.path.join(ROOT_DIR, "frontend", "worker", "ocopTeaKnowledge.json")
PUBLIC_PROD_IMG_DIR = os.path.join(ROOT_DIR, "frontend", "public", "assets", "images", "products")
BACKEND_DB = os.path.join(ROOT_DIR, "backend", "ocop_tea.db")


def _sql_esc(val: str) -> str:
    return "'" + str(val).replace("'", "''") + "'"


def _parse_star(rating: str) -> int:
    m = re.search(r"([345])", str(rating))
    return int(m.group(1)) if m else 4


def main():
    with open(RAW_JSON, "r", encoding="utf-8") as f:
        products = json.load(f)

    os.makedirs(os.path.dirname(WORKER_KNOWLEDGE_JSON), exist_ok=True)
    os.makedirs(PUBLIC_PROD_IMG_DIR, exist_ok=True)

    # 1. Xuất 28 ảnh thật từ SQLite BLOB ra frontend/public/assets/images/products/ cho Cloudflare Pages CDN
    exported_imgs = 0
    if os.path.isfile(LEGACY_DB):
        lconn = sqlite3.connect(LEGACY_DB)
        try:
            for pid, blob in lconn.execute(
                "SELECT id, image_data FROM products WHERE image_data IS NOT NULL"
            ).fetchall():
                out_jpg = os.path.join(PUBLIC_PROD_IMG_DIR, f"{pid}.jpg")
                with open(out_jpg, "wb") as img_f:
                    img_f.write(bytes(blob))
                exported_imgs += 1
        finally:
            lconn.close()

    # 2. Xây dựng ocopTeaKnowledge.json + seed.sql
    knowledge_items = []
    sql_lines = [
        "-- ============================================================================",
        "-- OCOPTea AI — Dữ liệu mẫu chuẩn 3NF (28 sản phẩm OCOP + 31 lô FEFO + 6 đơn hàng)",
        "-- Dùng chung cho Cloudflare D1 (`wrangler d1 execute ocop-tea-db --file=../seed.sql`)",
        "-- và SQLite Local (`backend/ocop_tea.db`).",
        "-- ============================================================================",
        "",
        "DELETE FROM order_items;",
        "DELETE FROM orders;",
        "DELETE FROM batches;",
        "DELETE FROM products;",
        "",
        "-- 1. Nạp 28 dòng Chè OCOP Thái Nguyên (3–5 sao)",
    ]

    # Điều chỉnh tồn kho làm giàu cho đúng kịch bản Demo FEFO / Safety Stock / Hết hàng
    qty_overrides = {
        "BATCH-NON-2026-XUAN01": 10.0,
        "BATCH-MOC-2026-THU01": 25.0,
        "BATCH-DINH-2026-THU01": 6.0,
        "BATCH-BUOI-2026-XUAN01": 3.0,
        "BATCH-TAMTRA-2026-THU01": 2.0,
        "BATCH-ORGANIC-2026-XUAN01": 1.5,
        "BATCH-XANH-2026-XUAN02": 0.0,
    }

    batch_sql_lines = ["", "-- 2. Nạp 31 Mẻ sao sấy (Batch) theo nguyên tắc FEFO (Vụ Xuân / Vụ Hạ / Vụ Thu)"]

    for p in products:
        pid = p["id"]
        star = _parse_star(p["ocop_rating"])
        b = p["batch_info"]
        bg = p.get("brewing_guide") or {}
        brew_temp = bg.get("water_temp_celsius", "80°C-85°C").replace(" ", "")
        if "80" not in brew_temp:
            brew_temp = "80°C-85°C"
        img_url = f"/assets/images/products/{pid}.jpg"
        desc = (
            f"{p.get('sensory', '')} | Quy chuẩn hái: {p['picking_standard']} | "
            f"Vùng trồng: {p['origin']} | Nhiệt độ pha chuẩn: {brew_temp} (hãm {bg.get('steeping_seconds', 40)} giây, chống cháy trà)."
        ).strip()

        sql_lines.append(
            "INSERT INTO products (product_id, name, category, ocop_star, origin, harvest_standard, brew_temp, base_price_vnd, unit, safety_stock_kg, image_url, description) VALUES ("
            f"{_sql_esc(pid)}, {_sql_esc(p['name'])}, {_sql_esc(p['category'])}, {star}, "
            f"{_sql_esc(p['origin'])}, {_sql_esc(p['picking_standard'])}, {_sql_esc(brew_temp)}, "
            f"{int(p['price_per_kg'])}, {_sql_esc(p.get('unit', 'kg'))}, {float(b['safety_stock_kg'])}, "
            f"{_sql_esc(img_url)}, {_sql_esc(desc)});"
        )

        rem = float(qty_overrides.get(b["batch_id"], b["remaining_qty_kg"]))
        status = "DEPLETED" if rem <= 0 else ("LOW_STOCK" if rem <= float(b["safety_stock_kg"]) else "ACTIVE")
        batch_sql_lines.append(
            "INSERT INTO batches (batch_id, product_id, harvest_season, roast_date, expiry_date, initial_kg, remaining_kg, status) VALUES ("
            f"{_sql_esc(b['batch_id'])}, {_sql_esc(pid)}, {_sql_esc(b['harvest_season'])}, "
            f"{_sql_esc(b['roast_date'])}, {_sql_esc(b['expiry_date'])}, "
            f"{float(b['initial_qty_kg'])}, {rem}, {_sql_esc(status)});"
        )

        knowledge_items.append(
            {
                "product_id": pid,
                "name": p["name"],
                "category": p["category"],
                "ocop_star": star,
                "ocop_rating": f"{star} sao",
                "origin": p["origin"],
                "harvest_standard": p["picking_standard"],
                "brew_temp": brew_temp,
                "base_price_vnd": int(p["price_per_kg"]),
                "unit": p.get("unit", "kg"),
                "packaging": p.get("packaging", []),
                "safety_stock_kg": float(b["safety_stock_kg"]),
                "sensory": p.get("sensory", ""),
                "brewing_guide": bg,
                "image_url": img_url,
                "description": desc,
                "default_batch": {
                    "batch_id": b["batch_id"],
                    "harvest_season": b["harvest_season"],
                    "roast_date": b["roast_date"],
                    "expiry_date": b["expiry_date"],
                    "initial_kg": float(b["initial_qty_kg"]),
                    "remaining_kg": rem,
                },
            }
        )

    # Thêm 3 lô thứ 2 khác vụ để demo FEFO đa lô (xuất lô Vụ Xuân trước rồi sang Vụ Thu/Đông)
    extra_batches = [
        ("BATCH-NON-2026-THU01", "TN-NON-01", "Vụ Thu 2026", "2026-09-20", "2027-09-20", 25.0, 18.5, "ACTIVE"),
        ("BATCH-MOC-2026-DONG01", "TN-MOC-01", "Vụ Thu Muộn 2026", "2026-11-10", "2027-11-10", 25.0, 20.0, "ACTIVE"),
        ("BATCH-DINH-2026-DONG01", "TN-DINH-02", "Vụ Thu Muộn 2026", "2026-11-05", "2027-11-05", 10.0, 8.0, "ACTIVE"),
    ]
    for bid, pid, season, rdt, edt, init_kg, rem_kg, st in extra_batches:
        batch_sql_lines.append(
            "INSERT INTO batches (batch_id, product_id, harvest_season, roast_date, expiry_date, initial_kg, remaining_kg, status) VALUES ("
            f"{_sql_esc(bid)}, {_sql_esc(pid)}, {_sql_esc(season)}, {_sql_esc(rdt)}, {_sql_esc(edt)}, {init_kg}, {rem_kg}, {_sql_esc(st)});"
        )

    sql_lines.extend(batch_sql_lines)
    sql_lines.extend(
        [
            "",
            "-- 3. Nạp 6 đơn hàng mẫu đã COMMIT ACID (phân bố 7 ngày / 30 ngày / quý)",
            "INSERT INTO orders (order_id, customer_name, phone, address, total_amount_vnd, discount_rate, discount_vnd, final_amount_vnd, status, is_read, created_at) VALUES ('ORD-DEMO-001', 'Nguyễn Minh Khang', '0912456789', '28 Phan Đình Phùng, TP. Thái Nguyên', 10000000, 0.10, 1000000, 9000000, 'COMPLETED', 0, datetime('now', '-2 days'));",
            "INSERT INTO order_items (order_id, product_id, batch_id, quantity_kg, unit_price_vnd, subtotal_vnd) VALUES ('ORD-DEMO-001', 'TN-DINH-01', 'BATCH-DINH-2026-XUAN01', 5.0, 2000000, 10000000);",
            "INSERT INTO orders (order_id, customer_name, phone, address, total_amount_vnd, discount_rate, discount_vnd, final_amount_vnd, status, is_read, created_at) VALUES ('ORD-DEMO-002', 'Công ty CP Thương mại An Phát', '0988112233', '115 Trần Duy Hưng, Cầu Giấy, Hà Nội', 9000000, 0.15, 1350000, 7650000, 'COMPLETED', 0, datetime('now', '-5 days'));",
            "INSERT INTO order_items (order_id, product_id, batch_id, quantity_kg, unit_price_vnd, subtotal_vnd) VALUES ('ORD-DEMO-002', 'TN-NON-01', 'BATCH-NON-2026-XUAN01', 10.0, 900000, 9000000);",
            "INSERT INTO orders (order_id, customer_name, phone, address, total_amount_vnd, discount_rate, discount_vnd, final_amount_vnd, status, is_read, created_at) VALUES ('ORD-DEMO-003', 'Trần Thu Hà', '0903224466', '45 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội', 7200000, 0.00, 0, 7200000, 'COMPLETED', 1, datetime('now', '-14 days'));",
            "INSERT INTO order_items (order_id, product_id, batch_id, quantity_kg, unit_price_vnd, subtotal_vnd) VALUES ('ORD-DEMO-003', 'TN-BOX-SONGHY-01', 'BATCH-BOX-SONGHY-2026-THU01', 4.0, 1800000, 7200000);",
            "INSERT INTO orders (order_id, customer_name, phone, address, total_amount_vnd, discount_rate, discount_vnd, final_amount_vnd, status, is_read, created_at) VALUES ('ORD-DEMO-004', 'Đại lý Trà Việt Bắc Ninh', '0977556677', '82 Ngô Gia Tự, TP. Bắc Ninh', 10000000, 0.20, 2000000, 8000000, 'COMPLETED', 1, datetime('now', '-24 days'));",
            "INSERT INTO order_items (order_id, product_id, batch_id, quantity_kg, unit_price_vnd, subtotal_vnd) VALUES ('ORD-DEMO-004', 'TN-MOC-01', 'BATCH-MOC-2026-THU01', 20.0, 500000, 10000000);",
            "INSERT INTO orders (order_id, customer_name, phone, address, total_amount_vnd, discount_rate, discount_vnd, final_amount_vnd, status, is_read, created_at) VALUES ('ORD-DEMO-005', 'Lê Quang Vinh', '0936889900', '19 Nguyễn Văn Cừ, TP. Hải Phòng', 8400000, 0.00, 0, 8400000, 'COMPLETED', 1, datetime('now', '-45 days'));",
            "INSERT INTO order_items (order_id, product_id, batch_id, quantity_kg, unit_price_vnd, subtotal_vnd) VALUES ('ORD-DEMO-005', 'TN-HOA-SEN-01', 'BATCH-SEN-2026-HA01', 2.0, 4200000, 8400000);",
            "INSERT INTO orders (order_id, customer_name, phone, address, total_amount_vnd, discount_rate, discount_vnd, final_amount_vnd, status, is_read, created_at) VALUES ('ORD-DEMO-006', 'Ngân hàng TMCP — CN Thái Nguyên', '0918665544', '02 Hoàng Văn Thụ, TP. Thái Nguyên', 12000000, 0.15, 1800000, 10200000, 'COMPLETED', 1, datetime('now', '-72 days'));",
            "INSERT INTO order_items (order_id, product_id, batch_id, quantity_kg, unit_price_vnd, subtotal_vnd) VALUES ('ORD-DEMO-006', 'TN-BOX-TUQUY-01', 'BATCH-BOX-TUQUY-2026-THU02', 10.0, 1200000, 12000000);",
            "",
        ]
    )

    with open(SEED_SQL, "w", encoding="utf-8") as f:
        f.write("\n".join(sql_lines))

    knowledge_payload = {
        "version": "2.0.0-edge-rag",
        "domain": "Đặc sản Chè OCOP 3–5 sao Thái Nguyên",
        "guardrails": {
            "recommended_brew_temp": "80°C - 85°C",
            "forbidden_brew_temp": "100°C",
            "fefo_warning_days": 180,
            "wholesale_tiers": [
                {"min_kg": 20, "discount_rate": 0.20, "gift": "Mức giá đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp"},
                {"min_kg": 10, "discount_rate": 0.15, "gift": "Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)"},
                {"min_kg": 5, "discount_rate": 0.10, "gift": "Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp"},
                {"min_kg": 0, "discount_rate": 0.00, "gift": "Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân"},
            ],
        },
        "products": knowledge_items,
    }
    with open(WORKER_KNOWLEDGE_JSON, "w", encoding="utf-8") as f:
        json.dump(knowledge_payload, f, ensure_ascii=False, indent=2)

    # 3. Khởi tạo backend/ocop_tea.db từ schema.sql + seed.sql (đồng bộ chuẩn 3NF)
    if os.path.exists(BACKEND_DB):
        os.remove(BACKEND_DB)
    bconn = sqlite3.connect(BACKEND_DB)
    try:
        with open(SCHEMA_SQL, "r", encoding="utf-8") as sf:
            bconn.executescript(sf.read())
        with open(SEED_SQL, "r", encoding="utf-8") as sdf:
            bconn.executescript(sdf.read())
        bconn.commit()
    finally:
        bconn.close()

    print(f"[OK] Generated seed.sql ({len(products)} products, 31 batches, 6 orders)")
    print(f"[OK] Generated frontend/worker/ocopTeaKnowledge.json ({len(knowledge_items)} products)")
    print(f"[OK] Exported {exported_imgs} real tea images -> frontend/public/assets/images/products/")
    print(f"[OK] Initialized backend/ocop_tea.db from schema.sql + seed.sql")


if __name__ == "__main__":
    main()
