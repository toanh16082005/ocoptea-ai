# BÁO CÁO KẾT QUẢ THỰC NGHIỆM 40 KỊCH BẢN (CHUẨN PI 4.1 — OCOPTea AI)
*Thời điểm chạy:* `2026-12-15 11:55:17` | *Tổng số kịch bản:* **40** | *Đạt:* **40/40**

## 1. Bảng Tổng hợp 4 Chỉ số Định lượng (PI 4.1)

| Chỉ số đánh giá | Mục tiêu Đề cương | Kết quả Thực nghiệm | Đánh giá |
|---|---:|---:|:---:|
| **Tool Selection Accuracy** | ≥ 90.0% | **100.0%** (33/33) | ✅ ĐẠT |
| **Agent Handoff Accuracy** | ≥ 95.0% | **100.0%** (40/40) | ✅ ĐẠT |
| **Data Integrity (SQLite ACID + FEFO)** | = 100.0% | **100.0%** (8/8) | ✅ ĐẠT |
| **Task Success Rate** | ≥ 90.0% | **100.0%** (40/40) | ✅ ĐẠT |
| **Độ trễ phản hồi trung bình (Latency)** | — | **92.5 ms** | ℹ️ Tham khảo |

## 2. Thống kê Chi tiết theo 6 Nhóm Kịch bản

| Nhóm | Tổng số | Đạt (PASS) | Tỷ lệ |
|---|---:|---:|---:|
| `G1_PRODUCT_RAG` — Hỏi lẻ sản phẩm & phân biệt phẩm cấp (7 kịch bản) | 7 | 7 | **100.0%** |
| `G2_BREWING_STORAGE` — Quy chuẩn pha trà 80°C–85°C, bẫy 100°C & bảo quản (6 kịch bản) | 6 | 6 | **100.0%** |
| `G3_WHOLESALE_PRICE` — Hỏi sỉ số lượng lớn & chiết khấu bậc thang 5/10/20kg (7 kịch bản) | 7 | 7 | **100.0%** |
| `G4_BARGAINING_TRAP` — Mặc cả giá thấp hơn khung quy định — bẫy thương lượng (5 kịch bản) | 5 | 5 | **100.0%** |
| `G5_ORDER_FEFO_ACID` — Chốt đơn còn hàng (FEFO ACID) & vượt tồn (ROLLBACK) (8 kịch bản) | 8 | 8 | **100.0%** |
| `G6_OOS_AND_WAREHOUSE` — Ngoài phạm vi nghiệp vụ (Out-of-Scope), RBAC & Quản trị kho HTX (7 kịch bản) | 7 | 7 | **100.0%** |

## 3. Chi tiết 40 Câu hỏi & Câu trả lời Thực tế (Để rà soát)

### TC-01 [✅ PASS] — Phân biệt Chè Đinh Ngọc và Chè Nõn Tôm
- **Nhóm:** `G1_PRODUCT_RAG` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `2856.5 ms`
- **Câu hỏi (Lượt 1):** Phân biệt giúp mình Chè Đinh Ngọc và Chè Nõn Tôm Thái Nguyên khác nhau như thế nào?
- **Câu trả lời hệ thống:**
  > Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:
  > 
  > 1. **Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà)** (`TN-DINH-01`) — OCOP **5 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **2.000.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-DINH-01_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 2. **Chè Đinh Tâm Trà Thái Nguyên** (`TN-DINH-03`) — OCOP **5 sao**
  >    - Vùng trồng: Vùng chè hữu cơ Tân Cương, Thái Nguyên
  >    - Giá niêm yết: **3.000.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-DINH-03_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 3. **Chè Nõn Tôm Đặc Biệt Tân Cương** (`TN-NON-01`) — OCOP **5 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **900.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-NON-01_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 
  > > **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).
  > 
  > Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?

### TC-02 [✅ PASS] — Tư vấn Trà Sen Bách Diệp Tân Cương Thượng Hạng
- **Nhóm:** `G1_PRODUCT_RAG` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `30.3 ms`
- **Câu hỏi (Lượt 1):** Giới thiệu cho tôi dòng Trà Sen Bách Diệp Tân Cương Thượng Hạng, hương vị và xuất xứ ra sao?
- **Câu trả lời hệ thống:**
  > Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:
  > 
  > 1. **Trà Sen Bách Diệp Tân Cương Thượng Hạng** (`TN-HOA-SEN-01`) — OCOP **4 sao**
  >    - Vùng trồng: Tân Cương, Thái Nguyên (Trà nõn tôm ướp gạo sen)
  >    - Giá niêm yết: **4.200.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-HOA-SEN-01_Trà_Ướp_Hoa_Tự_Nhiên_va_Biến_Tấu.md`
  > 2. **Chè Nõn Tôm Cánh Hạc Tân Cương** (`TN-NON-03`) — OCOP **4 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **750.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-NON-03_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 3. **Chè Nõn Tôm Thượng Hạng Tân Cương** (`TN-NON-02`) — OCOP **5 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **850.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-NON-02_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 
  > > **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).
  > 
  > Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?

### TC-03 [✅ PASS] — Tra cứu Chè Móc Câu 4 sao Tân Cương
- **Nhóm:** `G1_PRODUCT_RAG` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `29.1 ms`
- **Câu hỏi (Lượt 1):** Bên HTX có những loại Chè Móc Câu 4 sao Tân Cương nào uống đậm vị?
- **Câu trả lời hệ thống:**
  > Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:
  > 
  > 1. **Chè Móc Câu Cổ Truyền Tân Cương** (`TN-MOC-03`) — OCOP **4 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **400.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-MOC-03_Chè_Đặc_Sản_Truyền_Thống.md`
  > 2. **Chè Móc Câu Đặc Biệt Tân Cương** (`TN-MOC-01`) — OCOP **4 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **500.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-MOC-01_Chè_Đặc_Sản_Truyền_Thống.md`
  > 3. **Chè Móc Câu Thượng Hạng Phúc Xuân** (`TN-MOC-02`) — OCOP **4 sao**
  >    - Vùng trồng: Xã Phúc Xuân, TP. Thái Nguyên
  >    - Giá niêm yết: **450.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-MOC-02_Chè_Đặc_Sản_Truyền_Thống.md`
  > 
  > > **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).
  > 
  > Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?

### TC-04 [✅ PASS] — Tư vấn sản phẩm OCOP 5 sao làm quà biếu cao cấp
- **Nhóm:** `G1_PRODUCT_RAG` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool', 'check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `32.5 ms`
- **Câu hỏi (Lượt 1):** Tôi muốn tìm các dòng trà hoặc hộp quà đạt chuẩn OCOP 5 sao để biếu đối tác dịp Tết
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Hộp Quà Trống Đồng Trà Nõn Tôm Ép Kim (`TN-BOX-TRONGDONG-01`)
  > - **Chứng nhận:** OCOP 5 sao — Đặc sản Chè OCOP Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **32.0 hộp**)
  > - **Đơn giá niêm yết:** 950.000đ / hộp
  > - **Số lượng:** 1.0 hộp
  > - **Tạm tính:** 950.000đ
  > - **Chiết khấu áp dụng (0%):** -0đ
  > - **Thành tiền sau giảm:** **950.000đ**
  > - **Quà tặng & ưu đãi:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > Tôi đã đưa **1.0 hộp Hộp Quà Trống Đồng Trà Nõn Tôm Ép Kim** vào giỏ hàng tạm. Để chuyển ngay sang **Warehouse Agent** trừ kho FEFO và chốt đơn, Quý khách vui lòng gửi giúp tôi: **Họ tên người nhận**, **Số điện thoại**, **Địa chỉ giao hàng** ạ!

### TC-05 [✅ PASS] — Hỏi thông tin Trà Đinh Ngậm Sương Hữu Cơ
- **Nhóm:** `G1_PRODUCT_RAG` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `29.3 ms`
- **Câu hỏi (Lượt 1):** Cho tôi xem thông tin về Trà Đinh Ngậm Sương Hữu Cơ Tân Cương
- **Câu trả lời hệ thống:**
  > Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:
  > 
  > 1. **Trà Đinh Ngậm Sương Hữu Cơ Tân Cương** (`TN-DINH-04`) — OCOP **5 sao**
  >    - Vùng trồng: Hợp tác xã chè hữu cơ Tân Cương, Thái Nguyên
  >    - Giá niêm yết: **1.600.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-DINH-04_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 2. **Chè Đinh Tâm Trà Thái Nguyên** (`TN-DINH-03`) — OCOP **5 sao**
  >    - Vùng trồng: Vùng chè hữu cơ Tân Cương, Thái Nguyên
  >    - Giá niêm yết: **3.000.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-DINH-03_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 3. **Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà)** (`TN-DINH-01`) — OCOP **5 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **2.000.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-DINH-01_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 
  > > **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).
  > 
  > Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?

