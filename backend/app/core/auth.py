"""Hệ thống Xác thực & Phân quyền (Authentication & RBAC) cho OCOPTea AI.
Hỗ trợ 3 trạng thái truy cập:
1. Khách vãng lai (Guest - chưa đăng nhập): Xem sản phẩm, hỏi đáp AI tư vấn trà, KHÔNG được đặt đơn.
2. Khách hàng (role='customer'): Toàn bộ quyền tư vấn + Đặt đơn hàng (Agent Handoff FEFO ACID) + Xem đơn của tôi.
3. Chủ Hợp tác xã Quản lý (role='coop_admin'): Toàn quyền Cổng Quản trị HTX, kho FEFO, đơn hàng, Warehouse Agent.
"""
import hashlib
import secrets
from typing import Any, Dict, Optional

from .database import get_connection


def _hash_password(password: str) -> str:
    salt = "ocoptea_tn_2026_salt"
    return hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()


def init_auth_tables() -> None:
    """Khởi tạo bảng users, auth_sessions và cột user_id trong bảng orders nếu chưa có."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL,
                phone TEXT DEFAULT '',
                address TEXT DEFAULT '',
                role TEXT NOT NULL CHECK(role IN ('customer', 'coop_admin')),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS auth_sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            """
        )

        # Bổ sung cột user_id vào orders nếu chưa tồn tại (tương thích DB cũ)
        cols = [r["name"] for r in cur.execute("PRAGMA table_info(orders)").fetchall()]
        if "user_id" not in cols:
            cur.execute("ALTER TABLE orders ADD COLUMN user_id INTEGER DEFAULT NULL;")

        # Seed 2 tài khoản demo chuẩn cho 2 đối tượng (nếu chưa có)
        seed_users = [
            (
                "khachhang@ocoptea.vn",
                _hash_password("123456"),
                "Nguyễn Văn An",
                "0912345678",
                "123 Hoàng Văn Thụ, TP. Thái Nguyên",
                "customer",
            ),
            (
                "htx@ocoptea.vn",
                _hash_password("admin123"),
                "Tô Thị Ngọc Ánh (Chủ nhiệm HTX)",
                "0988123456",
                "HTX Chè Đặc Sản Tân Cương, TP. Thái Nguyên",
                "coop_admin",
            ),
        ]
        for email, pw_hash, full_name, phone, address, role in seed_users:
            cur.execute(
                """
                INSERT OR IGNORE INTO users (email, password_hash, full_name, phone, address, role)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (email, pw_hash, full_name, phone, address, role),
            )
        conn.commit()
    finally:
        conn.close()


def _public_user(row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "email": row["email"],
        "full_name": row["full_name"],
        "phone": row["phone"] or "",
        "address": row["address"] or "",
        "role": row["role"],
        "created_at": row["created_at"],
    }


def register_customer(
    email: str,
    password: str,
    full_name: str,
    phone: str = "",
    address: str = "",
) -> Dict[str, Any]:
    """Đăng ký tài khoản mới cho đối tượng Khách hàng (chỉ cấp role='customer')."""
    email_clean = email.strip().lower()
    if len(password) < 6:
        raise ValueError("Mật khẩu phải có ít nhất 6 ký tự.")
    if len(full_name.strip()) < 2:
        raise ValueError("Vui lòng nhập họ và tên hợp lệ.")

    conn = get_connection()
    try:
        exists = conn.execute(
            "SELECT id FROM users WHERE email = ?", (email_clean,)
        ).fetchone()
        if exists:
            raise ValueError("Email này đã được đăng ký tài khoản.")

        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO users (email, password_hash, full_name, phone, address, role)
            VALUES (?, ?, ?, ?, ?, 'customer')
            """,
            (
                email_clean,
                _hash_password(password),
                full_name.strip(),
                phone.strip(),
                address.strip(),
            ),
        )
        user_id = cur.lastrowid
        token = secrets.token_urlsafe(32)
        cur.execute(
            "INSERT INTO auth_sessions (token, user_id) VALUES (?, ?)",
            (token, user_id),
        )
        conn.commit()
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return {"token": token, "user": _public_user(user_row)}
    finally:
        conn.close()


def login_user(email: str, password: str) -> Optional[Dict[str, Any]]:
    """Đăng nhập cho cả Khách hàng và Chủ Hợp tác xã Quản lý."""
    email_clean = email.strip().lower()
    pw_hash = _hash_password(password)
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ? AND password_hash = ?",
            (email_clean, pw_hash),
        ).fetchone()
        if not row:
            return None
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO auth_sessions (token, user_id) VALUES (?, ?)",
            (token, row["id"]),
        )
        conn.commit()
        return {"token": token, "user": _public_user(row)}
    finally:
        conn.close()


def get_user_by_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    clean_tok = token.replace("Bearer ", "").strip()
    if not clean_tok:
        return None
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT u.*
            FROM auth_sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (clean_tok,),
        ).fetchone()
        return _public_user(row) if row else None
    finally:
        conn.close()


def logout_token(token: Optional[str]) -> None:
    if not token:
        return
    clean_tok = token.replace("Bearer ", "").strip()
    conn = get_connection()
    try:
        conn.execute("DELETE FROM auth_sessions WHERE token = ?", (clean_tok,))
        conn.commit()
    finally:
        conn.close()
