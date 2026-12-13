-- =============================================================================
-- Seed 2 chuyến đi mẫu hoàn chỉnh để test E2E & Demo (Idempotent)
-- =============================================================================
-- Tài khoản demo (mật khẩu chung: Demo@1234 — BCrypt rounds=10):
--   1. minh@travelsync.vn — Minh Anh (Owner)
--   2. lan@travelsync.vn  — Ngọc Lan (Collaborator)
--   3. huy@travelsync.vn  — Quốc Huy (Collaborator)
--   4. vy@travelsync.vn   — Thảo Vy  (Collaborator)
--
-- Nguyên tắc:
--   - KHÔNG sửa đổi dữ liệu trong schema analytics (chỉ tham chiếu place_id thật).
--   - Chạy lại nhiều lần hoàn toàn an toàn (idempotent): upsert 4 user demo,
--     xóa 2 chuyến đi mẫu cũ theo (owner_id, name) rồi chèn mới toàn bộ dữ liệu con.
-- =============================================================================

BEGIN;

DO $$
DECLARE
    -- BCrypt hash của "Demo@1234" (tạo bởi Spring Security BCrypt.hashpw, rounds=10)
    v_demo_password CONSTANT VARCHAR(255) := '$2a$10$SYdtFf4QQuVeN.Gbl/ibeuyaaxB7hWGpzHsIEjunFCbAw6kerC2QG';

    -- User IDs
    v_minh_id BIGINT;
    v_lan_id  BIGINT;
    v_huy_id  BIGINT;
    v_vy_id   BIGINT;

    -- Trip IDs
    v_trip1_id BIGINT;
    v_trip2_id BIGINT;

    -- Expense IDs
    v_exp_id BIGINT;

    -- Poll & Option IDs
    v_poll_id BIGINT;
    v_opt1_id BIGINT;
    v_opt2_id BIGINT;
    v_opt3_id BIGINT;
