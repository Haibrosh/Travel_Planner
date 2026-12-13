# Báo cáo Chất lượng Dữ liệu (Data Quality Report)

> **Ngày đo đạc**: 2026-12-12  
> **Nguồn số liệu**: Truy vấn trực tiếp (READ-ONLY) từ PostgreSQL (`analytics` schema) và các tệp trạng thái/manifest thực tế (`data/state/serpapi_requests.jsonl`, `config/serpapi_quota.json`, `config/match_config.json`, `data/staging/serpapi/manifest_run_batch_20261206.json`, `inventory_summary_batch_20261206.json`, `matches_all_batch_20261206.parquet`).

---

## 1. Tóm tắt điều hành (Executive Summary)

| Chỉ số (KPI) | Giá trị thực tế | Ghi chú / Ý nghĩa |
| :--- | :---: | :--- |
| **Tổng số tỉnh/thành (`destinations_v2`)** | **34** | Phủ 100% đơn vị hành chính cấp tỉnh Việt Nam |
| **Tổng số POI chuẩn hóa (`places_v2`)** | **35,516** | Đã khử trùng (30m) và gán `province_code` qua PostGIS |
| **Số tỉnh có ≥ 1 POI đã làm giàu (`rating`)** | **34 / 34 (100%)** | Min `1.23%`, Median `4.37%`, Max `8.86%` |
| **Tổng POI có `rating` & `review_count`** | **1,439 (4.05%)** | Nguồn `serpapi_google_maps` (`1,440` POI có `enrichment_provider`) |
| **Tổng POI có ảnh (`photo_url IS NOT NULL`)** | **1,615 (4.55%)** | Gồm `338` ảnh mở `wikimedia_commons` + `1,277` ảnh `serpapi_google_maps` |
| **Tổng ảnh mở Wikimedia Commons** | **338 (0.95%)** | **100% (`338/338`)** có đầy đủ `photo_attribution` hợp lệ |
| **Tổng bài viết tri thức (`place_contents`)** | **217** | Wikipedia (`191`) + Wikidata (`26`), sạch 100% sau lọc nhiễu |
| **POI đạt "Bộ 3 hoàn chỉnh"** | **84** | Có đồng thời `place_contents` + `rating` + `photo_url` |
| **Bản ghi xếp hạng (`place_rankings`)** | **35,516 (100%)** | Công thức `v2_20261206_wiki_photo_boost`, đồng bộ 1-1 với `places_v2` |

---

## 2. Chất lượng dữ liệu gốc POIs (OpenStreetMap + PostGIS)

Từ snapshot `vietnam-261009.osm.pbf` (`35,932` dòng staging), sau khi khử trùng bán kính `30m` (loại `386` bản ghi trùng) và loại `30` điểm ngoài ranh giới, kho dữ liệu đạt **`35,516` POIs** hợp lệ (`34,186` gán tỉnh bằng `ST_Within`, `1,330` bằng `nearest`).

### 2.1. Phân bố `35,516` POI theo `category` và tỷ lệ làm giàu

| Category | Tổng POI | Tỷ trọng (%) | Có `rating` | Tỷ lệ `rating` (%) | Có `photo_url` | Tỷ lệ `photo_url` (%) | Có `enrichment_provider` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `restaurant` | 10,600 | 29.85% | 284 | 2.68% | 284 | 2.68% | 284 |
| `hotel` | 9,680 | 27.26% | 481 | 4.97% | 489 | 5.05% | 481 |
| `cafe` | 8,233 | 23.18% | 174 | 2.11% | 174 | 2.11% | 174 |
| `attraction` | 7,003 | 19.72% | 500 | 7.14% | 668 | 9.54% | 501 |
| **Tổng cộng** | **35,516** | **100.00%** | **1,439** | **4.05%** | **1,615** | **4.55%** | **1,440** |

### 2.2. Phân bố theo loại hình học OSM (`osm_type`)

| Loại hình học (`osm_type`) | Số lượng POI | Tỷ trọng (%) | Đặc điểm |
| :--- | :---: | :---: | :--- |
| `node` | 30,236 | 85.13% | Điểm tọa độ đơn (nhà hàng, quán cà phê, khách sạn nhỏ) |
| `way` | 5,122 | 14.42% | Đa giác khu vực (công viên, bảo tàng, khu du lịch, resort) |
| `relation` | 158 | 0.44% | Quần thể phức hợp (vườn quốc gia, quần thể di tích lớn) |
| **Tổng cộng** | **35,516** | **100.00%** | |

