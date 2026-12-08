-- =============================================================================
-- V15: Đảm bảo 2 cột photo_source và photo_attribution tồn tại trên analytics.places_v2
-- Khớp với entity Place.java (PR #57) để Flyway + Hibernate validate chạy sạch trên cả DB trống.
-- =============================================================================

ALTER TABLE analytics.places_v2
    ADD COLUMN IF NOT EXISTS photo_source TEXT,
    ADD COLUMN IF NOT EXISTS photo_attribution TEXT;
