import asyncio
import json
import os
import subprocess
import time
import urllib.request
import urllib.parse
import websockets
import base64
import pypdf

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<title>Đề cương Đồ án Tốt nghiệp — H12. Phát triển tác tử AI</title>
<style>
    @page {
        size: A4 portrait;
        margin: 15mm 15mm 15mm 15mm;
    }
    * {
        box-sizing: border-box;
    }
    body {
        font-family: "Times New Roman", Times, serif;
        font-size: 11pt;
        line-height: 1.25;
        color: #000;
        margin: 0;
        padding: 0;
    }
    .page-break {
        page-break-after: always;
        break-after: page;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-bold { font-weight: bold; }
    .text-italic { font-style: italic; }
    
    .header-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 10px;
    }
    .header-table td {
        vertical-align: top;
        padding: 0;
        font-size: 10.5pt;
    }
    
    .doc-title {
        text-align: center;
        font-weight: bold;
        font-size: 14pt;
        margin: 12px 0 12px 0;
        text-transform: uppercase;
        letter-spacing: 0.5px;
    }
    
    .section-title {
        font-weight: bold;
        font-size: 11pt;
        margin-top: 7px;
        margin-bottom: 3px;
    }
    
    .info-row {
        display: flex;
        justify-content: space-between;
        margin-bottom: 2px;
    }
    
    p {
        margin: 2.5px 0;
        text-align: justify;
    }
    
    table.content-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 4px;
        margin-bottom: 6px;
    }
    table.content-table th, table.content-table td {
        border: 1px solid #111;
        padding: 2.5px 5px;
        line-height: 1.2;
        vertical-align: top;
    }
    table.content-table th {
        background-color: #1F4E79;
        color: #ffffff;
        font-weight: bold;
        text-align: center;
    }
    
    .clo-table th, .clo-table td {
        font-size: 9.2pt;
        padding: 2px 4px;
    }
    
    .table-detail th, .table-detail td {
        font-size: 8.8pt;
        padding: 1.8px 4px;
        line-height: 1.15;
    }
    
    .schedule-table th, .schedule-table td {
        font-size: 9.3pt;
        padding: 3px 5px;
        line-height: 1.2;
    }
    
    .sign-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 15px;
    }
    .sign-table td {
        text-align: center;
        vertical-align: top;
        padding: 0;
    }
    
    code {
        font-family: Consolas, monospace;
        font-size: 8.8pt;
        background-color: #f2f2f2;
        padding: 0 2px;
        border-radius: 2px;
    }
</style>
</head>
<body>

<!-- ==================== PAGE 1 ==================== -->
<table class="header-table">
    <tr>
        <td style="width: 50%; text-align: center;">
            <div class="text-bold">TRƯỜNG ĐẠI HỌC CÔNG NGHỆ</div>
            <div class="text-bold">THÔNG TIN VÀ TRUYỀN THÔNG</div>
            <div class="text-bold">KHOA: CÔNG NGHỆ THÔNG TIN</div>
        </td>
        <td style="width: 50%; text-align: center;">
            <div class="text-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div class="text-bold">Độc lập - Tự do - Hạnh phúc</div>
            <div>——————————</div>
        </td>
    </tr>
</table>

<div class="doc-title">ĐỀ CƯƠNG ĐỒ ÁN / KHÓA LUẬN TỐT NGHIỆP</div>

<div class="section-title">1. Thông tin sinh viên nhận đề tài</div>
<div>Họ và tên: Tô Thị Ngọc Ánh</div>
<div class="info-row" style="max-width: 500px;">
    <span>Mã sinh viên: DTC235200052</span>
    <span>Lớp: CNTTK22E</span>
</div>
<div class="info-row" style="max-width: 500px;">
    <span>Điện thoại: 0835105185</span>
    <span>Email: dtc235200052@ictu.edu.vn</span>
</div>

<div class="section-title" style="margin-top: 8px;">2. Thông tin về giảng viên hướng dẫn</div>
<div>Họ và tên: Trần Quang Quý</div>
<div>Học hàm, học vị: Tiến Sĩ</div>
<div class="info-row" style="max-width: 500px;">
    <span>Khoa: Công Nghệ Thông Tin</span>
    <span>Bộ môn: Khoa học máy tính</span>
</div>
<div class="info-row" style="max-width: 500px;">
    <span>Điện thoại: 0818981166</span>
    <span>Email: tqquy@ictu.edu.vn</span>
</div>

<div class="section-title" style="margin-top: 8px;">3. Đề tài</div>
<p style="font-weight: bold; margin-bottom: 5px;">
    Phát triển hệ thống trợ lý ảo đa tác tử (Multi-Agent) tư vấn thương mại và tối ưu quản lý tồn kho đặc sản Chè OCOP Thái Nguyên.
</p>

<div class="section-title">4. Thời gian thực hiện</div>
<p>10 tuần, từ ngày [Ngày bắt đầu] đến ngày [Ngày kết thúc].</p>

<div class="section-title">5. Mục tiêu:</div>
<p>
    <span class="text-bold">Mục tiêu nghiên cứu:</span> Nghiên cứu cơ sở lý thuyết về kiến trúc hệ thống đa tác tử (Multi-Agent System), mô hình điều phối đồ thị trạng thái có hướng (Directed StateGraph) trên framework LangGraph, kỹ thuật truy xuất tăng cường tạo sinh (RAG) kết hợp tìm kiếm tương đồng trên cơ sở dữ liệu vector ChromaDB, cơ chế bảo toàn toàn vẹn dữ liệu giao dịch ACID (Atomicity, Consistency, Isolation, Durability) và chiến lược quản lý tồn kho theo hạn dùng lô sao sấy (FEFO - First Expired, First Out) đối với nông sản đặc sản.
