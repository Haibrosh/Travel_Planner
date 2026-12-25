# TravelSync — Nền tảng Lập Kế Hoạch Du Lịch Thông Minh Theo Nhóm

**TravelSync** (`Travel_Planner`) là ứng dụng web Fullstack hỗ trợ lập kế hoạch du lịch cộng tác theo thời gian thực dành cho nhóm bạn và gia đình, xây dựng trên kho dữ liệu **35,516 địa điểm (POI)** tại **34 tỉnh/thành phố Việt Nam**.

- **Frontend (Vercel)**: https://travel-planner-six-neon.vercel.app
- **Backend (Render)**: https://travel-planner-backend-staging-ngh2.onrender.com
- **Repository**: https://github.com/Haibrosh/Travel_Planner

---

## 1. Tính năng chính

| Nhóm tính năng | Mô tả ngắn |
| :--- | :--- |
| **Xác thực & Bảo mật** | Đăng ký / Đăng nhập JWT (hạn 7 ngày), phân quyền `OWNER` / `COLLABORATOR` / `ROLE_ADMIN`, khóa cứng CORS & WebSocket origin theo môi trường `staging` / `prod`. |
| **Khám phá 35,516 địa điểm** | Tìm kiếm (`pg_trgm`), lọc theo 34 tỉnh/thành và 4 danh mục (`attraction`, `restaurant`, `cafe`, `hotel`), sắp xếp theo `ranking_score`, xem chi tiết kèm bài viết Wikipedia/Wikidata và thêm trực tiếp vào chuyến đi. |
| **Quản lý chuyến đi & Lịch trình** | Tạo / sửa / xóa chuyến đi, theo dõi trạng thái chuyến đi, kéo thả sắp xếp địa điểm theo ngày bằng `dnd-kit` (Desktop `MouseSensor` + Mobile `TouchSensor`), chống xung đột ghi đè bằng **Last-Write-Wins (LWW)**. |
| **Bản đồ & Tối ưu lộ trình** | Bản đồ tương tác Leaflet (OpenStreetMap), vẽ đường đi đường bộ thực tế bằng **OSRM** kèm nhãn khoảng cách/thời gian từng chặng, và tối ưu thứ tự tham quan bằng thuật toán **Haversine + Nearest Neighbor + 2-opt**. |
| **Ngân sách & Chia tiền nhóm** | Thiết lập ngân sách, ghi nhận chi phí (chia đều theo nhóm chọn hoặc chia tùy chỉnh), thuật toán **Greedy Debt Simplification** tối giản công nợ ("Ai nợ ai") và lưu lịch sử thanh toán. |
| **Hành lý chung (Checklist)** | Danh sách vật dụng theo chuyến đi, theo dõi tiến độ chuẩn bị (%), tích chọn và đồng bộ realtime giữa các thành viên. |
| **Cộng tác & Chat thời gian thực** | Mời bạn đồng hành bằng link token (`/trips/join?token=...`), chat nhóm kèm gửi ảnh (Cloudinary), bình chọn (Poll/Vote) và hiển thị thành viên đang online. |
| **Realtime & Thông báo** | Đồng bộ qua WebSocket **STOMP/SockJS** (`/topic/trips/{tripId}` & `/topic/users/{userId}/notifications`), tự reconnect khi rớt mạng, kèm cảnh báo trạng thái mạng / cold-start Render và Error Boundary toàn cục. |
| **API Quản trị & BI** | Bộ API `ROLE_ADMIN` (`/api/v1/admin/*`) và dashboard phân tích dữ liệu **Metabase** kết nối trực tiếp schema `analytics`. |

---

## 2. Kiến trúc & Công nghệ

```mermaid
flowchart LR
    FE["Frontend (Next.js 16)<br/>Vercel"] -->|REST + JWT| BE["Backend (Spring Boot 3.3)<br/>Render"]
    FE -->|WSS / STOMP SockJS| BE
    FE -->|Proxy /api/routing| OSRM["OSRM Route API"]
    BE -->|JPA / Flyway V1->V16| DB[("PostgreSQL + PostGIS<br/>schemas: app & analytics")]
    BE -->|Upload ảnh chat| CLD["Cloudinary"]
    BE -->|Directions fallback| OSRM
    ETL["Data Pipeline (Python)<br/>OSM PBF + SerpAPI + Wiki"] --> DB
    MB["Metabase BI"] --> DB
```

- **Frontend**: Next.js `16.4.0` (App Router, Turbopack), React `19.3`, TypeScript `5`, Tailwind CSS `4`, TanStack React Query `5`, Zustand `5`, Leaflet / React-Leaflet, `@dnd-kit`, `@stomp/stompjs` + `sockjs-client`, Axios, Lucide Icons.
- **Backend**: Spring Boot `3.3.4` (Java `17`), Spring Security + JWT (`jjwt 0.12.5`), Spring WebSocket (STOMP/SockJS), Spring Data JPA / Hibernate Spatial, Flyway (`V1` → `V16`), OpenAPI / Swagger UI, JUnit 5 / Mockito.
- **Database & Data Pipeline**: PostgreSQL + PostGIS (`app` & `analytics` schemas), Python ETL (`pipeline/`), Metabase BI.

---

## 3. Cấu trúc thư mục

