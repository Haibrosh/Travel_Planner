-- =============================================================================
-- V13: Bổ sung cột trạng thái khóa tài khoản (is_locked) cho bảng app.users
-- Phục vụ tính năng Quản trị Khóa / Mở khóa tài khoản người dùng (Admin API).
-- =============================================================================

ALTER TABLE app.users
    ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE app.users
    SET is_locked = FALSE
    WHERE is_locked IS NULL;