</p>
<p>
    <span class="text-bold">Mục tiêu kỹ thuật – phương pháp:</span> Đề xuất và hiện thực hóa kiến trúc Multi-Agent theo mô hình 2 tác tử chuyên biệt: (1) Tác tử Tư vấn & Bán hàng (Sales Agent) nắm 02 công cụ cốt lõi (<code>search_thai_nguyen_tea_knowledge_tool</code> tra cứu tri thức RAG và <code>check_inventory_and_price_tool</code> kiểm tra tồn kho & tính chính sách giá sỉ bậc thang); (2) Tác tử Thủ kho thông minh (Warehouse Agent) nắm 02 công cụ cốt lõi (<code>create_order_tool</code> tạo đơn hàng trừ kho an toàn qua SQLite ACID Transaction và <code>inventory_analytics_tool</code> báo cáo phân tích xuất nhập tồn, cảnh báo hạn lưu kho); xây dựng cơ chế chuyển giao tác tử tự động (Agent Handoff) và quản trị ngữ cảnh thông qua bộ nhớ trạng thái dùng chung (Shared Agent State).
</p>
<p>
    <span class="text-bold">Mục tiêu sản phẩm ứng dụng:</span> Xây dựng hoàn chỉnh hệ thống trợ lý ảo đa tác tử gồm Backend API (FastAPI) và giao diện Web trực quan (React/HTML5) cho phép khách hàng tra cứu chi tiết thông tin, hương vị, cách pha chế các dòng chè Thái Nguyên OCOP 3–5 sao, đàm phán giá sỉ và chốt đơn tự động; cung cấp Dashboard quản trị tồn kho thời gian thực hỗ trợ các hợp tác xã (HTX), hộ sản xuất chè Thái Nguyên giám sát hạn lưu kho, tối ưu hóa chuỗi cung ứng và giảm thiểu rủi ro suy giảm chất lượng hương vị trà.
</p>

<div class="section-title" style="margin-top: 8px;">6. Yêu cầu về chuẩn năng lực</div>
<p class="text-italic" style="margin-bottom: 0;">Giáo viên không sửa nội dung này. Cố định theo hướng đề tài do lãnh đạo chuyên môn xây dựng.</p>

<div class="page-break"></div>

<!-- ==================== PAGE 2 ==================== -->
<table class="content-table clo-table">
    <thead>
        <tr>
            <th style="width: 8%;">Mã<br>CLO</th>
            <th style="width: 38%;">Nội dung CLO</th>
            <th style="width: 8%;">% của<br>CLO</th>
            <th style="width: 8%;">Mã PI</th>
            <th style="width: 30%;">Nội dung PI</th>
            <th style="width: 8%;">% của<br>PI</th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <td rowspan="3" class="text-center text-bold" style="vertical-align: middle;">1</td>
            <td rowspan="3" style="vertical-align: middle;">Phân tích được bài toán và xác định yêu cầu cho hệ thống AI Agent</td>
            <td rowspan="3" class="text-center" style="vertical-align: middle;">20</td>
            <td class="text-center text-bold">1.1</td>
            <td>Xác định được bài toán phù hợp với AI Agent</td>
            <td class="text-center">5</td>
        </tr>
        <tr>
            <td class="text-center text-bold">1.2</td>
            <td>Phân tích workflow nghiệp vụ</td>
            <td class="text-center">5</td>
        </tr>
        <tr>
            <td class="text-center text-bold">1.3</td>
            <td>Xác định vai trò agent và nhiệm vụ</td>
            <td class="text-center">10</td>
        </tr>
        <tr>
            <td rowspan="3" class="text-center text-bold" style="vertical-align: middle;">2</td>
            <td rowspan="3" style="vertical-align: middle;">Thiết kế được kiến trúc và các thành phần của AI Agent</td>
            <td rowspan="3" class="text-center" style="vertical-align: middle;">30</td>
            <td class="text-center text-bold">2.1</td>
            <td>Thiết kế kiến trúc AI Agent</td>
            <td class="text-center">15</td>
        </tr>
        <tr>
            <td class="text-center text-bold">2.2</td>
            <td>Thiết kế tool và API</td>
            <td class="text-center">10</td>
        </tr>
        <tr>
            <td class="text-center text-bold">2.3</td>
            <td>Thiết kế memory / knowledge</td>
            <td class="text-center">5</td>
        </tr>
        <tr>
            <td rowspan="4" class="text-center text-bold" style="vertical-align: middle;">3</td>
            <td rowspan="4" style="vertical-align: middle;">Triển khai được hệ thống AI Agent tích hợp LLM và các công cụ</td>
            <td rowspan="4" class="text-center" style="vertical-align: middle;">40</td>
            <td class="text-center text-bold">3.1</td>
            <td>Xây dựng agent bằng framework</td>
            <td class="text-center">5</td>
        </tr>
        <tr>
            <td class="text-center text-bold">3.2</td>
            <td>Tích hợp LLM</td>
            <td class="text-center">5</td>
        </tr>
        <tr>
            <td class="text-center text-bold">3.3</td>
            <td>Tích hợp tools</td>
            <td class="text-center">20</td>
        </tr>
        <tr>
            <td class="text-center text-bold">3.4</td>
            <td>Xây dựng reasoning workflow</td>
            <td class="text-center">10</td>
        </tr>
        <tr>
            <td rowspan="2" class="text-center text-bold" style="vertical-align: middle;">4</td>
            <td rowspan="2" style="vertical-align: middle;">Đánh giá, kiểm thử và triển khai được hệ thống AI Agent</td>
            <td rowspan="2" class="text-center" style="vertical-align: middle;">10</td>
            <td class="text-center text-bold">4.1</td>
            <td>Đánh giá hiệu quả agent</td>
            <td class="text-center">5</td>
        </tr>
        <tr>
            <td class="text-center text-bold">4.2</td>
            <td>Triển khai hệ thống</td>
            <td class="text-center">5</td>
        </tr>
    </tbody>
