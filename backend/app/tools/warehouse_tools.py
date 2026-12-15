"""Bộ Công cụ Quyền Đọc/Ghi ACID dành riêng cho Smart Warehouse Agent:
3. create_order_tool (Trừ kho FEFO + Giao dịch nguyên tử SQLite ACID + Chống bán âm kho)
4. inventory_analytics_tool (Quản trị kho HTX: cảnh báo lô > 180 ngày, tồn an toàn, doanh thu)
"""
from datetime import date, datetime
from typing import Any, Dict, List
import uuid

from ..core.config import FEFO_WARNING_DAYS
from ..core.database import get_connection, transaction_scope
from .sales_tools import _resolve_product, calculate_wholesale_discount


def _find_alternative_ocop_products(product_id: str, limit: int = 3) -> List[Dict[str, Any]]:
    """Tìm 2–3 dòng chè OCOP thay thế cùng phân khúc đang còn tồn kho khả dụng (PI 4.1 mục 5)."""
    today_str = date.today().isoformat()
    conn = get_connection()
    try:
        target = conn.execute(
            "SELECT id, category, ocop_rating FROM products WHERE UPPER(id) = UPPER(?)",
            (product_id,),
        ).fetchone()
        if not target:
            return []

        rows = conn.execute(
            """
            SELECT p.id, p.name, p.category, p.ocop_rating, p.price_per_kg, p.unit,
                   ROUND(COALESCE(SUM(CASE WHEN b.expiry_date >= ? THEN b.remaining_qty_kg ELSE 0 END), 0), 2) AS available_qty
            FROM products p
            LEFT JOIN batches b ON b.product_id = p.id
            WHERE p.id != ?
            GROUP BY p.id
            HAVING available_qty > 0
            ORDER BY
                CASE WHEN p.category = ? THEN 0 ELSE 1 END ASC,
                CASE WHEN p.ocop_rating = ? THEN 0 ELSE 1 END ASC,
                available_qty DESC
            LIMIT ?
            """,
            (today_str, target["id"], target["category"], target["ocop_rating"], limit),
        ).fetchall()

        return [
            {
                "product_id": r["id"],
                "name": r["name"],
                "category": r["category"],
                "ocop_rating": r["ocop_rating"],
                "price_per_kg": int(r["price_per_kg"]),
                "unit": r["unit"],
                "available_qty": float(r["available_qty"]),
            }
            for r in rows
        ]
    finally:
        conn.close()


