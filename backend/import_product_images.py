"""Script nạp hàng loạt 28 ảnh chè thật từ thư mục `doc/images/` vào cột `image_data (BLOB)`
trong CSDL SQLite `data/tea_warehouse.db` (tự động chuyển đổi .avif/.webp/.png sang JPEG tối ưu).
"""
import io
import os
import sqlite3
import sys
from datetime import datetime
from PIL import Image

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from backend.app.core.database import ensure_indexes, get_connection

SOURCE_IMG_DIR = os.path.abspath(os.path.join(ROOT_DIR, "..", "doc", "images"))

# Ánh xạ 1-1 chính xác 28 ảnh thực tế đã thu thập cho 28 sản phẩm Chè OCOP Thái Nguyên
PRODUCT_IMAGE_MAPPING = {
    "TN-DINH-01": "OIP (2).webp",
    "TN-DINH-02": "OIP (7).webp",
    "TN-DINH-03": "R.jpg",
    "TN-DINH-04": "OIP (9).webp",
    "TN-NON-01": "tra-non-tom-tan-cuong-thai-nguyen-5-1.jpg",
    "TN-NON-02": "OIP (10).webp",
    "TN-NON-03": "OIP.webp",
    "TN-NON-04": "OIP (8).webp",
    "TN-NON-05": "che1.webp",
    "TN-MOC-01": "am.jpg",
    "TN-MOC-02": "images.jpg",
    "TN-MOC-03": "OIP (1).webp",
    "TN-BUP-01": "43636871-2209601979312670-5392256905265545216-o-1fba65d2-5ee4-405e-b30f-86d5fbf19354.webp",
    "TN-BUP-02": "H1c511355513e45db8f95ad46b8047890f.jpg_720x720q50.avif",
    "TN-LAI-01": "OIP (5).webp",
    "TN-LONGVAN-01": "image001 (2).webp",
    "TN-COTHU-01": "OIP (6).webp",
    "TN-XANH-01": "powder3.jpg",
    "TN-HOA-SEN-01": "OIP (12).webp",
    "TN-HOA-NHAI-01": "OIP (11).webp",
    "TN-HOA-BUOI-01": "ac62d9a49ad704d1d25b5aa1379d8559.jpg",
    "TN-HONGTRA-01": "21-z4507171254048_495a6c93dbc49b95e40659f78e9c93e6.jpg",
    "TN-MATCHA-01": "Macha-tra-xanh-1.jpg",
    "TN-BOX-SONGHY-01": "OIP (3).webp",
    "TN-BOX-TRONGDONG-01": "hop-tra-tu-quy-huong-van-1-1.png",
    "TN-BOX-TUQUY-01": "hop-tra-tu-quy-huong-van-3-1-1024x1024.png",
    "TN-BOX-TRIKY-01": "qua-tet-tra-thuong-hang.jpg",
    "TN-BOX-PHUQUY-01": "OIP (4).webp",
}


def _optimize_to_jpeg(path: str, max_side: int = 960, quality: int = 86) -> bytes:
    with Image.open(path) as im:
        if im.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", im.size, (255, 255, 255))
            rgba = im.convert("RGBA")
            bg.paste(rgba, mask=rgba.split()[-1])
            im_rgb = bg
        else:
            im_rgb = im.convert("RGB")
        im_rgb.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im_rgb.save(buf, format="JPEG", quality=quality, optimize=True)
        return buf.getvalue()


def import_all_images():
    ensure_indexes()
    now_ver = datetime.now().strftime("%Y%m%d%H%M%S")
    conn = get_connection()
    updated = 0
    total_kb = 0.0
    try:
        for pid, fname in PRODUCT_IMAGE_MAPPING.items():
            fpath = os.path.join(SOURCE_IMG_DIR, fname)
            if not os.path.isfile(fpath):
                print(f"[SKIP] Không thấy file {fpath}")
                continue
            img_bytes = _optimize_to_jpeg(fpath)
            kb = round(len(img_bytes) / 1024.0, 1)
            total_kb += kb
            conn.execute(
                """
                UPDATE products
                SET image_data = ?, image_mime = 'image/jpeg', image_updated_at = ?
                WHERE id = ?
                """,
                (sqlite3.Binary(img_bytes), now_ver, pid),
            )
            updated += 1
            print(f"[OK] {pid:20s} <- {fname[:42]:42s} ({kb:5.1f} KB)")
        conn.commit()
    finally:
        conn.close()
    print(f"\n>>> Đã nạp thành công {updated}/28 ảnh trà thật vào SQLite BLOB (tổng {round(total_kb, 1)} KB)! <<<")


if __name__ == "__main__":
    import_all_images()