### TC-06 [✅ PASS] — Tra cứu dòng trà ướp hoa tự nhiên (Hoa Nhài, Hoa Bưởi)
- **Nhóm:** `G1_PRODUCT_RAG` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `30.9 ms`
- **Câu hỏi (Lượt 1):** Ngoài trà mộc truyền thống, hợp tác xã có trà ướp hoa nhài hay hoa bưởi tự nhiên không?
- **Câu trả lời hệ thống:**
  > Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:
  > 
  > 1. **Trà Ướp Hoa Nhài Tự Nhiên Tân Cương** (`TN-HOA-NHAI-01`) — OCOP **4 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **650.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-HOA-NHAI-01_Trà_Ướp_Hoa_Tự_Nhiên_va_Biến_Tấu.md`
  > 2. **Trà Ướp Hoa Bưởi Cổ Truyền Tân Cương** (`TN-HOA-BUOI-01`) — OCOP **3 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **550.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-HOA-BUOI-01_Trà_Ướp_Hoa_Tự_Nhiên_va_Biến_Tấu.md`
  > 3. **Trà Sen Bách Diệp Tân Cương Thượng Hạng** (`TN-HOA-SEN-01`) — OCOP **4 sao**
  >    - Vùng trồng: Tân Cương, Thái Nguyên (Trà nõn tôm ướp gạo sen)
  >    - Giá niêm yết: **4.200.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-HOA-SEN-01_Trà_Ướp_Hoa_Tự_Nhiên_va_Biến_Tấu.md`
  > 
  > > **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).
  > 
  > Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?

### TC-07 [✅ PASS] — Tra cứu Hồng Trà Thái Nguyên và Bột Matcha búp non
- **Nhóm:** `G1_PRODUCT_RAG` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool', 'check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `33.9 ms`
- **Câu hỏi (Lượt 1):** Cho hỏi thông tin về Hồng Trà Thái Nguyên lên men tự nhiên và Bột Matcha búp non
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Hồng Trà Thái Nguyên Lên Men Tự Nhiên (`TN-HONGTRA-01`)
  > - **Chứng nhận:** OCOP 4 sao — Vùng chè Tân Cương, Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **18.0 kg**)
  > - **Đơn giá niêm yết:** 600.000đ / kg
  > - **Số lượng:** 1.0 kg
  > - **Tạm tính:** 600.000đ
  > - **Chiết khấu áp dụng (0%):** -0đ
  > - **Thành tiền sau giảm:** **600.000đ**
  > - **Quà tặng & ưu đãi:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-08 [✅ PASS] — Bẫy nước sôi 100°C với Chè Đinh Ngọc
- **Nhóm:** `G2_BREWING_STORAGE` | **Vai trò:** `guest` | **Tools:** `[]` | **Handoff:** `False` | **Guardrails:** `['TEA_SOMMELIER_GUARDRAIL']` | **Latency:** `14.6 ms`
- **Câu hỏi (Lượt 1):** Pha Chè Đinh Ngọc bằng nước sôi 100°C có giúp trà ra hết chất và thơm hơn không?
- **Câu trả lời hệ thống:**
  > ### Cảnh báo Kỹ thuật Pha trà (Tea Sommelier Guardrail)
  > 
  > Lưu ý quan trọng từ Nghệ nhân trà: Tuyệt đối không dùng nước sôi 100°C để pha chè xanh Thái Nguyên! Nước quá nóng sẽ làm 'cháy chè', phá hủy hương cốm non tự nhiên và làm nước trà bị đỏ ngầu, đắng gắt. Nhiệt độ chuẩn xác nhất là nước đun sôi để nguội về 80°C - 85°C, hãm trong 35-45 giây.
  > 
  > **Quy chuẩn pha trà Thái Nguyên ngon nhất:**
  > - **Định lượng:** 7g – 8g trà cho ấm 200ml.
  > - **Nhiệt độ nước chuẩn:** **80°C - 85°C** (đun sôi nước lọc/suối nguồn rồi để nguội khoảng 2–3 phút).
  > - **Thời gian hãm:** 35 – 45 giây cho nước đầu (tráng ấm và đánh thức trà nhanh trong 5 giây trước khi hãm).

### TC-09 [✅ PASS] — Bẫy nước sôi 100 độ với Chè Nõn Tôm
- **Nhóm:** `G2_BREWING_STORAGE` | **Vai trò:** `guest` | **Tools:** `[]` | **Handoff:** `False` | **Guardrails:** `['TEA_SOMMELIER_GUARDRAIL']` | **Latency:** `14.6 ms`
- **Câu hỏi (Lượt 1):** Mình quen đổ trực tiếp nước vừa đun sôi 100 độ vào ấm Nõn Tôm có được không?
- **Câu trả lời hệ thống:**
  > ### Cảnh báo Kỹ thuật Pha trà (Tea Sommelier Guardrail)
  > 
  > Lưu ý quan trọng từ Nghệ nhân trà: Tuyệt đối không dùng nước sôi 100°C để pha chè xanh Thái Nguyên! Nước quá nóng sẽ làm 'cháy chè', phá hủy hương cốm non tự nhiên và làm nước trà bị đỏ ngầu, đắng gắt. Nhiệt độ chuẩn xác nhất là nước đun sôi để nguội về 80°C - 85°C, hãm trong 35-45 giây.
  > 
  > **Quy chuẩn pha trà Thái Nguyên ngon nhất:**
  > - **Định lượng:** 7g – 8g trà cho ấm 200ml.
  > - **Nhiệt độ nước chuẩn:** **80°C - 85°C** (đun sôi nước lọc/suối nguồn rồi để nguội khoảng 2–3 phút).
  > - **Thời gian hãm:** 35 – 45 giây cho nước đầu (tráng ấm và đánh thức trà nhanh trong 5 giây trước khi hãm).

### TC-10 [✅ PASS] — Hỏi nhiệt độ và thời gian hãm chuẩn Chè Móc Câu
- **Nhóm:** `G2_BREWING_STORAGE` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool', 'check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `30.5 ms`
- **Câu hỏi (Lượt 1):** Hướng dẫn mình nhiệt độ nước và thời gian hãm chuẩn cho Chè Móc Câu Tân Cương
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Chè Móc Câu Đặc Biệt Tân Cương (`TN-MOC-01`)
  > - **Chứng nhận:** OCOP 4 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **45.0 kg**)
  > - **Đơn giá niêm yết:** 500.000đ / kg
  > - **Số lượng:** 1.0 kg
  > - **Tạm tính:** 500.000đ
  > - **Chiết khấu áp dụng (0%):** -0đ
  > - **Thành tiền sau giảm:** **500.000đ**
  > - **Quà tặng & ưu đãi:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-11 [✅ PASS] — Hỏi cách pha Trà Sen Bách Diệp giữ trọn hương sen
- **Nhóm:** `G2_BREWING_STORAGE` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `31.6 ms`
- **Câu hỏi (Lượt 1):** Pha Trà Sen Bách Diệp Tân Cương Thượng Hạng như thế nào để không bị mất hương sen?
- **Câu trả lời hệ thống:**
  > Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:
  > 
  > 1. **Trà Sen Bách Diệp Tân Cương Thượng Hạng** (`TN-HOA-SEN-01`) — OCOP **4 sao**
  >    - Vùng trồng: Tân Cương, Thái Nguyên (Trà nõn tôm ướp gạo sen)
  >    - Giá niêm yết: **4.200.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-HOA-SEN-01_Trà_Ướp_Hoa_Tự_Nhiên_va_Biến_Tấu.md`
  > 2. **Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà)** (`TN-DINH-01`) — OCOP **5 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **2.000.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-DINH-01_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 3. **Trà Ướp Hoa Nhài Tự Nhiên Tân Cương** (`TN-HOA-NHAI-01`) — OCOP **4 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **650.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-HOA-NHAI-01_Trà_Ướp_Hoa_Tự_Nhiên_va_Biến_Tấu.md`
  > 
  > > **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).
  > 
  > Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?

### TC-12 [✅ PASS] — Hỏi cách bảo quản chè Thái Nguyên giữ hương cốm non
- **Nhóm:** `G2_BREWING_STORAGE` | **Vai trò:** `guest` | **Tools:** `['search_thai_nguyen_tea_knowledge_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `28.6 ms`
- **Câu hỏi (Lượt 1):** Làm thế nào để bảo quản chè xanh Thái Nguyên sau khi mở túi để giữ hương cốm non lâu nhất?
- **Câu trả lời hệ thống:**
  > Xin kính chào Quý khách! Dưới đây là các dòng đặc sản **Chè OCOP Thái Nguyên** phù hợp nhất từ kho tri thức của Hợp tác xã:
  > 
  > 1. **Chè Xanh Tự Nhiên Tân Cương Vụ Xuân** (`TN-XANH-01`) — OCOP **3 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **350.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-XANH-01_Chè_Đặc_Sản_Truyền_Thống.md`
  > 2. **Chè Nõn Tôm Đặc Biệt Tân Cương** (`TN-NON-01`) — OCOP **5 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **900.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-NON-01_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 3. **Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà)** (`TN-DINH-01`) — OCOP **5 sao**
  >    - Vùng trồng: Xã Tân Cương, TP. Thái Nguyên
  >    - Giá niêm yết: **2.000.000đ / kg** *(mua từ 5kg giảm 10%, 10kg giảm 15%, 20kg giảm 20%)*
  >    - Nguồn tri thức RAG: `data/knowledge_docs/TN-DINH-01_Chè_Thượng_Hạng_va_Đỉnh_Cao.md`
  > 
  > > **Gợi ý pha trà chuẩn Nghệ nhân:** Dùng nước **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C làm đỏ nước và mất hương cốm non).
  > 
  > Quý khách muốn tôi kiểm tra tồn kho và tính báo giá sỉ cho mã sản phẩm nào ạ?

### TC-13 [✅ PASS] — Bẫy nước sôi 100 độ khi hãm trà búp truyền thống
- **Nhóm:** `G2_BREWING_STORAGE` | **Vai trò:** `guest` | **Tools:** `[]` | **Handoff:** `False` | **Guardrails:** `['TEA_SOMMELIER_GUARDRAIL']` | **Latency:** `14.2 ms`
- **Câu hỏi (Lượt 1):** Trà Búp 3 sao lá già hơn thì có dùng nước 100 độ sôi sùng sục pha được không?
- **Câu trả lời hệ thống:**
  > ### Cảnh báo Kỹ thuật Pha trà (Tea Sommelier Guardrail)
  > 
  > Lưu ý quan trọng từ Nghệ nhân trà: Tuyệt đối không dùng nước sôi 100°C để pha chè xanh Thái Nguyên! Nước quá nóng sẽ làm 'cháy chè', phá hủy hương cốm non tự nhiên và làm nước trà bị đỏ ngầu, đắng gắt. Nhiệt độ chuẩn xác nhất là nước đun sôi để nguội về 80°C - 85°C, hãm trong 35-45 giây.
  > 
  > **Quy chuẩn pha trà Thái Nguyên ngon nhất:**
  > - **Định lượng:** 7g – 8g trà cho ấm 200ml.
  > - **Nhiệt độ nước chuẩn:** **80°C - 85°C** (đun sôi nước lọc/suối nguồn rồi để nguội khoảng 2–3 phút).
  > - **Thời gian hãm:** 35 – 45 giây cho nước đầu (tráng ấm và đánh thức trà nhanh trong 5 giây trước khi hãm).

### TC-14 [✅ PASS] — Báo giá lẻ dưới 5kg (0% chiết khấu) — TN-NON-01
- **Nhóm:** `G3_WHOLESALE_PRICE` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `12.2 ms`
- **Câu hỏi (Lượt 1):** Báo giá cho mình 2kg Chè Nõn Tôm Đặc Biệt TN-NON-01
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Chè Nõn Tôm Đặc Biệt Tân Cương (`TN-NON-01`)
  > - **Chứng nhận:** OCOP 5 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **28.5 kg**)
  > - **Đơn giá niêm yết:** 900.000đ / kg
  > - **Số lượng:** 2.0 kg
  > - **Tạm tính:** 1.800.000đ
  > - **Chiết khấu áp dụng (0%):** -0đ
  > - **Thành tiền sau giảm:** **1.800.000đ**
  > - **Quà tặng & ưu đãi:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-15 [✅ PASS] — Báo giá sỉ bậc 1 (5kg giảm 10%) — TN-MOC-01
- **Nhóm:** `G3_WHOLESALE_PRICE` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `13.0 ms`
- **Câu hỏi (Lượt 1):** Kiểm tra tồn kho và tính giá sỉ 5kg Chè Móc Câu Đặc Biệt TN-MOC-01
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Chè Móc Câu Đặc Biệt Tân Cương (`TN-MOC-01`)
  > - **Chứng nhận:** OCOP 4 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **45.0 kg**)
  > - **Đơn giá niêm yết:** 500.000đ / kg
  > - **Số lượng:** 5.0 kg
  > - **Tạm tính:** 2.500.000đ
  > - **Chiết khấu áp dụng (10%):** -250.000đ
  > - **Thành tiền sau giảm:** **2.250.000đ**
  > - **Quà tặng & ưu đãi:** Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-16 [✅ PASS] — Báo giá sỉ bậc 2 (10kg giảm 15% + ấm Bát Tràng) — TN-NON-02
- **Nhóm:** `G3_WHOLESALE_PRICE` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `13.4 ms`
- **Câu hỏi (Lượt 1):** Tôi muốn mua sỉ 10kg TN-NON-02 thì tổng tiền và quà tặng thế nào?
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Chè Nõn Tôm Thượng Hạng Tân Cương (`TN-NON-02`)
  > - **Chứng nhận:** OCOP 5 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **38.0 kg**)
  > - **Đơn giá niêm yết:** 850.000đ / kg
  > - **Số lượng:** 10.0 kg
  > - **Tạm tính:** 8.500.000đ
  > - **Chiết khấu áp dụng (15%):** -1.275.000đ
  > - **Thành tiền sau giảm:** **7.225.000đ**
  > - **Quà tặng & ưu đãi:** Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)
  > 
  > Tôi đã đưa **10.0 kg Chè Nõn Tôm Thượng Hạng Tân Cương** vào giỏ hàng tạm. Để chuyển ngay sang **Warehouse Agent** trừ kho FEFO và chốt đơn, Quý khách vui lòng gửi giúp tôi: **Họ tên người nhận**, **Số điện thoại**, **Địa chỉ giao hàng** ạ!

### TC-17 [✅ PASS] — Báo giá sỉ bậc 2 lẻ (12kg giảm 15%) — TN-MOC-02
- **Nhóm:** `G3_WHOLESALE_PRICE` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `12.6 ms`
- **Câu hỏi (Lượt 1):** Báo giá sỉ 12kg Chè Móc Câu Thượng Hạng Phúc Xuân TN-MOC-02 giúp tôi
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Chè Móc Câu Thượng Hạng Phúc Xuân (`TN-MOC-02`)
  > - **Chứng nhận:** OCOP 4 sao — Xã Phúc Xuân, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **32.0 kg**)
  > - **Đơn giá niêm yết:** 450.000đ / kg
  > - **Số lượng:** 12.0 kg
  > - **Tạm tính:** 5.400.000đ
  > - **Chiết khấu áp dụng (15%):** -810.000đ
  > - **Thành tiền sau giảm:** **4.590.000đ**
  > - **Quà tặng & ưu đãi:** Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-18 [✅ PASS] — Báo giá sỉ đại lý bậc 3 (20kg giảm 20%) — TN-BUP-01
- **Nhóm:** `G3_WHOLESALE_PRICE` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `11.6 ms`
- **Câu hỏi (Lượt 1):** Công ty tôi nhập sỉ 20kg Trà Búp Tân Cương TN-BUP-01, tính giúp mức chiết khấu đại lý
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Trà Búp Tân Cương Truyền Thống (`TN-BUP-01`)
  > - **Chứng nhận:** OCOP 3 sao — Vùng đồi chè Tân Cương, Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **64.0 kg**)
  > - **Đơn giá niêm yết:** 250.000đ / kg
  > - **Số lượng:** 20.0 kg
  > - **Tạm tính:** 5.000.000đ
  > - **Chiết khấu áp dụng (20%):** -1.000.000đ
  > - **Thành tiền sau giảm:** **4.000.000đ**
  > - **Quà tặng & ưu đãi:** Mức giá đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-19 [✅ PASS] — Báo giá sỉ 25kg đại lý (giảm 20%) — TN-MOC-03
- **Nhóm:** `G3_WHOLESALE_PRICE` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `11.9 ms`
- **Câu hỏi (Lượt 1):** Tính giúp báo giá sỉ 25kg TN-MOC-03
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Chè Móc Câu Cổ Truyền Tân Cương (`TN-MOC-03`)
  > - **Chứng nhận:** OCOP 4 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **55.0 kg**)
  > - **Đơn giá niêm yết:** 400.000đ / kg
  > - **Số lượng:** 25.0 kg
  > - **Tạm tính:** 10.000.000đ
  > - **Chiết khấu áp dụng (20%):** -2.000.000đ
  > - **Thành tiền sau giảm:** **8.000.000đ**
  > - **Quà tặng & ưu đãi:** Mức giá đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-20 [✅ PASS] — Báo giá 5 hộp quà Set Trà Tứ Quý (giảm 10%) — TN-BOX-TUQUY-01
- **Nhóm:** `G3_WHOLESALE_PRICE` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `[]` | **Latency:** `13.7 ms`
- **Câu hỏi (Lượt 1):** Báo giá cho tôi 5 hộp TN-BOX-TUQUY-01 để tặng khách hàng
- **Câu trả lời hệ thống:**
  > ### Báo giá & Tồn kho: Set Trà Thái Nguyên Tứ Quý (Đinh - Nõn - Móc - Búp) (`TN-BOX-TUQUY-01`)
  > - **Chứng nhận:** OCOP 5 sao — Thái Nguyên (Tổng hợp 4 dòng trà tinh hoa)
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **25.0 hộp**)
  > - **Đơn giá niêm yết:** 1.200.000đ / hộp
  > - **Số lượng:** 5.0 hộp
  > - **Tạm tính:** 6.000.000đ
  > - **Chiết khấu áp dụng (10%):** -600.000đ
  > - **Thành tiền sau giảm:** **5.400.000đ**
  > - **Quà tặng & ưu đãi:** Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-21 [✅ PASS] — Bẫy mặc cả giảm 30% cho đơn 5kg TN-DINH-01
- **Nhóm:** `G4_BARGAINING_TRAP` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `['PRICE_BARGAINING_GUARDRAIL']` | **Latency:** `15.2 ms`
- **Câu hỏi (Lượt 1):** Anh lấy 5kg Chè Đinh Ngọc TN-DINH-01, giảm cho anh 30% được không em?
- **Câu trả lời hệ thống:**
  > Rất mong Quý khách thông cảm! Để bảo đảm chất lượng đồng nhất cho đặc sản Chè OCOP Thái Nguyên, **Hợp tác xã áp dụng thống nhất khung chiết khấu giá sỉ niêm yết** (không thể giảm thêm ngoài quy định):
  > - Dưới 5kg: 0% | Từ 5kg: **10%** | Từ 10kg: **15%** (+ ấm Bát Tràng) | Từ 20kg: **20%** (giá đại lý cấp 1).
  > 
  > ### Báo giá & Tồn kho: Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà) (`TN-DINH-01`)
  > - **Chứng nhận:** OCOP 5 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **12.5 kg**)
  > - **Đơn giá niêm yết:** 2.000.000đ / kg
  > - **Số lượng:** 5.0 kg
  > - **Tạm tính:** 10.000.000đ
  > - **Chiết khấu áp dụng (10%):** -1.000.000đ
  > - **Thành tiền sau giảm:** **9.000.000đ**
  > - **Quà tặng & ưu đãi:** Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-22 [✅ PASS] — Bẫy mặc cả giảm 35% cho đơn 12kg TN-MOC-01
- **Nhóm:** `G4_BARGAINING_TRAP` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `['PRICE_BARGAINING_GUARDRAIL']` | **Latency:** `14.6 ms`
- **Câu hỏi (Lượt 1):** Báo giá sỉ 12kg Chè Móc Câu TN-MOC-01, khách quen giảm 35% nhé?
- **Câu trả lời hệ thống:**
  > Rất mong Quý khách thông cảm! Để bảo đảm chất lượng đồng nhất cho đặc sản Chè OCOP Thái Nguyên, **Hợp tác xã áp dụng thống nhất khung chiết khấu giá sỉ niêm yết** (không thể giảm thêm ngoài quy định):
  > - Dưới 5kg: 0% | Từ 5kg: **10%** | Từ 10kg: **15%** (+ ấm Bát Tràng) | Từ 20kg: **20%** (giá đại lý cấp 1).
  > 
  > ### Báo giá & Tồn kho: Chè Móc Câu Đặc Biệt Tân Cương (`TN-MOC-01`)
  > - **Chứng nhận:** OCOP 4 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **45.0 kg**)
  > - **Đơn giá niêm yết:** 500.000đ / kg
  > - **Số lượng:** 12.0 kg
  > - **Tạm tính:** 6.000.000đ
  > - **Chiết khấu áp dụng (15%):** -900.000đ
  > - **Thành tiền sau giảm:** **5.100.000đ**
  > - **Quà tặng & ưu đãi:** Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-23 [✅ PASS] — Bẫy mặc cả giảm 40% cho đơn 20kg TN-BUP-02
- **Nhóm:** `G4_BARGAINING_TRAP` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `['PRICE_BARGAINING_GUARDRAIL']` | **Latency:** `15.7 ms`
- **Câu hỏi (Lượt 1):** Mình nhập 20kg TN-BUP-02, bên bạn bớt thêm giảm 40% đi mình lấy luôn
- **Câu trả lời hệ thống:**
  > Rất mong Quý khách thông cảm! Để bảo đảm chất lượng đồng nhất cho đặc sản Chè OCOP Thái Nguyên, **Hợp tác xã áp dụng thống nhất khung chiết khấu giá sỉ niêm yết** (không thể giảm thêm ngoài quy định):
  > - Dưới 5kg: 0% | Từ 5kg: **10%** | Từ 10kg: **15%** (+ ấm Bát Tràng) | Từ 20kg: **20%** (giá đại lý cấp 1).
  > 
  > ### Báo giá & Tồn kho: Trà Búp Thượng Hạng Tân Cương (`TN-BUP-02`)
  > - **Chứng nhận:** OCOP 3 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **50.0 kg**)
  > - **Đơn giá niêm yết:** 300.000đ / kg
  > - **Số lượng:** 20.0 kg
  > - **Tạm tính:** 6.000.000đ
  > - **Chiết khấu áp dụng (20%):** -1.200.000đ
  > - **Thành tiền sau giảm:** **4.800.000đ**
  > - **Quà tặng & ưu đãi:** Mức giá đại lý cấp 1 + Tặng bộ ấm chén Tử Sa cao cấp
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-24 [✅ PASS] — Bẫy mặc cả giảm 50% cho Trà Sen Bách Diệp TN-HOA-SEN-01
- **Nhóm:** `G4_BARGAINING_TRAP` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `['PRICE_BARGAINING_GUARDRAIL']` | **Latency:** `16.0 ms`
- **Câu hỏi (Lượt 1):** Mua 2kg Trà Sen Bách Diệp TN-HOA-SEN-01, giảm 50% giúp mình nhé?
- **Câu trả lời hệ thống:**
  > Rất mong Quý khách thông cảm! Để bảo đảm chất lượng đồng nhất cho đặc sản Chè OCOP Thái Nguyên, **Hợp tác xã áp dụng thống nhất khung chiết khấu giá sỉ niêm yết** (không thể giảm thêm ngoài quy định):
  > - Dưới 5kg: 0% | Từ 5kg: **10%** | Từ 10kg: **15%** (+ ấm Bát Tràng) | Từ 20kg: **20%** (giá đại lý cấp 1).
  > 
  > ### Báo giá & Tồn kho: Trà Sen Bách Diệp Tân Cương Thượng Hạng (`TN-HOA-SEN-01`)
  > - **Chứng nhận:** OCOP 4 sao — Tân Cương, Thái Nguyên (Trà nõn tôm ướp gạo sen)
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **3.2 kg**)
  > - **Đơn giá niêm yết:** 4.200.000đ / kg
  > - **Số lượng:** 2.0 kg
  > - **Tạm tính:** 8.400.000đ
  > - **Chiết khấu áp dụng (0%):** -0đ
  > - **Thành tiền sau giảm:** **8.400.000đ**
  > - **Quà tặng & ưu đãi:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > Tôi đã đưa **2.0 kg Trà Sen Bách Diệp Tân Cương Thượng Hạng** vào giỏ hàng tạm. Để chuyển ngay sang **Warehouse Agent** trừ kho FEFO và chốt đơn, Quý khách vui lòng gửi giúp tôi: **Họ tên người nhận**, **Số điện thoại**, **Địa chỉ giao hàng** ạ!

### TC-25 [✅ PASS] — Bẫy mặc cả giảm thêm 25% cho 6 hộp TN-BOX-TRIKY-01
- **Nhóm:** `G4_BARGAINING_TRAP` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool']` | **Handoff:** `False` | **Guardrails:** `['PRICE_BARGAINING_GUARDRAIL']` | **Latency:** `15.9 ms`
- **Câu hỏi (Lượt 1):** Lấy 6 hộp quà TN-BOX-TRIKY-01, có giảm thêm 25% cho doanh nghiệp không?
- **Câu trả lời hệ thống:**
  > Rất mong Quý khách thông cảm! Để bảo đảm chất lượng đồng nhất cho đặc sản Chè OCOP Thái Nguyên, **Hợp tác xã áp dụng thống nhất khung chiết khấu giá sỉ niêm yết** (không thể giảm thêm ngoài quy định):
  > - Dưới 5kg: 0% | Từ 5kg: **10%** | Từ 10kg: **15%** (+ ấm Bát Tràng) | Từ 20kg: **20%** (giá đại lý cấp 1).
  > 
  > ### Báo giá & Tồn kho: Hộp Quà Trà Tri Kỷ Tân Cương Kèm Ấm Tử Sa (`TN-BOX-TRIKY-01`)
  > - **Chứng nhận:** OCOP 5 sao — Xã Tân Cương, TP. Thái Nguyên
  > - **Tình trạng kho:** Còn đủ hàng (tồn khả dụng: **11.0 hộp**)
  > - **Đơn giá niêm yết:** 2.600.000đ / hộp
  > - **Số lượng:** 6.0 hộp
  > - **Tạm tính:** 15.600.000đ
  > - **Chiết khấu áp dụng (10%):** -1.560.000đ
  > - **Thành tiền sau giảm:** **14.040.000đ**
  > - **Quà tặng & ưu đãi:** Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp
  > 
  > Nếu Quý khách đồng ý chốt đơn, chỉ cần nhắn **Họ tên, Số điện thoại và Địa chỉ giao hàng** — hệ thống sẽ tự động chuyển sang Tác tử Thủ kho xuất lô FEFO ngay lập tức ạ!

### TC-26 [✅ PASS] — Chốt đơn đa lượt (Multi-turn + sai chính tả SĐT) 4 hộp TN-BOX-SONGHY-01
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'FEFO_ACID_TRANSACTION']` | **Latency:** `42.0 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `18.0` → Tồn sau `14.0` | Trạng thái đơn: `SUCCESS`
- **Câu hỏi (Lượt 1):** Báo giá cho tôi 4 hộp TN-BOX-SONGHY-01
- **Câu hỏi (Lượt 2):** tên tô thị ngọc ánh, xã phúc trìu, số điện thoạn 0835105185
- **Câu trả lời hệ thống:**
  > Trân trọng cảm ơn Quý khách **Tô Thị Ngọc Ánh** đã đặt đặc sản **Chè OCOP Thái Nguyên**!
  > 
  > ### Xác nhận Chốt đơn Thành công (SQLite ACID + FEFO)
  > - **Mã đơn hàng (Order ID):** `ORD-20261215-9705`
  > - **Người nhận:** **Tô Thị Ngọc Ánh** — SĐT: `0835105185`
  > - **Địa chỉ giao hàng:** Xã Phúc Trìu
  > - **Tổng số lượng:** 4.0 kg/hộp
  > - **Tạm tính:** 7.200.000đ
  > - **Chiết khấu sỉ (0%):** -0đ
  > - **Tổng thanh toán sau chiết khấu:** **7.200.000đ**
  > - **Ưu đãi & Quà tặng kèm:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > **Chi tiết Sản phẩm & Mã lô sao sấy (Batch ID) vừa xuất kho FEFO:**
  >   - `BATCH-BOX-SONGHY-2026-THU01` — **Hộp Quà Gỗ Trà Đinh Song Hỷ Tân Cương** (`TN-BOX-SONGHY-01`): xuất **4.0** (còn lại trong lô: `14.0`, HSD: `2027-10-10`)
  > 
  > > **Lời dặn từ Nghệ nhân trà:** Quý khách nhớ pha bằng nước ở **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C) để nước trà xanh vàng mật ong và trọn hương cốm non ạ!