</table>

<div class="section-title">7. Yêu cầu về sản phẩm</div>
<div style="font-weight: bold; margin-bottom: 2px;">a. Mô tả tóm tắt yêu cầu về sản phẩm của đồ án/khóa luận tốt nghiệp:</div>
<p style="margin-bottom: 3px;">
    <span class="text-bold">Hệ thống trợ lý ảo đa tác tử tư vấn thương mại và tối ưu quản lý tồn kho Chè OCOP Thái Nguyên:</span> Ứng dụng Web/API cho phép khách hàng tương tác bằng ngôn ngữ tự nhiên để tra cứu chi tiết 25–30 dòng sản phẩm Chè Thái Nguyên đạt chuẩn OCOP 3–5 sao (Chè Đinh Ngọc, Nõn Tôm, Móc Câu, Trà Búp...), tiêu chuẩn thu hái 1 tôm 1 lá, hướng dẫn nhiệt độ nước pha chuẩn 80°C - 85°C (chống cháy trà); tự động tính chiết khấu giá sỉ bậc thang cho đơn quà biếu lớn; kích hoạt Agent Handoff sang Thủ kho để chốt đơn, trừ kho tự động theo nguyên tắc FEFO qua giao dịch SQLite ACID và xuất báo cáo vận hành kho thời gian thực.
</p>
<p style="margin-bottom: 3px;">
    <span class="text-bold">Cơ sở tri thức đặc sản OCOP và CSDL quản lý kho Chè Thái Nguyên:</span> Kho tri thức vector hóa (ChromaDB) lưu trữ thông tin chuẩn hóa về vùng nguyên liệu Chè Thái Nguyên, quy trình sao chảo gang truyền thống, hồ sơ OCOP; hệ thống CSDL quan hệ (SQLite) quản lý dữ liệu tồn kho theo mẻ sao sấy (Batch), vụ thu hoạch (Vụ Xuân, Vụ Thu), hạn sử dụng và lịch sử đơn hàng với cam kết toàn vẹn dữ liệu (ACID Transactions).
</p>
<p style="margin-bottom: 5px;">
    <span class="text-bold">Quyển báo cáo khóa luận tốt nghiệp:</span> Trình bày đầy đủ cơ sở lý thuyết về Multi-Agent System và LangGraph, phân tích thiết kế hệ thống 2 tác tử, đặc tả kỹ thuật 4 công cụ (tools), kết quả thực nghiệm đánh giá độ chính xác hội thoại, tính toàn vẹn tồn kho và tài liệu hướng dẫn vận hành đúng quy định của Trường.
</p>

<div style="font-weight: bold; margin-bottom: 3px;">b. Yêu cầu chi tiết:</div>
<table class="content-table table-detail">
    <thead>
        <tr>
            <th style="width: 8%;">PI</th>
            <th style="width: 92%;">Yêu cầu tối thiểu</th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <td class="text-center text-bold">1.1</td>
            <td>
                Mô tả bài toán tư vấn bán hàng và tối ưu hóa quản lý tồn kho đặc sản Chè Thái Nguyên (đặc sản OCOP 3–5 sao). Phân tích 4 nhóm nghiệp vụ đặc trưng: (1) Tư vấn phân biệt phẩm cấp trà (Đinh Ngọc 5 sao, Nõn Tôm 4 sao, Móc Câu 4 sao, Trà Búp), tiêu chuẩn hái (1 tôm 1 lá), hướng dẫn nhiệt độ pha (80°C–85°C) chống cháy trà; (2) Đàm phán chính sách giá sỉ bậc thang cho đơn số lượng lớn / quà biếu tết (từ 5kg giảm 10%, từ 10kg giảm 15%, từ 20kg giảm 20%); (3) Quản lý tồn kho theo mẻ sao sấy (Batch), vụ thu hoạch (Vụ Xuân, Vụ Thu) và chiến lược xuất kho ưu tiên hạn dùng (FEFO); (4) Xử lý giao dịch chốt đơn trừ kho an toàn, ngăn chặn bán âm kho (Overselling). Phân tích hạn chế của Chatbot Rule-based, Standard RAG và Single-Agent; lý giải sự cần thiết của kiến trúc Multi-Agent (phân tách trách nhiệm giữa Tiền sảnh tư vấn bán hàng và Hậu cần kho vận).
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">1.2</td>
            <td>
                Xây dựng sơ đồ workflow nghiệp vụ đa tác tử gồm 2 luồng hoạt động chính:<br>
                1. Luồng tư vấn khách hàng & chốt đơn: Khách hàng nhập tin nhắn ⇒ Tác tử Tư vấn & Bán hàng phân tích ý định (Intent), gọi công cụ RAG tra cứu tri thức chè hoặc công cụ kiểm tra tồn kho & tính giá sỉ ⇒ Khách hàng đồng ý mua và cung cấp thông tin nhận hàng ⇒ Kích hoạt cơ chế Agent Handoff chuyển giao ngữ cảnh sang Tác tử Thủ kho ⇒ Tác tử Thủ kho gọi công cụ tạo đơn hàng, trừ kho theo lô FEFO qua giao dịch ACID ⇒ Trả về kết quả xác nhận đơn hàng thành công kèm mã vận đơn;<br>
                2. Luồng quản trị kho & vận hành: Chủ hộ / quản trị viên HTX yêu cầu kiểm tra kho ⇒ Tác tử Thủ kho gọi công cụ phân tích tồn kho, rà soát các mẻ chè lưu kho trên 6 tháng, cảnh báo nguy cơ suy giảm phẩm cấp hương vị và lập danh sách kiến nghị xả hàng ưu đãi.
            </td>
        </tr>
    </tbody>
