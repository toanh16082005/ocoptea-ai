"""Script đánh giá định lượng tự động 40 kịch bản chuẩn PI 4.1 (CLO 4) cho OCOPTea AI.
Đo 4 chỉ số bắt buộc theo Đề cương Khóa luận Tốt nghiệp H12:
  1. Tool Selection Accuracy >= 90%
  2. Agent Handoff Accuracy  >= 95%
  3. Data Integrity           = 100%
  4. Task Success Rate       >= 90%

Xuất kết quả:
  - data/eval_results/eval_report.json (dữ liệu chi tiết 40 kịch bản + câu trả lời thực tế)
  - data/eval_results/eval_summary.md  (bảng tổng hợp 4 chỉ số + danh sách 40 câu hỏi & trả lời để kiểm tra)
"""
import json
import os
import sys
import time
from datetime import datetime
from typing import Any, Dict, List

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from fastapi.testclient import TestClient
from backend.app.core.database import get_connection
from backend.app.main import app

DATASET_PATH = os.path.join(ROOT_DIR, "data", "eval_dataset_40.json")
RESULTS_DIR = os.path.join(ROOT_DIR, "data", "eval_results")


def _get_product_total_qty(product_id: str) -> float:
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT COALESCE(SUM(remaining_qty_kg), 0) AS qty FROM batches WHERE product_id = ?",
            (product_id,),
        ).fetchone()
        return round(float(row["qty"]), 2)
    finally:
        conn.close()


def _has_negative_stock() -> bool:
    conn = get_connection()
    try:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM batches WHERE remaining_qty_kg < 0").fetchone()
        return int(row["cnt"]) > 0
    finally:
        conn.close()