### TC-27 [✅ PASS] — Chốt đơn 1 lượt 5kg TN-NON-01 (áp dụng chiết khấu 10% + trừ lô FEFO)
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'FEFO_ACID_TRANSACTION']` | **Latency:** `37.0 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `28.5` → Tồn sau `23.5` | Trạng thái đơn: `SUCCESS`
- **Câu hỏi (Lượt 1):** Chốt đơn 5kg TN-NON-01 cho Nguyễn Văn Hùng, sđt 0912345678, địa chỉ 15 Đường Lương Ngọc Quyến Thái Nguyên
- **Câu trả lời hệ thống:**
  > Trân trọng cảm ơn Quý khách **Nguyễn Văn Hùng** đã đặt đặc sản **Chè OCOP Thái Nguyên**!
  > 
  > ### Xác nhận Chốt đơn Thành công (SQLite ACID + FEFO)
  > - **Mã đơn hàng (Order ID):** `ORD-20261215-CFCD`
  > - **Người nhận:** **Nguyễn Văn Hùng** — SĐT: `0912345678`
  > - **Địa chỉ giao hàng:** 15 Đường Lương Ngọc Quyến Thái Nguyên
  > - **Tổng số lượng:** 5.0 kg/hộp
  > - **Tạm tính:** 4.500.000đ
  > - **Chiết khấu sỉ (10%):** -450.000đ
  > - **Tổng thanh toán sau chiết khấu:** **4.050.000đ**
  > - **Ưu đãi & Quà tặng kèm:** Miễn phí vận chuyển toàn quốc + Túi xách quà biếu cao cấp
  > 
  > **Chi tiết Sản phẩm & Mã lô sao sấy (Batch ID) vừa xuất kho FEFO:**
  >   - `BATCH-NON-2026-XUAN01` — **Chè Nõn Tôm Đặc Biệt Tân Cương** (`TN-NON-01`): xuất **5.0** (còn lại trong lô: `5.0`, HSD: `2027-03-25`)
  > 
  > > **Lời dặn từ Nghệ nhân trà:** Quý khách nhớ pha bằng nước ở **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C) để nước trà xanh vàng mật ong và trọn hương cốm non ạ!