### 2.3. Độ đầy đủ (Completeness) của các trường thuộc tính nền tảng từ OSM

| Thuộc tính | Số POI có giá trị (khác `NULL`/rỗng) | Tỷ lệ đầy đủ (%) |
| :--- | :---: | :---: |
| `name` | 35,516 | **100.00%** |
| `address` | 11,421 | 32.16% |
| `phone` | 4,352 | 12.25% |
| `opening_hours` | 3,839 | 10.81% |
| `website` | 2,166 | 6.10% |

### 2.4. Độ phủ dữ liệu theo 34 tỉnh/thành phố

Cả **34/34 tỉnh/thành** đều có POI đã làm giàu (`min = 1.23%`, `median = 4.37%`, `max = 8.86%`).

| Mã tỉnh | Tỉnh / Thành phố | Tổng POI | Có `rating` | Tỷ lệ `rating` (%) | Có `photo_url` |
| :---: | :--- | :---: | :---: | :---: | :---: |
| `79` | Hồ Chí Minh | 6,877 | 209 | 3.04% | 243 |
| `01` | Hà Nội | 4,631 | 128 | 2.76% | 185 |
| `48` | Đà Nẵng | 4,258 | 164 | 3.85% | 180 |
| `68` | Lâm Đồng | 2,970 | 107 | 3.60% | 118 |
| `56` | Khánh Hoà | 1,675 | 68 | 4.06% | 71 |
| `91` | An Giang | 1,468 | 47 | 3.20% | 54 |
| `46` | Huế | 1,095 | 97 | 8.86% | 100 |
| `92` | Cần Thơ | 1,086 | 49 | 4.51% | 50 |
| `31` | Hải Phòng | 1,007 | 69 | 6.85% | 71 |
| `15` | Lào Cai | 947 | 50 | 5.28% | 53 |
| `37` | Ninh Bình | 891 | 51 | 5.72% | 54 |
| `24` | Bắc Ninh | 790 | 42 | 5.32% | 43 |
| `08` | Tuyên Quang | 746 | 25 | 3.35% | 25 |
| `52` | Gia Lai | 694 | 44 | 6.34% | 48 |
| `44` | Quảng Trị | 673 | 33 | 4.90% | 39 |
| `66` | Đắk Lắk | 638 | 28 | 4.39% | 30 |
| `75` | Đồng Nai | 580 | 14 | 2.41% | 16 |
| `51` | Quảng Ngãi | 471 | 18 | 3.82% | 20 |
| `25` | Phú Thọ | 397 | 23 | 5.79% | 27 |
| `86` | Vĩnh Long | 397 | 22 | 5.54% | 22 |
| `82` | Đồng Tháp | 383 | 14 | 3.66% | 16 |
| `22` | Quảng Ninh | 363 | 32 | 8.82% | 38 |
| `80` | Tây Ninh | 357 | 10 | 2.80% | 10 |
| `04` | Cao Bằng | 287 | 22 | 7.67% | 24 |
| `33` | Hưng Yên | 248 | 4 | 1.61% | 4 |
| `40` | Nghệ An | 238 | 7 | 2.94% | 8 |
| `42` | Hà Tĩnh | 230 | 10 | 4.35% | 10 |
| `38` | Thanh Hoá | 220 | 13 | 5.91% | 14 |
| `19` | Thái Nguyên | 165 | 12 | 7.27% | 12 |
| `14` | Sơn La | 163 | 2 | 1.23% | 2 |
| `20` | Lạng Sơn | 163 | 10 | 6.13% | 11 |
| `11` | Điện Biên | 156 | 7 | 4.49% | 7 |
| `12` | Lai Châu | 146 | 5 | 3.42% | 6 |
| `96` | Cà Mau | 106 | 3 | 2.83% | 4 |

---

## 3. Hiệu quả làm giàu dữ liệu SerpAPI (Google Maps)

### 3.1. Ngân sách request & Hiệu suất gọi API
Theo ledger `data/state/serpapi_requests.jsonl` (tích lũy toàn bộ các đợt chạy) và `config/serpapi_quota.json`:
- **Tổng số request đã gọi**: **`635` requests**
  - `success`: **`567`** (`89.29%`)
  - `empty`: **`68`** (`10.71%`)
  - `error`: **`0`** (`0.00%`)
