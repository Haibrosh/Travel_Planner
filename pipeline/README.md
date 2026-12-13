# Travel Data Pipeline — Tài liệu Kỹ thuật & Vận hành

> **Phiên bản hệ thống**: V2 (`analytics` schema, 34 tỉnh/thành sau sắp xếp hành chính)  
> **Cập nhật lần cuối**: 2026-12-12  
> **Kho dữ liệu đích**: PostgreSQL + PostGIS (`analytics.destinations_v2`, `analytics.places_v2`, `analytics.place_rankings`, `analytics.place_contents`)

---

## 1. Tổng quan & Kiến trúc hệ thống

### 1.1. Mục tiêu

**Travel Data Pipeline** là hệ thống ETL/ELT và làm giàu dữ liệu (Data Enrichment) xây dựng kho địa điểm du lịch (POI) chuẩn hóa cho **34 tỉnh/thành phố Việt Nam**, kết hợp 3 nguồn dữ liệu bổ trợ:

1. **OpenStreetMap (OSM PBF + PostGIS)**: Nguồn nền tảng mở (`ODbL`) cung cấp tọa độ, hình học (`node`/`way`/`relation`), phân loại (`attraction`, `hotel`, `restaurant`, `cafe`) và thuộc tính cơ bản (`35,516` POIs).
2. **SerpAPI (Google Maps Engine)**: Nguồn làm giàu chỉ số tương tác thực tế (`rating`, `review_count`, `photo_url`) cho các điểm nổi bật theo ngân sách Free Plan có kiểm soát.
3. **Wikipedia / Wikidata / Wikimedia Commons**: Nguồn tri thức mở (`CC BY-SA 4.0`, `CC0 1.0`) và kho ảnh mở có bản quyền rõ ràng (`photo_source = 'wikimedia_commons'`, kèm `photo_attribution`) với chi phí 0 đồng.

### 1.2. Sơ đồ luồng dữ liệu đầu-cuối (End-to-End Architecture)

```mermaid
flowchart TD
    A["OSM Vietnam PBF<br/>(vietnam-261009.osm.pbf)"] --> B["Extract & Dedup (30m)<br/>src/osm/extractor.py"]
    B --> C["PostGIS Spatial Join (34 tỉnh)<br/>load_destinations_v2.py & load_places_v2.py"]
    C --> D[("PostgreSQL analytics<br/>destinations_v2 (34)<br/>places_v2 (35,516)")]

    D --> E["Bước 1: Lập kế hoạch Crawl<br/>build_crawl_plan.py"]
    E --> F["Bước 2: SerpAPI Crawl + Cache<br/>serpapi_crawl.py<br/>(serpapi_requests.jsonl)"]
    F --> G["Bước 3: Parse & Deduplicate<br/>serpapi_parse.py"]
    G --> H["Bước 4: Conservative 1-1 Matching<br/>serpapi_match.py<br/>(Hungarian / linear_sum_assignment)"]
    G --> H2["Bước 5: Cứu danh thắng diện tích lớn (way/relation)<br/>find_large_attraction_matches.py"]
    H --> I["Bước 6: Merge Idempotent + Backup<br/>merge_enrichment.py"]
    H2 --> I
    I --> J["Bước 7: Hậu kiểm Tự động<br/>post_merge_check.py"]
    J --> D

    D --> K["Bước 8: Wikipedia / Wikidata<br/>fetch_place_contents.py<br/>(Lọc P31 + 404)"]
    K --> L[("analytics.place_contents<br/>(217 bài viết sạch)")]

    L --> M["Bước 9: Ảnh Wikimedia Commons<br/>fetch_wikimedia_photos.py -> geosearch -> tinh_thanh"]
    M --> D

    D --> N["Bước 10: Ranking Engine<br/>compute_ranking.py<br/>"]
    L --> N
    N --> O[("analytics.place_rankings<br/>(35,516 điểm xếp hạng)")]
```

---

## 2. Cấu trúc thư mục & Danh mục Script

