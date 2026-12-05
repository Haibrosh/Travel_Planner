# Hướng dẫn Khởi chạy & Thiết lập Metabase BI Dashboard

Tài liệu này hướng dẫn cách khởi chạy container **Metabase**, kết nối tới **Aiven PostgreSQL** (schema `analytics`) và tạo Dashboard trực quan từ các truy vấn trong [`analytics_queries.sql`](./analytics_queries.sql).

---

## 1. Khởi chạy Metabase Container

Service `metabase` được gắn profile `analytics` trong [`docker-compose.yml`](../docker-compose.yml) để không tự chạy khi team BE/FE dùng `docker compose up` thông thường.

```bash
# Khởi chạy Metabase ở chế độ nền (cổng 3001)
docker compose --profile analytics up -d metabase

# Theo dõi log khởi động (lần đầu chạy mất khoảng 1–2 phút để khởi tạo DB H2)
docker compose --profile analytics logs -f metabase

# Dừng Metabase khi không sử dụng (dữ liệu dashboard vẫn được giữ trong volume metabase_data)
docker compose --profile analytics stop metabase
```

Sau khi log báo `Metabase Initialization COMPLETE`, truy cập giao diện web tại:

- **URL:** `http://localhost:3001`
- **URL tắt:** `http://localhost:3001/dashboard/2-travel-planner`

---

## 2. Kết nối tới Aiven PostgreSQL (Schema `analytics`)

Khi mở `http://localhost:3001` lần đầu:

1. Tạo tài khoản Admin nội bộ trên màn hình Welcome của Metabase.
2. Ở bước **Add your data** (hoặc vào **Settings (biểu tượng bánh răng) → Admin settings → Databases → Add database**):
   - **Database type:** `PostgreSQL`
   - **Display name:** `Travel Planner Analytics (Aiven)`
   - **Host:** Giá trị `DB_HOST` trong file `.env`
   - **Port:** Giá trị `DB_PORT` trong file `.env`
   - **Database name:** Giá trị `DB_NAME` trong file `.env`
   - **Username:** Giá trị `DB_USER` trong file `.env`
   - **Password:** Giá trị `DB_PASS` trong file `.env`
3. **Cấu hình bảo mật SSL (Bắt buộc với Aiven):**
   - Kéo xuống bật **`Use a secure connection (SSL)`**
   - Chọn **SSL Mode:** **`require`**
4. **Giới hạn Schema đồng bộ (Khuyến nghị):**
   - Ở mục **Schemas**, chọn **`Only these`** và nhập **`analytics`** (tránh quét sang các bảng nghiệp vụ `app` và giảm thời gian sync metadata).
5. Nhấn **Save** để Metabase đồng bộ 5 bảng trong schema `analytics` (`destinations_v2`, `places_v2`, `place_rankings`, `place_contents`, `pipeline_log`).

---

## 3. Tạo 5 Biểu đồ & Dashboard

1. Từ thanh menu trên cùng, nhấn **`+ New` → `Dashboard`**, đặt tên (ví dụ: `Travel Planner - Data Pipeline Overview`), rồi nhấn **Create**.
2. Tiếp tục nhấn **`+ New` → `SQL query`**, chọn database **`Travel Planner Analytics (Aiven)`**.
3. Mở file [`pipeline/analytics_queries.sql`](./analytics_queries.sql), copy từng câu SQL tương ứng:
   - **Biểu đồ 1:** Phân bố địa điểm theo 34 tỉnh/thành → chọn **Bar Chart** (`province_name` / `total_pois`).
   - **Biểu đồ 2:** Tỷ lệ 4 danh mục chuẩn → chọn **Pie / Donut Chart** (`category` / `poi_count`).
   - **Biểu đồ 3A & 3B:** Top 20 `ranking_score` cao nhất (**Table**) + Thống kê độ phủ SerpAPI (**Number / KPI Card**).
   - **Biểu đồ 4:** Độ phủ bài viết Wikipedia/Wikidata theo ngôn ngữ & danh mục → chọn **Stacked Bar Chart** (`category` / `article_count`, Breakout: `language`) hoặc **Pivot Table**.
   - **Biểu đồ 5:** Lịch sử chạy Pipeline → chọn **Table** (kèm **Line/Bar Chart** theo `run_at` và `records_loaded` nếu cần).
4. Sau khi chạy thử (`Run query`) và chỉnh kiểu hiển thị (**Visualization**), nhấn **Save** → chọn **Yes, add to dashboard** và gắn vào Dashboard vừa tạo.
5. Sắp xếp bố cục các thẻ trên Dashboard và nhấn **Save**.

## Hình

![Dashboard](./dashboard.png)