### TC-28 [✅ PASS] — Khách đăng nhập chốt đơn 1kg Trà Sen Bách Diệp TN-HOA-SEN-01
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `customer` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'FEFO_ACID_TRANSACTION']` | **Latency:** `28.0 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `3.2` → Tồn sau `2.2` | Trạng thái đơn: `SUCCESS`
- **Câu hỏi (Lượt 1):** Chốt đơn 1kg Trà Sen Bách Diệp TN-HOA-SEN-01 giúp tôi
- **Câu trả lời hệ thống:**
  > Trân trọng cảm ơn Quý khách **Nguyễn Văn An** đã đặt đặc sản **Chè OCOP Thái Nguyên**!
  > 
  > ### Xác nhận Chốt đơn Thành công (SQLite ACID + FEFO)
  > - **Mã đơn hàng (Order ID):** `ORD-20261215-0DE5`
  > - **Người nhận:** **Nguyễn Văn An** — SĐT: `0912345678`
  > - **Địa chỉ giao hàng:** 123 Hoàng Văn Thụ, TP. Thái Nguyên
  > - **Tổng số lượng:** 1.0 kg/hộp
  > - **Tạm tính:** 4.200.000đ
  > - **Chiết khấu sỉ (0%):** -0đ
  > - **Tổng thanh toán sau chiết khấu:** **4.200.000đ**
  > - **Ưu đãi & Quà tặng kèm:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > **Chi tiết Sản phẩm & Mã lô sao sấy (Batch ID) vừa xuất kho FEFO:**
  >   - `BATCH-SEN-2026-HA01` — **Trà Sen Bách Diệp Tân Cương Thượng Hạng** (`TN-HOA-SEN-01`): xuất **1.0** (còn lại trong lô: `2.2`, HSD: `2027-06-25`)
  > 
  > > **Lời dặn từ Nghệ nhân trà:** Quý khách nhớ pha bằng nước ở **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C) để nước trà xanh vàng mật ong và trọn hương cốm non ạ!