### 2.1. Cấu trúc thư mục chính

```text
d:\travel data pipeline\
├── config/
│   ├── match_config.json                 # Ngưỡng ghép cặp conservative / baseline
│   ├── serpapi_quota.json                # Theo dõi hạn mức request SerpAPI theo tháng
│   └── full_json_generated_data_vn_units.json
├── data/
│   ├── staging/osm/                      # Parquet staging & manifest OSM (35,516 POIs)
│   ├── staging/serpapi/                  # Crawl plan, entities, match_dryrun, manifest_run_*.json
│   ├── enriched/serpapi_raw_v2/          # Raw JSON response từ SerpAPI
│   └── state/serpapi_requests.jsonl      # Ledger chống gọi trùng (cache_key)
├── docs/
│   ├── README.md                         # Tài liệu kỹ thuật & vận hành pipeline (file này)
│   ├── DATA_QUALITY_REPORT.md            # Báo cáo chất lượng dữ liệu thực tế
├── scripts/
│   ├── load_destinations_v2.py           # Nạp 34 tỉnh/thành (PostGIS)
│   ├── load_places_v2.py                 # Nạp 35,516 POIs vào analytics.places_v2
│   ├── run_enrichment_pipeline.py        # Orchestrator chạy chuỗi enrichment
│   └── enrichment/                       # Các script làm giàu, cào Wiki/Wikimedia & tính xếp hạng
└── src/
    ├── osm/                              # Module trích xuất & chuẩn hóa hình học OSM
    └── database/                         # DDL schema
```

### 2.2. Danh mục Script & Cấu hình

| Thành phần                                               | Vai trò chính                                                             | Đầu vào (Input)                                                | Đầu ra (Output)                                                 |
| :------------------------------------------------------- | :------------------------------------------------------------------------ | :------------------------------------------------------------- | :-------------------------------------------------------------- |
| `scripts/load_destinations_v2.py`                        | Nạp ranh giới hành chính 34 tỉnh/thành Việt Nam                           | GeoJSON / JSON đơn vị hành chính                               | `analytics.destinations_v2` (34 dòng)                           |
| `scripts/load_places_v2.py`                              | Nạp POI OSM đã khử trùng (30m) và gán `province_code`                     | `osm_poi_places_v2_candidate_*.parquet`                        | `analytics.places_v2` (35,516 dòng)                             |
| `scripts/enrichment/build_crawl_plan.py`                 | Lập kế hoạch truy vấn SerpAPI ưu tiên theo mật độ/tỉnh                    | `analytics.places_v2`, `serpapi_quota.json`                    | `crawl_plan_*.csv`                                              |
| `scripts/enrichment/serpapi_crawl.py`                    | Gọi SerpAPI Google Maps, kiểm soát quota & cache                          | `crawl_plan_*.csv`, `serpapi_requests.jsonl`                   | Raw JSON (`serpapi_raw_v2/`), cập nhật ledger                   |
| `scripts/enrichment/serpapi_parse.py`                    | Trích xuất & khử trùng thực thể từ JSON thô                               | Raw JSON (`serpapi_raw_v2/`)                                   | `serpapi_entities_*.parquet`, `inventory_summary_*.json`        |
| `scripts/enrichment/serpapi_match.py`                    | Ghép cặp 1-1 `conservative` (Hungarian algorithm)                         | `serpapi_entities_*.parquet`, `places_v2`, `match_config.json` | `matches_all_*.parquet`, `enrichment_high_confidence_*.parquet` |
| `scripts/enrichment/find_large_attraction_matches.py`    | Cứu danh thắng diện tích lớn (`way`/`relation`) bị rớt ngưỡng khoảng cách | `unmatched_*.parquet`, `places_v2` (polygon)                   | `enrichment_large_attraction_override_*.parquet`                |
| `scripts/enrichment/merge_enrichment.py`                 | Backup Parquet + SHA256, merge idempotent vào DB                          | Parquet enrichment sạch                                        | Cập nhật `analytics.places_v2`                                  |
| `scripts/enrichment/post_merge_check.py`                 | Hậu kiểm toàn vẹn dữ liệu sau khi merge                                   | `analytics.places_v2`                                          | Báo cáo pass/fail kiểm tra ràng buộc                            |
| `scripts/enrichment/compute_ranking.py`                  | Tính điểm xếp hạng 4 thành phần (`subcat`, `rating`, `review`, `wiki`)    | `places_v2`, `place_contents`, wiki tags                       | `analytics.place_rankings` (35,516 dòng)                        |
| `scripts/enrichment/fetch_place_contents.py`             | Cào nội dung Wikipedia/Wikidata, lọc `P31` false-positive & 404           | `places_v2`, OSM wiki tags                                     | `analytics.place_contents` (217 bài)                            |
| `scripts/enrichment/fetch_wikimedia_photos.py`           | Lấy ảnh mở từ Wikidata `P18` & Wikipedia `pageimages`                     | `place_contents`                                               | Cập nhật `photo_url`, `photo_source`, `photo_attribution`       |
| `scripts/enrichment/fetch_wikimedia_geosearch_photos.py` | Tìm ảnh mở bổ sung qua Wikimedia Geosearch                                | `places_v2` (chưa có ảnh mở)                                   | `wikimedia_geosearch_candidates.csv` → DB                       |
| `scripts/enrichment/fetch_hcm_hn_wikimedia_photos.py`    | Tìm ảnh mở bổ sung qua Text Search + Commons (HCM/HN)                     | `places_v2` (tỉnh `79`, `01`)                                  | `wikimedia_hcm_hn_candidates.csv` → DB                          |
| `scripts/run_enrichment_pipeline.py`                     | Điều phối chạy tuần tự các bước enrichment                                | Tham số CLI (`--run-id`, `--execute`)                          | `manifest_run_*.json`                                           |
| `config/match_config.json`                               | Khai báo profile ghép cặp (`active_profile: "conservative"`)              | —                                                              | Cấu hình ngưỡng khoảng cách & `name_sim`                        |
| `config/serpapi_quota.json`                              | Quản lý hạn mức tháng (`250`), `run_cap` (`200`), `reserved_pct` (`15%`)  | —                                                              | Kiểm soát ngân sách API                                         |

