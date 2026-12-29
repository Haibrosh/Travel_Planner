-- =============================================================================
-- V18: Tạo bảng app.friendships phục vụ hệ thống Kết bạn & Mời nhanh vào nhóm (3B)
-- Ràng buộc cặp không có hướng (LEAST/GREATEST) đảm bảo không bị trùng bản ghi A-B / B-A.
-- =============================================================================

CREATE TABLE IF NOT EXISTS app.friendships (
    friendship_id BIGSERIAL PRIMARY KEY,
    requester_id  BIGINT NOT NULL REFERENCES app.users(user_id) ON DELETE CASCADE,
    addressee_id  BIGINT NOT NULL REFERENCES app.users(user_id) ON DELETE CASCADE,
    status        VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_friendships_no_self
        CHECK (requester_id <> addressee_id),

    CONSTRAINT chk_friendships_status
        CHECK (status IN ('PENDING', 'ACCEPTED'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_friendships_user_pair
    ON app.friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

CREATE INDEX IF NOT EXISTS idx_friendships_addressee_status
    ON app.friendships (addressee_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_friendships_requester_status
    ON app.friendships (requester_id, status, created_at DESC);
