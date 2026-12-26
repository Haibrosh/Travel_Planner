-- =============================================================================
-- V19: Tạo bảng app.trip_destinations hỗ trợ Chuyến đi liên tỉnh / Multi-province (3C)
-- Giữ nguyên cột app.trips.destination_id làm tỉnh đầu tiên để tương thích ngược 100%.
-- =============================================================================

CREATE TABLE IF NOT EXISTS app.trip_destinations (
    trip_id        BIGINT NOT NULL REFERENCES app.trips(trip_id) ON DELETE CASCADE,
    province_code  VARCHAR(2) NOT NULL REFERENCES analytics.destinations_v2(province_code) ON DELETE RESTRICT,
    position_index INT NOT NULL DEFAULT 0,
    PRIMARY KEY (trip_id, province_code)
);

CREATE INDEX IF NOT EXISTS idx_trip_destinations_trip_pos
    ON app.trip_destinations (trip_id, position_index ASC);

INSERT INTO app.trip_destinations (trip_id, province_code, position_index)
SELECT trip_id, destination_id, 0
FROM app.trips
WHERE destination_id IS NOT NULL
ON CONFLICT (trip_id, province_code) DO NOTHING;