- **Đợt chạy gần nhất (`batch_20261206`)**: sử dụng `190 / 250` quota tháng (3 waves: `64 + 64 + 62`, còn dư `60` requests), đạt `185 success` (`97.37%`), `5 empty`, `0 error`.
- **Yield trung bình toàn cục**: `1,336 matched_high / 635 requests = 2.10 matched_high/request` (tính cả luồng cứu danh thắng diện tích lớn: `1,440 / 635 = 2.27 POI enriched/request`).

### 3.2. Phễu Matching (Matching Funnel — `conservative` profile)

```mermaid
flowchart LR
    A["10,002 thực thể thô<br/>(635 file JSON)"] --> B["7,302 thực thể duy nhất<br/>(Trùng lặp 27.0%, Đóng cửa 52)"]
    B --> C["7,250 thực thể hoạt động<br/>đưa vào serpapi_match.py"]
    C --> D["1,336 matched_high (18.43%)"]
    C --> E["431 matched_medium (5.94%)"]
    C --> F["101 ambiguous (1.39%)<br/>84 conflict_osm_taken (1.16%)"]
    C --> G["5,289 unmatched (72.95%)<br/>9 invalid_coords (0.12%)"]
    D --> H["Lọc False-Positive +<br/>Large-Area Override"]
    H --> I["1,440 POI đã nạp DB<br/>(1,439 có rating)"]
```

- Trong đợt `batch_20261206`, bộ lọc hậu kiểm đã tự động loại bỏ `5` ca False-Positive trước khi nạp `378` POI sạch từ `serpapi_match.py` và `2` POI từ `find_large_attraction_matches.py` (tổng cộng `+380` POI mới).

### 3.3. Đóng góp của luồng cứu danh thắng diện tích lớn (`way`/`relation` override)
Với các danh thắng có diện tích lớn (`way`/`relation`), tâm đa giác OSM thường lệch hơn `150m` so với điểm ghim Google Maps. Script `find_large_attraction_matches.py` đã rà soát `68` ứng viên đợt 1 và `29` ứng viên đợt `batch_20261206`, giúp phục hồi thành công các địa danh du lịch hàng đầu như: *Khu du lịch Núi Bà Đen*, *Công viên Văn hóa Đầm Sen*, *Khu du lịch Suối Tiên*, *Sun World Bà Nà Hills*, *Bãi biển Mỹ Khê*, *Ngũ Hành Sơn*, *Hoàng thành Thăng Long*, và các Vườn quốc gia.

---

## 4. Chất lượng dữ liệu tri thức & hình ảnh mở (Wikipedia / Wikidata / Wikimedia Commons)

### 4.1. Phân bố `analytics.place_contents` (`217` bản ghi)

| Nguồn (`content_source`) | Ngôn ngữ (`language`) | Giấy phép (`license`) | Số lượng | Tỷ trọng (%) |
| :--- | :---: | :---: | :---: | :---: |
| `wikipedia` | `vi` | `CC BY-SA 4.0` | 179 | 82.49% |
| `wikidata` | `en` | `CC0 1.0` | 24 | 11.06% |
| `wikipedia` | `en` | `CC BY-SA 4.0` | 12 | 5.53% |
| `wikidata` | `vi` | `CC0 1.0` | 2 | 0.92% |
| **Tổng cộng** | | | **217** | **100.00%** |

- **Phân bố theo `category`**: `attraction`: **201** (`92.63%`), `hotel`: **15** (`6.91%`), `restaurant`: **1** (`0.46%`), `cafe`: **0**.
- **Hiệu quả bộ lọc chống nhiễu (`fetch_place_contents.py`)**: Pipeline áp dụng kiểm tra thuộc tính `P31` (instance of) trên Wikidata để loại bỏ các thực thể nhân vật lịch sử, đơn vị hành chính hoặc khái niệm chung gắn nhầm vào thẻ OSM, kết hợp kiểm tra độ tương đồng tên (`name_sim`) và loại bỏ các đường dẫn Wikipedia trả về `HTTP 404` hoặc khác ngôn ngữ mục tiêu (`vi`/`en`).

### 4.2. Phân bố `photo_source` toàn DB & Hiệu quả 3 bước cào ảnh miễn phí

