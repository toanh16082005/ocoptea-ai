import os
import subprocess
from PIL import Image, ImageChops

BASE_DIR = r"d:\Đồ Án Tốt Nghiệp"
IMG_DIR = os.path.join(BASE_DIR, "doc", "images")
SCRATCH_DIR = os.path.join(BASE_DIR, "script", "_diagram_html")
os.makedirs(IMG_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)

CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
if not os.path.exists(CHROME_PATH):
    CHROME_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

HTML_ARCH_5_LAYERS = r"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Segoe UI', 'Arial', sans-serif;
    background: #ffffff;
    width: 1400px;
    padding: 28px 32px;
    color: #1e293b;
  }
  .canvas {
    border: 2px solid #cbd5e1;
    border-radius: 14px;
    padding: 24px 26px 22px 26px;
    background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
  }
  .header {
    text-align: center;
    margin-bottom: 18px;
  }
  .header h1 {
    font-size: 22px;
    font-weight: 800;
    color: #0f3d2e;
    letter-spacing: 0.4px;
    text-transform: uppercase;
  }
  .header p {
    font-size: 13.5px;
    color: #475569;
    margin-top: 4px;
    font-weight: 500;
  }

  .layer {
    position: relative;
    border-radius: 10px;
    padding: 13px 16px 14px 16px;
    border: 1.8px solid;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .layer-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .layer-title {
    font-size: 14px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .badge {
    font-size: 11px;
    font-weight: 700;
    padding: 2px 9px;
    border-radius: 999px;
    color: #fff;
  }
  .tech-tag {
    font-size: 11.5px;
    font-weight: 600;
    padding: 3px 10px;
    border-radius: 6px;
    background: rgba(255,255,255,0.85);
    border: 1px solid rgba(0,0,0,0.1);
  }

  /* Colors per layer */
  .l1 { background: #eff6ff; border-color: #3b82f6; }
  .l1 .layer-title { color: #1d4ed8; }
  .l1 .badge { background: #2563eb; }

  .l2 { background: #f0f9ff; border-color: #0284c7; }
  .l2 .layer-title { color: #0369a1; }
  .l2 .badge { background: #0284c7; }

  .l3 { background: #ecfdf5; border-color: #059669; }
  .l3 .layer-title { color: #047857; }
  .l3 .badge { background: #059669; }

  .l4 { background: #fff7ed; border-color: #ea580c; }
  .l4 .layer-title { color: #c2410c; }
  .l4 .badge { background: #ea580c; }

  .l5 { background: #faf5ff; border-color: #7c3aed; }
  .l5 .layer-title { color: #6d28d9; }
  .l5 .badge { background: #7c3aed; }

  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }
  .grid-4 { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 10px; }

  .box {
    background: #ffffff;
    border: 1.3px solid #cbd5e1;
    border-radius: 8px;
    padding: 10px 12px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  }
  .box h3 {
    font-size: 13px;
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 4px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .box p, .box li {
    font-size: 11.8px;
    line-height: 1.42;
    color: #334155;
  }
  .box ul {
    padding-left: 15px;
    margin-top: 2px;
  }
  .pill {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 4px;
    text-transform: uppercase;
  }
  .pill-blue { background: #dbeafe; color: #1e40af; }
  .pill-green { background: #d1fae5; color: #065f46; }
  .pill-amber { background: #fef3c7; color: #92400e; }
  .pill-red { background: #fee2e2; color: #991b1b; }
  .pill-purple { background: #ede9fe; color: #5b21b6; }
  .pill-orange { background: #ffedd5; color: #9a3412; }

  .connector {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 30px;
    position: relative;
  }
  .connector-label {
    background: #ffffff;
    border: 1.2px solid #94a3b8;
    border-radius: 999px;
    padding: 2px 14px;
    font-size: 11.2px;
    font-weight: 700;
    color: #334155;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .arrow-down {
    color: #0284c7;
    font-weight: 900;
    font-size: 13px;
  }

  /* Special styling inside Layer 3 (Orchestrator) */
  .state-bar {
    background: #f0fdf4;
    border: 1.4px dashed #10b981;
    border-radius: 8px;
    padding: 8px 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11.8px;
  }
  .state-bar strong { color: #065f46; }
  .agent-row {
    display: grid;
    grid-template-columns: 1fr 165px 1fr;
    gap: 10px;
    align-items: stretch;
  }
  .agent-sales {
    border: 1.8px solid #10b981;
    background: #ffffff;
  }
  .agent-warehouse {
    border: 1.8px solid #0d9488;
    background: #ffffff;
  }
  .handoff-bridge {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    background: #fefce8;
    border: 1.5px solid #eab308;
    border-radius: 8px;
    padding: 8px 6px;
    text-align: center;
  }
  .handoff-bridge .h-title {
    font-size: 11.5px;
    font-weight: 800;
    color: #854d0e;
    margin-bottom: 3px;
  }
  .handoff-bridge .h-arrow {
    font-size: 18px;
    font-weight: 900;
    color: #ca8a04;
    line-height: 1.1;
  }
  .handoff-bridge .h-sub {
    font-size: 10.5px;
    color: #713f12;
    line-height: 1.3;
    margin-top: 3px;
  }
  .tool-chip {
    display: inline-block;
    font-family: 'Consolas', monospace;
    font-size: 10.6px;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    color: #0f172a;
    padding: 2px 6px;
    border-radius: 4px;
    margin-top: 4px;
    margin-right: 4px;
  }

  /* Layer 4+5 split or stacked */
  .dual-bottom {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0;
  }

  .storage-card-d1 { border-top: 3.5px solid #f97316; }
  .storage-card-r2 { border-top: 3.5px solid #ea580c; }
  .storage-card-chroma { border-top: 3.5px solid #7c3aed; }

  .footer-note {
    margin-top: 12px;
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #64748b;
    border-top: 1px solid #e2e8f0;
    padding-top: 8px;
  }
</style>
</head>
<body>
<div class="canvas">
  <div class="header">
    <h1>SƠ ĐỒ KIẾN TRÚC TỔNG THỂ HỆ THỐNG ĐA TÁC TỬ 5 TẦNG (LAYERED MULTI-AGENT ARCHITECTURE)</h1>
    <p>Hệ thống Trợ lý ảo Đa tác tử Tư vấn Thương mại &amp; Quản lý Tồn kho Chè OCOP Thái Nguyên (Hạ tầng Cloud 0đ: Cloudflare Pages/D1/AI Gateway + HF Spaces + Supabase)</p>
  </div>

  <!-- LAYER 1 -->
  <div class="layer l1">
    <div class="layer-head">
      <div class="layer-title"><span class="badge">TẦNG 1</span> TẦNG TRÌNH DIỄN (PRESENTATION LAYER — WEB CLIENT)</div>
      <div class="tech-tag">React / HTML5 • Hosting: Cloudflare Pages (Edge CDN — 0đ)</div>
    </div>
    <div class="grid-2">
      <div class="box">
        <h3>Khung Chat Khách Hàng (Customer Tea Consultation UI) <span class="pill pill-blue">Front-Office</span></h3>
        <ul>
          <li>Tương tác ngôn ngữ tự nhiên 24/7, hiển thị luồng gõ chữ thời gian thực (SSE Streaming).</li>
          <li>Hiển thị trực quan Nhật ký suy luận (<em>Agent Thought &amp; Tool Calls</em>), ảnh sản phẩm &amp; chứng nhận OCOP từ Supabase Storage.</li>
        </ul>
      </div>
      <div class="box">
        <h3>Dashboard Quản Trị HTX (Warehouse &amp; FEFO Dashboard) <span class="pill pill-blue">Back-Office</span></h3>
        <ul>
          <li>Giám sát tồn kho theo mẻ sao sấy (Batch), vụ mùa (Vụ Xuân, Vụ Thu) và hạn sử dụng FEFO.</li>
          <li>Cảnh báo sớm lô lưu kho &gt; 180 ngày (suy giảm hương cốm), sản phẩm dưới ngưỡng an toàn (Safety Stock) &amp; doanh thu.</li>
        </ul>
      </div>
    </div>
  </div>

  <div class="connector">
    <div class="connector-label"><span class="arrow-down">▼ ▲</span> Giao thức HTTPS — REST API &amp; Server-Sent Events (SSE: agent_status, tool_call, handoff, token, done)</div>
  </div>

  <!-- LAYER 2 -->
  <div class="layer l2">
    <div class="layer-head">
      <div class="layer-title"><span class="badge">TẦNG 2</span> TẦNG CỔNG DỊCH VỤ API (API GATEWAY LAYER)</div>
      <div class="tech-tag">FastAPI (Python Async) • Docker: Hugging Face Spaces (16GB RAM — 0đ)</div>
    </div>
    <div class="grid-3">
      <div class="box">
        <h3>SSE Streaming Endpoint</h3>
        <p><code>POST /api/chat/stream</code> — Đẩy sự kiện thời gian thực từ LangGraph về trình duyệt không bị nghẽn.</p>
      </div>
      <div class="box">
        <h3>Warehouse &amp; Product REST APIs</h3>
        <p><code>GET /api/inventory/dashboard</code>, <code>GET /api/orders</code>, <code>GET /api/products/{id}</code>, <code>GET /health</code>.</p>
      </div>
      <div class="box">
        <h3>Validation &amp; Session Manager</h3>
        <p>Kiểm duyệt đầu vào/ra bằng <strong>Pydantic BaseModel</strong>; quản lý phiên hội thoại theo <code>thread_id</code> &amp; CORS.</p>
      </div>
    </div>
  </div>

  <div class="connector">
    <div class="connector-label"><span class="arrow-down">▼ ▲</span> Chuyển tiếp ngữ cảnh phiên (thread_id) &amp; Thông điệp người dùng vào Đồ thị Trạng thái</div>
  </div>

  <!-- LAYER 3 -->
  <div class="layer l3">
    <div class="layer-head">
      <div class="layer-title"><span class="badge">TẦNG 3</span> TẦNG ĐIỀU PHỐI ĐA TÁC TỬ (MULTI-AGENT ORCHESTRATION LAYER)</div>
      <div class="tech-tag">LangGraph Directed StateGraph • Checkpointer Memory</div>
    </div>

    <div class="state-bar">
      <div><strong>Shared Agent State (TypedDict):</strong> <code>messages</code> (lịch sử) • <code>current_agent</code> • <code>cart</code> (giỏ hàng) • <code>customer</code> (Tên, SĐT, ĐC) • <code>handoff_context</code> • <code>last_order_result</code></div>
      <div><span class="pill pill-red">Recursion Guard: turn_count ≤ 10</span></div>
    </div>

    <div class="agent-row">
      <div class="box agent-sales">
        <h3>1. Sales &amp; Consultation Agent <span class="pill pill-green">READ-ONLY</span></h3>
        <p><strong>Vai trò:</strong> Nghệ nhân thẩm trà (Tea Sommelier) tư vấn 28 SP Chè OCOP, hướng dẫn pha chuẩn 80°C–85°C, đàm phán giá sỉ bậc thang (5/10/20kg).</p>
        <div>
          <span class="tool-chip">Tool 1: search_thai_nguyen_tea_knowledge_tool</span>
          <span class="tool-chip">Tool 2: check_inventory_and_price_tool</span>
        </div>
      </div>

      <div class="handoff-bridge">
        <div class="h-title">CONDITIONAL ROUTER</div>
        <div class="h-arrow">⇄</div>
        <div class="h-title">AGENT HANDOFF</div>
        <div class="h-sub">Đủ Tên, SĐT, ĐC + Giỏ hàng<br>→ Chuyển Thủ kho chốt đơn<br>Xong đơn → Trả lại Sales</div>
      </div>

      <div class="box agent-warehouse">
        <h3>2. Smart Warehouse Agent <span class="pill pill-amber">ACID READ/WRITE</span></h3>
        <p><strong>Vai trò:</strong> Quản đốc kho số (Virtual Warehouse Manager) chốt đơn nguyên tử ACID, xuất kho FEFO (tách lô tự động), báo cáo tồn kho &gt; 180 ngày.</p>
        <div>
          <span class="tool-chip">Tool 3: create_order_tool (ACID + FEFO)</span>
          <span class="tool-chip">Tool 4: inventory_analytics_tool</span>
        </div>
      </div>
    </div>
  </div>

  <div class="connector">
    <div class="connector-label"><span class="arrow-down">▼ ▲</span> Suy luận Ngôn ngữ &amp; Function Calling (Tầng 4) &nbsp;&nbsp;|&nbsp;&nbsp; Thực thi Truy vấn RAG, Giao dịch SQL &amp; Media URL (Tầng 5)</div>
  </div>

  <!-- LAYER 4 -->
  <div class="layer l4">
    <div class="layer-head">
      <div class="layer-title"><span class="badge">TẦNG 4</span> TẦNG LÕI TRÍ TUỆ NHÂN TẠO &amp; RÀO CHẮN (COGNITIVE LLM &amp; GUARDRAILS LAYER)</div>
      <div class="tech-tag">Cloudflare AI Gateway (Cache &amp; Log — 0đ) → Google AI Studio (Gemini Flash)</div>
    </div>
    <div class="grid-4">
      <div class="box">
        <h3>Cloudflare AI Gateway &amp; LLM <span class="pill pill-orange">AI Cloud</span></h3>
        <p><strong>Gateway:</strong> Cache câu hỏi lặp, thống kê token.<br><strong>LLM:</strong> Google Gemini Flash (Free Tier) / GPT-4o-mini.</p>
      </div>
      <div class="box">
        <h3>Tea Sommelier Guardrail</h3>
        <p>Bắt buộc nhắc nước pha <strong>80°C–85°C</strong> (hãm 35–45s). Cấm tuyệt đối nước sôi 100°C làm cháy chè, đỏ nước.</p>
      </div>
      <div class="box">
        <h3>Price &amp; Access Guardrail</h3>
        <p>Khóa cứng khung chiết khấu (5kg: 10%, 10kg: 15%, 20kg: 20%). Khóa quyền ghi CSDL đối với Sales Agent.</p>
      </div>
      <div class="box">
        <h3>ACID &amp; FEFO Guardrail</h3>
        <p>Chống bán âm kho (ROLLBACK khi thiếu hàng). Ưu tiên trừ lô <code>expiry_date</code> gần nhất còn hạn.</p>
      </div>
    </div>
  </div>

  <div class="connector">
    <div class="connector-label"><span class="arrow-down">▼ ▲</span> Thực thi Bộ 04 Công cụ Cốt lõi (Cosine Similarity Search • SQLite/D1 ACID Transactions • Supabase Storage API)</div>
  </div>

  <!-- LAYER 5 -->
  <div class="layer l5">
    <div class="layer-head">
      <div class="layer-title"><span class="badge">TẦNG 5</span> TẦNG LƯU TRỮ DỮ LIỆU LAI &amp; ĐÁM MÂY (HYBRID STORAGE &amp; CLOUD EDGE LAYER)</div>
      <div class="tech-tag">ChromaDB + SQLite / Cloudflare D1 + Supabase Storage (100% Free — Không cần thẻ)</div>
    </div>
    <div class="grid-3">
      <div class="box storage-card-chroma">
        <h3>Vector Database — ChromaDB <span class="pill pill-purple">RAG</span></h3>
        <ul>
          <li>Lưu vector nhúng (Embeddings) của <strong>28 file tri thức OCOP</strong> (<code>knowledge_docs/</code>) chạy trong 16GB RAM.</li>
          <li>Lọc cứng theo Metadata (<code>category</code>, <code>ocop_rating</code>, <code>origin</code>) + Cosine Similarity.</li>
        </ul>
      </div>
      <div class="box storage-card-d1">
        <h3>SQLite / Cloudflare D1 <span class="pill pill-orange">ACID Edge SQL</span></h3>
        <ul>
          <li><strong>4 bảng 3NF:</strong> <code>products</code>, <code>batches</code>, <code>orders</code>, <code>order_items</code> + Index FEFO.</li>
          <li>Local (<code>tea_warehouse.db</code>) đồng bộ 100% lên <strong>Cloudflare D1</strong> (5M reads/ngày, 0đ, không cần thẻ).</li>
        </ul>
      </div>
      <div class="box storage-card-r2">
        <h3>Supabase Storage <span class="pill pill-green">Object Store</span></h3>
        <ul>
          <li>Lưu ảnh sắc nét 28 dòng chè (<code>/products/</code>), bản scan PDF chứng nhận OCOP &amp; hóa đơn xuất kho.</li>
          <li>Gói Free <strong>1GB lưu trữ + 5GB băng thông/tháng</strong>, API Python đơn giản, <strong>0 cần thẻ quốc tế</strong>.</li>
        </ul>
      </div>
    </div>
  </div>

  <div class="footer-note">
    <span><strong>Hình 2.1:</strong> Kiến trúc tổng thể hệ thống đa tác tử 5 tầng (Cloudflare Pages/D1/AI Gateway + Hugging Face Spaces + Supabase Storage)</span>
    <span>Đồ án Tốt nghiệp ICTU — SV: Tô Thị Ngọc Ánh (DTC235200052) — Chuẩn đầu ra PI 2.1</span>
  </div>
</div>
</body>
</html>
"""

HTML_SEQUENCE = r"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Segoe UI', 'Arial', sans-serif;
    background: #ffffff;
    width: 1400px;
    padding: 26px 30px;
    color: #1e293b;
  }
  .canvas {
    border: 2px solid #cbd5e1;
    border-radius: 14px;
    padding: 22px 24px 18px 24px;
    background: #ffffff;
  }
  .header {
    text-align: center;
    margin-bottom: 14px;
  }
  .header h1 {
    font-size: 21px;
    font-weight: 800;
    color: #0f3d2e;
    text-transform: uppercase;
  }
  .header p {
    font-size: 13px;
    color: #475569;
    margin-top: 4px;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .footer-note {
    margin-top: 10px;
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #64748b;
    border-top: 1px solid #e2e8f0;
    padding-top: 8px;
  }
</style>
</head>
<body>
<div class="canvas">
  <div class="header">
    <h1>BIỂU ĐỒ TUẦN TỰ (SEQUENCE DIAGRAM) — LUỒNG TƯ VẤN, AGENT HANDOFF &amp; CHỐT ĐƠN ACID</h1>
    <p>Minh họa kịch bản thực tế: Khách hàng hỏi mua sỉ 15kg Chè Nõn Tôm Tân Cương, nhận báo giá chiết khấu 15% và chốt đơn trừ kho FEFO</p>
  </div>

  <svg viewBox="0 0 1340 820" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id="arrowBlue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#1d4ed8"/>
      </marker>
      <marker id="arrowGreen" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#047857"/>
      </marker>
      <marker id="arrowAmber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#b45309"/>
      </marker>
      <marker id="arrowPurple" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#6d28d9"/>
      </marker>
      <marker id="arrowGray" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
      </marker>
    </defs>

    <!-- Phase background bands -->
    <rect x="12" y="74" width="1316" height="278" rx="8" fill="#f0fdf4" stroke="#bbf7d0" stroke-width="1.2"/>
    <text x="24" y="96" font-size="12" font-weight="800" fill="#166534">GIAI ĐOẠN 1: TƯ VẤN THẨM TRÀ (RAG) &amp; BÁO GIÁ SỈ BẬC THANG (SALES AGENT — READ-ONLY)</text>

    <rect x="12" y="366" width="1316" height="145" rx="8" fill="#fefce8" stroke="#fde047" stroke-width="1.2"/>
    <text x="24" y="388" font-size="12" font-weight="800" fill="#854d0e">GIAI ĐOẠN 2: CHỐT ĐƠN &amp; KÍCH HOẠT CHUYỂN GIAO TÁC TỬ (AGENT HANDOFF QUA SHARED STATE)</text>

    <rect x="12" y="525" width="1316" height="275" rx="8" fill="#faf5ff" stroke="#d8b4fe" stroke-width="1.2"/>
    <text x="24" y="547" font-size="12" font-weight="800" fill="#6b21a8">GIAI ĐOẠN 3: TRỪ KHO FEFO QUA GIAO DỊCH ACID (SQLITE / D1) &amp; PHẢN HỒI SSE STREAMING</text>

    <!-- Lifelines (6 actors) -->
    <!-- x positions: 105, 315, 535, 765, 995, 1225 -->
    <g stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="6,5">
      <line x1="105" y1="60" x2="105" y2="808"/>
      <line x1="315" y1="60" x2="315" y2="808"/>
      <line x1="535" y1="60" x2="535" y2="808"/>
      <line x1="765" y1="60" x2="765" y2="808"/>
      <line x1="995" y1="60" x2="995" y2="808"/>
      <line x1="1225" y1="60" x2="1225" y2="808"/>
    </g>

    <!-- Actor Header Boxes -->
    <g font-size="12.5" font-weight="800" text-anchor="middle">
      <rect x="20" y="10" width="170" height="48" rx="8" fill="#1d4ed8"/>
      <text x="105" y="31" fill="#fff">Khách hàng / Web UI</text>
      <text x="105" y="47" font-size="10.5" font-weight="500" fill="#dbeafe">(Tầng 1 — CF Pages)</text>

      <rect x="230" y="10" width="170" height="48" rx="8" fill="#0284c7"/>
      <text x="315" y="31" fill="#fff">FastAPI SSE Gateway</text>
      <text x="315" y="47" font-size="10.5" font-weight="500" fill="#e0f2fe">(Tầng 2 — HF Spaces)</text>

      <rect x="445" y="10" width="180" height="48" rx="8" fill="#059669"/>
      <text x="535" y="31" fill="#fff">Sales Agent + AI GW</text>
      <text x="535" y="47" font-size="10.5" font-weight="500" fill="#d1fae5">(Tầng 3 &amp; 4 — Read-Only)</text>

      <rect x="680" y="10" width="170" height="48" rx="8" fill="#ca8a04"/>
      <text x="765" y="31" fill="#fff">LangGraph Router</text>
      <text x="765" y="47" font-size="10.5" font-weight="500" fill="#fef9c3">(Shared State &amp; Handoff)</text>

      <rect x="905" y="10" width="180" height="48" rx="8" fill="#0f766e"/>
      <text x="995" y="31" fill="#fff">Warehouse Agent</text>
      <text x="995" y="47" font-size="10.5" font-weight="500" fill="#ccfbf1">(Tầng 3 &amp; 4 — ACID)</text>

      <rect x="1130" y="10" width="190" height="48" rx="8" fill="#6d28d9"/>
      <text x="1225" y="31" fill="#fff">Chroma / D1 / Supabase</text>
      <text x="1225" y="47" font-size="10.5" font-weight="500" fill="#ede9fe">(Tầng 5 — Hybrid Storage)</text>
    </g>

    <!-- Step 1 -->
    <rect x="68" y="101" width="284" height="18" rx="4" fill="#f0fdf4"/>
    <line x1="105" y1="124" x2="309" y2="124" stroke="#1d4ed8" stroke-width="2" marker-end="url(#arrowBlue)"/>
    <text x="210" y="115" font-size="11.2" font-weight="700" text-anchor="middle" fill="#1e3a8a">1. POST /api/chat/stream: "Hỏi 15kg Nõn Tôm"</text>

    <!-- Step 2 -->
    <rect x="306" y="133" width="238" height="18" rx="4" fill="#f0fdf4"/>
    <line x1="315" y1="156" x2="529" y2="156" stroke="#0284c7" stroke-width="2" marker-end="url(#arrowBlue)"/>
    <text x="425" y="146" font-size="11.2" font-weight="700" text-anchor="middle" fill="#0369a1">2. Nạp thread_id → gọi sales_agent_node</text>

    <!-- Step 3 -->
    <rect x="608" y="166" width="538" height="18" rx="4" fill="#f0fdf4"/>
    <line x1="535" y1="190" x2="1219" y2="190" stroke="#047857" stroke-width="2" marker-end="url(#arrowGreen)"/>
    <text x="877" y="180" font-size="11.2" font-weight="700" text-anchor="middle" fill="#065f46">3. Tool 1 (RAG ChromaDB) + Tool 2 (Kiểm tra tồn &amp; tính chiết khấu 15% trên SQLite/D1)</text>

    <!-- Step 4 -->
    <rect x="576" y="200" width="602" height="18" rx="4" fill="#f0fdf4"/>
    <line x1="1225" y1="224" x2="541" y2="224" stroke="#6d28d9" stroke-width="1.8" stroke-dasharray="5,4" marker-end="url(#arrowPurple)"/>
    <text x="877" y="214" font-size="11.2" font-weight="600" text-anchor="middle" fill="#5b21b6">4. Trả tri thức OCOP (80°C–85°C), tồn 142.5kg, giá giảm 15% (9.562.500đ) + link ảnh Supabase</text>

    <!-- Step 5 -->
    <rect x="302" y="241" width="246" height="18" rx="4" fill="#f0fdf4"/>
    <line x1="535" y1="264" x2="321" y2="264" stroke="#047857" stroke-width="2" marker-end="url(#arrowGreen)"/>
    <text x="425" y="255" font-size="11.2" font-weight="700" text-anchor="middle" fill="#065f46">5. Cập nhật cart vào State &amp; sinh lời tư vấn</text>

    <!-- Step 6 -->
    <rect x="74" y="275" width="272" height="18" rx="4" fill="#f0fdf4"/>
    <line x1="315" y1="298" x2="111" y2="298" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="5,3" marker-end="url(#arrowBlue)"/>
    <text x="210" y="289" font-size="11.2" font-weight="700" text-anchor="middle" fill="#1e3a8a">6. SSE Stream: tool_call + token + ảnh SP</text>

    <!-- Note box phase 1 -->
    <rect x="415" y="313" width="440" height="28" rx="6" fill="#dcfce7" stroke="#22c55e" stroke-width="1.2"/>
    <text x="635" y="331" font-size="11.2" font-weight="700" text-anchor="middle" fill="#14532d">Tea Sommelier Guardrail: Bắt buộc nhắc pha 80°C–85°C, tặng ấm Bát Tràng</text>

    <!-- Step 7 -->
    <rect x="65" y="397" width="500" height="18" rx="4" fill="#fefce8"/>
    <line x1="105" y1="420" x2="529" y2="420" stroke="#1d4ed8" stroke-width="2" marker-end="url(#arrowBlue)"/>
    <text x="315" y="411" font-size="11.2" font-weight="700" text-anchor="middle" fill="#1e3a8a">7. Khách chốt đơn: "Đồng ý 15kg — Nguyễn Văn An, 0912345678, 123 Hoàng Văn Thụ, TN"</text>

    <!-- Step 8 -->
    <rect x="478" y="433" width="338" height="18" rx="4" fill="#fefce8"/>
    <line x1="535" y1="456" x2="759" y2="456" stroke="#b45309" stroke-width="2.2" marker-end="url(#arrowAmber)"/>
    <text x="647" y="447" font-size="11.2" font-weight="800" text-anchor="middle" fill="#92400e">8. Đóng gói HandoffContext → target="warehouse_agent"</text>

    <!-- Step 9 -->
    <rect x="688" y="469" width="378" height="18" rx="4" fill="#fefce8"/>
    <line x1="765" y1="492" x2="989" y2="492" stroke="#b45309" stroke-width="2.4" marker-end="url(#arrowAmber)"/>
    <text x="877" y="483" font-size="11.2" font-weight="800" text-anchor="middle" fill="#92400e">9. router_condition() kích hoạt AGENT HANDOFF (turn_count ≤ 10)</text>

    <!-- Step 10 -->
    <rect x="1002" y="560" width="212" height="18" rx="4" fill="#faf5ff"/>
    <rect x="1002" y="586" width="212" height="16" rx="4" fill="#faf5ff"/>
    <line x1="995" y1="582" x2="1219" y2="582" stroke="#6d28d9" stroke-width="2.2" marker-end="url(#arrowPurple)"/>
    <text x="1108" y="574" font-size="10.8" font-weight="800" text-anchor="middle" fill="#5b21b6">10. Tool 3: BEGIN TRANSACTION</text>
    <text x="1108" y="598" font-size="10.3" font-weight="600" text-anchor="middle" fill="#6b21a8">Quét FEFO (expiry_date ASC) → Trừ kho</text>

    <!-- Step 11 -->
    <rect x="1002" y="616" width="216" height="17" rx="4" fill="#faf5ff"/>
    <rect x="1002" y="642" width="216" height="16" rx="4" fill="#faf5ff"/>
    <line x1="1225" y1="637" x2="1001" y2="637" stroke="#6d28d9" stroke-width="2" stroke-dasharray="5,4" marker-end="url(#arrowPurple)"/>
    <text x="1110" y="629" font-size="10.6" font-weight="800" text-anchor="middle" fill="#5b21b6">11. COMMIT OK (ROLLBACK nếu thiếu)</text>
    <text x="1110" y="654" font-size="10.2" font-weight="600" text-anchor="middle" fill="#6b21a8">Order ID: ORD-20261205-001 + lô FEFO</text>

    <!-- Step 12 -->
    <rect x="735" y="670" width="296" height="18" rx="4" fill="#faf5ff"/>
    <line x1="995" y1="692" x2="771" y2="692" stroke="#047857" stroke-width="2" marker-end="url(#arrowGreen)"/>
    <text x="883" y="683" font-size="11" font-weight="700" text-anchor="middle" fill="#065f46">12. Lưu last_order_result &amp; xóa handoff_context=None</text>

    <!-- Step 13 -->
    <rect x="378" y="710" width="330" height="18" rx="4" fill="#faf5ff"/>
    <line x1="765" y1="732" x2="321" y2="732" stroke="#0284c7" stroke-width="2" marker-end="url(#arrowBlue)"/>
    <text x="543" y="723" font-size="11.2" font-weight="700" text-anchor="middle" fill="#0369a1">13. Tổng hợp xác nhận đơn hàng &amp; hướng dẫn bảo quản trà</text>

    <!-- Step 14 -->
    <rect x="82" y="751" width="256" height="18" rx="4" fill="#faf5ff"/>
    <line x1="315" y1="774" x2="111" y2="774" stroke="#1d4ed8" stroke-width="2.2" stroke-dasharray="5,3" marker-end="url(#arrowBlue)"/>
    <text x="210" y="765" font-size="11.2" font-weight="800" text-anchor="middle" fill="#1e3a8a">14. SSE Stream: Mã đơn + Lô FEFO + done</text>
  </svg>

  <div class="footer-note">
    <span><strong>Hình 2.2:</strong> Biểu đồ tuần tự (Sequence Diagram) 14 bước cho luồng Tư vấn — Agent Handoff — Trừ kho ACID FEFO</span>
    <span>Đồ án Tốt nghiệp ICTU — SV: Tô Thị Ngọc Ánh (DTC235200052) — Chuẩn đầu ra PI 2.1</span>
  </div>
</div>
</body>
</html>
"""

def render_html_to_png(html_content, html_name, png_name, height=1300):
    html_path = os.path.join(SCRATCH_DIR, html_name)
    png_path = os.path.join(IMG_DIR, png_name)
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html_content)

    cmd = [
        CHROME_PATH,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=2",
        f"--window-size=1420,{height}",
        f"--screenshot={png_path}",
        f"file:///{html_path.replace(os.sep, '/')}"
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Browser screenshot failed: {res.stderr}")

    # Auto-trim excess bottom/side pure white whitespace while keeping 18px clean padding
    im = Image.open(png_path).convert("RGB")
    bg = Image.new("RGB", im.size, (255, 255, 255))
    diff = ImageChops.difference(im, bg)
    bbox = diff.getbbox()
    if bbox:
        pad = 24
        left = max(0, bbox[0] - pad)
        top = max(0, bbox[1] - pad)
        right = min(im.width, bbox[2] + pad)
        bottom = min(im.height, bbox[3] + pad)
        im = im.crop((left, top, right, bottom))
        im.save(png_path, "PNG", optimize=True)
    print(f"[✓] Rendered {png_path} ({im.width}x{im.height})")

if __name__ == "__main__":
    render_html_to_png(HTML_ARCH_5_LAYERS, "arch_5_layers.html", "Hinh_2_1_Kien_Truc_He_Thong_5_Tang.png", height=1350)
    render_html_to_png(HTML_SEQUENCE, "sequence_handoff.html", "Hinh_2_2_Sequence_Diagram_Agent_Handoff.png", height=1100)
