-- ==============================================================================
-- TRAVEL PLANNER - METABASE BI DASHBOARD QUERIES (SCHEMA: analytics)
-- Database: Aiven PostgreSQL (PostGIS + pg_trgm)
-- Các bảng sử dụng:
--   1. analytics.destinations_v2 (34 tỉnh/thành)
--   2. analytics.places_v2       (35,516 POIs)
--   3. analytics.place_rankings  (35,516 điểm xếp hạng)
--   4. analytics.place_contents  (217 bài viết Wikipedia/Wikidata)
--   5. analytics.pipeline_log    (Lịch sử chạy pipeline)
-- ==============================================================================


-- ------------------------------------------------------------------------------
-- BIỂU ĐỒ 1: Phân bố địa điểm theo 34 tỉnh/thành
-- Gợi ý Metabase:
--   - Loại biểu đồ: Bar Chart (nên chọn Horizontal Bar hoặc Stacked Bar)
--   - Trục X (Dimension): province_name
--   - Trục Y (Metric): total_pois (hoặc chọn 4 cột attraction_count, hotel_count,
--     restaurant_count, cafe_count để hiển thị Stacked Bar theo danh mục)
-- ------------------------------------------------------------------------------
SELECT
    d.province_code,
    d.name AS province_name,
    COUNT(p.place_id) AS total_pois,
    COUNT(p.place_id) FILTER (WHERE p.category = 'attraction') AS attraction_count,
    COUNT(p.place_id) FILTER (WHERE p.category = 'hotel') AS hotel_count,
    COUNT(p.place_id) FILTER (WHERE p.category = 'restaurant') AS restaurant_count,
    COUNT(p.place_id) FILTER (WHERE p.category = 'cafe') AS cafe_count,
    COUNT(p.place_id) FILTER (WHERE p.rating IS NOT NULL) AS enriched_pois
FROM analytics.destinations_v2 d
LEFT JOIN analytics.places_v2 p
    ON p.province_code = d.province_code
GROUP BY
    d.province_code,
    d.name
ORDER BY
    total_pois DESC,
    d.province_code ASC;


-- ------------------------------------------------------------------------------
-- BIỂU ĐỒ 2: Tỷ lệ 4 danh mục chuẩn (attraction, hotel, restaurant, cafe)
-- Gợi ý Metabase:
--   - Loại biểu đồ: Pie / Donut Chart
--   - Dimension: category
--   - Metric: poi_count (bật "Show percentages" trong Display settings)
-- ------------------------------------------------------------------------------
SELECT
    category,
    COUNT(*) AS poi_count,
    ROUND(100.0 * COUNT(*) / NULLIF(SUM(COUNT(*)) OVER (), 0), 2) AS percentage,
    COUNT(*) FILTER (WHERE rating IS NOT NULL) AS rated_count,
    COUNT(*) FILTER (WHERE photo_url IS NOT NULL) AS photo_count
FROM analytics.places_v2
GROUP BY
    category
ORDER BY
    poi_count DESC;


-- ------------------------------------------------------------------------------
-- BIỂU ĐỒ 3A: Top 20 điểm đến có ranking_score cao nhất
-- Gợi ý Metabase:
--   - Loại biểu đồ: Table (hoặc Horizontal Bar Chart với X = name, Y = ranking_score)
--   - Mẹo hiển thị Table: Bật formatting cho ranking_score (4 số lẻ), rating (2 số lẻ)
-- ------------------------------------------------------------------------------
SELECT
    p.place_id,
    p.name,
    d.name AS province_name,
    p.category,
    p.subcategory,
    r.ranking_score,
    p.rating,
    p.review_count,
    (p.photo_url IS NOT NULL) AS has_photo,
    (c.place_id IS NOT NULL) AS has_wiki,
    r.formula_version
FROM analytics.place_rankings r
INNER JOIN analytics.places_v2 p
    ON p.place_id = r.place_id
INNER JOIN analytics.destinations_v2 d
    ON d.province_code = p.province_code
LEFT JOIN analytics.place_contents c
    ON c.place_id = p.place_id
ORDER BY
    r.ranking_score DESC,
    r.review_part DESC,
    p.place_id ASC
LIMIT 20;


-- ------------------------------------------------------------------------------
-- BIỂU ĐỒ 3B (KPI Phụ): Thống kê tổng quan độ phủ làm giàu SerpAPI
-- Gợi ý Metabase:
--   - Loại biểu đồ: Number (KPI Card) hoặc Table tóm tắt đặt cạnh Biểu đồ 3A
--   - Có thể chọn hiển thị rated_pois (1,059), photo_pois (1,060) hoặc enrichment_rate_pct
-- ------------------------------------------------------------------------------
SELECT
    COUNT(*) AS total_pois,
    COUNT(*) FILTER (WHERE rating IS NOT NULL) AS rated_pois,
    COUNT(*) FILTER (WHERE photo_url IS NOT NULL) AS photo_pois,
    ROUND(
        100.0 * COUNT(*) FILTER (WHERE rating IS NOT NULL) / NULLIF(COUNT(*), 0),
        2
    ) AS enrichment_rate_pct,
    ROUND(AVG(rating) FILTER (WHERE rating IS NOT NULL), 2) AS avg_rating,
    MAX(review_count) AS max_review_count
FROM analytics.places_v2;


-- ------------------------------------------------------------------------------
-- BIỂU ĐỒ 4: Thống kê độ phủ bài viết Wikipedia/Wikidata theo ngôn ngữ và danh mục
-- Gợi ý Metabase:
--   - Loại biểu đồ: Stacked Bar Chart hoặc Pivot Table
--   - Với Stacked Bar Chart: Trục X = category, Trục Y = article_count, Breakout = language
--   - Với Pivot Table: Rows = category, Columns = language / content_source, Values = article_count
-- ------------------------------------------------------------------------------
SELECT
    p.category,
    c.language,
    COUNT(*) AS article_count
FROM analytics.place_contents c
INNER JOIN analytics.places_v2 p
    ON p.place_id = c.place_id
GROUP BY
    p.category,
    c.language
ORDER BY
    article_count DESC,
    p.category ASC,
    c.language ASC;


-- ------------------------------------------------------------------------------
-- BIỂU ĐỒ 5: Lịch sử chạy Pipeline (analytics.pipeline_log)
-- Gợi ý Metabase:
--   - Loại biểu đồ: Table (xem chi tiết trạng thái từng lần chạy & errors)
--   - Hoặc kết hợp Line/Bar Chart: Trục X = run_at, Trục Y = records_loaded
-- ------------------------------------------------------------------------------
SELECT
    pipeline_run_id,
    run_at,
    source,
    CASE
        WHEN errors IS NULL OR BTRIM(errors) = '' THEN 'SUCCESS'
        ELSE 'ERROR'
    END AS status,
    records_fetched,
    records_quarantined,
    duplicates_merged,
    records_loaded,
    errors
FROM analytics.pipeline_log
ORDER BY
    run_at DESC,
    pipeline_run_id DESC;