| Nguồn ảnh (`photo_source`) | `attraction` | `hotel` | `restaurant` | `cafe` | Tổng cộng | Tỷ lệ toàn DB (%) | Có `photo_attribution` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `wikimedia_commons` | 325 | 13 | 0 | 0 | **338** | 0.95% | **338 (100%)** |
| `serpapi_google_maps` | 343 | 476 | 284 | 174 | **1,277** | 3.60% | 0 (0%) |
| `NULL` (chưa có ảnh) | 6,335 | 9,191 | 10,316 | 8,059 | **33,901** | 95.45% | 0 |
| **Tổng có ảnh (`NOT NULL`)** | **668** | **489** | **284** | **174** | **1,615** | **4.55%** | **338 (20.93% tổng ảnh)** |

- **Tiến trình cào ảnh miễn phí (0 chi phí)**:
  1. `fetch_wikimedia_photos.py` (Tag Wikidata `P18` & Wikipedia `pageimages` từ `place_contents`): nạp **`181` ảnh** (`163` từ `P18`, `17` từ `viwiki`, `1` từ `enwiki`; trong đó nâng cấp `81` ảnh Google Maps sang ảnh mở và bổ sung `100` ảnh mới).
  2. `fetch_wikimedia_geosearch_photos.py` (Wikimedia Geosearch theo tọa độ): tìm thêm **`74` ứng viên** (`wikimedia_geosearch_candidates.csv`).
  3. `fetch_hcm_hn_wikimedia_photos.py` (Text Search + Commons trọng điểm TP.HCM & Hà Nội): tìm thêm **`87` ứng viên** (`wikimedia_hcm_hn_candidates.csv`).
  4. **Hậu kiểm & Rollback**: Từ tổng `342` ảnh ứng viên (`181 + 74 + 87`), đã rà soát và rollback **`4` ca ghép sai**, chốt lại **`338` ảnh Wikimedia Commons sạch** (100% có `photo_attribution`).

---

## 5. Đánh giá hệ thống xếp hạng (`analytics.place_rankings`)

### 5.1. Công thức tính điểm hiện hành
- **Phiên bản (`formula_version`)**: `v2_20261206_wiki_photo_boost` (áp dụng cho 100% `35,516` POIs).
- **Trọng số 4 thành phần** (mỗi thành phần chuẩn hóa trong `[0, 1]`):
  $$\text{ranking\_score} = 0.35 \times \text{subcat\_part} + 0.30 \times \text{rating\_part} + 0.25 \times \text{review\_part} + 0.10 \times \text{wiki\_part}$$
- **Chuẩn hóa `review_part` theo `max(review_count)` từng nhóm**: `attraction` (`99,181`), `restaurant` (`32,727`), `hotel` (`17,351`), `cafe` (`17,143`).

### 5.2. Phân phối điểm & Phân tầng `wiki_part`
- **Phân phối `ranking_score`**: `min = 0.0875` | `p25 = 0.1400` | `median = 0.1400` | `p75 = 0.1575` | `max = 0.9412`.
- **Phân bố 4 mức `wiki_part`**:
  - `1.0` (có bài viết `place_contents` + ảnh mở): **184 POIs**
  - `0.7` (có bài viết `place_contents` chưa có ảnh mở): **33 POIs**
  - `0.5` (có ảnh mở Wikimedia hoặc tín hiệu wiki phụ trợ): **154 POIs**
  - `0.0` (chưa có dữ liệu Wiki/Wikimedia): **35,145 POIs**

### 5.3. Top 10 địa điểm hàng đầu toàn quốc