def create_order_tool(
    customer_name: str,
    customer_phone: str,
    delivery_address: str,
    items: List[Dict[str, Any]],
    user_id: int | None = None,
) -> Dict[str, Any]:
    """Tool 3 (ACID READ/WRITE): Tạo đơn hàng và trừ kho theo chiến lược FEFO.
    Đảm bảo Anti-Overselling Guardrail: thiếu hàng sẽ ROLLBACK toàn bộ giao dịch.
    """
    if not items:
        return {
            "tool": "create_order_tool",
            "status": "ERROR",
            "error_code": "EMPTY_ITEMS",
            "message": "Danh sách sản phẩm đặt hàng không được để trống.",
        }

    today_str = date.today().isoformat()
    order_id = f"ORD-{datetime.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"

    try:
        with transaction_scope() as conn:
            resolved_items = []
            total_qty_kg = 0.0
            total_amount = 0.0
            deducted_batches = []

            # Bước 1: Kiểm tra tồn kho khả dụng và phân bổ trừ lô FEFO cho từng sản phẩm
            for item in items:
                raw_pid = str(item.get("product_id", "")).strip()
                qty_needed = float(item.get("quantity") or item.get("quantity_kg") or 0)
                if qty_needed <= 0:
                    raise ValueError(f"Số lượng đặt mua cho '{raw_pid}' phải lớn hơn 0.")

                product = _resolve_product(conn, raw_pid)
                if not product:
                    raise ValueError(f"Không tìm thấy sản phẩm '{raw_pid}' trong kho.")

                # Truy vấn các lô còn hạn theo thứ tự FEFO (expiry_date tăng dần)
                batches = conn.execute(
                    """
                    SELECT batch_id, harvest_season, roast_date, expiry_date, remaining_qty_kg
                    FROM batches
                    WHERE product_id = ? AND remaining_qty_kg > 0 AND expiry_date >= ?
                    ORDER BY expiry_date ASC, roast_date ASC
                    """,
                    (product["id"], today_str),
                ).fetchall()

                available = round(sum(b["remaining_qty_kg"] for b in batches), 4)
                if available < qty_needed:
                    raise RuntimeError(
                        f"INSUFFICIENT_STOCK|{product['id']}|{product['name']}|{qty_needed}|{available}"
                    )

                # Trừ kho tuần tự từ lô gần hết hạn nhất (FEFO)
                remaining_to_deduct = qty_needed
                unit_price = float(product["price_per_kg"])
                for batch in batches:
                    if remaining_to_deduct <= 0:
                        break
                    take = min(float(batch["remaining_qty_kg"]), remaining_to_deduct)
                    new_rem = round(float(batch["remaining_qty_kg"]) - take, 4)

                    conn.execute(
                        "UPDATE batches SET remaining_qty_kg = ? WHERE batch_id = ?",
                        (new_rem, batch["batch_id"]),
                    )
                    subtotal = round(take * unit_price, 2)
                    resolved_items.append(
                        {
                            "product_id": product["id"],
                            "product_name": product["name"],
                            "batch_id": batch["batch_id"],
                            "quantity": take,
                            "unit_price": unit_price,
                            "subtotal": subtotal,
                        }
                    )
                    deducted_batches.append(
                        {
                            "product_id": product["id"],
                            "product_name": product["name"],
                            "batch_id": batch["batch_id"],
                            "expiry_date": batch["expiry_date"],
                            "deducted_qty": take,
                            "remaining_after": new_rem,
                        }
                    )
                    remaining_to_deduct = round(remaining_to_deduct - take, 4)

                total_qty_kg += qty_needed
                total_amount += qty_needed * unit_price

            # Bước 2: Tính chiết khấu bậc thang chuẩn (Price Bargaining Guardrail)
            tier = calculate_wholesale_discount(total_qty_kg)
            discount_rate = float(tier["discount_rate"])
            discount_amount = round(total_amount * discount_rate, 2)
            final_amount = round(total_amount - discount_amount, 2)

            # Bước 3: Ghi đơn hàng vào bảng orders
            conn.execute(
                """
                INSERT INTO orders (
                    order_id, customer_name, customer_phone, delivery_address,
                    total_amount, discount_rate, discount_amount, final_amount, order_status, user_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?)
                """,
                (
                    order_id,
                    customer_name.strip(),
                    customer_phone.strip(),
                    delivery_address.strip(),
                    total_amount,
                    discount_rate,
                    discount_amount,
                    final_amount,
                    user_id,
                ),
            )

            # Bước 4: Ghi chi tiết từng lô vào bảng order_items
            for ri in resolved_items:
                conn.execute(
                    """
                    INSERT INTO order_items (
                        order_id, product_id, batch_id, quantity, unit_price, subtotal
                    )
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        order_id,
                        ri["product_id"],
                        ri["batch_id"],
                        ri["quantity"],
                        ri["unit_price"],
                        ri["subtotal"],
                    ),
                )

            # Ra khỏi context manager => tự động COMMIT ACID
            return {
                "tool": "create_order_tool",
                "status": "SUCCESS",
                "order_id": order_id,
                "customer_name": customer_name.strip(),
                "customer_phone": customer_phone.strip(),
                "delivery_address": delivery_address.strip(),
                "total_qty": round(total_qty_kg, 2),
                "total_amount": int(round(total_amount)),
                "discount_rate": discount_rate,
                "discount_percent": int(discount_rate * 100),
                "discount_amount": int(round(discount_amount)),
                "final_amount": int(round(final_amount)),
                "gift": tier["gift"],
                "deducted_batches": deducted_batches,
                "acid_status": "COMMITTED",
                "message": f"Đã tạo đơn hàng {order_id} và trừ kho FEFO thành công qua giao dịch SQLite ACID.",
            }

    except RuntimeError as e:
        msg = str(e)
        if msg.startswith("INSUFFICIENT_STOCK|"):
            _, pid, pname, req, avail = msg.split("|")
            alternatives = _find_alternative_ocop_products(pid, limit=3)
            return {
                "tool": "create_order_tool",
                "status": "ROLLBACK",
                "error_code": "INSUFFICIENT_STOCK",
                "product_id": pid,
                "product_name": pname,
                "requested_qty": float(req),
                "available_qty": float(avail),
                "alternative_products": alternatives,
                "acid_status": "ROLLED_BACK",
                "message": (
                    f"[ANTI-OVERSELLING GUARDRAIL] Giao dịch đã bị ROLLBACK an toàn: "
                    f"Sản phẩm {pname} ({pid}) chỉ còn tồn {avail} trong kho, "
                    f"không đủ đáp ứng yêu cầu {req}."
                ),
            }
        return {
            "tool": "create_order_tool",
            "status": "ROLLBACK",
            "error_code": "TRANSACTION_ERROR",
            "acid_status": "ROLLED_BACK",
            "message": f"Lỗi giao dịch CSDL (đã ROLLBACK): {msg}",
        }
    except Exception as e:
        return {
            "tool": "create_order_tool",
            "status": "ROLLBACK",
            "error_code": "VALIDATION_ERROR",
            "acid_status": "ROLLED_BACK",
            "message": f"Không thể tạo đơn hàng (đã ROLLBACK): {str(e)}",
        }


def inventory_analytics_tool(report_type: str = "all") -> Dict[str, Any]:
    """Tool 4 (READ-ONLY Analytics cho Warehouse Agent):
    Quét kho HTX cảnh báo lô lưu kho > 180 ngày (nguy cơ bay hương cốm non),
    cảnh báo sản phẩm dưới tồn an toàn và tổng hợp doanh thu.
    """
    today = date.today()
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT p.id AS product_id, p.name AS product_name, p.category, p.ocop_rating,
                   p.price_per_kg, p.unit,
                   b.batch_id, b.harvest_season, b.roast_date, b.expiry_date,
                   b.initial_qty_kg, b.remaining_qty_kg, b.safety_stock_kg
            FROM batches b
            JOIN products p ON p.id = b.product_id
            ORDER BY b.roast_date ASC
            """
        ).fetchall()

        aging_batches = []
        low_stock_items = []
        total_inventory_qty = 0.0
        total_inventory_value = 0.0
        distinct_products = set()
        product_totals: Dict[str, Dict[str, Any]] = {}

        for r in rows:
            roast_dt = date.fromisoformat(r["roast_date"])
            expiry_dt = date.fromisoformat(r["expiry_date"])
            days_in_stock = (today - roast_dt).days
            days_to_expiry = (expiry_dt - today).days
            rem = float(r["remaining_qty_kg"])
            safety = float(r["safety_stock_kg"])
            pid = r["product_id"]
            distinct_products.add(pid)

            total_inventory_qty += rem
            total_inventory_value += rem * float(r["price_per_kg"])

            if pid not in product_totals:
                product_totals[pid] = {
                    "product_id": pid,
                    "product_name": r["product_name"],
                    "batch_id": r["batch_id"],
                    "remaining_qty": 0.0,
                    "safety_stock": safety,
                    "unit": r["unit"],
                }
            product_totals[pid]["remaining_qty"] = round(
                product_totals[pid]["remaining_qty"] + rem, 2
            )

            if rem > 0 and days_in_stock >= FEFO_WARNING_DAYS:
                aging_batches.append(
                    {
                        "batch_id": r["batch_id"],
                        "product_id": pid,
                        "product_name": r["product_name"],
                        "harvest_season": r["harvest_season"],
                        "roast_date": r["roast_date"],
                        "expiry_date": r["expiry_date"],
                        "days_in_stock": days_in_stock,
                        "days_to_expiry": days_to_expiry,
                        "remaining_qty": rem,
                        "unit": r["unit"],
                        "recommendation": "Ưu tiên xuất FEFO / chạy chương trình xả hàng ưu đãi 10-15% để giữ hương cốm non.",
                    }
                )

        for pinfo in product_totals.values():
            if pinfo["remaining_qty"] <= pinfo["safety_stock"]:
                low_stock_items.append(
                    {
                        **pinfo,
                        "status": "OUT_OF_STOCK" if pinfo["remaining_qty"] <= 0 else "LOW_STOCK",
                    }
                )

        order_stats = conn.execute(
            """
            SELECT COUNT(*) AS total_orders,
                   COALESCE(SUM(final_amount), 0) AS total_revenue,
                   COALESCE(SUM(discount_amount), 0) AS total_discount
            FROM orders
            WHERE order_status = 'COMPLETED'
            """
        ).fetchone()

        result: Dict[str, Any] = {
            "tool": "inventory_analytics_tool",
            "report_type": report_type,
            "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "fefo_threshold_days": FEFO_WARNING_DAYS,
            "summary": {
                "total_products": len(distinct_products),
                "total_batches": len(rows),
                "total_remaining_qty": round(total_inventory_qty, 2),
                "total_inventory_value": int(round(total_inventory_value)),
                "aging_batches_count": len(aging_batches),
                "low_stock_count": len(low_stock_items),
                "total_orders": int(order_stats["total_orders"]),
                "total_revenue": int(round(order_stats["total_revenue"])),
                "total_discount": int(round(order_stats["total_discount"])),
            },
        }

        if report_type in ("all", "expired_batches_warning"):
            result["aging_batches_over_180_days"] = aging_batches
        if report_type in ("all", "low_stock_warning"):
            result["low_stock_warnings"] = low_stock_items
        if report_type in ("all", "revenue_summary"):
            recent_orders = conn.execute(
                "SELECT * FROM orders ORDER BY created_at DESC LIMIT 10"
            ).fetchall()
            result["recent_orders"] = [dict(o) for o in recent_orders]

        return result
    finally:
        conn.close()
