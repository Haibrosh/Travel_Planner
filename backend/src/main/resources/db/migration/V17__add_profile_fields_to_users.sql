-- =============================================================================
-- V17: Bổ sung trường hồ sơ hiển thị (display_name) và tùy chọn thông báo
-- (notification_prefs) cho bảng app.users phục vụ trang Cài đặt tài khoản.
-- Tương thích ngược 100% với các câu lệnh INSERT/SELECT cũ.
-- =============================================================================

ALTER TABLE app.users
    ADD COLUMN IF NOT EXISTS display_name VARCHAR(120),
    ADD COLUMN IF NOT EXISTS notification_prefs TEXT NOT NULL
        DEFAULT '{"chatMessages":true,"budgetUpdates":true,"tripActivity":true}';