| Hạng | Tên địa điểm | Tỉnh / Thành | Category | Rating | Reviews | Nguồn ảnh | `ranking_score` |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | Khu du lịch Núi Bà Đen | Tây Ninh (`80`) | `attraction` | 4.6 | 19,990 | `wikimedia_commons` | **0.9412** |
| 2 | Công viên Văn hóa Đầm Sen | Hồ Chí Minh (`79`) | `attraction` | 4.3 | 36,079 | `wikimedia_commons` | **0.9360** |
| 3 | Bảo tàng Chứng tích Chiến tranh | Hồ Chí Minh (`79`) | `attraction` | 4.5 | 41,595 | `wikimedia_commons` | **0.9336** |
| 4 | Kinh thành Huế | Huế (`46`) | `attraction` | 4.5 | 39,928 | `wikimedia_commons` | **0.9327** |
| 5 | Hoàng Thành Huế | Huế (`46`) | `attraction` | 4.6 | 24,486 | `wikimedia_commons` | **0.9281** |
| 6 | Khu du lịch Suối Tiên | Hồ Chí Minh (`79`) | `attraction` | 4.3 | 22,991 | `wikimedia_commons` | **0.9262** |
| 7 | Nhà tù Hỏa Lò | Hà Nội (`01`) | `attraction` | 4.5 | 23,603 | `wikimedia_commons` | **0.9213** |
| 8 | Bảo tàng Dân tộc học Việt Nam | Hà Nội (`01`) | `attraction` | 4.6 | 15,634 | `wikimedia_commons` | **0.9184** |
| 9 | Bãi biển Mỹ Khê | Đà Nẵng (`48`) | `attraction` | 4.7 | 4,748 | `wikimedia_commons` | **0.9160** |
| 10 | Hoàng thành Thăng Long | Hà Nội (`01`) | `attraction` | 4.4 | 19,552 | `wikimedia_commons` | **0.9112** |

### 5.4. Top 5 tiêu biểu tại 3 thành phố lớn

| Thành phố | Top 1 | Top 2 | Top 3 | Top 4 | Top 5 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TP.HCM (`79`)** | Công viên Văn hóa Đầm Sen (`0.9360`) | Bảo tàng Chứng tích Chiến tranh (`0.9336`) | Khu du lịch Suối Tiên (`0.9262`) | Bảo tàng Lịch sử TP.HCM (`0.8839`) | Bảo tàng Hồ Chí Minh (`0.8813`) |
| **Hà Nội (`01`)** | Nhà tù Hỏa Lò (`0.9213`) | Bảo tàng Dân tộc học VN (`0.9184`) | Hoàng thành Thăng Long (`0.9112`) | Bảo tàng Lịch sử Quân sự VN (`0.9081`) | Bảo tàng Phụ nữ VN (`0.8943`) |
| **Đà Nẵng (`48`)** | Bãi biển Mỹ Khê (`0.9160`) | Sun World Bà Nà Hills (`0.8640`) | VinWonders Nam Hội An (`0.8560`) | Ngũ Hành Sơn (`0.8234`) | Cầu Vàng (`0.8126`) |

---

## 6. Hạn chế hiện tại & Hướng phát triển

1. **Tỷ lệ phủ `rating` và `photo_url` toàn cục còn thấp (~4.05% – 4.55%)**:
   - *Nguyên nhân*: Giới hạn ngân sách SerpAPI Free Plan (`250` requests/tháng) chỉ cho phép làm giàu tập trung vào nhóm điểm nổi bật tại 34 tỉnh/thành.
   - *Hướng giải quyết*: Duy trì chu kỳ làm giàu tăng dần theo tháng (tận dụng `serpapi_requests.jsonl` chống trùng) và mở rộng cào ảnh/nội dung miễn phí từ Wikimedia Commons (`fetch_wikimedia_photos.py`, `fetch_wikimedia_geosearch_photos.py`, `fetch_hcm_hn_wikimedia_photos.py`) cho các tỉnh trọng điểm tiếp theo (Đà Nẵng, Huế, Lâm Đồng, Khánh Hòa, Quảng Ninh).
2. **Rủi ro bản quyền (ToS) & hết hạn đối với hotlink ảnh Google Maps (`serpapi_google_maps`)**:
   - *Hiện trạng*: `1,277` ảnh đang trỏ trực tiếp tới CDN Google (`lh3.googleusercontent.com`) và không có `photo_attribution`.
   - *Hướng giải quyết*: DB đã tách biệt cột `photo_source`; Backend hỗ trợ tham số `safePhotoOnly=true` để chỉ trả về ảnh `wikimedia_commons`, kết hợp cơ chế **fallback ảnh mặc định theo `category`** ở Frontend khi `photo_url` bị `NULL` hoặc lỗi tải.
3. **Độ tươi mới dữ liệu (Data Freshness)**:
   - *Hướng phát triển*: Thiết lập luồng refresh định kỳ (3–6 tháng/lần) dựa trên `enriched_at` cho nhóm Top POI có lượng truy cập cao để cập nhật `rating`, `review_count` và trạng thái đóng cửa (`is_closed`).