</table>

<div class="page-break"></div>

<!-- ==================== PAGE 3 ==================== -->
<table class="content-table table-detail" style="margin-top: 0;">
    <thead>
        <tr>
            <th style="width: 8%;">PI</th>
            <th style="width: 92%;">Yêu cầu tối thiểu</th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <td class="text-center text-bold">1.3</td>
            <td>
                Xác định rõ vai trò, phạm vi nhiệm vụ và ranh giới quyền hạn của 2 tác tử chuyên biệt:<br>
                (1) Tác tử Tư vấn & Bán hàng (Sales & Consultation Agent): Đóng vai trò Chuyên gia ẩm thực trà (Tea Sommelier) trực tuyến 24/7, chuyên trách tương tác tự nhiên, diễn giải câu hỏi khách hàng, cung cấp tri thức OCOP, hướng dẫn pha trà đúng điệu, kiểm tra số lượng khả dụng và tự động tính toán chiết khấu sỉ theo chính sách được cấu hình; tuyệt đối không trực tiếp can thiệp ghi/xóa dữ liệu bảng tồn kho hay đơn hàng.<br>
                (2) Tác tử Thủ kho Thông minh (Smart Warehouse Agent): Đóng vai trò Thủ kho chuyên nghiệp (Virtual Warehouse Manager), chuyên trách tiếp nhận lệnh tạo đơn từ Sales Agent, thực thi giao dịch trừ kho nguyên tử, quản lý các lô hàng theo mẻ sản xuất (Batch) và vụ mùa theo thuật toán FEFO, kiểm tra điều kiện xuất kho, tổng hợp báo cáo doanh thu và đưa ra cảnh báo sớm về các mẻ chè sắp chạm ngưỡng hết hạn lưu kho tối ưu.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">2.1</td>
            <td>
                Thiết kế kiến trúc tổng thể hệ thống Multi-Agent: User/Client ⇒ Web Interface (Khung chat khách hàng & Dashboard quản trị HTX) ⇒ REST API / SSE Streaming Gateway (FastAPI Service) ⇒ Multi-Agent Orchestrator (LangGraph Directed StateGraph điều phối 2 tác tử) ⇒ LLM Backbone (GPT-4o-mini / Gemini Flash) kết hợp System Prompts & Guardrails ⇒ Bộ 4 Specialized Tools ⇒ Hybrid Data Storage (Vector Database ChromaDB lưu trữ tri thức OCOP + Relational Database SQLite lưu trữ danh mục sản phẩm, mẻ chè Batch, tồn kho theo lô và bảng đơn hàng). Vẽ sơ đồ kiến trúc hệ thống phân tầng, biểu đồ tuần tự (Sequence Diagram) luồng Agent Handoff và mô tả chi tiết trách nhiệm từng module.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">2.2</td>
            <td>
                Thiết kế đặc tả API và JSON Schema đầu vào/đầu ra cho 04 công cụ cốt lõi phân bổ cho 2 tác tử:<br>
                (1) <code>search_thai_nguyen_tea_knowledge_tool</code> (thuộc Sales Agent): tìm kiếm ngữ nghĩa trên ChromaDB với các tham số: từ khóa truy vấn, bộ lọc danh mục sản phẩm (Đinh Ngọc, Nõn Tôm, Móc Câu, Búp...), chuẩn sao OCOP (3-5 sao), trả về đoạn mô tả đặc trưng hương cốm non, tiền chát hậu ngọt, quy chuẩn hái và hướng dẫn nhiệt độ nước pha;<br>
                (2) <code>check_inventory_and_price_tool</code> (thuộc Sales Agent): nhận mã sản phẩm và số lượng mua dự kiến (kg), truy vấn nhanh bảng tồn kho khả dụng và tính toán thành tiền sau khi áp dụng bảng chiết khấu sỉ bậc thang (5kg, 10kg, 20kg), trả về giá gốc, tỷ lệ giảm giá, thành tiền và tình trạng kho;<br>
                (3) <code>create_order_tool</code> (thuộc Warehouse Agent): nhận thông tin khách hàng, danh sách mã sản phẩm và số lượng; mở SQLite Database Transaction (BEGIN TRANSACTION), kiểm tra khóa bản ghi (Row-level checking), chọn lô hàng có ngày sao sấy cũ nhất còn hạn (FEFO), thực hiện câu lệnh UPDATE trừ số lượng tồn, INSERT bảng orders và order_items, COMMIT giao dịch hoặc ROLLBACK nếu thiếu hàng, trả về Order ID và trạng thái;<br>
                (4) <code>inventory_analytics_tool</code> (thuộc Warehouse Agent): nhận tham số khoảng thời gian báo cáo hoặc mã cảnh báo, thực thi các truy vấn SQL tổng hợp (GROUP BY, SUM) để thống kê tổng doanh thu, số đơn thành công, danh sách các sản phẩm dưới mức tồn an toàn (Safety Stock) và các lô hàng tồn kho vượt quá 180 ngày cần đẩy mạnh tiêu thụ.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">2.3</td>
            <td>
                Thiết kế bộ nhớ trạng thái dùng chung (Shared Agent State) trong LangGraph lưu trữ: messages (lịch sử hội thoại), current_agent (tác tử đang phụ trách), cart_items (giỏ hàng tạm thời), customer_info (thông tin người mua), order_context (thông tin đơn hàng đang xử lý) và handoff_reason. Thiết kế Cơ sở tri thức OCOP trên ChromaDB gồm 25–30 sản phẩm Chè Thái Nguyên chuẩn hóa kèm metadata (mã sản phẩm, tên, phân cấp OCOP, quy cách bao gói, vùng thổ nhưỡng, mùa vụ). Thiết kế CSDL quan hệ SQLite gồm 4 bảng chính chuẩn hóa 3NF: <code>products</code>, <code>batches</code>, <code>orders</code>, và <code>order_items</code>.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">3.1</td>
            <td>
                Sử dụng framework LangGraph kết hợp LangChain Core để cài đặt kiến trúc Multi-Agent dưới dạng đồ thị trạng thái có hướng (StateGraph). Thiết kế các Node: <code>sales_agent_node</code>, <code>warehouse_agent_node</code>, <code>tools_node</code> và router có điều kiện (Conditional Routing Edge) cho phép chuyển giao linh hoạt (Agent Handoff) giữa 2 tác tử dựa trên cấu trúc quyết định (Decision Logic) khi phát hiện ý định chốt đơn hoặc yêu cầu truy vấn kho của người dùng.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">3.2</td>
            <td>
                Tích hợp mô hình ngôn ngữ lớn LLM hỗ trợ tiếng Việt chất lượng cao (GPT-4o-mini / Gemini Flash / Qwen 2.5); thiết kế bộ System Prompt và Prompt Template chuyên sâu cho 2 tác tử: Sales Agent (Tea Sommelier Guardrails bắt buộc nhắc nhiệt độ nước pha 80°C–85°C, chống ảo giác giá/kho, tuân thủ khung chiết khấu sỉ) và Warehouse Agent (tác phong thủ kho chuẩn xác, áp dụng quy tắc FEFO khi trừ lô và chỉ thông báo hoàn tất khi giao dịch CSDL đã COMMIT thành công).
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">3.3</td>
            <td>
                Lập trình hoàn chỉnh mã nguồn Python cho 04 công cụ cốt lõi tích hợp cơ chế Function Calling / Structured Output của LLM: xây dựng cơ chế xác thực dữ liệu đầu vào bằng Pydantic BaseModel, xử lý ngoại lệ chặt chẽ (lỗi ép kiểu dữ liệu số lượng, sản phẩm không tồn tại, lỗi ngắt kết nối CSDL), và cài đặt cơ chế khóa giao dịch ACID trên SQLite đảm bảo tính nguyên tử (Atomic Execution) trong quá trình tạo đơn và trừ tồn kho.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">3.4</td>
            <td>
                Xây dựng hoàn chỉnh chu trình suy luận đa tác tử (Multi-Agent Reasoning Workflow): User Message ⇒ StateGraph Entry ⇒ Sales Agent phân tích Thought/Action ⇒ gọi <code>search_thai_nguyen_tea_knowledge_tool</code> hoặc <code>check_inventory_and_price_tool</code> qua Tools Node ⇒ Nhận Observation ⇒ Sinh Response tư vấn; Khi phát hiện lệnh mua: Sales Agent kích hoạt Handoff Flag ⇒ Router chuyển hướng sang Warehouse Agent Node ⇒ Warehouse Agent yêu cầu xác nhận đơn ⇒ Gọi <code>create_order_tool</code> (ACID Transaction) ⇒ Nhận kết quả chốt đơn và phản hồi người dùng. Thiết lập cơ chế kiểm soát tối đa số bước lặp (recursion_limit = 10) phòng chống kẹt vòng lặp vô hạn.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">4.1</td>
            <td>
                Xây dựng bộ dữ liệu kiểm thử thực tế gồm ít nhất 35–40 kịch bản hội thoại đa dạng: (1) Hỏi lẻ sản phẩm và cách phân biệt phẩm cấp Chè Đinh, Nõn Tôm, Móc Câu; (2) Hỏi quy chuẩn pha trà và bảo quản hương thơm; (3) Hỏi sỉ số lượng lớn và đàm phán giá bậc thang (5kg, 10kg, 20kg); (4) Mặc cả giá thấp hơn khung chiết khấu quy định (bẫy thương lượng); (5) Chốt đơn mua sản phẩm còn hàng và chốt đơn khi sản phẩm hết hàng trong kho (gợi ý sản phẩm OCOP thay thế phù hợp); (6) Đặt câu hỏi nằm ngoài phạm vi nghiệp vụ (Out-of-Scope). Thực hiện đánh giá định lượng hệ thống qua các chỉ số: Tool Selection Accuracy ≥ 90%, Agent Handoff Accuracy ≥ 95%, Data Integrity = 100% và Task Success Rate ≥ 90%.
            </td>
        </tr>
        <tr>
            <td class="text-center text-bold">4.2</td>
            <td>
                Triển khai hoàn chỉnh hệ thống ứng dụng thực tế gồm: (1) Backend REST API service xây dựng bằng FastAPI, hỗ trợ Server-Sent Events (SSE) để stream câu trả lời theo thời gian thực và hiển thị nhật ký suy luận của tác tử (Agent Reasoning Steps / Tool Calls); (2) Giao diện Web Client trực quan gồm Khung chat tương tác thưởng trà cho khách hàng và Dashboard quản trị tồn kho FEFO, thống kê doanh thu cho chủ hộ/HTX Chè Thái Nguyên; (3) Đóng gói mã nguồn, file cấu hình môi trường (.env.example) và biên soạn tài liệu hướng dẫn cài đặt, vận hành hệ thống chi tiết.
            </td>
        </tr>
    </tbody>