```text
Travel_Planner/
├── frontend/               # Ứng dụng Next.js (App Router)
│   └── src/
│       ├── app/            # Các route: /, /login, /register, /explore, /my-trips, /trips/[id], /trips/join
│       ├── components/     # UI, Layout, Map (Leaflet/OSRM), Modals, Trip Workspace
│       ├── hooks/          # React Query hooks & WebSocket realtime hooks
│       ├── services/       # Axios client & API services
│       └── store/          # Zustand stores
├── backend/                # Ứng dụng Spring Boot API & WebSocket
│   ├── src/main/java/      # Controller, Service, Repository, Model, DTO, Security, Config
│   ├── src/main/resources/ # application*.yml & Flyway migrations (V1 -> V16)
│   ├── src/test/java/      # Unit, Integration, LWW Concurrency & 7-member WS stress tests
│   └── scripts/            # seed_demo_trips.sql, run_seed.py, stress_test_7_users.mjs
├── pipeline/               # Tài liệu Data Pipeline V2, schema analytics & truy vấn BI
├── docs/                   # Báo cáo kiểm thử E2E Bug Tracker & Stress Test Sprint 11
├── docker-compose.yml      # Chạy đồng bộ Backend, Frontend & Metabase
├── render.yaml             # Cấu hình triển khai Backend trên Render
└── .env.example            # Mẫu biến môi trường
```

---

## 4. Hướng dẫn cài đặt & Chạy Local

### 4.1. Yêu cầu môi trường
- **Docker Desktop** (khuyên dùng nếu chạy trọn bộ)
- Hoặc chạy trực tiếp: **Node.js 20+**, **JDK 17+**, **Maven 3.9+**, **PostgreSQL 16+ (kèm PostGIS)**

### 4.2. Cấu hình biến môi trường
Sao chép `.env.example` thành `.env` tại thư mục gốc và điền thông tin kết nối database:

```bash
cp .env.example .env
```

Các biến chính trong `.env`:
- **Database**: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`
- **Backend (tuỳ chọn ở dev, bắt buộc ở `prod`)**: `JWT_SECRET`, `JWT_EXPIRATION`, `CORS_ALLOWED_ORIGINS`, `FRONTEND_URL`, `SPRING_PROFILES_ACTIVE`
- **Cloudinary (upload ảnh chat)**: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **Frontend**: `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:8080`), `NEXT_PUBLIC_WS_URL` (mặc định `http://localhost:8080/ws`)

### 4.3. Cách 1: Chạy bằng Docker Compose

```bash
# Khởi chạy Backend (8080) & Frontend (3000)
docker compose up -d --build

# (Tuỳ chọn) Khởi chạy kèm Metabase BI (3001)
docker compose --profile analytics up -d --build
```

Sau khi chạy xong:
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8080
- **Swagger UI** (profile dev/staging): http://localhost:8080/swagger-ui.html
- **Metabase BI** (khi bật profile `analytics`): http://localhost:3001

### 4.4. Cách 2: Chạy thủ công từng phần

**Backend (Spring Boot):**
```bash
cd backend
mvn spring-boot:run
```

**Frontend (Next.js):**
```bash
cd frontend
npm install
npm run dev
```

---

## 5. Kiểm thử & CI/CD

### Frontend
```bash
cd frontend
npm run lint
npm run build
```

### Backend
```bash
cd backend
mvn test
```

*(Lưu ý: Trên Windows PowerShell, dùng `npm.cmd` nếu gặp chặn Execution Policy.)*

GitHub Actions (`backend-ci.yml` & frontend CI) tự động kiểm tra:
- Lint, TypeScript, Next.js build và Docker build cho Frontend.
- Compile, package, unit/integration test và **Flyway Empty DB (`V1` → `V16`) + Hibernate Validate** với profile `prod` trên container PostgreSQL/PostGIS sạch.

---

## 6. Triển khai Production (Vercel & Render)

- **Frontend (Vercel)**: Set `NEXT_PUBLIC_API_URL` và `NEXT_PUBLIC_WS_URL` trỏ về URL Render Backend.
- **Backend (Render)**: Tham khảo chi tiết tại [`render.yaml`](./render.yaml) và [`backend/STAGING_DEPLOY.md`](./backend/STAGING_DEPLOY.md).
  - Ở môi trường `staging`: cho phép bật Swagger và mở song song origin local + Vercel trong `CORS_ALLOWED_ORIGINS`.
  - Ở môi trường `prod` (`SPRING_PROFILES_ACTIVE=prod`): **bắt buộc** `CORS_ALLOWED_ORIGINS` và `FRONTEND_URL` chỉ dùng `https://` (không wildcard `*`, không `localhost`), `JWT_SECRET` dài tối thiểu 32 bytes khác chuỗi dev mặc định; Swagger tự động tắt và stack trace bị ẩn hoàn toàn.

---

## 7. Tài liệu liên quan

- **Data Pipeline V2 & Báo cáo chất lượng dữ liệu**: [`pipeline/README.md`](./pipeline/README.md), [`pipeline/DATA_QUALITY_REPORT.md`](./pipeline/DATA_QUALITY_REPORT.md)
- **Thiết lập Metabase BI**: [`pipeline/METABASE_SETUP.md`](./pipeline/METABASE_SETUP.md)
- **Seed 2 chuyến đi mẫu**: [`backend/scripts/seed_demo_trips.sql`](./backend/scripts/seed_demo_trips.sql)
- **Kiểm thử E2E & Bug Tracker (Sprint 11)**: [`docs/SPRINT11_E2E_BUG_TRACKER.md`](./docs/SPRINT11_E2E_BUG_TRACKER.md)
- **Stress Test 7 thành viên & LWW Concurrency (Sprint 11)**: [`docs/SPRINT11_STRESS_TEST_7_USERS.md`](./docs/SPRINT11_STRESS_TEST_7_USERS.md)
