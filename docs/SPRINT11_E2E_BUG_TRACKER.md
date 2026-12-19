# Sprint 11 — Báo Cáo Kiểm Thử Tích Hợp E2E & Bug Tracker

- **Ngày thực hiện**: `2026-12-19`
- **Người thực hiện**: Nguyễn Hoàn Hải (PM & Frontend Lead)
- **Môi trường kiểm thử**:
  - **Frontend (Vercel)**: `https://travel-planner-six-neon.vercel.app` (sau khi merge PR #67)
  - **Backend (Render)**: `https://travel-planner-backend-staging-ngh2.onrender.com` (sau khi merge PR #68, kèm biến `FRONTEND_URL` & `CORS_ALLOWED_ORIGINS`)
  - **Khung hình kiểm thử**: Desktop (`1440x900`) & Mobile (`390x844`)

---

## 1. Tổng hợp kết quả kiểm thử 8 luồng nghiệp vụ

| # | Luồng nghiệp vụ | Kết quả | Ghi chú kiểm thử thực tế |
| :-: | :--- | :---: | :--- |
| 1 | Landing (`/`) & Khám phá (`/explore`) | **PARTIAL** | Landing load `200`, 0 lỗi console. `/explore` bản chưa đăng nhập bị đá về `/login` do gọi `/api/v1/trips` (`401`) → **đã fix trong nhánh Sprint 11 này (BUG-01)**. Khi đăng nhập: tải đủ `35,516` địa điểm, lọc `"Đà Lạt"` + `"Quán cà phê"` chính xác (`14` kết quả), mở Modal chi tiết OK; có 8 ảnh Wikimedia trả `status 0`. Mobile `390x844` không tràn ngang. |
| 2 | Đăng ký (`/register`) & Đăng nhập (`/login`) | **PARTIAL** | Lần gửi `/auth/register` đầu tiên lúc Render cold-start bị `502` (Render proxy không gắn CORS header) dù user đã tạo trong DB; đăng ký & đăng nhập tài khoản mới sau đó trả `200`, chuyển hướng đúng và hiển thị Navbar đã đăng nhập. |
| 3 | CRUD Chuyến đi & Workspace (`/my-trips` → `/trips/[id]`) | **PASS** | Tạo chuyến đi `POST /api/v1/trips` (`201`), mở Workspace `/trips/[id]`, trạng thái WebSocket hiển thị **"Trực tuyến"** (`GET /ws/info` trả `200`, 0 lỗi CORS/STOMP sau PR #68). |
| 4 | Lịch trình (`ItineraryTab`) & Bản đồ OSRM (`TripMap`) | **PARTIAL** | Desktop: thêm 3 địa điểm (`201`), bản đồ Leaflet hiển thị đủ tile, marker `1-2-3`, đường đi OSRM (`/api/routing`) kèm nhãn km & phút, tối ưu 2-opt tiết kiệm `3.9 km`. Mobile (`390x844`): chuyển được Danh sách/Bản đồ (`height: 719px`), nhưng tiêu đề thẻ lịch trình bị cắt còn 1 chữ cái và nút `"Xem Lịch trình"` đè lên `"Loại địa điểm"` trên thanh điều khiển bản đồ. |
| 5 | Chi phí & Chia tiền kiểu Trek (`BudgetTab`) | **PASS** | Đặt ngân sách `3.000.000 ₫`, thêm khoản `"Cà phê sáng"` `150.000 ₫`, tỷ lệ ngân sách (`5%`), phân loại danh mục và bảng **Cân bằng chi tiêu (Ai nợ ai)** hiển thị chính xác. |
| 6 | Hành lý (`ChecklistTab`) | **PASS** | Thêm `"Áo khoác"` (`201`), đánh dấu hoàn thành (`PATCH /toggle` → `1/1`, `100%`), xóa mục (`200`) hoạt động mượt. |
| 7 | Cộng tác (`CollabTab`) & Thông báo (`Navbar`) | **PASS** | Link mời sinh ra đúng domain production `https://travel-planner-six-neon.vercel.app/trips/join?token=...` (xác nhận `FRONTEND_URL` hoạt động). Chat nhóm hiển thị tức thì; tạo Poll + Vote cập nhật `0% → 100%`; chuông thông báo trên Navbar gọi `GET /api/v1/notifications` (`200`) không lỗi. |
| 8 | Xóa chuyến đi & Dọn dữ liệu (`DeleteConfirmModal`) | **PASS** | Hộp thoại xác nhận xóa hiển thị rõ ràng, `DELETE /api/v1/trips/{id}` trả `200`, danh sách cập nhật về `0/0`. |

---

## 2. Danh sách lỗi (Bug Tracker) & Phân công xử lý

| Mã lỗi | Mức độ | Mô tả lỗi & Bằng chứng E2E | Phạm vi / File liên quan | Người phụ trách | Trạng thái |
| :--- | :---: | :--- | :--- | :---: | :---: |
| **BUG-01** | **P0 (Nghiêm trọng)** | Khách chưa đăng nhập mở `/explore` bị đá ngay về `/login` do `useMyTrips()` gọi `GET /api/v1/trips` không kiểm tra trạng thái đăng nhập (`401` → `axiosClient` redirect `/login`). | `frontend/src/hooks/useTrips.ts`, `frontend/src/app/explore/page.tsx` | **Nguyễn Hoàn Hải** | **Đã sửa ở PR Sprint 11** *(chỉ gọi `/api/v1/trips` khi có token/đã đăng nhập; chỉ redirect `/login` khi bấm "+ Thêm vào chuyến đi")* |
| **BUG-02** | **P1 (Cao)** | Nhiều ảnh `lh3.googleusercontent.com/grass-cs/...` (pool trong `/trips/[id]`) bị `ERR_BLOCKED_BY_ORB` và 8 ảnh `commons.wikimedia.org/wiki/Special:FilePath/...` (ở `/explore`) trả `status 0` gây khung xám trống (cộng thêm re-render React ghi đè lại `src` lỗi). | `ExploreCard.tsx`, `PlaceDetailModal.tsx`, `ItineraryTab.tsx`, và dữ liệu `photo_url` ở DB / Backend `safe-photo-only` | **Nguyễn Hoàn Hải** *(đã fix FE)* + **Vân Trần / Thảo Tiên** *(tùy chọn rà soát thêm nguồn Wikimedia)* | **Đã sửa FE ở PR Sprint 11** *(bổ sung `referrerPolicy="no-referrer"` + giữ state `failedImageUrl` để fallback Unsplash ổn định, không còn khung xám)* |
| **BUG-03** | **P1 (Cao)** | Trên Mobile (`390x844`), thẻ địa điểm trong danh sách lịch trình (`/trips/[id]`) bị ép ngang quá hẹp khiến tiêu đề địa điểm cắt còn 1 chữ cái (`"K..."`, `"D..."`, `"T..."`) do nằm chung 1 hàng với ảnh, dropdown chọn ngày và nút sửa/xóa. | `frontend/src/components/trips/workspace/ItineraryTab.tsx` | **Nguyễn Hoàn Hải** *(hỗ trợ sửa trực tiếp)* | **Đã sửa ở PR Sprint 11** *(đổi sang `flex-col sm:flex-row`, tiêu đề `line-clamp-2` toàn chiều rộng trên mobile + bổ sung `TouchSensor` kéo thả mượt trên màn hình cảm ứng)* |
| **BUG-04** | **P1 (Cao)** | Trên Mobile (`390x844`) ở chế độ Bản đồ của `/trips/[id]`: (1) Nút nổi `"Xem Lịch trình"` đè lên chữ `"Loại địa điểm"` ở thanh điều khiển dưới; (2) Bản đồ chưa tự `invalidateSize()` / `fitBounds()` khi chuyển từ Danh sách sang Bản đồ hoặc khi thêm điểm mới ngoài khung nhìn. | `frontend/src/components/map/TripMap.tsx`, `frontend/src/components/trips/workspace/ItineraryTab.tsx` | **Nguyễn Hoàn Hải** *(hỗ trợ sửa trực tiếp)* | **Đã sửa ở PR Sprint 11** *(nâng nút `"Xem Lịch trình"` lên `bottom-24`, bổ sung `ResizeObserver` + `invalidateSize` + auto-`fitBounds` thông minh không giật zoom khi kéo thả)* |
| **BUG-05** | **P2 (Trung bình)** | Lần gọi `POST /auth/register` đầu tiên khi Render Free đang ngủ đông (cold-start) trả `502` thiếu CORS header dù tài khoản đã lưu vào DB, khiến người dùng bấm lại lần 2 bị báo `"Email này đã được sử dụng"`. | Render Free tier cold-start + `frontend/src/services/axiosClient.ts` + `NetworkStatusBanner.tsx` | **Nguyễn Hoàn Hải** *(FE timeout 30s + banner)* + **Thảo Tiên** *(warm-up Render trước demo)* | **Đã giảm thiểu ở PR Sprint 11** (`timeout: 30s` + thông báo Render đang khởi động); Tiên warm-up server 15 phút trước buổi bảo vệ |
| **BUG-06** | **P2 (Thấp)** | Một số chi tiết UI nhỏ: (1) Nút `"Khám phá"` trong thanh pill Navbar ở `/my-trips` bị nút `"Tạo chuyến đi"` đè nhẹ do dùng `absolute`; (2) Toast `"Đã sắp xếp lại lộ trình!"` ở góc dưới-phải Desktop hơi đè thanh bản quyền Leaflet; (3) `PlaceDetailModal` chưa có lớp nền tối (`backdrop`) và thuộc tính `role="dialog"`; (4) Thanh lọc danh mục ở `/explore` mobile hiện thanh cuộn ngang thô. | `Navbar.tsx`, `ItineraryTab.tsx`, `PlaceDetailModal.tsx`, `ExploreCategoryFilter.tsx` | **Nguyễn Hoàn Hải** *(hỗ trợ sửa trực tiếp)* | **Đã sửa toàn bộ ở PR Sprint 11** *(chuyển pill Navbar sang flex, đưa Optimize toast lên `top-20 right-5`, thêm backdrop + `role="dialog"` cho `PlaceDetailModal`, ẩn scrollbar trên `ExploreCategoryFilter`)* |

---

## 3. Xác nhận các hạng mục đã đạt chuẩn sau PR #67 & PR #68

- **WebSocket Production (`/ws`)**: Kết nối STOMP qua HTTPS tới Render đạt HTTP `200`, hiển thị trạng thái `"Trực tuyến"` và thành viên online, không phát sinh lỗi CORS sau khi PR #68 siết chặt `CorsOriginValidator`.
- **Link mời cộng tác (`FRONTEND_URL`)**: Đã sinh đúng `https://travel-planner-six-neon.vercel.app/trips/join?token=...` thay vì `localhost:3000`.
- **Chi phí, Hành lý, Chat, Poll, Thông báo, Xóa chuyến đi**: Toàn bộ API thật (`POST`/`PATCH`/`DELETE`) chạy ổn định với PostgreSQL Aiven.