</table>

<div class="page-break"></div>

<!-- ==================== PAGE 4 ==================== -->
<div class="section-title">8. Yêu cầu về quyển báo cáo:</div>
<p class="text-italic" style="margin-bottom: 4px;">Giảng viên không sửa nội dung này</p>

<p style="margin-top: 0;">
    Quyển báo cáo phải đảm bảo: Do sinh viên tự xây dựng; Có cấu trúc nội dung phù hợp yêu cầu và đảm bảo tính logic; Tuân thủ yêu cầu về khuôn mẫu và định dạng của trường; Không có lỗi chính tả; Không sử dụng nội dung vi phạm bản quyền; Không vi phạm quy định chống đạo văn của trường.
</p>

<p class="text-bold" style="margin-top: 5px; margin-bottom: 2px;">Cấu trúc của quyển báo cáo:</p>
<p>
    <span class="text-bold">Chương 1. Cơ sở lý thuyết và công nghệ AI Agent:</span> Trình bày nền tảng kỹ thuật của hệ thống AI Agent (kiến trúc Multi-Agent System, framework LangGraph, mô hình ngôn ngữ lớn LLM, kỹ thuật RAG, tìm kiếm tương đồng trên Vector Database và cơ chế bảo toàn giao dịch nguyên tử ACID trong quản lý kho hàng).