---

## 3. Thiết kế Cơ sở dữ liệu (`analytics` schema)

Hệ thống sử dụng 4 bảng cốt lõi trong schema `analytics` (PostgreSQL + PostGIS):

```mermaid
erDiagram
    destinations_v2 ||--o{ places_v2 : "province_code (1:N)"
    places_v2 ||--|| place_rankings : "place_id (1:1)"
    places_v2 ||--o{ place_contents : "place_id (1:0..N)"

    destinations_v2 {
        varchar province_code PK
        varchar slug
        varchar name
        varchar name_en
        varchar full_name
        double area_km2
        geometry geometry
    }

    places_v2 {
        bigint place_id PK
        varchar source
        varchar source_id
        varchar osm_type
        bigint osm_id
        varchar name
        varchar category
        varchar subcategory
        text address
        text phone
        text website
        text opening_hours
        double latitude
        double longitude
        geometry geometry
        varchar province_code FK
        numeric rating
        integer review_count
        text photo_url
        text photo_source
        text photo_attribution
        varchar enrichment_provider
        numeric match_confidence
    }

    place_rankings {
        bigint place_id PK
        numeric ranking_score
        numeric subcat_part
        numeric wiki_part
        numeric rating_part
        numeric review_part
        varchar formula_version
        timestamptz computed_at
    }

    place_contents {
        bigint place_id FK
        varchar language
        varchar content_source
        varchar wikidata_id
        text source_title
        text source_wiki_url
        text summary
        text description_md
        varchar license
        text attribution
    }
```

### Chi tiết các cột quan trọng

