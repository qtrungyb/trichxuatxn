# 🩺 Tool Trích Xuất KQXN & Đối Chiếu Cận Lâm Sàng (`trichxuatxn`)

Ứng dụng web thuần front-end hỗ trợ **trích xuất tự động kết quả xét nghiệm, chẩn đoán hình ảnh, nội soi và khám chuyên khoa từ file PDF (HSBA)**, **đối chiếu tiến độ khám đoàn với danh mục Excel**, và **xuất/copy báo cáo sang Microsoft Excel**.

---

## ✨ Tính năng nổi bật

### 1. Trích xuất PDF hàng loạt (Batch PDF Extraction)
* **Kéo thả / nạp nhiều file PDF HSBA cùng lúc**, có thanh tiến độ chi tiết từng file và cảnh báo ghi đè khi trùng bệnh nhân.
* **Tự động nhận diện hành chính:** Họ và tên, Tuổi, Giới tính từ nhiều mẫu phiếu khác nhau (tự lọc bỏ vùng chữ ký bác sĩ để tránh nhận nhầm tên).
* **Phân tách chính xác chỉ số xét nghiệm:** Tự đọc khoảng tham chiếu (`min - max`, `≤`, `≥`) và xử lý an toàn các tên xét nghiệm chứa số, ký tự mũ hoặc dấu toán học (`CA 15-3`, `CA 19-9`, `CA¹²⁵`, `Ưa axít + Ưa bazơ + Mono`, xét nghiệm nước tiểu...).
* **Tự lọc Kết luận cận lâm sàng:** Tự động rút gọn đúng phần **Kết luận** cho Siêu âm, Nội soi, X-quang, Chụp CLVT sọ não và Khám chuyên khoa.

### 2. Bảng dữ liệu tương tác chuẩn lâm sàng
* **Tự động gom nhóm & sắp xếp chuẩn y khoa:** `Thông tin Hành chính` → `Huyết học` → `Hóa sinh` → `Miễn dịch` → `Vi sinh` → `Nước tiểu` → `Đông máu` → `Chuyên khoa` → `Chẩn đoán hình ảnh` → `Nội soi`.
* **Cảnh báo bất thường trực quan:** Tự động tô đậm **đỏ** (cao hơn ngưỡng), **xanh dương** (thấp hơn ngưỡng), và gắn nhãn màu cho `Dương tính` / `Âm tính`.
* **Chỉnh sửa trực tiếp tại ô (`contenteditable`):** Sửa tay trực tiếp trên bảng, tự động đánh giá lại ngưỡng bất thường ngay khi rời ô.
* **Tùy biến linh hoạt:** Ghim cột hành chính khi cuộn ngang, kéo thả đổi thứ tự cột trên bảng hoặc trong ngăn **Chọn chỉ số**, tìm kiếm toàn cục, sắp xếp tăng/giảm, chuột phải để xóa nhanh bệnh nhân.

### 3. Đối chiếu Danh mục khám đoàn (Reconciliation)
* Nạp trực tiếp file Excel danh mục khám (`.xlsx`, `.xls`) để đối chiếu với các file PDF đã trích xuất:
  * **Tab Tổng quan & Thiếu:** Thống kê nhanh tổng đoàn, số ca đủ 100%, danh sách từng bệnh nhân đang thiếu mục nào, danh sách chưa có PDF, lệch tên hoặc phát sinh ngoài danh mục.
  * **Tab Ma trận đối chiếu:** Hiển thị dạng lưới màu (`✓ Đủ`, `✕ Thiếu`, `~ Thiếu 1 phần`, `⏳ Chờ gửi ngoài`, `? Chưa có PDF`, `+ Ngoài DM`) kèm bộ lọc nhanh.
  * **Tab Cấu hình khớp mục:** Ánh xạ thông minh 1-1 và 1-nhiều (`CTM`, `Điện giải đồ`), tùy chọn chế độ *Bắt buộc / Gửi ngoài (VD: Thinprep) / Bỏ qua (VD: Khám tổng quát)*.
* **Báo cáo 1 chạm:** **Copy báo cáo Zalo** định dạng gọn gàng gửi nhóm khoa hoặc **Xuất Excel đối chiếu** (2 sheet: `TongHopThieu` & `MaTranDoiChieu`).

### 4. Copy & Xuất Excel chuẩn mẫu in
* **Copy vào Excel (3 chế độ):** Cột đang hiển thị, Tất cả dữ liệu, hoặc Chỉ lọc các chỉ số bất thường — giữ nguyên font **Times New Roman 11pt**, khoảng tham chiếu ở tiêu đề cột, tô màu và gắn mũi tên `↑` / `↓`.
* **Xuất file `.xlsx` hoàn chỉnh:** Có khối tiêu đề bệnh viện, kẻ viền bảng, cố định dòng tiêu đề (`Freeze Panes`), khổ ngang A4 sẵn sàng in ấn.

### 5. Đồng bộ Cloud, Lịch sử & Giao diện
* **Lưu lịch sử & đồng bộ đa thiết bị:** Lưu trữ phiên làm việc (gồm cả bộ cột đang chọn và thứ tự cột) qua **Firebase Realtime Database**, dự phòng offline bằng `LocalStorage` và Service Worker (`sw.js`).
* **Cá nhân hóa giao diện:** Chế độ Sáng/Tối (Dark Mode), 3 mức mật độ hiển thị (*Mặc định / Thu gọn / Thoáng*), 16 chủ đề màu bảng (đơn sắc & gradient) và hộp thoại **Cấu hình quy tắc trích xuất (Admin)** trực quan.

---

## 📁 Cấu trúc thư mục

```text
trichxuatxn/
├── index.html          # Giao diện chính, toolbar, drawers và các modals
├── sw.js               # Service Worker (chiến lược Network-First + quản lý cache)
├── 1.png, 2.png, 3.png # Ảnh minh họa trong modal Hướng dẫn sử dụng
├── css/
│   └── style.css       # Toàn bộ giao diện, Light/Dark mode, 16 themes, modal đối chiếu
└── js/
    ├── state.js        # Trạng thái toàn cục, thứ tự nhóm chuẩn, cấu hình Regex & Firebase
    ├── firebase.js     # Đồng bộ workspace và lịch sử dùng chung với Firebase RTDB
    ├── pdf.js          # Bộ phân tích PDF (Hành chính, Xét nghiệm, CĐHA, Nội soi, CK)
    ├── ui.js           # Render bảng, Drawer chọn chỉ số, tìm kiếm, context menu
    ├── excel.js        # Copy dữ liệu có định dạng & xuất file Excel chuẩn y tế
    ├── reconcile.js    # Module đối chiếu file Excel danh mục khám, báo cáo Zalo & Excel
    └── main.js         # Điều phối sự kiện, kéo thả cột, sắp xếp, lịch sử & khởi tạo app# trichxuatxn