</p>
<p>
    <span class="text-bold">Chương 2. Phân tích bài toán và thiết kế hệ thống AI Agent:</span> Phân tích đặc thù phân cấp sản phẩm Chè OCOP Thái Nguyên và yêu cầu quản lý tồn kho nông sản; thiết kế kiến trúc Multi-Agent 2 tác tử chuyên trách (Tác tử Tư vấn & Bán hàng và Tác tử Thủ kho thông minh); thiết kế cơ chế chuyển giao tác tử (Agent Handoff), bộ nhớ trạng thái dùng chung (Shared Agent State), cơ sở tri thức RAG và đặc tả chi tiết 04 công cụ cốt lõi.
</p>
<p>
    <span class="text-bold">Chương 3. Xây dựng hệ thống AI Agent:</span> Trình bày quy trình thu thập, tiền xử lý và cấu trúc hóa cơ sở tri thức 25–30 sản phẩm Chè Thái Nguyên trên ChromaDB; thiết kế Prompt và quy tắc Tea Sommelier Guardrails cho từng tác tử; cài đặt đồ thị điều phối trạng thái LangGraph StateGraph, lập trình 04 tools và phát triển ứng dụng Web (Giao diện Chat khách hàng & Dashboard quản trị kho).
</p>
<p>
    <span class="text-bold">Chương 4. Đánh giá và triển khai hệ thống:</span> Trình bày bộ dữ liệu kiểm thử (35–40 kịch bản thực tế), kết quả thực nghiệm đối chứng đánh giá độ chính xác gọi công cụ, tỷ lệ chuyển giao tác tử thành công, mức độ an toàn tồn kho theo hạn dùng FEFO, phân tích các trường hợp lỗi điển hình và hướng dẫn triển khai hệ thống.
</p>

<div class="section-title" style="margin-top: 8px;">9. Tiến độ thực hiện</div>
<p class="text-italic" style="margin-bottom: 3px;">Giảng viên điều chỉnh cho phù hợp với đề tài. Đồ án thực hiện trong 10 tuần.</p>