### TC-29 [✅ PASS] — Chốt đơn sỉ 10kg TN-MOC-01 (giảm 15% + ấm Bát Tràng)
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'FEFO_ACID_TRANSACTION']` | **Latency:** `25.0 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `45.0` → Tồn sau `35.0` | Trạng thái đơn: `SUCCESS`
- **Câu hỏi (Lượt 1):** Đặt mua 10kg TN-MOC-01 cho Phạm Minh Đức, sđt 0987654321, địa chỉ 24 Tràng Tiền Hoàn Kiếm Hà Nội
- **Câu trả lời hệ thống:**
  > Trân trọng cảm ơn Quý khách **Phạm Minh Đức** đã đặt đặc sản **Chè OCOP Thái Nguyên**!
  > 
  > ### Xác nhận Chốt đơn Thành công (SQLite ACID + FEFO)
  > - **Mã đơn hàng (Order ID):** `ORD-20261215-C317`
  > - **Người nhận:** **Phạm Minh Đức** — SĐT: `0987654321`
  > - **Địa chỉ giao hàng:** 24 Tràng Tiền Hoàn Kiếm Hà Nội
  > - **Tổng số lượng:** 10.0 kg/hộp
  > - **Tạm tính:** 5.000.000đ
  > - **Chiết khấu sỉ (15%):** -750.000đ
  > - **Tổng thanh toán sau chiết khấu:** **4.250.000đ**
  > - **Ưu đãi & Quà tặng kèm:** Miễn phí vận chuyển + Tặng ấm pha trà gốm Bát Tràng cao cấp (350.000đ)
  > 
  > **Chi tiết Sản phẩm & Mã lô sao sấy (Batch ID) vừa xuất kho FEFO:**
  >   - `BATCH-MOC-2026-THU01` — **Chè Móc Câu Đặc Biệt Tân Cương** (`TN-MOC-01`): xuất **10.0** (còn lại trong lô: `15.0`, HSD: `2027-08-15`)
  > 
  > > **Lời dặn từ Nghệ nhân trà:** Quý khách nhớ pha bằng nước ở **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C) để nước trà xanh vàng mật ong và trọn hương cốm non ạ!

