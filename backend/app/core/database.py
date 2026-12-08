import sqlite3
from contextlib import contextmanager
from .config import DB_PATH

def get_connection():
    """Tạo kết nối tới SQLite CSDL tea_warehouse.db"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn

@contextmanager
def transaction_scope():
    """Context manager bảo toàn giao dịch nguyên tử ACID (Atomicity, Consistency, Isolation, Durability)
    Tự động COMMIT khi không có lỗi, tự động ROLLBACK khi có ngoại lệ xảy ra.
    """
    conn = get_connection()
    try:
        conn.execute("BEGIN TRANSACTION;")
        yield conn
        conn.commit()
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        conn.close()