<table class="content-table schedule-table" style="margin-top: 0;">
    <thead>
        <tr>
            <th style="width: 7%;">STT</th>
            <th style="width: 14%;">Thời gian</th>
            <th style="width: 41%;">Công việc</th>
            <th style="width: 38%;">Kết quả dự kiến</th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <td class="text-center text-bold">1</td>
            <td class="text-center">Tuần 1</td>
            <td>Khảo sát thực tế các hợp tác xã (HTX) Chè Thái Nguyên; thu thập tài liệu hồ sơ 25–30 sản phẩm OCOP 3–5 sao; phân tích bài toán nghiệp vụ tư vấn và quản lý tồn kho; hoàn thiện đề cương chi tiết.</td>
            <td>Bản đề cương chi tiết được phê duyệt; báo cáo phân tích đặc thù thương mại và quản lý tồn kho nông sản Chè Thái Nguyên.</td>
        </tr>
        <tr>
            <td class="text-center text-bold">2</td>
            <td class="text-center">Tuần 2</td>
            <td>Nghiên cứu chuyên sâu nền tảng LangGraph, cơ chế điều phối StateGraph, mô hình tương tác 2 tác tử (Sales Agent & Warehouse Agent), kỹ thuật Function Calling và cơ chế quản lý trạng thái dùng chung.</td>
            <td>Báo cáo tổng hợp công nghệ, sơ đồ phân rã vai trò tác tử và kịch bản chuyển giao nhiệm vụ (Agent Handoff).</td>
        </tr>
        <tr>
            <td class="text-center text-bold">3</td>
            <td class="text-center">Tuần 3</td>
            <td>Thiết kế kiến trúc tổng thể hệ thống Multi-Agent, thiết kế lược đồ CSDL quan hệ SQLite (products, batches, orders, order_items), cấu trúc Vector DB ChromaDB và đặc tả JSON Schema cho bộ 04 công cụ cốt lõi.</td>
            <td>Bản vẽ kiến trúc hệ thống, lược đồ cơ sở dữ liệu và tài liệu đặc tả API 04 công cụ chuyên biệt.</td>
        </tr>
        <tr>
            <td class="text-center text-bold">4</td>
            <td class="text-center">Tuần 4</td>
            <td>Thu thập, tiền xử lý và số hóa dữ liệu 25–30 sản phẩm chè OCOP Thái Nguyên; xây dựng kho tri thức vector trên ChromaDB; khởi tạo CSDL SQLite với dữ liệu mẫu các lô chè theo mẻ sao sấy (Batch ID, Vụ Xuân/Thu) và hạn dùng FEFO.</td>
            <td>Kho tri thức ChromaDB hoàn chỉnh và CSDL SQLite chứa đầy đủ danh mục sản phẩm, lô hàng phục vụ thử nghiệm.</td>
        </tr>
        <tr>
            <td class="text-center text-bold">5</td>
            <td class="text-center">Tuần 5</td>
            <td>Lập trình và kiểm thử đơn vị bộ 04 công cụ: <code>search_thai_nguyen_tea_knowledge_tool</code>, <code>check_inventory_and_price_tool</code>, <code>create_order_tool</code> (tích hợp SQLite ACID Transaction) và <code>inventory_analytics_tool</code>.</td>
            <td>Bộ 04 công cụ cốt lõi vận hành chính xác, xử lý ngoại lệ hoàn chỉnh và đảm bảo an toàn giao dịch trừ kho.</td>
        </tr>
    </tbody>
</table>

<div class="page-break"></div>

<!-- ==================== PAGE 5 ==================== -->
<table class="content-table schedule-table" style="margin-top: 0;">
    <thead>
        <tr>
            <th style="width: 7%;">STT</th>
            <th style="width: 14%;">Thời gian</th>
            <th style="width: 41%;">Công việc</th>
            <th style="width: 38%;">Kết quả dự kiến</th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <td class="text-center text-bold">6</td>
            <td class="text-center">Tuần 6</td>
            <td>Tích hợp mô hình ngôn ngữ lớn LLM; thiết kế System Prompt và bộ quy tắc Tea Sommelier Guardrails cho Tác tử Tư vấn & Bán hàng; cài đặt đồ thị trạng thái LangGraph kết nối 2 tác tử và thiết lập cơ chế Agent Handoff.</td>
            <td>Hệ thống lõi Multi-Agent vận hành thông suốt chu trình đối thoại tư vấn, tính giá sỉ và chuyển giao chốt đơn.</td>
        </tr>
        <tr>
            <td class="text-center text-bold">7</td>
            <td class="text-center">Tuần 7</td>
            <td>Phát triển Backend API service trên nền tảng FastAPI hỗ trợ cơ chế SSE Streaming; hoàn thiện phân hệ xử lý nghiệp vụ đơn hàng và module phân tích tồn kho FEFO, cảnh báo hạn lưu kho tự động.</td>
            <td>Dịch vụ Backend FastAPI hoạt động ổn định, cung cấp đầy đủ API chat streaming và quản trị dữ liệu kho.</td>
        </tr>
        <tr>
            <td class="text-center text-bold">8</td>
            <td class="text-center">Tuần 8</td>
            <td>Xây dựng giao diện ứng dụng Web (Frontend) gồm Khung chat tư vấn thưởng trà cho người dùng và Dashboard quản trị kho hàng thời gian thực cho chủ hộ/HTX; tích hợp hoàn chỉnh Web Frontend với Backend API.</td>
            <td>Ứng dụng Web hoàn chỉnh hoạt động liên thông từ giao diện người dùng đến hệ thống đa tác tử và CSDL.</td>
        </tr>
        <tr>
            <td class="text-center text-bold">9</td>
            <td class="text-center">Tuần 9</td>
            <td>Xây dựng bộ test suite gồm 35–40 kịch bản thử nghiệm thực tế; tiến hành kiểm thử toàn diện hệ thống, đo lường các chỉ số Handoff Accuracy, Tool Selection Accuracy, tính toàn vẹn tồn kho; tinh chỉnh Prompt và tối ưu hiệu năng.</td>
            <td>Bộ dữ liệu kịch bản kiểm thử, bảng tổng hợp kết quả định lượng và bản vá tối ưu hóa hệ thống.</td>
        </tr>
        <tr>
            <td class="text-center text-bold">10</td>
            <td class="text-center">Tuần 10</td>
            <td>Hoàn thiện quyển báo cáo khóa luận tốt nghiệp theo đúng định dạng chuẩn của Nhà trường; kiểm tra trùng lặp nội dung, chuẩn bị slide thuyết trình và hoàn tất sản phẩm demo sẵn sàng bảo vệ trước Hội đồng.</td>
            <td>Quyển báo cáo khóa luận tốt nghiệp hoàn chỉnh, mã nguồn đóng gói cùng tài liệu hướng dẫn kỹ thuật và bài thuyết trình bảo vệ.</td>
        </tr>
    </tbody>
