"""Bộ kiểm thử End-to-End cho OCOPTea AI:
Kiểm chứng toàn diện:
1. Reset DB & kiểm tra 28 SP + 5 ảnh chụp thật
2. Tư vấn RAG + Guardrail 100°C + Price Bargaining Guardrail (15%)
3. Kịch bản Multi-Turn Thực tế:
   - Lượt 1: Báo giá 4 hộp TN-BOX-SONGHY-01 (lưu vào cart)
   - Lượt 2: Nhắn "tên tô thị ngọc ánh, xã phúc trìu, số điện thoạn 0835105185" (có lỗi chính tả & viết thường)
   -> PHẢI KHÔNG gọi RAG, TỰ ĐỘNG Handoff sang Warehouse Agent, gọi create_order_tool trừ kho FEFO ACID,
      trả về Mã đơn + Batch ID + Tên/SĐT/Địa chỉ và tự xóa giỏ hàng (cart == [])!
4. Kịch bản đồng bộ cart_items từ Frontend sang Backend trên session mới tinh (chống mất ngữ cảnh)
5. Anti-Overselling ROLLBACK (đặt 500kg TN-DINH-01 -> ROLLBACK an toàn)
6. Khách hàng đăng nhập đặt đơn & xem /api/my-orders
7. SSE Streaming & React Production Build
"""
import os
import sys

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from fastapi.testclient import TestClient
from backend.app.main import app


