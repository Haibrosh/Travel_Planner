-- =============================================================================
-- V16: Tạo bảng app.trip_notifications phục vụ hệ thống Thông báo cho /my-trips (Mục 6)
-- Lưu ý: V15 đã được sử dụng trên main (V15__add_photo_source_and_attribution_to_places_v2.sql)
-- =============================================================================

CREATE TABLE IF NOT EXISTS app.trip_notifications (
    id              BIGSERIAL PRIMARY KEY,
    trip_id         BIGINT NOT NULL,
    recipient_id    BIGINT NOT NULL,
    actor_id        BIGINT NULL,

    type            VARCHAR(50) NOT NULL,
    message         TEXT NOT NULL,
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_trip_notifications_trip
        FOREIGN KEY (trip_id)
        REFERENCES app.trips(trip_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_trip_notifications_recipient
        FOREIGN KEY (recipient_id)
        REFERENCES app.users(user_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_trip_notifications_actor
        FOREIGN KEY (actor_id)
        REFERENCES app.users(user_id)
        ON DELETE SET NULL,

    CONSTRAINT chk_trip_notifications_type_nonempty
        CHECK (BTRIM(type) <> ''),

    CONSTRAINT chk_trip_notifications_message_nonempty
        CHECK (BTRIM(message) <> '')
);

CREATE INDEX IF NOT EXISTS idx_trip_notifications_recipient_created
    ON app.trip_notifications(recipient_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_trip_notifications_recipient_unread_trip
    ON app.trip_notifications(recipient_id, trip_id)
    WHERE is_read = FALSE;