</table>

<div class="text-right text-italic" style="margin-top: 20px; margin-bottom: 12px; font-size: 10.5pt;">
    Thái Nguyên, ngày …… tháng …… năm 2026
</div>

<table class="sign-table">
    <tr>
        <td style="width: 50%;">
            <div class="text-bold" style="font-size: 11pt;">LÃNH ĐẠO BỘ MÔN</div>
            <div class="text-italic" style="font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
        </td>
        <td style="width: 50%;">
            <div class="text-bold" style="font-size: 11pt;">GIẢNG VIÊN HƯỚNG DẪN</div>
            <div class="text-italic" style="font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
        </td>
    </tr>
</table>

</body>
</html>
"""

async def generate_pdf():
    html_path = "C:/Users/Admin/AppData/Local/Temp/temp_de_cuong_h12.html"
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(HTML_TEMPLATE)
    
    pdf_out_path = "d:/Đồ Án Tốt Nghiệp/H12.DTC235200052.TÔ THỊ NGỌC ÁNH.CNTTK22E.pdf"
    
    port = 9228
    user_data = "C:/Users/Admin/AppData/Local/Temp/chrome_tmp_profile_h12"
    proc = subprocess.Popen([
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        "--headless=new",
        f"--remote-debugging-port={port}",
        f"--user-data-dir={user_data}",
        "--disable-gpu"
    ])
    time.sleep(2.0)
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{port}/json/new", method="PUT")
        with urllib.request.urlopen(req) as resp:
            page = json.loads(resp.read())
            ws_url = page["webSocketDebuggerUrl"]
        
        async with websockets.connect(ws_url, max_size=25*1024*1024) as ws:
            await ws.send(json.dumps({"id": 1, "method": "Page.enable"}))
            await ws.recv()
            
            file_url = "file:///" + html_path.replace("\\", "/")
            await ws.send(json.dumps({"id": 2, "method": "Page.navigate", "params": {"url": file_url}}))
            await ws.recv()
            
            await asyncio.sleep(1.5)
            
            header_html = (
                '<div style="font-family: \'Times New Roman\', Times, serif; font-size: 8.5pt; width: 100%; '
                'margin: 0 15mm; display: flex; justify-content: space-between; border-bottom: 1px solid #1F4E79; '
                'padding-bottom: 3px; color: #1F4E79; font-weight: bold;">'
                '<span>H12.Phát triển tác tử AI</span>'
                '<span style="font-weight: normal; font-style: italic;">Mẫu đề cương đồ án / khóa luận tốt nghiệp</span>'
                '</div>'
            )
            
            footer_html = (
                '<div style="font-family: \'Times New Roman\', Times, serif; font-size: 8.5pt; width: 100%; '
                'margin: 0 15mm; display: flex; justify-content: space-between; border-top: 1px solid #ccc; '
                'padding-top: 3px; color: #555;">'
                '<span>H12.Phát triển tác tử AI — Đề cương Đồ án / Khóa luận Tốt nghiệp</span>'
                '<span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>'
                '</div>'
            )
            
            print_params = {
                "landscape": False,
                "displayHeaderFooter": True,
                "headerTemplate": header_html,
                "footerTemplate": footer_html,
                "printBackground": True,
                "paperWidth": 8.27,
                "paperHeight": 11.69,
                "marginTop": 0.65,
                "marginBottom": 0.65,
                "marginLeft": 0.55,
                "marginRight": 0.55
            }
            
            await ws.send(json.dumps({"id": 3, "method": "Page.printToPDF", "params": print_params}))
            while True:
                msg_raw = await ws.recv()
                msg = json.loads(msg_raw)
                if msg.get("id") == 3:
                    if "error" in msg:
                        raise RuntimeError(f"CDP printToPDF error: {msg['error']}")
                    pdf_bytes = base64.b64decode(msg["result"]["data"])
                    break
            
            with open(pdf_out_path, "wb") as f:
                f.write(pdf_bytes)
            
            print(f"Successfully wrote PDF ({len(pdf_bytes)} bytes) to: {pdf_out_path}")
    finally:
        proc.terminate()
        if os.path.exists(html_path):
            os.remove(html_path)

if __name__ == "__main__":
    asyncio.run(generate_pdf())
    
    pdf_out = "d:/Đồ Án Tốt Nghiệp/H12.DTC235200052.TÔ THỊ NGỌC ÁNH.CNTTK22E.pdf"
    reader = pypdf.PdfReader(pdf_out)
    print("Total pages in generated PDF:", len(reader.pages))
    for i, p in enumerate(reader.pages):
        lines = [l.strip() for l in p.extract_text().split("\n") if l.strip()]
        print(f"=== PAGE {i+1} (chars: {len(p.extract_text())}) ===")
        print("  Top:", lines[:1])
        print("  Bot:", lines[-1:])