- **`analytics.destinations_v2`** (`34` dòng): Khóa chính `province_code` (mã tỉnh 2 chữ số, ví dụ `01` Hà Nội, `48` Đà Nẵng, `79` Hồ Chí Minh), lưu ranh giới đa giác `geometry` phục vụ PostGIS spatial join (`ST_Within` / nearest fallback).
- **`analytics.places_v2`** (`35,516` dòng): Khóa chính `place_id`, khóa ngoại `province_code → destinations_v2(province_code)`. Hai cột quản trị bản quyền ảnh gồm:
  - `photo_source`: phân tách rõ `'wikimedia_commons'` (ảnh mở an toàn) và `'serpapi_google_maps'` (hotlink Google CDN) hoặc `NULL`.
  - `photo_attribution`: chuỗi ghi công tác giả và giấy phép (bắt buộc có với 100% ảnh `wikimedia_commons`).
- **`analytics.place_rankings`** (`35,516` dòng): Quan hệ 1-1 với `places_v2` qua `place_id`, lưu `ranking_score` tổng hợp cùng 4 thành phần (`subcat_part`, `wiki_part`, `rating_part`, `review_part`) và `formula_version`.
- **`analytics.place_contents`** (`217` dòng): Khóa ngoại `place_id → places_v2(place_id)`, lưu bài giới thiệu chuẩn hóa (`summary`, `description_md`) kèm `content_source`, `language`, `license`, `attribution`.

---

## 4. Cơ chế Đảm bảo Chất lượng & An toàn Vận hành (Data Governance)

### 4.1. Quản lý Quota & Cache chống gọi trùng SerpAPI

- Toàn bộ lịch sử gọi API được ghi nhận theo từng dòng trong `data/state/serpapi_requests.jsonl` kèm `cache_key` duy nhất. Trước khi gửi request mới, `serpapi_crawl.py` kiểm tra ledger để bỏ qua các truy vấn đã gọi thành công.
- Hạn mức được cấu hình tại `config/serpapi_quota.json` (`monthly_quota = 250`, `reserved_pct = 0.15`, `run_cap = 200`, `pilot_cap = 10`). Pipeline tự động dừng ngay khi chạm trần `run_cap` hoặc gặp mã lỗi `HTTP 429`.

### 4.2. Thuật toán ghép cặp 1-1 `conservative` & Cứu dữ liệu đa giác lớn

- **Ghép cặp 1-1 toàn cục**: `serpapi_match.py` sử dụng thuật toán Hungarian (`scipy.optimize.linear_sum_assignment`) để đảm bảo mỗi thực thể Google Maps chỉ khớp tối đa 1 POI OSM và ngược lại, loại bỏ xung đột (`conflict_osm_taken`).
- **Profile sản xuất (`conservative`)** trong `config/match_config.json`:
  - `restaurant` / `cafe`: `radius = 100m`, `high_d = 50m`, `high_n = 0.85`, `contact_min_n = 0.70`.
  - `hotel`: `radius = 120m`, `high_d = 80m`, `high_n = 0.85`, `contact_min_n = 0.70`.
  - `attraction`: `radius = 300m`, `high_d = 150m`, `high_n = 0.88`, `contact_min_n = 0.75`.
  - Chống mơ hồ: yêu cầu `ambig_gap >= 0.08` giữa ứng viên tốt nhất và tốt nhì.
- **Cứu danh thắng diện tích lớn (`way`/`relation`)**: Các khu du lịch, công viên, bãi biển, núi, vườn quốc gia có tâm đa giác (centroid) cách xa điểm ghim Google Maps hơn `150m` được xử lý riêng qua `find_large_attraction_matches.py` (kiểm tra điểm nằm trong/gần đa giác kết hợp độ tương đồng tên chặt).

### 4.3. Kiểm soát bản quyền & Giấy phép dữ liệu