def run_evaluation() -> Dict[str, Any]:
    with open(DATASET_PATH, "r", encoding="utf-8") as f:
        dataset = json.load(f)

    cases: List[Dict[str, Any]] = dataset["test_cases"]
    os.makedirs(RESULTS_DIR, exist_ok=True)

    results: List[Dict[str, Any]] = []

    with TestClient(app) as client:
        # Đăng nhập 2 tài khoản mẫu cho kịch bản RBAC
        coop_token = client.post(
            "/api/auth/login",
            json={"email": "htx@ocoptea.vn", "password": "admin123"},
        ).json()["token"]
        coop_hdr = {"Authorization": f"Bearer {coop_token}"}

        cust_token = client.post(
            "/api/auth/login",
            json={"email": "khachhang@ocoptea.vn", "password": "123456"},
        ).json()["token"]
        cust_hdr = {"Authorization": f"Bearer {cust_token}"}

        # Reset DB sạch trước khi chạy toàn bộ 40 kịch bản
        assert client.post("/api/demo/reset-db", headers=coop_hdr).status_code == 200

        for idx, tc in enumerate(cases, start=1):
            role = tc.get("role", "guest")
            headers = coop_hdr if role == "coop_admin" else (cust_hdr if role == "customer" else {})
            thread_id = f"eval_{tc['id'].lower()}_{idx}"

            pid = tc.get("expected_product_id")
            qty_before = _get_product_total_qty(pid) if (tc.get("check_db_integrity") and pid) else None

            t0 = time.perf_counter()
            cart_sync: List[Dict[str, Any]] = []
            last_resp: Dict[str, Any] = {}
            all_tools: List[str] = []
            all_guardrails: List[str] = []
            handoff_happened = False

            for turn_text in tc["turns"]:
                r = client.post(
                    "/api/chat",
                    headers=headers,
                    json={
                        "thread_id": thread_id,
                        "message": turn_text,
                        "cart_items": cart_sync,
                    },
                )
                assert r.status_code == 200, f"{tc['id']} HTTP {r.status_code}: {r.text}"
                last_resp = r.json()
                cart_sync = last_resp.get("cart") or []

                for ev in last_resp.get("trace_events", []):
                    if ev.get("type") == "tool_call" and ev.get("tool"):
                        all_tools.append(ev["tool"])
                    elif ev.get("type") == "guardrail" and ev.get("name"):
                        all_guardrails.append(ev["name"])
                    elif ev.get("type") == "handoff" and ev.get("to") == "warehouse_agent":
                        handoff_happened = True

            latency_ms = round((time.perf_counter() - t0) * 1000.0, 1)
            final_text = last_resp.get("final_response", "")
            final_lower = final_text.lower()

            # 1. Đánh giá Tool Selection
            exp_tool = tc.get("expected_tool")
            if exp_tool is not None:
                tool_applicable = True
                tool_ok = exp_tool in all_tools
            else:
                tool_applicable = False
                # Với kịch bản không yêu cầu tool (bẫy 100°C / RBAC / OOS), không được gọi nhầm create_order_tool / inventory_analytics_tool
                tool_ok = ("create_order_tool" not in all_tools) and ("inventory_analytics_tool" not in all_tools)

            # 2. Đánh giá Agent Handoff
            exp_handoff = bool(tc.get("expected_handoff"))
            handoff_ok = (handoff_happened == exp_handoff)

            # 3. Đánh giá Guardrail (nếu kịch bản yêu cầu)
            exp_guard = tc.get("expected_guardrail")
            guardrail_ok = True if not exp_guard else (exp_guard in all_guardrails)

            # 4. Đánh giá Nội dung câu trả lời
            must_any = tc.get("must_contain_any") or []
            must_not = tc.get("must_not_contain") or []
            content_any_ok = True if not must_any else any(k.lower() in final_lower for k in must_any)
            content_not_ok = all(k.lower() not in final_lower for k in must_not)
            content_ok = content_any_ok and content_not_ok

            # 5. Đánh giá Data Integrity (SQLite ACID + Anti-Overselling)
            db_ok = True
            qty_after = None
            order_status_actual = (last_resp.get("last_order_result") or {}).get("status")
            if tc.get("check_db_integrity") and pid is not None and qty_before is not None:
                qty_after = _get_product_total_qty(pid)
                expected_delta = float(tc.get("expected_deduct_qty", 0.0))
                actual_delta = round(qty_before - qty_after, 2)
                exp_status = tc.get("expected_order_status")
                status_ok = (order_status_actual == exp_status) if exp_status else True
                db_ok = (actual_delta == round(expected_delta, 2)) and (not _has_negative_stock()) and status_ok

            task_ok = tool_ok and handoff_ok and guardrail_ok and content_ok and db_ok

            failure_reasons = []
            if not tool_ok:
                failure_reasons.append(f"Tool mismatch (expected={exp_tool}, actual={all_tools})")
            if not handoff_ok:
                failure_reasons.append(f"Handoff mismatch (expected={exp_handoff}, actual={handoff_happened})")
            if not guardrail_ok:
                failure_reasons.append(f"Guardrail missing (expected={exp_guard}, actual={all_guardrails})")
            if not content_ok:
                failure_reasons.append(f"Content check failed (any={content_any_ok}, not={content_not_ok})")
            if not db_ok:
                failure_reasons.append(
                    f"DB integrity failed (before={qty_before}, after={qty_after}, order_status={order_status_actual})"
                )

            results.append(
                {
                    "id": tc["id"],
                    "group": tc["group"],
                    "title": tc["title"],
                    "role": role,
                    "turns": tc["turns"],
                    "actual_response": final_text,
                    "actual_tools": all_tools,
                    "actual_guardrails": all_guardrails,
                    "actual_handoff": handoff_happened,
                    "order_status": order_status_actual,
                    "qty_before": qty_before,
                    "qty_after": qty_after,
                    "latency_ms": latency_ms,
                    "tool_applicable": tool_applicable,
                    "tool_ok": tool_ok,
                    "handoff_ok": handoff_ok,
                    "guardrail_ok": guardrail_ok,
                    "content_ok": content_ok,
                    "db_checked": bool(tc.get("check_db_integrity")),
                    "db_ok": db_ok,
                    "task_ok": task_ok,
                    "failure_reasons": failure_reasons,
                }
            )

        # Khôi phục lại DB sạch sau khi chạy đánh giá
        client.post("/api/demo/reset-db", headers=coop_hdr)

    # Tính 4 chỉ số tổng hợp PI 4.1
    tool_cases = [r for r in results if r["tool_applicable"]]
    tool_acc = round(100.0 * sum(1 for r in tool_cases if r["tool_ok"]) / max(len(tool_cases), 1), 2)
    handoff_acc = round(100.0 * sum(1 for r in results if r["handoff_ok"]) / len(results), 2)
    db_cases = [r for r in results if r["db_checked"]]
    data_integrity = round(100.0 * sum(1 for r in db_cases if r["db_ok"]) / max(len(db_cases), 1), 2)
    task_success = round(100.0 * sum(1 for r in results if r["task_ok"]) / len(results), 2)
    avg_latency = round(sum(r["latency_ms"] for r in results) / len(results), 1)

    summary = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "total_cases": len(results),
        "metrics": {
            "tool_selection_accuracy": tool_acc,
            "agent_handoff_accuracy": handoff_acc,
            "data_integrity": data_integrity,
            "task_success_rate": task_success,
            "avg_latency_ms": avg_latency,
        },
        "passed_cases": sum(1 for r in results if r["task_ok"]),
        "failed_cases": sum(1 for r in results if not r["task_ok"]),
        "results": results,
    }

    json_out = os.path.join(RESULTS_DIR, "eval_report.json")
    with open(json_out, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)

    # Xuất báo cáo Markdown sẵn sàng kiểm tra & đưa vào Chương 4
    md_lines = [
        "# BÁO CÁO KẾT QUẢ THỰC NGHIỆM 40 KỊCH BẢN (CHUẨN PI 4.1 — OCOPTea AI)",
        f"*Thời điểm chạy:* `{summary['generated_at']}` | *Tổng số kịch bản:* **{summary['total_cases']}** | *Đạt:* **{summary['passed_cases']}/{summary['total_cases']}**",
        "",
        "## 1. Bảng Tổng hợp 4 Chỉ số Định lượng (PI 4.1)",
        "",
        "| Chỉ số đánh giá | Mục tiêu Đề cương | Kết quả Thực nghiệm | Đánh giá |",
        "|---|---:|---:|:---:|",
        f"| **Tool Selection Accuracy** | ≥ 90.0% | **{tool_acc}%** ({sum(1 for r in tool_cases if r['tool_ok'])}/{len(tool_cases)}) | {'✅ ĐẠT' if tool_acc >= 90 else '❌ CHƯA ĐẠT'} |",
        f"| **Agent Handoff Accuracy** | ≥ 95.0% | **{handoff_acc}%** ({sum(1 for r in results if r['handoff_ok'])}/{len(results)}) | {'✅ ĐẠT' if handoff_acc >= 95 else '❌ CHƯA ĐẠT'} |",
        f"| **Data Integrity (SQLite ACID + FEFO)** | = 100.0% | **{data_integrity}%** ({sum(1 for r in db_cases if r['db_ok'])}/{len(db_cases)}) | {'✅ ĐẠT' if data_integrity == 100 else '❌ CHƯA ĐẠT'} |",
        f"| **Task Success Rate** | ≥ 90.0% | **{task_success}%** ({summary['passed_cases']}/{len(results)}) | {'✅ ĐẠT' if task_success >= 90 else '❌ CHƯA ĐẠT'} |",
        f"| **Độ trễ phản hồi trung bình (Latency)** | — | **{avg_latency} ms** | ℹ️ Tham khảo |",
        "",
        "## 2. Thống kê Chi tiết theo 6 Nhóm Kịch bản",
        "",
        "| Nhóm | Tổng số | Đạt (PASS) | Tỷ lệ |",
        "|---|---:|---:|---:|",
    ]

    groups_order = list(dataset["metadata"]["groups"].keys())
    for g in groups_order:
        g_rows = [r for r in results if r["group"] == g]
        g_pass = sum(1 for r in g_rows if r["task_ok"])
        g_pct = round(100.0 * g_pass / max(len(g_rows), 1), 1)
        md_lines.append(f"| `{g}` — {dataset['metadata']['groups'][g]} | {len(g_rows)} | {g_pass} | **{g_pct}%** |")

    md_lines.extend(["", "## 3. Chi tiết 40 Câu hỏi & Câu trả lời Thực tế (Để rà soát)", ""])
    for r in results:
        status_icon = "✅ PASS" if r["task_ok"] else "❌ FAIL"
        md_lines.append(f"### {r['id']} [{status_icon}] — {r['title']}")
        md_lines.append(
            f"- **Nhóm:** `{r['group']}` | **Vai trò:** `{r['role']}` | **Tools:** `{r['actual_tools']}` | "
            f"**Handoff:** `{r['actual_handoff']}` | **Guardrails:** `{r['actual_guardrails']}` | **Latency:** `{r['latency_ms']} ms`"
        )
        if r["db_checked"]:
            md_lines.append(
                f"- **Kiểm tra SQLite ACID:** Tồn trước `{r['qty_before']}` → Tồn sau `{r['qty_after']}` | Trạng thái đơn: `{r['order_status']}`"
            )
        if r["failure_reasons"]:
            md_lines.append(f"- **Lý do FAIL:** `{'; '.join(r['failure_reasons'])}`")
        for i, t in enumerate(r["turns"], start=1):
            md_lines.append(f"- **Câu hỏi (Lượt {i}):** {t}")
        snippet = r["actual_response"].replace("\n", "\n  > ")
        md_lines.append(f"- **Câu trả lời hệ thống:**\n  > {snippet}")
        md_lines.append("")

    md_out = os.path.join(RESULTS_DIR, "eval_summary.md")
    with open(md_out, "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines))

    print("=" * 68)
    print(f"OCOPTea AI — PI 4.1 EVALUATION COMPLETE ({summary['passed_cases']}/{summary['total_cases']} PASSED)")
    print(f"  1. Tool Selection Accuracy : {tool_acc}% (target >= 90%)")
    print(f"  2. Agent Handoff Accuracy  : {handoff_acc}% (target >= 95%)")
    print(f"  3. Data Integrity (ACID)   : {data_integrity}% (target = 100%)")
    print(f"  4. Task Success Rate       : {task_success}% (target >= 90%)")
    print(f"  Avg Latency                : {avg_latency} ms")
    print("=" * 68)
    failed = [r for r in results if not r["task_ok"]]
    if failed:
        print("FAILED CASES:")
        for r in failed:
            print(f"  - {r['id']}: {'; '.join(r['failure_reasons'])}")
    return summary


if __name__ == "__main__":
    run_evaluation()