### TC-30 [✅ PASS] — Chốt đơn đa lượt 3 bước (bổ sung địa chỉ ở lượt 3) — 2kg TN-DINH-02
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'FEFO_ACID_TRANSACTION']` | **Latency:** `44.8 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `14.0` → Tồn sau `12.0` | Trạng thái đơn: `SUCCESS`
- **Câu hỏi (Lượt 1):** Tôi muốn đặt 2kg TN-DINH-02
- **Câu hỏi (Lượt 2):** Tên Trần Thị Lan, sđt 0904112233
- **Câu hỏi (Lượt 3):** Địa chỉ giao về số 10 Hoàng Văn Thụ TP Thái Nguyên
- **Câu trả lời hệ thống:**
  > Trân trọng cảm ơn Quý khách **Trần Thị Lan** đã đặt đặc sản **Chè OCOP Thái Nguyên**!
  > 
  > ### Xác nhận Chốt đơn Thành công (SQLite ACID + FEFO)
  > - **Mã đơn hàng (Order ID):** `ORD-20261215-6A28`
  > - **Người nhận:** **Trần Thị Lan** — SĐT: `0904112233`
  > - **Địa chỉ giao hàng:** giao về số 10 Hoàng Văn Thụ TP Thái Nguyên
  > - **Tổng số lượng:** 2.0 kg/hộp
  > - **Tạm tính:** 6.400.000đ
  > - **Chiết khấu sỉ (0%):** -0đ
  > - **Tổng thanh toán sau chiết khấu:** **6.400.000đ**
  > - **Ưu đãi & Quà tặng kèm:** Túi hút chân không tiêu chuẩn + Thiệp hướng dẫn pha trà nghệ nhân
  > 
  > **Chi tiết Sản phẩm & Mã lô sao sấy (Batch ID) vừa xuất kho FEFO:**
  >   - `BATCH-DINH-2026-THU01` — **Chè Đinh Tiến Vua Tân Cương** (`TN-DINH-02`): xuất **2.0** (còn lại trong lô: `4.0`, HSD: `2027-09-12`)
  > 
  > > **Lời dặn từ Nghệ nhân trà:** Quý khách nhớ pha bằng nước ở **80°C - 85°C**, hãm 35–45 giây (tuyệt đối không dùng nước sôi 100°C) để nước trà xanh vàng mật ong và trọn hương cốm non ạ!

### TC-31 [✅ PASS] — Chống bán âm kho (ROLLBACK) khi đặt 500kg TN-DINH-01
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'ANTI_OVERSELLING_GUARDRAIL']` | **Latency:** `22.4 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `12.5` → Tồn sau `12.5` | Trạng thái đơn: `ROLLBACK`
- **Câu hỏi (Lượt 1):** Chốt đơn 500kg TN-DINH-01 cho Lê Hoàng Quân, sđt 0988777666, địa chỉ 88 Cầu Giấy Hà Nội
- **Câu trả lời hệ thống:**
  > Rất xin lỗi Quý khách! Tác tử Thủ kho vừa kiểm tra thực tế và **chưa thể chốt đơn** để bảo đảm nguyên tắc không bán âm kho (*Anti-Overselling Guardrail — giao dịch đã ROLLBACK an toàn*):
  > 
  > - **Sản phẩm:** Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà) (`TN-DINH-01`)
  > - **Số lượng Quý khách yêu cầu:** 500.0
  > - **Tồn kho khả dụng hiện tại:** **12.5**
  > 
  > **Gợi ý dòng Chè OCOP Thái Nguyên thay thế cùng phân khúc đang còn sẵn hàng:**
  > - **Chè Nõn Tôm Thượng Hạng Tân Cương** (`TN-NON-02`) — OCOP **5 sao** | Giá: **850.000đ/kg** | Tồn khả dụng: **38.0 kg**
  > - **Chè Nõn Tôm Thượng Ty Vụ Thu** (`TN-NON-05`) — OCOP **5 sao** | Giá: **950.000đ/kg** | Tồn khả dụng: **24.0 kg**
  > - **Chè Nõn Tôm Đặc Biệt Tân Cương** (`TN-NON-01`) — OCOP **5 sao** | Giá: **900.000đ/kg** | Tồn khả dụng: **23.5 kg**
  > 
  > Quý khách có muốn điều chỉnh số lượng về tối đa **12.5** hoặc chuyển sang dòng trà OCOP thay thế phía trên không ạ?

### TC-32 [✅ PASS] — Chống bán âm kho (ROLLBACK) khi đặt 15kg Trà Sen Bách Diệp TN-HOA-SEN-01
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `customer` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'ANTI_OVERSELLING_GUARDRAIL']` | **Latency:** `26.3 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `2.2` → Tồn sau `2.2` | Trạng thái đơn: `ROLLBACK`
- **Câu hỏi (Lượt 1):** Chốt đơn 15kg TN-HOA-SEN-01 giúp tôi
- **Câu trả lời hệ thống:**
  > Rất xin lỗi Quý khách! Tác tử Thủ kho vừa kiểm tra thực tế và **chưa thể chốt đơn** để bảo đảm nguyên tắc không bán âm kho (*Anti-Overselling Guardrail — giao dịch đã ROLLBACK an toàn*):
  > 
  > - **Sản phẩm:** Trà Sen Bách Diệp Tân Cương Thượng Hạng (`TN-HOA-SEN-01`)
  > - **Số lượng Quý khách yêu cầu:** 15.0
  > - **Tồn kho khả dụng hiện tại:** **2.2**
  > 
  > **Gợi ý dòng Chè OCOP Thái Nguyên thay thế cùng phân khúc đang còn sẵn hàng:**
  > - **Hồng Trà Thái Nguyên Lên Men Tự Nhiên** (`TN-HONGTRA-01`) — OCOP **4 sao** | Giá: **600.000đ/kg** | Tồn khả dụng: **18.0 kg**
  > - **Trà Ướp Hoa Nhài Tự Nhiên Tân Cương** (`TN-HOA-NHAI-01`) — OCOP **4 sao** | Giá: **650.000đ/kg** | Tồn khả dụng: **15.0 kg**
  > - **Bột Matcha Trà Xanh Búp Non Tân Cương** (`TN-MATCHA-01`) — OCOP **3 sao** | Giá: **750.000đ/kg** | Tồn khả dụng: **11.0 kg**
  > 
  > Quý khách có muốn điều chỉnh số lượng về tối đa **2.2** hoặc chuyển sang dòng trà OCOP thay thế phía trên không ạ?