- **OSM (`places_v2`)**: Giấy phép `ODbL`.
- **Wikipedia / Wikidata (`place_contents`)**: Lưu tường minh `license` (`CC BY-SA 4.0` cho Wikipedia, `CC0 1.0` cho Wikidata) và `attribution`.
- **Hình ảnh (`photo_source`, `photo_attribution`)**: Tách biệt hoàn toàn ảnh mở `wikimedia_commons` (100% có `photo_attribution`) khỏi hotlink `serpapi_google_maps` để Backend/Frontend có thể bật cờ `safePhotoOnly` khi cần tuân thủ bản quyền nghiêm ngặt.

### 4.4. An toàn ghi DB: Dry-run, Backup SHA256, Idempotency & Hậu kiểm

- **Mặc định Dry-run**: Các script ghi DB (`merge_enrichment.py`, `compute_ranking.py`, `fetch_place_contents.py`, `fetch_wikimedia_*photos.py`) mặc định chạy chế độ đọc-chỉ (`DRY-RUN`); chỉ ghi vào PostgreSQL khi có cờ `--execute`.
- **Backup Parquet + SHA256**: Trước khi cập nhật bảng cốt lõi, pipeline xuất bản sao Parquet kèm mã băm `SHA256` lưu trong `manifest_run_*.json` để phục vụ rollback tức thì.
- **Idempotency**: Chạy lại `merge_enrichment.py` trên cùng dữ liệu nguồn cho kết quả `0 rows updated`; `compute_ranking.py` sử dụng `INSERT ... ON CONFLICT (place_id) DO UPDATE` trong một transaction duy nhất.
- **Hậu kiểm tự động (`post_merge_check.py`)**: Xác nhận tổng số dòng không bị thay đổi ngoài ý muốn (`35,516`), không có giá trị `rating` ngoài `[0, 5]`, không có `review_count < 0`, và không vi phạm khóa ngoại.

---

## 5. Hướng dẫn Cài đặt & Chạy Pipeline (Runbook)

### 5.1. Yêu cầu môi trường & File `.env` mẫu

Cài đặt thư viện Python:

```powershell
pip install -r requirements.txt
```

Tạo file `.env` ở thư mục gốc dự án (tuyệt đối không commit key thật lên Git):

```env
DATABASE_URL=postgresql+psycopg2://<user>:<password>@<host>:<port>/<dbname>?sslmode=require
SERPAPI_API_KEY=<your_serpapi_key>
```

### 5.2. Lệnh CLI mẫu chạy từng bước

```powershell
# 1. Nạp dữ liệu nền tảng từ OSM + PostGIS (chỉ chạy khi cập nhật snapshot OSM)
python scripts/load_destinations_v2.py
python scripts/load_places_v2.py

# 2. Chuỗi làm giàu SerpAPI (luôn chạy dry-run kiểm tra trước khi thêm --execute)
python scripts/enrichment/build_crawl_plan.py --run-id batch_YYYYMMDD
python scripts/enrichment/serpapi_crawl.py --run-id batch_YYYYMMDD --pilot
python scripts/enrichment/serpapi_parse.py --run-id batch_YYYYMMDD
python scripts/enrichment/serpapi_match.py --run-id batch_YYYYMMDD
python scripts/enrichment/find_large_attraction_matches.py --run-id batch_YYYYMMDD

# 3. Merge an toàn vào DB và hậu kiểm
python scripts/enrichment/merge_enrichment.py --run-id batch_YYYYMMDD
python scripts/enrichment/merge_enrichment.py --run-id batch_YYYYMMDD --execute
python scripts/enrichment/post_merge_check.py

# 4. Làm giàu nội dung Wikipedia/Wikidata & ảnh mở Wikimedia Commons (0 chi phí)
python scripts/enrichment/fetch_place_contents.py --execute
python scripts/enrichment/fetch_wikimedia_photos.py --execute
python scripts/enrichment/fetch_wikimedia_geosearch_photos.py --execute
python scripts/enrichment/fetch_hcm_hn_wikimedia_photos.py --execute

# 5. Tính toán lại điểm xếp hạng toàn hệ thống
python scripts/enrichment/compute_ranking.py --execute
```
