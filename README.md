# OCOPTea AI — Hệ thống Trợ lý ảo Đa tác tử (Multi-Agent) Tư vấn Thương mại & Quản lý Tồn kho Đặc sản Chè OCOP Thái Nguyên

> **OCOPTea AI** — *Trợ lý Nghệ nhân & Quản trị Kho vận Thông minh cho Đặc sản Chè OCOP Thái Nguyên*

## Thông tin Đồ án Tốt nghiệp (ICTU)
* **Sinh viên thực hiện:** Tô Thị Ngọc Ánh — Mã SV: `DTC235200052` — Lớp: `CNTTK22E`
* **Giảng viên hướng dẫn:** TS. Trần Quang Quý — Khoa Công nghệ Thông tin, Trường ĐH CNTT & Truyền thông (ICTU)
* **Hướng đề tài:** H12 — Phát triển Tác tử AI (Multi-Agent System)

## Kiến trúc 5 Tầng (Hạ tầng Cloud 0đ)
1. **Tầng 1 (Presentation):** Web Client (React/HTML5) triển khai trên **Cloudflare Pages**.
2. **Tầng 2 (API Gateway):** **FastAPI (REST + SSE Streaming)** đóng gói Docker trên **Hugging Face Spaces** (16GB RAM).
3. **Tầng 3 (Orchestration):** **LangGraph StateGraph** điều phối 2 tác tử (`Sales Agent` Read-Only ↔ `Warehouse Agent` ACID Read/Write) qua `Shared Agent State` & cơ chế **Agent Handoff**.
4. **Tầng 4 (LLM & Guardrails):** **Cloudflare AI Gateway** → **Google Gemini Flash** kết hợp 4 rào chắn (nhiệt độ pha 80°C–85°C, khóa khung giá sỉ 10/15/20%, chống bán âm kho, FEFO).
5. **Tầng 5 (Hybrid Storage):** **ChromaDB** (RAG 28 SP OCOP) + **SQLite / Cloudflare D1** (4 bảng 3NF ACID) + **Supabase Storage** (ảnh & hồ sơ OCOP).

## Cấu trúc Thư mục
* `backend/` — Mã nguồn hệ thống đa tác tử (`app/core/`, `app/tools/` 4 công cụ + RAG Engine, `app/agents/` LangGraph StateGraph + Gemini/Local Demo Engine, `app/main.py` FastAPI SSE Gateway, `test_demo_flow.py`).
* `frontend/` — Giao diện Web Client 2 không gian (Khung Chat Multi-Agent Trace + Dashboard Quản trị Kho FEFO).
* `data/` — Dữ liệu gốc 28 sản phẩm Chè Thái Nguyên OCOP (`JSON`), CSDL `tea_warehouse.db` và 28 tài liệu tri thức `knowledge_docs/`.
* `doc/` — Đề cương tốt nghiệp, báo cáo chuẩn đầu ra (PI 1.1, PI 1.2, PI 1.3, PI 2.1) và sơ đồ kiến trúc hệ thống.
* `script/` — Script tự động sinh đề cương, sơ đồ kỹ thuật và xuất báo cáo Word chuẩn ICTU.

## Hướng dẫn Chạy Demo Local
```bash
# 1. Cài đặt thư viện
pip install -r requirements.txt

# 2. (Tùy chọn) Tạo file .env từ .env.example và điền GEMINI_API_KEY để dùng Gemini Flash thật
# Nếu bỏ trống, hệ thống tự chạy bằng Local Demo Engine (vẫn dùng 100% LangGraph + RAG + SQLite ACID thật)

# 3. Khởi chạy server demo
python run_demo.py
```
Truy cập trình duyệt tại **http://127.0.0.1:8000** (Giao diện Web & Dashboard) hoặc **http://127.0.0.1:8000/docs** (Swagger API).

Để chạy bộ kiểm thử tự động 8 kịch bản nghiệp vụ:
```bash
python backend/test_demo_flow.py
```
