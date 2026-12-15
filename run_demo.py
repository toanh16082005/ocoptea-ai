"""Script khởi chạy nhanh Demo Local cho OCOPTea AI.
Cách dùng: python run_demo.py
Sau đó mở trình duyệt tại: http://localhost:8000
"""
import os
import sys
import uvicorn

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

if __name__ == "__main__":
    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "8000"))
    print("=" * 64)
    print("  OCOPTea AI — Multi-Agent Demo Local")
    print(f"  Web UI & Dashboard : http://{host}:{port}")
    print(f"  Swagger API Docs   : http://{host}:{port}/docs")
    print("=" * 64)
    uvicorn.run("backend.app.main:app", host=host, port=port, reload=False)