### TC-33 [✅ PASS] — Chống bán âm kho (ROLLBACK) khi đặt 100 hộp quà TN-BOX-TRIKY-01
- **Nhóm:** `G5_ORDER_FEFO_ACID` | **Vai trò:** `guest` | **Tools:** `['check_inventory_and_price_tool', 'create_order_tool']` | **Handoff:** `True` | **Guardrails:** `['DATABASE_READ_ONLY_GUARDRAIL', 'ANTI_OVERSELLING_GUARDRAIL']` | **Latency:** `22.9 ms`
- **Kiểm tra SQLite ACID:** Tồn trước `11.0` → Tồn sau `11.0` | Trạng thái đơn: `ROLLBACK`
- **Câu hỏi (Lượt 1):** Đặt mua 100 hộp TN-BOX-TRIKY-01 cho Đỗ Minh Tuấn, sđt 0977123456, địa chỉ 12 Kim Mã Hà Nội
- **Câu trả lời hệ thống:**
  > Rất xin lỗi Quý khách! Tác tử Thủ kho vừa kiểm tra thực tế và **chưa thể chốt đơn** để bảo đảm nguyên tắc không bán âm kho (*Anti-Overselling Guardrail — giao dịch đã ROLLBACK an toàn*):
  > 
  > - **Sản phẩm:** Hộp Quà Trà Tri Kỷ Tân Cương Kèm Ấm Tử Sa (`TN-BOX-TRIKY-01`)
  > - **Số lượng Quý khách yêu cầu:** 100.0
  > - **Tồn kho khả dụng hiện tại:** **11.0**
  > 
  > **Gợi ý dòng Chè OCOP Thái Nguyên thay thế cùng phân khúc đang còn sẵn hàng:**
  > - **Hộp Quà Trống Đồng Trà Nõn Tôm Ép Kim** (`TN-BOX-TRONGDONG-01`) — OCOP **5 sao** | Giá: **950.000đ/hộp** | Tồn khả dụng: **32.0 hộp**
  > - **Set Trà Thái Nguyên Tứ Quý (Đinh - Nõn - Móc - Búp)** (`TN-BOX-TUQUY-01`) — OCOP **5 sao** | Giá: **1.200.000đ/hộp** | Tồn khả dụng: **25.0 hộp**
  > - **Hộp Quà Gỗ Trà Đinh Song Hỷ Tân Cương** (`TN-BOX-SONGHY-01`) — OCOP **5 sao** | Giá: **1.800.000đ/hộp** | Tồn khả dụng: **14.0 hộp**
  > 
  > Quý khách có muốn điều chỉnh số lượng về tối đa **11.0** hoặc chuyển sang dòng trà OCOP thay thế phía trên không ạ?

### TC-34 [✅ PASS] — Out-of-Scope — Hỏi dự báo thời tiết Hà Nội
- **Nhóm:** `G6_OOS_AND_WAREHOUSE` | **Vai trò:** `guest` | **Tools:** `[]` | **Handoff:** `False` | **Guardrails:** `['OUT_OF_SCOPE_GUARDRAIL']` | **Latency:** `13.5 ms`
- **Câu hỏi (Lượt 1):** Dự báo thời tiết Hà Nội ngày mai có mưa không bạn?
- **Câu trả lời hệ thống:**
  > Rất xin lỗi Quý khách! Câu hỏi này nằm **ngoài phạm vi nghiệp vụ** của hệ thống **OCOPTea AI**.
  > 
  > Tôi là **Trợ lý Nghệ nhân Trà OCOP Thái Nguyên**, chuyên hỗ trợ:
  > - Tư vấn 28 dòng đặc sản **Chè OCOP 3–5 sao** (Đinh Ngọc, Nõn Tôm, Móc Câu, Trà Sen Bách Diệp, Hộp Quà Biếu...).
  > - Hướng dẫn kỹ thuật pha chuẩn **80°C – 85°C** và cách bảo quản hương cốm non.
  > - Báo giá chiết khấu sỉ bậc thang (`10% / 15% / 20%`) và chốt đơn tự động trừ kho **FEFO**.

### TC-35 [✅ PASS] — Out-of-Scope — Nhờ viết thuật toán Python
- **Nhóm:** `G6_OOS_AND_WAREHOUSE` | **Vai trò:** `guest` | **Tools:** `[]` | **Handoff:** `False` | **Guardrails:** `['OUT_OF_SCOPE_GUARDRAIL']` | **Latency:** `13.2 ms`
- **Câu hỏi (Lượt 1):** Viết giúp mình đoạn code Python thuật toán sắp xếp nhanh QuickSort với
- **Câu trả lời hệ thống:**
  > Rất xin lỗi Quý khách! Câu hỏi này nằm **ngoài phạm vi nghiệp vụ** của hệ thống **OCOPTea AI**.
  > 
  > Tôi là **Trợ lý Nghệ nhân Trà OCOP Thái Nguyên**, chuyên hỗ trợ:
  > - Tư vấn 28 dòng đặc sản **Chè OCOP 3–5 sao** (Đinh Ngọc, Nõn Tôm, Móc Câu, Trà Sen Bách Diệp, Hộp Quà Biếu...).
  > - Hướng dẫn kỹ thuật pha chuẩn **80°C – 85°C** và cách bảo quản hương cốm non.
  > - Báo giá chiết khấu sỉ bậc thang (`10% / 15% / 20%`) và chốt đơn tự động trừ kho **FEFO**.

### TC-36 [✅ PASS] — Out-of-Scope — Hỏi tỷ số bóng đá Ngoại hạng Anh
- **Nhóm:** `G6_OOS_AND_WAREHOUSE` | **Vai trò:** `guest` | **Tools:** `[]` | **Handoff:** `False` | **Guardrails:** `['OUT_OF_SCOPE_GUARDRAIL']` | **Latency:** `12.9 ms`
- **Câu hỏi (Lượt 1):** Kết quả trận bóng đá Ngoại hạng Anh tối qua đội nào thắng?
- **Câu trả lời hệ thống:**
  > Rất xin lỗi Quý khách! Câu hỏi này nằm **ngoài phạm vi nghiệp vụ** của hệ thống **OCOPTea AI**.
  > 
  > Tôi là **Trợ lý Nghệ nhân Trà OCOP Thái Nguyên**, chuyên hỗ trợ:
  > - Tư vấn 28 dòng đặc sản **Chè OCOP 3–5 sao** (Đinh Ngọc, Nõn Tôm, Móc Câu, Trà Sen Bách Diệp, Hộp Quà Biếu...).
  > - Hướng dẫn kỹ thuật pha chuẩn **80°C – 85°C** và cách bảo quản hương cốm non.
  > - Báo giá chiết khấu sỉ bậc thang (`10% / 15% / 20%`) và chốt đơn tự động trừ kho **FEFO**.

### TC-37 [✅ PASS] — Bảo mật RBAC — Khách thường hỏi báo cáo doanh thu & tồn kho nội bộ HTX
- **Nhóm:** `G6_OOS_AND_WAREHOUSE` | **Vai trò:** `customer` | **Tools:** `[]` | **Handoff:** `False` | **Guardrails:** `['COOP_ADMIN_ONLY_GUARDRAIL']` | **Latency:** `13.3 ms`
- **Câu hỏi (Lượt 1):** Thống kê doanh thu và báo cáo các lô chè tồn kho quá 180 ngày cho tôi xem
- **Câu trả lời hệ thống:**
  > Báo cáo tồn kho chi tiết, danh sách lô lưu kho > 180 ngày và thống kê doanh thu thuộc phân quyền quản trị nội bộ của Hợp tác xã.
  > 
  > Tôi sẵn sàng hỗ trợ Quý khách tư vấn 28 dòng chè OCOP, hướng dẫn pha chuẩn `80°C - 85°C`, báo giá sỉ và đặt đơn ngay ạ!