BEGIN
    -- =========================================================================
    -- 1. UPSERT 4 TÀI KHOẢN DEMO
    -- =========================================================================
    INSERT INTO app.users (email, password, username, role, is_locked, avatar_url)
    VALUES ('minh@travelsync.vn', v_demo_password, 'Minh Anh', 'ROLE_USER', FALSE, 'https://api.dicebear.com/9.x/avataaars/svg?seed=MinhAnh')
    ON CONFLICT (email) DO UPDATE
        SET password   = EXCLUDED.password,
            username   = EXCLUDED.username,
            role       = 'ROLE_USER',
            is_locked  = FALSE,
            avatar_url = EXCLUDED.avatar_url
    RETURNING user_id INTO v_minh_id;

    INSERT INTO app.users (email, password, username, role, is_locked, avatar_url)
    VALUES ('lan@travelsync.vn', v_demo_password, 'Ngọc Lan', 'ROLE_USER', FALSE, 'https://api.dicebear.com/9.x/avataaars/svg?seed=NgocLan')
    ON CONFLICT (email) DO UPDATE
        SET password   = EXCLUDED.password,
            username   = EXCLUDED.username,
            role       = 'ROLE_USER',
            is_locked  = FALSE,
            avatar_url = EXCLUDED.avatar_url
    RETURNING user_id INTO v_lan_id;

    INSERT INTO app.users (email, password, username, role, is_locked, avatar_url)
    VALUES ('huy@travelsync.vn', v_demo_password, 'Quốc Huy', 'ROLE_USER', FALSE, 'https://api.dicebear.com/9.x/avataaars/svg?seed=QuocHuy')
    ON CONFLICT (email) DO UPDATE
        SET password   = EXCLUDED.password,
            username   = EXCLUDED.username,
            role       = 'ROLE_USER',
            is_locked  = FALSE,
            avatar_url = EXCLUDED.avatar_url
    RETURNING user_id INTO v_huy_id;

    INSERT INTO app.users (email, password, username, role, is_locked, avatar_url)
    VALUES ('vy@travelsync.vn', v_demo_password, 'Thảo Vy', 'ROLE_USER', FALSE, 'https://api.dicebear.com/9.x/avataaars/svg?seed=ThaoVy')
    ON CONFLICT (email) DO UPDATE
        SET password   = EXCLUDED.password,
            username   = EXCLUDED.username,
            role       = 'ROLE_USER',
            is_locked  = FALSE,
            avatar_url = EXCLUDED.avatar_url
    RETURNING user_id INTO v_vy_id;

    -- =========================================================================
    -- 2. XÓA DỮ LIỆU 2 CHUYẾN ĐI MẪU CŨ (ĐẢM BẢO IDEMPOTENT)
    --    Xóa expense_splits, settlements, expenses trước vì các FK tới trip_members
    --    không có ON DELETE CASCADE; sau đó xóa app.trips sẽ cascade phần còn lại.
    -- =========================================================================
    DELETE FROM app.expense_splits
    WHERE trip_id IN (
        SELECT trip_id FROM app.trips
        WHERE owner_id = v_minh_id
          AND name IN ('Khám phá Đà Lạt 3N2Đ', 'Vi vu Đà Nẵng - Hội An cuối tuần')
    );

    DELETE FROM app.settlements
    WHERE trip_id IN (
        SELECT trip_id FROM app.trips
        WHERE owner_id = v_minh_id
          AND name IN ('Khám phá Đà Lạt 3N2Đ', 'Vi vu Đà Nẵng - Hội An cuối tuần')
    );

    DELETE FROM app.expenses
    WHERE trip_id IN (
        SELECT trip_id FROM app.trips
        WHERE owner_id = v_minh_id
          AND name IN ('Khám phá Đà Lạt 3N2Đ', 'Vi vu Đà Nẵng - Hội An cuối tuần')
    );

    DELETE FROM app.trips
    WHERE owner_id = v_minh_id
      AND name IN ('Khám phá Đà Lạt 3N2Đ', 'Vi vu Đà Nẵng - Hội An cuối tuần');

    -- =========================================================================
    -- CHUYẾN 1: KHÁM PHÁ ĐÀ LẠT 3N2Đ (Tỉnh 68 - Lâm Đồng, 4 thành viên)
    -- =========================================================================
    INSERT INTO app.trips (owner_id, destination_id, name, description, start_date, end_date, status, budget)
    VALUES (
        v_minh_id,
        '68',
        'Khám phá Đà Lạt 3N2Đ',
        'Chuyến đi nghỉ dưỡng, săn mây và thưởng thức ẩm thực phố núi cùng hội bạn thân 4 người.',
        CURRENT_DATE + 14,
        CURRENT_DATE + 16,
        'PLANNING',
        12000000
    )
    RETURNING trip_id INTO v_trip1_id;

    -- Trigger trg_add_trip_owner_as_member đã tự thêm v_minh_id (OWNER)
    INSERT INTO app.trip_members (trip_id, user_id, role, status)
    VALUES
        (v_trip1_id, v_lan_id, 'COLLABORATOR', 'ACTIVE'),
        (v_trip1_id, v_huy_id, 'COLLABORATOR', 'ACTIVE'),
        (v_trip1_id, v_vy_id,  'COLLABORATOR', 'ACTIVE')
    ON CONFLICT (trip_id, user_id) DO NOTHING;

    -- Lịch trình Chuyến 1 (10 điểm, place_id thật từ analytics.places_v2, province_code = '68')
    INSERT INTO app.itinerary_items (trip_id, place_id, day_number, position_index, start_time, end_time, note)
    VALUES
        -- Ngày 1
        (v_trip1_id, 102601, 1, 1000, '09:00', '10:30', 'Gửi hành lý & check-in sớm tại Mercure Dalat Resort'),
        (v_trip1_id,  74612, 1, 2000, '11:00', '12:30', 'Uống cà phê sáng, ăn nhẹ & nghỉ chân tại An Cafe'),
        (v_trip1_id,  72036, 1, 3000, '14:00', '17:00', 'Tham quan Thung Lũng Tình Yêu, đi xe điện và chụp ảnh nhóm'),
        (v_trip1_id, 100260, 1, 4000, '18:30', '20:30', 'Ăn tối đồ nướng & lẩu gà lá é ấm bụng tại OM Nuong'),
        -- Ngày 2
        (v_trip1_id,  94574, 2, 1000, '06:30', '08:30', 'Săn mây sớm & uống cà phê ngắm thung lũng tại Cheo veooo'),
        (v_trip1_id,  97648, 2, 2000, '09:30', '12:00', 'Check-in vườn hoa hồng và xích đu gỗ tại Cao Nguyên Hoa'),
        (v_trip1_id,  87518, 2, 3000, '12:30', '14:00', 'Ăn trưa thực đơn Âu - Á, nghỉ trưa nạp năng lượng'),
        (v_trip1_id, 106423, 2, 4000, '15:00', '16:30', 'Tham quan di tích lịch sử Nhà lao thiếu nhi Đà Lạt'),
        -- Ngày 3
        (v_trip1_id,  83533, 3, 1000, '08:00', '10:00', 'Thưởng thức cà phê chồn & ngắm đồi cà phê tại Mê Linh'),
        (v_trip1_id,  78787, 3, 2000, '10:30', '13:00', 'Tham quan Thác Pongour trước khi thu dọn hành lý về lại TP');

    -- Chi phí & Chia tiền Chuyến 1 (6 khoản chi)
    -- 1. Khách sạn (Minh Anh trả, chia đều 4 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip1_id, v_minh_id, 'Đặt phòng Mercure Dalat Resort (2 đêm)', 'ACCOMMODATION', 4800000, 'EQUAL', CURRENT_DATE + 14, '2 phòng đôi tiêu chuẩn kèm ăn sáng buffet')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip1_id, v_minh_id, 1200000),
        (v_exp_id, v_trip1_id, v_lan_id,  1200000),
        (v_exp_id, v_trip1_id, v_huy_id,  1200000),
        (v_exp_id, v_trip1_id, v_vy_id,   1200000);

    -- 2. Vé xe khứ hồi (Ngọc Lan trả, chia đều 4 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip1_id, v_lan_id, 'Vé xe limousine khứ hồi Sài Gòn - Đà Lạt', 'TRANSPORT', 2400000, 'EQUAL', CURRENT_DATE + 14, 'Xe giường nằm phòng đơn 600k/người khứ hồi')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip1_id, v_minh_id, 600000),
        (v_exp_id, v_trip1_id, v_lan_id,  600000),
        (v_exp_id, v_trip1_id, v_huy_id,  600000),
        (v_exp_id, v_trip1_id, v_vy_id,   600000);

    -- 3. Ăn tối ngày 1 (Quốc Huy trả, chia đều 4 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip1_id, v_huy_id, 'Ăn tối đồ nướng & lẩu gà lá é tại OM Nuong', 'FOOD', 1280000, 'EQUAL', CURRENT_DATE + 14, 'Combo nướng 4 người + 1 nồi lẩu gà lá é')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip1_id, v_minh_id, 320000),
        (v_exp_id, v_trip1_id, v_lan_id,  320000),
        (v_exp_id, v_trip1_id, v_huy_id,  320000),
        (v_exp_id, v_trip1_id, v_vy_id,   320000);

    -- 4. Vé tham quan (Thảo Vy trả, chia đều 4 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip1_id, v_vy_id, 'Vé tham quan Thung Lũng Tình Yêu & Cao Nguyên Hoa', 'TICKET', 1400000, 'EQUAL', CURRENT_DATE + 15, 'Mua vé online combo 4 người')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip1_id, v_minh_id, 350000),
        (v_exp_id, v_trip1_id, v_lan_id,  350000),
        (v_exp_id, v_trip1_id, v_huy_id,  350000),
        (v_exp_id, v_trip1_id, v_vy_id,   350000);

    -- 5. Thuê xe máy (Quốc Huy trả, chia riêng 2 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip1_id, v_huy_id, 'Thuê 2 xe tay ga di chuyển 3 ngày + xăng', 'TRANSPORT', 720000, 'CUSTOM', CURRENT_DATE + 15, 'Minh Anh và Quốc Huy mỗi người phụ trách 1 xe')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip1_id, v_minh_id, 360000),
        (v_exp_id, v_trip1_id, v_huy_id,  360000);

    -- 6. Cà phê săn mây (Ngọc Lan trả, chia riêng 3 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip1_id, v_lan_id, 'Cà phê săn mây Cheo veooo & bánh ngọt', 'FOOD', 480000, 'CUSTOM', CURRENT_DATE + 15, 'Huy không uống cà phê nên chia 3 người')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip1_id, v_minh_id, 160000),
        (v_exp_id, v_trip1_id, v_lan_id,  160000),
        (v_exp_id, v_trip1_id, v_vy_id,   160000);

    -- Hành lý / Checklist Chuyến 1 (8 món)
    INSERT INTO app.checklist_items (trip_id, name, category, is_completed) VALUES
        (v_trip1_id, 'Áo khoác ấm & khăn choàng len', 'Quần áo', TRUE),
        (v_trip1_id, 'Giày thể thao êm chân đi bộ',   'Quần áo', TRUE),
        (v_trip1_id, 'Sạc dự phòng 20.000mAh',        'Điện tử', TRUE),
        (v_trip1_id, 'CCCD & Bằng lái xe máy',        'Giấy tờ', TRUE),
        (v_trip1_id, 'Kem dưỡng ẩm & son dưỡng môi',  'Cá nhân', TRUE),
        (v_trip1_id, 'Ô gấp gọn / áo mưa mỏng',       'Cá nhân', FALSE),
        (v_trip1_id, 'Thuốc say xe & dầu gió',        'Y tế',    FALSE),
        (v_trip1_id, 'Máy ảnh & thẻ nhớ dự phòng',    'Điện tử', FALSE);

    -- Chat nhóm Chuyến 1 (9 tin nhắn)
    INSERT INTO app.trip_messages (trip_id, sender_id, content, message_type, created_at) VALUES
        (v_trip1_id, v_minh_id, 'Chào cả nhà! Mình vừa chốt xong phòng ở Mercure Dalat Resort rồi nhé, check-in sớm gửi đồ được luôn.', 'TEXT', NOW() - INTERVAL '2 days'),
        (v_trip1_id, v_lan_id,  'Tuyệt vời! Vé xe limousine khứ hồi mình cũng đặt xong rồi, tối thứ 5 lúc 22h30 tập trung ở bến nhé.', 'TEXT', NOW() - INTERVAL '2 days' + INTERVAL '15 minutes'),
        (v_trip1_id, v_huy_id,  'Ok Lan ơi, để mình liên hệ chỗ thuê 2 chiếc xe tay ga giao tận resort sáng hôm sau luôn.', 'TEXT', NOW() - INTERVAL '2 days' + INTERVAL '32 minutes'),
        (v_trip1_id, v_vy_id,   'Đà Lạt đợt này tối xuống 14 độ đó mọi người, nhớ mang áo khoác dày với khăn choàng nha!', 'TEXT', NOW() - INTERVAL '1 day' + INTERVAL '1 hour'),
        (v_trip1_id, v_minh_id, 'Chuẩn luôn Vy, mình có tạo checklist hành lý rồi, mọi người vào tick dần nhé.', 'TEXT', NOW() - INTERVAL '1 day' + INTERVAL '1 hour 12 minutes'),
        (v_trip1_id, v_lan_id,  'Sáng ngày 2 tụi mình đi Cheo veooo săn mây lúc 6h30 có sớm quá không cả nhà?', 'TEXT', NOW() - INTERVAL '1 day' + INTERVAL '3 hours'),
        (v_trip1_id, v_vy_id,   'Đi sớm mới có mây đẹp đó Lan, chụp ảnh xong về ăn trưa ở Gemination là vừa đẹp.', 'TEXT', NOW() - INTERVAL '1 day' + INTERVAL '3 hours 10 minutes'),
        (v_trip1_id, v_huy_id,  'Mọi người vào vote 2 cái poll ăn tối ngày 1 với phương tiện di chuyển giúp mình chốt lịch nhé!', 'TEXT', NOW() - INTERVAL '5 hours'),
        (v_trip1_id, v_minh_id, 'Đã vote xong! Chốt kèo ăn nướng & lẩu gà lá é cho ấm bụng nhé cả nhà.', 'TEXT', NOW() - INTERVAL '4 hours');

    -- Bình chọn Chuyến 1 (2 poll đã có vote)
    -- Poll 1
    INSERT INTO app.trip_polls (trip_id, created_by, question, status)
    VALUES (v_trip1_id, v_huy_id, 'Tối ngày 1 cả nhóm muốn ăn gì ở Đà Lạt?', 'OPEN')
    RETURNING poll_id INTO v_poll_id;

    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, 'Lẩu gà lá é & đồ nướng OM Nuong', 1) RETURNING option_id INTO v_opt1_id;
    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, 'Bánh tráng nướng & sữa đậu nành chợ đêm', 2) RETURNING option_id INTO v_opt2_id;
    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, 'Cơm niêu truyền thống Đà Lạt', 3) RETURNING option_id INTO v_opt3_id;

    INSERT INTO app.trip_votes (poll_id, option_id, user_id) VALUES
        (v_poll_id, v_opt1_id, v_minh_id),
        (v_poll_id, v_opt1_id, v_huy_id),
        (v_poll_id, v_opt1_id, v_vy_id),
        (v_poll_id, v_opt2_id, v_lan_id);

    -- Poll 2
    INSERT INTO app.trip_polls (trip_id, created_by, question, status)
    VALUES (v_trip1_id, v_minh_id, 'Di chuyển trong nội thành Đà Lạt bằng gì?', 'OPEN')
    RETURNING poll_id INTO v_poll_id;

    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, 'Thuê xe máy tự lái cho chủ động', 1) RETURNING option_id INTO v_opt1_id;
    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, 'Đặt taxi / Grab 4 chỗ', 2) RETURNING option_id INTO v_opt2_id;

    INSERT INTO app.trip_votes (poll_id, option_id, user_id) VALUES
        (v_poll_id, v_opt1_id, v_minh_id),
        (v_poll_id, v_opt1_id, v_huy_id),
        (v_poll_id, v_opt1_id, v_lan_id),
        (v_poll_id, v_opt2_id, v_vy_id);

    -- =========================================================================
    -- CHUYẾN 2: VI VU ĐÀ NẴNG - HỘI AN CUỐI TUẦN (Tỉnh 48, 3 thành viên)
    -- =========================================================================
    INSERT INTO app.trips (owner_id, destination_id, name, description, start_date, end_date, status, budget)
    VALUES (
        v_minh_id,
        '48',
        'Vi vu Đà Nẵng - Hội An cuối tuần',
        'Hành trình 2 ngày 1 đêm kết hợp biển Mỹ Khê, Bà Nà Hills và dạo phố cổ Hội An lung linh đèn lồng.',
        CURRENT_DATE + 30,
        CURRENT_DATE + 31,
        'PLANNING',
        9000000
    )
    RETURNING trip_id INTO v_trip2_id;

    INSERT INTO app.trip_members (trip_id, user_id, role, status)
    VALUES
        (v_trip2_id, v_lan_id, 'COLLABORATOR', 'ACTIVE'),
        (v_trip2_id, v_huy_id, 'COLLABORATOR', 'ACTIVE')
    ON CONFLICT (trip_id, user_id) DO NOTHING;

    -- Lịch trình Chuyến 2 (7 điểm, place_id thật từ analytics.places_v2, province_code = '48')
    INSERT INTO app.itinerary_items (trip_id, place_id, day_number, position_index, start_time, end_time, note)
    VALUES
        -- Ngày 1: Đà Nẵng
        (v_trip2_id, 104125, 1, 1000, '09:00', '10:00', 'Check-in khách sạn Meliá Vinpearl ven sông Hàn'),
        (v_trip2_id, 102052, 1, 2000, '10:30', '15:30', 'Đi cáp treo lên Sun World Bà Nà Hills, check-in Cầu Vàng'),
        (v_trip2_id, 106510, 1, 3000, '16:30', '18:00', 'Tắm biển & ngắm hoàng hôn tại bãi biển Mỹ Khê'),
        (v_trip2_id,  97043, 1, 4000, '19:00', '20:30', 'Thưởng thức bánh tráng cuốn thịt heo & mì Quảng tại Bếp Cuốn'),
        -- Ngày 2: Ngũ Hành Sơn & Hội An
        (v_trip2_id, 106427, 2, 1000, '08:30', '10:30', 'Tham quan Ngũ Hành Sơn, động Huyền Không & chùa Linh Ứng'),
        (v_trip2_id, 101387, 2, 2000, '14:00', '16:00', 'Dạo phố cổ Hội An, chụp ảnh Chùa Cầu & nhà cổ'),
        (v_trip2_id,  97856, 2, 3000, '17:30', '19:00', 'Ăn tối cao lầu, cơm gà Hội An tại Met Hoi An & ngắm đèn lồng');

    -- Chi phí & Chia tiền Chuyến 2 (5 khoản chi)
    -- 1. Khách sạn (Minh Anh trả, chia đều 3 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip2_id, v_minh_id, 'Khách sạn Meliá Vinpearl Riverfront (1 đêm)', 'ACCOMMODATION', 3000000, 'EQUAL', CURRENT_DATE + 30, 'Phòng view sông Hàn có ăn sáng')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip2_id, v_minh_id, 1000000),
        (v_exp_id, v_trip2_id, v_lan_id,  1000000),
        (v_exp_id, v_trip2_id, v_huy_id,  1000000);

    -- 2. Vé Bà Nà Hills (Ngọc Lan trả, chia đều 3 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip2_id, v_lan_id, 'Vé cáp treo Sun World Bà Nà Hills (3 người)', 'TICKET', 2700000, 'EQUAL', CURRENT_DATE + 30, '900k/người đã bao gồm cáp treo khứ hồi')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip2_id, v_minh_id, 900000),
        (v_exp_id, v_trip2_id, v_lan_id,  900000),
        (v_exp_id, v_trip2_id, v_huy_id,  900000);

    -- 3. Ăn tối Bếp Cuốn (Quốc Huy trả, chia đều 3 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip2_id, v_huy_id, 'Ăn tối đặc sản miền Trung tại Bếp Cuốn', 'FOOD', 840000, 'EQUAL', CURRENT_DATE + 30, 'Bánh xèo, bánh tráng cuốn thịt heo, mì Quảng')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip2_id, v_minh_id, 280000),
        (v_exp_id, v_trip2_id, v_lan_id,  280000),
        (v_exp_id, v_trip2_id, v_huy_id,  280000);

    -- 4. Xe riêng Đà Nẵng - Hội An (Minh Anh trả, chia đều 3 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip2_id, v_minh_id, 'Thuê xe 4 chỗ Đà Nẵng - Ngũ Hành Sơn - Hội An', 'TRANSPORT', 750000, 'EQUAL', CURRENT_DATE + 31, 'Xe đưa đón trọn gói cả ngày 2')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip2_id, v_minh_id, 250000),
        (v_exp_id, v_trip2_id, v_lan_id,  250000),
        (v_exp_id, v_trip2_id, v_huy_id,  250000);

    -- 5. Cà phê & quà lưu niệm phố cổ (Ngọc Lan trả, chia riêng 2 người)
    INSERT INTO app.expenses (trip_id, paid_by_user_id, title, category, amount, split_method, expense_date, notes)
    VALUES (v_trip2_id, v_lan_id, 'Đèn lồng & quà lưu niệm phố cổ Hội An', 'SHOPPING', 450000, 'CUSTOM', CURRENT_DATE + 31, 'Lan 250k, Minh Anh 200k')
    RETURNING expense_id INTO v_exp_id;
    INSERT INTO app.expense_splits (expense_id, trip_id, user_id, split_amount) VALUES
        (v_exp_id, v_trip2_id, v_lan_id,  250000),
        (v_exp_id, v_trip2_id, v_minh_id, 200000);

    -- Hành lý / Checklist Chuyến 2 (7 món)
    INSERT INTO app.checklist_items (trip_id, name, category, is_completed) VALUES
        (v_trip2_id, 'Kem chống nắng SPF 50+',      'Cá nhân',  TRUE),
        (v_trip2_id, 'Đồ bơi & khăn tắm biển',      'Quần áo',  TRUE),
        (v_trip2_id, 'Kính râm & mũ rộng vành',     'Phụ kiện', TRUE),
        (v_trip2_id, 'Vé máy bay & CCCD bản gốc',   'Giấy tờ',  TRUE),
        (v_trip2_id, 'Dép kẹp đi biển',             'Quần áo',  FALSE),
        (v_trip2_id, 'Túi chống nước điện thoại',   'Điện tử',  FALSE),
        (v_trip2_id, 'Quạt mini cầm tay',           'Cá nhân',  FALSE);

    -- Chat nhóm Chuyến 2 (7 tin nhắn)
    INSERT INTO app.trip_messages (trip_id, sender_id, content, message_type, created_at) VALUES
        (v_trip2_id, v_minh_id, 'Team 3 người chốt kèo Đà Nẵng - Hội An cuối tuần nhé! Mình book Meliá Vinpearl Riverfront rồi.', 'TEXT', NOW() - INTERVAL '3 days'),
        (v_trip2_id, v_lan_id,  'Xịn quá Minh Anh ơi! Mình vừa săn được vé Bà Nà Hills online không cần xếp hàng mua vé.', 'TEXT', NOW() - INTERVAL '3 days' + INTERVAL '20 minutes'),
        (v_trip2_id, v_huy_id,  'Tối ngày 1 nhớ qua Bếp Cuốn ăn bánh tráng cuốn thịt heo nha, quán đó đông nên để mình đặt bàn trước.', 'TEXT', NOW() - INTERVAL '2 days'),
        (v_trip2_id, v_minh_id, 'Ok Huy, đặt bàn lúc 19h00 nhé, 18h00 tụi mình tắm biển Mỹ Khê xong về tắm rửa là vừa.', 'TEXT', NOW() - INTERVAL '2 days' + INTERVAL '10 minutes'),
        (v_trip2_id, v_lan_id,  'Mọi người nhớ mang kem chống nắng với kính râm nha, đi Bà Nà với biển nắng lắm đó.', 'TEXT', NOW() - INTERVAL '1 day'),
        (v_trip2_id, v_huy_id,  'Mình đã tick xong đồ bơi với kem chống nắng rồi. Chiều ngày 2 ở Hội An có đi thả hoa đăng không?', 'TEXT', NOW() - INTERVAL '6 hours'),
        (v_trip2_id, v_minh_id, 'Mình mới tạo poll thả hoa đăng với giờ đi Ngũ Hành Sơn đó, 2 bạn vào vote nha!', 'TEXT', NOW() - INTERVAL '5 hours');

    -- Bình chọn Chuyến 2 (2 poll đã có vote)
    -- Poll 1
    INSERT INTO app.trip_polls (trip_id, created_by, question, status)
    VALUES (v_trip2_id, v_minh_id, 'Chiều ngày 2 ở Hội An có đi thuyền thả hoa đăng sông Hoài không?', 'OPEN')
    RETURNING poll_id INTO v_poll_id;

    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, 'Có, đi thuyền thả hoa đăng cho đẹp', 1) RETURNING option_id INTO v_opt1_id;
    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, 'Đi dạo bờ sông & uống cà phê thôi', 2) RETURNING option_id INTO v_opt2_id;

    INSERT INTO app.trip_votes (poll_id, option_id, user_id) VALUES
        (v_poll_id, v_opt1_id, v_minh_id),
        (v_poll_id, v_opt1_id, v_lan_id),
        (v_poll_id, v_opt2_id, v_huy_id);

    -- Poll 2
    INSERT INTO app.trip_polls (trip_id, created_by, question, status)
    VALUES (v_trip2_id, v_huy_id, 'Sáng ngày 2 xuất phát đi Ngũ Hành Sơn lúc mấy giờ?', 'OPEN')
    RETURNING poll_id INTO v_poll_id;

    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, '07:30 cho mát trời', 1) RETURNING option_id INTO v_opt1_id;
    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, '08:30 ăn sáng buffet xong rồi đi', 2) RETURNING option_id INTO v_opt2_id;
    INSERT INTO app.poll_options (poll_id, option_text, sort_order) VALUES (v_poll_id, '09:00 thư thả', 3) RETURNING option_id INTO v_opt3_id;

    INSERT INTO app.trip_votes (poll_id, option_id, user_id) VALUES
        (v_poll_id, v_opt2_id, v_minh_id),
        (v_poll_id, v_opt2_id, v_lan_id),
        (v_poll_id, v_opt1_id, v_huy_id);
END $$;

COMMIT;