def run_tests():
    with TestClient(app) as client:
        # 1. Reset DB qua tài khoản quản trị nội bộ
        coop_token = client.post(
            "/api/auth/login",
            json={"email": "htx@ocoptea.vn", "password": "admin123"},
        ).json()["token"]
        coop_hdr = {"Authorization": f"Bearer {coop_token}"}
        assert client.post("/api/demo/reset-db", headers=coop_hdr).status_code == 200

        prods = client.get("/api/products").json()
        assert prods["total"] == 28
        for img_path in [
            "/assets/images/hero-tea-hills.jpg",
            "/assets/images/tea-thuong-hang.jpg",
            "/assets/images/tea-truyen-thong.jpg",
            "/assets/images/tea-uop-hoa.jpg",
            "/assets/images/tea-hop-qua.jpg",
        ]:
            assert client.get(img_path).status_code == 200, img_path
        print("[PASS 1] 28 Products & 5 Photorealistic Images OK")

        # 2. RAG, Guardrail 100°C & Khóa giá sỉ
        r_rag = client.post(
            "/api/chat",
            json={"thread_id": "t_rag", "message": "Phân biệt Chè Đinh và Nõn Tôm?"},
        ).json()
        assert any(e.get("tool") == "search_thai_nguyen_tea_knowledge_tool" for e in r_rag["trace_events"])

        r_100 = client.post(
            "/api/chat",
            json={"thread_id": "t_100", "message": "Pha trà bằng nước sôi 100°C có được không?"},
        ).json()
        assert any(e.get("name") == "TEA_SOMMELIER_GUARDRAIL" for e in r_100["trace_events"])

        r_price = client.post(
            "/api/chat",
            json={"thread_id": "t_price", "message": "Báo giá sỉ 12kg Chè Móc Câu 4 sao, giảm 35% nhé?"},
        ).json()
        assert any(e.get("name") == "PRICE_BARGAINING_GUARDRAIL" for e in r_price["trace_events"])
        assert "15%" in r_price["final_response"]
        print("[PASS 2] RAG + 100°C Guardrail + 15% Price Bargaining Lock OK")

        # 3. KỊCH BẢN THỰC TẾ: Lượt 1 báo giá TN-BOX-SONGHY-01 x 4 -> Lượt 2 gửi thông tin viết thường & sai chính tả
        songhy_before = client.get("/api/products/TN-BOX-SONGHY-01").json()["batches"][0]["remaining_qty_kg"]
        turn1 = client.post(
            "/api/chat",
            json={"thread_id": "t_real_flow", "message": "Báo giá 4 hộp TN-BOX-SONGHY-01"},
        ).json()
        assert len(turn1["cart"]) == 1 and turn1["cart"][0]["product_id"] == "TN-BOX-SONGHY-01"

        turn2 = client.post(
            "/api/chat",
            json={
                "thread_id": "t_real_flow",
                "message": "tên tô thị ngọc ánh, xã phúc trìu, số điện thoạn 0835105185",
                "cart_items": turn1["cart"],
            },
        ).json()
        tools_t2 = [e.get("tool") for e in turn2["trace_events"] if e.get("type") == "tool_call"]
        assert "search_thai_nguyen_tea_knowledge_tool" not in tools_t2, f"Gọi nhầm RAG: {tools_t2}"
        assert "create_order_tool" in tools_t2, f"Không gọi create_order_tool: {turn2}"
        assert any(
            e.get("type") == "handoff" and e.get("to") == "warehouse_agent"
            for e in turn2["trace_events"]
        )
        assert turn2["last_order_result"]["status"] == "SUCCESS"
        assert turn2["last_order_result"]["customer_name"] == "Tô Thị Ngọc Ánh"
        assert turn2["last_order_result"]["customer_phone"] == "0835105185"
        assert "Phúc Trìu" in turn2["last_order_result"]["delivery_address"]
        assert turn2["cart"] == [], f"Cart chưa reset sau chốt đơn: {turn2['cart']}"
        songhy_after = client.get("/api/products/TN-BOX-SONGHY-01").json()["batches"][0]["remaining_qty_kg"]
        assert round(songhy_before - songhy_after, 2) == 4.0
        print(
            f"[PASS 3] Multi-Turn Contact -> Auto Handoff -> FEFO ACID OK | "
            f"order={turn2['last_order_result']['order_id']} | "
            f"TN-BOX-SONGHY-01: {songhy_before} -> {songhy_after}"
        )

        # 4. Kiểm tra đồng bộ cart_items từ Frontend trên session hoàn toàn mới
        sync_res = client.post(
            "/api/chat",
            json={
                "thread_id": "brand_new_session_after_reload",
                "message": "tên nguyễn minh tuấn, phường tân thịnh thái nguyên, sđt 0912345678",
                "cart_items": [{"product_id": "TN-NON-01", "quantity_kg": 5}],
            },
        ).json()
        assert sync_res["last_order_result"]["status"] == "SUCCESS"
        assert sync_res["cart"] == []
        print(f"[PASS 4] Frontend cart_items Sync + Instant Handoff OK | order={sync_res['last_order_result']['order_id']}")

        # 5. Anti-Overselling ROLLBACK (500kg TN-DINH-01)
        dinh_before = client.get("/api/products/TN-DINH-01").json()["batches"][0]["remaining_qty_kg"]
        r_over = client.post(
            "/api/chat",
            json={
                "thread_id": "t_over",
                "message": "Chốt đơn 500kg TN-DINH-01 cho Trần Quân, sđt 0988777666, địa chỉ 88 Cầu Giấy Hà Nội",
            },
        ).json()
        assert r_over["last_order_result"]["status"] == "ROLLBACK"
        assert len(r_over["last_order_result"].get("alternative_products") or []) >= 2
        assert "Gợi ý dòng Chè OCOP" in r_over["final_response"]
        assert client.get("/api/products/TN-DINH-01").json()["batches"][0]["remaining_qty_kg"] == dinh_before
        print(f"[PASS 5] Anti-Overselling ROLLBACK + OCOP Alternative Suggestions OK (TN-DINH-01 unchanged: {dinh_before}kg)")

        # 6. Khách hàng đăng nhập đặt đơn & xem /api/my-orders
        cust_token = client.post(
            "/api/auth/login",
            json={"email": "khachhang@ocoptea.vn", "password": "123456"},
        ).json()["token"]
        cust_hdr = {"Authorization": f"Bearer {cust_token}"}
        r_cust = client.post(
            "/api/chat",
            headers=cust_hdr,
            json={"thread_id": "t_cust", "message": "Chốt đơn 2kg TN-NON-01 giúp tôi"},
        ).json()
        assert r_cust["last_order_result"]["status"] == "SUCCESS"
        my_orders = client.get("/api/my-orders", headers=cust_hdr).json()
        assert my_orders["total"] >= 1
        print(f"[PASS 6] Logged-in Customer Order & My-Orders History OK (total={my_orders['total']})")

        # 7. SSE Stream & React Production Build
        sse = client.post(
            "/api/chat/stream",
            json={"thread_id": "t_sse", "message": "Tư vấn trà hoa sen", "cart_items": []},
        )
        assert sse.status_code == 200 and "event: token" in sse.text and "event: done" in sse.text
        idx = client.get("/")
        assert idx.status_code == 200 and "Chè OCOP Thái Nguyên" in idx.text
        print("[PASS 7] SSE Streaming & React Production Build OK")

        # 8. Dashboard Quản trị Kho FEFO (lọc thời gian, cờ ưu tiên FEFO, Smart Warehouse Agent actions)
        assert client.get("/api/inventory/dashboard", headers=cust_hdr).status_code == 403
        for p in ("7d", "30d", "quarter", "all"):
            dash = client.get(f"/api/inventory/dashboard?period={p}", headers=coop_hdr).json()
            assert dash["period"] == p
            assert dash["summary"]["overselling_count"] == 0
            assert dash["summary"]["total_products"] == 28
            assert dash["summary"]["low_stock_count"] >= 3
            assert dash["summary"]["total_orders"] >= 3
            assert len(dash["items"]) == 31
            assert any(it.get("is_fefo_next") is True for it in dash["items"])
            # Kiểm tra sắp xếp FEFO (expiry_date tăng dần)
            expiries = [it["expiry_date"] for it in dash["items"]]
            assert expiries == sorted(expiries), "Danh sách lô chưa được sắp xếp theo FEFO!"

        r_clear = client.post(
            "/api/chat",
            headers=coop_hdr,
            json={
                "thread_id": "coop-ops-test",
                "message": "Tạo đề xuất xả hàng ưu đãi cho lô BATCH-DINH-2026-XUAN01",
            },
        ).json()
        assert r_clear["current_agent"] == "warehouse_agent"
        assert any(e.get("tool") == "inventory_analytics_tool" for e in r_clear["trace_events"])
        assert "BATCH-DINH-2026-XUAN01" in r_clear["final_response"]

        r_roast = client.post(
            "/api/chat",
            headers=coop_hdr,
            json={
                "thread_id": "coop-ops-test",
                "message": "Lên kế hoạch sao sấy bổ sung cho các mã dưới mức tồn an toàn",
            },
        ).json()
        assert r_roast["current_agent"] == "warehouse_agent"
        assert any(e.get("tool") == "inventory_analytics_tool" for e in r_roast["trace_events"])
        print("[PASS 8] Warehouse Dashboard FEFO Period Filter + Smart Warehouse Agent Actions OK")

        # 9. Kiểm tra lưu trữ & cập nhật ảnh BLOB trực tiếp trong SQLite (products + site_media)
        import base64

        first_prod = client.get("/api/products").json()["products"][0]
        assert first_prod["image_url"].startswith(f"/api/products/{first_prod['id']}/image")
        orig_img_resp = client.get(first_prod["image_url"])
        assert orig_img_resp.status_code == 200 and orig_img_resp.headers["content-type"].startswith("image/")
        assert len(orig_img_resp.content) > 1000

        hero_resp = client.get("/api/media/hero_banner")
        assert hero_resp.status_code == 200 and hero_resp.headers["content-type"].startswith("image/")

        dinh_orig_resp = client.get("/api/products/TN-DINH-01/image")
        assert dinh_orig_resp.status_code == 200 and len(dinh_orig_resp.content) > 1000

        # Ảnh PNG 1x1 mẫu để test upload BLOB vào SQLite & kiểm tra RBAC
        tiny_png_b64 = (
            "data:image/png;base64,"
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
        )
        assert (
            client.post(
                "/api/products/TN-DINH-01/image",
                headers=cust_hdr,
                json={"image_base64": tiny_png_b64},
            ).status_code
            == 403
        )
        up_res = client.post(
            "/api/products/TN-DINH-01/image",
            headers=coop_hdr,
            json={"image_base64": tiny_png_b64},
        )
        assert up_res.status_code == 200 and up_res.json()["image_mime"] == "image/png"
        check_new = client.get("/api/products/TN-DINH-01/image")
        assert check_new.status_code == 200 and check_new.headers["content-type"] == "image/png"

        # Khôi phục lại ảnh gốc đúng của TN-DINH-01 sau khi test upload
        orig_b64 = "data:image/jpeg;base64," + base64.b64encode(dinh_orig_resp.content).decode("ascii")
        assert (
            client.post(
                "/api/products/TN-DINH-01/image",
                headers=coop_hdr,
                json={"image_base64": orig_b64},
            ).status_code
            == 200
        )
        print("[PASS 9] SQLite BLOB Product & Hero Image Storage + Upload RBAC OK")

        # 10. Kiểm tra các Endpoint chuẩn hóa Dual-Runtime (/api/health, /api/batches, /api/analytics, POST/PATCH /api/orders)
        h = client.get("/api/health").json()
        assert h["status"] == "ok" and h["runtime"] == "local_fastapi" and h["rag_backend"] == "chromadb"
        b = client.get("/api/batches").json()
        assert b["total"] == 31 and any(x["is_fefo_next"] for x in b["batches"])
        an = client.get("/api/analytics?period=all", headers=coop_hdr).json()
        assert len(an.get("daily_revenue") or []) >= 1
        ord_res = client.post(
            "/api/orders",
            json={
                "customer_name": "Hoàng Gia Bảo",
                "phone": "0911223344",
                "address": "18 Lý Thái Tổ, Hà Nội",
                "items": [{"product_id": "TN-NON-02", "quantity": 5.0}],
            },
        )
        assert ord_res.status_code == 200 and ord_res.json()["status"] == "SUCCESS"
        new_oid = ord_res.json()["order_id"]
        patch_res = client.patch(
            f"/api/orders/{new_oid}",
            headers=coop_hdr,
            json={"is_read": True},
        )
        assert patch_res.status_code == 200 and patch_res.json()["is_read"] is True
        chat_meta = client.post(
            "/api/chat",
            json={"thread_id": "dual_check", "message": "Giới thiệu Trà Sen Bách Diệp"},
        ).json()
        assert "active_agent" in chat_meta and "reasoning_steps" in chat_meta and "tool_calls" in chat_meta
        print("[PASS 10] Dual-Runtime Standardized Endpoints (/api/health, /api/batches, /api/analytics, POST/PATCH /api/orders) OK")

        # Khôi phục DB sạch cho người dùng demo
        client.post("/api/demo/reset-db", headers=coop_hdr)
        print("\n>>> ALL 10 END-TO-END TESTS PASSED! <<<")


if __name__ == "__main__":
    run_tests()