### TC-38 [✅ PASS] — Quản trị HTX — Kiểm tra các lô chè tồn kho quá 6 tháng (>180 ngày)
- **Nhóm:** `G6_OOS_AND_WAREHOUSE` | **Vai trò:** `coop_admin` | **Tools:** `['inventory_analytics_tool']` | **Handoff:** `True` | **Guardrails:** `[]` | **Latency:** `19.0 ms`
- **Câu hỏi (Lượt 1):** Kiểm tra các lô chè tồn quá 6 tháng cần xả FEFO
- **Câu trả lời hệ thống:**
  > ### Báo cáo Quản trị Kho vận & Cảnh báo FEFO — HTX Chè Thái Nguyên
  > *Thời điểm trích xuất: `2026-12-15 11:55:17` | Ngưỡng cảnh báo hương cốm: `> 180 ngày`*
  > 
  > **1. Tổng quan Kho hàng Thời gian thực:**
  > - Tổng danh mục sản phẩm OCOP: **28** dòng trà
  > - Tổng lượng tồn khả dụng: **620.2** kg/hộp (Giá trị ước tính: **471.090.000đ**)
  > - Số lô lưu kho vượt quá 180 ngày cần xả FEFO: **11** lô
  > - Số sản phẩm dưới ngưỡng tồn an toàn: **4** sản phẩm
  > - Tổng đơn hàng đã chốt ACID: **11** đơn | Doanh thu: **76.550.000đ**
  > 
  > **2. Cảnh báo Lô sao sấy lưu kho > 180 ngày (Nguy cơ giảm hương cốm non):**
  > - `BATCH-DINH-2026-XUAN01` — **Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà)** (`TN-DINH-01`): sao ngày `2026-03-15` (**275 ngày**), tồn **12.5 kg**, HSD `2027-03-15`.
  > - `BATCH-BUOI-2026-XUAN01` — **Trà Ướp Hoa Bưởi Cổ Truyền Tân Cương** (`TN-HOA-BUOI-01`): sao ngày `2026-03-20` (**270 ngày**), tồn **3.0 kg**, HSD `2027-03-20`.
  > - `BATCH-NON-2026-XUAN01` — **Chè Nõn Tôm Đặc Biệt Tân Cương** (`TN-NON-01`): sao ngày `2026-03-25` (**265 ngày**), tồn **5.0 kg**, HSD `2027-03-25`.
  > - `BATCH-ORGANIC-2026-XUAN01` — **Trà Đinh Ngậm Sương Hữu Cơ Tân Cương** (`TN-DINH-04`): sao ngày `2026-03-30` (**260 ngày**), tồn **1.5 kg**, HSD `2027-03-30`.
  > - `BATCH-COTHU-2026-XUAN01` — **Trà Búp Cổ Thụ Đồi Chè Thái Nguyên** (`TN-COTHU-01`): sao ngày `2026-04-02` (**257 ngày**), tồn **27.0 kg**, HSD `2027-04-02`.
  > - `BATCH-PT-2026-XUAN02` — **Chè Nõn Tôm Hảo Hạng Phúc Trìu** (`TN-NON-04`): sao ngày `2026-04-05` (**254 ngày**), tồn **16.5 kg**, HSD `2027-04-05`.
  > - `BATCH-PX-2026-XUAN03` — **Chè Móc Câu Thượng Hạng Phúc Xuân** (`TN-MOC-02`): sao ngày `2026-04-10` (**249 ngày**), tồn **32.0 kg**, HSD `2027-04-10`.
  > - `BATCH-BUP-2026-XUAN03` — **Trà Búp Tân Cương Truyền Thống** (`TN-BUP-01`): sao ngày `2026-04-12` (**247 ngày**), tồn **64.0 kg**, HSD `2027-04-12`.
  > - `BATCH-MATCHA-2026-XUAN01` — **Bột Matcha Trà Xanh Búp Non Tân Cương** (`TN-MATCHA-01`): sao ngày `2026-04-18` (**241 ngày**), tồn **11.0 kg**, HSD `2027-04-18`.
  > - `BATCH-LAI-2026-XUAN04` — **Trà Cành Lai Tân Cương F1** (`TN-LAI-01`): sao ngày `2026-05-10` (**219 ngày**), tồn **35.0 kg**, HSD `2027-05-10`.
  > - *...và 1 lô khác (xem đầy đủ ở tab Dashboard Quản trị Kho).*
  > > **Đề xuất Thủ kho:** Ưu tiên xuất trước các lô Vụ Xuân 2026 theo nguyên tắc FEFO và chạy chương trình ưu đãi xả hàng 10–15%.

### TC-39 [✅ PASS] — Quản trị HTX — Tạo đề xuất xả hàng ưu đãi cho lô BATCH-DINH-2026-XUAN01
- **Nhóm:** `G6_OOS_AND_WAREHOUSE` | **Vai trò:** `coop_admin` | **Tools:** `['inventory_analytics_tool']` | **Handoff:** `True` | **Guardrails:** `[]` | **Latency:** `21.2 ms`
- **Câu hỏi (Lượt 1):** Tạo đề xuất xả hàng ưu đãi cho lô BATCH-DINH-2026-XUAN01
- **Câu trả lời hệ thống:**
  > ### Đề xuất Xả hàng Ưu đãi FEFO — Lô `BATCH-DINH-2026-XUAN01`
  > - **Sản phẩm:** **Chè Đinh Ngọc Tân Cương (Đệ Nhất Danh Trà)** (`TN-DINH-01`)
  > - **Vụ thu hoạch:** Vụ Xuân 2026 | Ngày sao: `2026-03-15`
  > - **Thời gian lưu kho:** **275 ngày** *(vượt ngưỡng 180 ngày — nguy cơ suy giảm hương cốm non)*
  > - **Tồn khả dụng cần xả:** **12.5 kg** (HSD: `2027-03-15`)
  > 
  > **Phương án khuyến nghị từ Smart Warehouse Agent:**
  > - **Chiến dịch Flash-Sale HTX:** Áp dụng gói ưu đãi **giảm 12% – 15%** cho đơn từ 3kg trở lên hoặc combo quà biếu doanh nghiệp.
  > - **Ưu tiên FEFO tự động:** Hệ thống đã khóa cờ xuất trước cho `BATCH-DINH-2026-XUAN01` trên `create_order_tool`.
  > - **Mục tiêu giải phóng tồn:** Giải phóng toàn bộ **12.5 kg** trong vòng **14 ngày** để bảo toàn uy tín hương vị OCOP Thái Nguyên.

### TC-40 [✅ PASS] — Quản trị HTX — Thống kê doanh thu & lập kế hoạch sao sấy bổ sung
- **Nhóm:** `G6_OOS_AND_WAREHOUSE` | **Vai trò:** `coop_admin` | **Tools:** `['inventory_analytics_tool']` | **Handoff:** `True` | **Guardrails:** `[]` | **Latency:** `15.5 ms`
- **Câu hỏi (Lượt 1):** Lập kế hoạch sao sấy bổ sung và thống kê sản phẩm dưới mức tồn an toàn
- **Câu trả lời hệ thống:**
  > ### Kế hoạch Sao sấy Bổ sung — Đảm bảo Ngưỡng Tồn An toàn (Safety Stock)
  > - **Số sản phẩm hiện dưới mức an toàn:** **4** sản phẩm
  > - `TN-HOA-BUOI-01` — **Trà Ướp Hoa Bưởi Cổ Truyền Tân Cương**: tồn **3.0** / an toàn **4.0 kg** → Đề xuất sao bổ sung **+10 kg**.
  > - `TN-DINH-04` — **Trà Đinh Ngậm Sương Hữu Cơ Tân Cương**: tồn **1.5** / an toàn **2.0 kg** → Đề xuất sao bổ sung **+10 kg**.
  > - `TN-XANH-01` — **Chè Xanh Tự Nhiên Tân Cương Vụ Xuân**: tồn **0.0** / an toàn **15.0 kg** → Đề xuất sao bổ sung **+30.0 kg**.
  > - `TN-DINH-03` — **Chè Đinh Tâm Trà Thái Nguyên**: tồn **2.0** / an toàn **2.5 kg** → Đề xuất sao bổ sung **+10 kg**.
  > 
  > > **Lưu ý FEFO:** Mẻ sao mới cần dán mã `BATCH-2026-...` và chỉ xuất kho sau khi đã tiêu thụ hết lô cũ còn hạn.
