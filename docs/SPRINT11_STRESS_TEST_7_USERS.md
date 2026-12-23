# Sprint 11 — Chống xung đột Last-Write-Wins (LWW), Bảo mật `wss://` & Stress Test 7 thành viên

- **Ngày thực hiện**: `2026-12-20`
- **Môi trường Production cấu hình**:
  - **Frontend (Vercel)**: `https://travel-planner-six-neon.vercel.app`
  - **Backend (Render)**: `https://travel-planner-backend-staging-ngh2.onrender.com`
  - **WebSocket Endpoint**: `wss://travel-planner-backend-staging-ngh2.onrender.com/ws/websocket` (SockJS fallback: `https://.../ws`)

---

## 1. Tổng hợp giải pháp chống xung đột Last-Write-Wins (LWW)

### Backend (Spring Boot)
| Thành phần | Thay đổi chính |
| :--- | :--- |
| [TripSyncVersionService.java](../backend/src/main/java/com/travel/planner/service/TripSyncVersionService.java) | Quản lý version đồng bộ tăng đơn điệu (`Math.max(prev + 1, nowEpochMillis)`) theo từng `tripId` và theo nhóm `itinerary`. Không quay lùi version khi server restart. |
| [TripSyncVersionResponseAdvice.java](../backend/src/main/java/com/travel/planner/config/TripSyncVersionResponseAdvice.java) & [TripSyncVersionCleanupFilter.java](../backend/src/main/java/com/travel/planner/config/TripSyncVersionCleanupFilter.java) | Gắn header `X-Trip-Sync-Version` vào phản hồi HTTP và dọn sạch `ThreadLocal` trong `finally`. |
| [TripEvent.java](../backend/src/main/java/com/travel/planner/dto/TripEvent.java) & [TripEventPublisher.java](../backend/src/main/java/com/travel/planner/service/TripEventPublisher.java) | Thêm trường `version` vào mọi sự kiện trip (trừ `PRESENCE_UPDATED`). |
| [TripRepository.java](../backend/src/main/java/com/travel/planner/repository/TripRepository.java) | Thêm `findByIdForUpdate(@Param("tripId") Long tripId)` (`PESSIMISTIC_WRITE`) để tuần tự hóa ghi lịch trình cùng 1 chuyến đi. |
| [ItineraryService.java](../backend/src/main/java/com/travel/planner/service/ItineraryService.java) | Áp dụng `lockTripForItineraryWrite(tripId)` + `claimItineraryVersion(tripId)` trên toàn bộ thao tác thêm/sửa/xóa/reorder. Xử lý an toàn mốc `prevItem`/`nextItem` bị đảo thứ tự (`nextIndex <= prevIndex`) hoặc đã chuyển sang ngày khác do kéo thả đồng thời (tự rebalance thay vì sinh `positionIndex` lệch/trùng). Bổ sung `flush()` sau `saveAll()` trong `reorderItinerary`. |
| [RouteOptimizationService.java](../backend/src/main/java/com/travel/planner/service/RouteOptimizationService.java) | Khóa `findByIdForUpdate` trong transaction DB ngắn, cấp `syncVersion` trước khi giải phóng lock và gọi OSRM bên ngoài transaction. Khi OSRM trả về trễ, nếu đã có thao tác kéo thả mới hơn (`!isCurrentItineraryVersion`), hệ thống **bỏ qua broadcast `ITINERARY_OPTIMIZED` cũ** để không ghi đè thứ tự mới trên các client. |
| [TripChatService.java](../backend/src/main/java/com/travel/planner/service/TripChatService.java) | Tách bước upload Cloudinary trong `sendImageMessage` ra **ngoài DB transaction** (chỉ mở `TransactionTemplate` khi ghi DB) để không chiếm hết Hikari pool (`max = 5` trên Aiven Free) khi nhiều người gửi ảnh cùng lúc. |
| [ReorderItemRequest.java](../backend/src/main/java/com/travel/planner/dto/ReorderItemRequest.java) & [ReorderItineraryItemRequest.java](../backend/src/main/java/com/travel/planner/dto/ReorderItineraryItemRequest.java) | Bổ sung trường tùy chọn `clientTimestamp` (backward compatible). |

> Không cần thêm Flyway migration mới — toàn bộ cơ chế hoạt động trên schema DB hiện tại.

### Frontend (Next.js / React Query)
- **Không thay đổi ở nhánh/PR này** — toàn bộ code Backend tương thích ngược 100% với Frontend hiện tại trên `main`:
  - `TripEvent.version` và header `X-Trip-Sync-Version` được FE cũ tự bỏ qua an toàn.
  - `clientTimestamp` trên `ReorderItemRequest` / `ReorderItineraryItemRequest` là trường tùy chọn (`nullable`).
  - Endpoint `/ws` vẫn giữ `.withSockJS()`, nên FE cũ dùng `SockJS` vẫn kết nối bình thường và hưởng trọn heartbeat `[10s, 10s]` + buffer `512 KB / 2 MB` từ Backend.
  - *(Tùy chọn cho PR FE sau)*: có thể bổ sung LWW guard phía client đọc `X-Trip-Sync-Version` / `event.version` và debounce refetch / `markAllAsReadForTrip` nếu team FE muốn tối ưu thêm khi 7 người thao tác dồn dập.

---

## 2. Kiểm tra bảo mật & độ ổn định `wss://` giữa Vercel ↔ Render

| Hạng mục | Cấu hình |
| :--- | :--- |
| CORS HTTP & Exposed Header | [SecurityConfig.java](../backend/src/main/java/com/travel/planner/security/SecurityConfig.java): strict origin qua `CorsOriginValidator`, `allowCredentials = true`, bổ sung `exposedHeaders = ["X-Trip-Sync-Version"]`. |
| WebSocket Origin & Keepalive | [WebSocketConfig.java](../backend/src/main/java/com/travel/planner/config/WebSocketConfig.java): `setAllowedOrigins(origins)` chặn wildcard/origin lạ; broker heartbeat `[10_000, 10_000]` qua `wsHeartbeatTaskScheduler`; SockJS heartbeat `25_000ms` & `disconnectDelay = 5_000ms`. |
| Buffer & Message Size | `messageSizeLimit = 512 KB`, `sendBufferSizeLimit = 2 MB`, `sendTimeLimit = 20_000ms` để chịu được payload OSRM GeoJSON lớn & burst 7 người. |
| Presence Locking | [TripPresence.java](../backend/src/main/java/com/travel/planner/service/TripPresence.java): chỉ khóa `subscriptions` khi cập nhật map và tạo snapshot; gọi `eventPublisher.publish(...)` **bên ngoài** khối `synchronized`. |

---

## 3. Kết quả kiểm thử tự động (Local)

### Backend Maven Test Suite (`mvn test`)
- **Tổng kết**: **`Tests run: 293, Failures: 0, Errors: 0, Skipped: 0` — `BUILD SUCCESS`** (Java 21, Maven 3.9.16).
- **Test mới bổ sung**:
  1. [ItineraryLwwConcurrencyTest.java](../backend/src/test/java/com/travel/planner/service/ItineraryLwwConcurrencyTest.java) (**3/3 PASS**):
     - 7 người kéo thả đồng thời 35 lần (`reorderItinerary` + đổi ngày): version tăng nghiêm ngặt, không trùng `positionIndex` (`1.0..4.0` và `1.0..2.0`), 7 client nhận event xáo trộn ngẫu nhiên vẫn hội tụ **100%** đúng thứ tự DB.
     - OSRM `optimizeDayForController` đang chờ trong lúc người khác kéo thả: broadcast `ITINERARY_OPTIMIZED` lỗi thời bị **chặn thành công**, thứ tự kéo thả mới nhất được bảo toàn.
     - `reorderItineraryItem` với mốc `prevItem`/`nextItem` bị đảo thứ tự hoặc đã chuyển ngày: tự rebalance sạch không lỗi.
  2. [SevenMemberWebSocketStressTest.java](../backend/src/test/java/com/travel/planner/controller/SevenMemberWebSocketStressTest.java) (**2/2 PASS**):
     - Origin guard: chấp nhận `https://travel-planner-six-neon.vercel.app`, từ chối `https://attacker.evil.com` ngay tại handshake.
     - 7 phiên STOMP đồng thời nhận `PRESENCE_UPDATED` (7 online), burst **46 sự kiện** (14 `ITINERARY_REORDERED`, 2 `ITINERARY_OPTIMIZED` payload GeoJSON > 90 KB, 14 `CHAT_MESSAGE_SENT` TEXT+IMAGE, 7 `POLL_VOTED`, 7 `EXPENSE_ADDED`, 2 `SETTLEMENT_UPDATED`): **0 rớt kết nối**, cả 7 client nhận đủ 46/46 và hội tụ về cùng 1 `winningItineraryVersion`.
     - *Ghi chú kỹ thuật phát hiện qua test*: container `WebSocketContainer` mặc định của Tomcat test client chỉ có buffer `8192` byte nên đã tự ngắt mã `1009` khi nhận payload OSRM > 90 KB; đã nâng buffer test client lên `512 KB` và server transport limit lên `512 KB / 2 MB`.

### Frontend Lint & Typecheck
- Không thay đổi code `frontend/` trong PR này (giữ nguyên phiên bản `main`).

---

## 4. Kết quả chạy Stress Test thực tế trên Production (`stress_test_7_users.mjs`)

- **Script**: [stress_test_7_users.mjs](../backend/scripts/stress_test_7_users.mjs)
- **Lệnh đã chạy**: `node backend/scripts/stress_test_7_users.mjs`
- **Kết quả**: **BỊ CHẶN TẠI CỔNG CLOUDFLARE (`HTTP 429`)**
  - Cả `GET https://travel-planner-backend-staging-ngh2.onrender.com/api/v1/destinations` lẫn `GET https://travel-planner-backend-staging-ngh2.onrender.com/ws/info` đều trả về:
    - `HTTP/1.1 429 Too Many Requests`
    - `Server: cloudflare`
    - `Cf-Mitigated: challenge`
    - Nội dung HTML: `<title>Just a moment...</title>` (Cloudflare anti-bot challenge).
  - Vì lý do tuân thủ bảo mật (không giải/vượt qua Cloudflare challenge), script đã **dừng ngay lập tức**, chưa tạo tài khoản hay chuyến đi rác trên Production.

---

## 5. Runbook thực hiện buổi Stress Test 7 người thật sau khi deploy

1. **Merge & Deploy** nhánh hiện tại lên `main` để Vercel và Render cập nhật bản LWW + `wss://` + exposed header `X-Trip-Sync-Version`.
2. **Kiểm tra truy cập Render**: mở `https://travel-planner-backend-staging-ngh2.onrender.com/api/v1/destinations` trên trình duyệt (hoặc đợi hết challenge/giới hạn từ Cloudflare). Đảm bảo biến `CORS_ALLOWED_ORIGINS` trên Render có đúng `https://travel-planner-six-neon.vercel.app`.
3. **Chạy script tự động (nếu môi trường không bị Cloudflare chặn)**:
   ```bash
   node backend/scripts/stress_test_7_users.mjs
   ```
   (Tự kiểm tra `wss://` Origin guard, 7 member join, 7 kết nối `wss://`, kéo thả đồng thời + OSRM optimize, chat TEXT + upload ảnh PNG, poll vote/đổi vote, expense EQUAL/CUSTOM + settlement, giữ kết nối 15s, kiểm tra hội tụ & tự xóa trip test.)
4. **Checklist buổi Stress Test 7 thành viên trên trình duyệt thật** (`https://travel-planner-six-neon.vercel.app`):
   - Cả 7 người mở cùng 1 `/trips/[id]` → thanh trạng thái đều hiện **"Trực tuyến"**, `PRESENCE_UPDATED` hiển thị đủ 7 avatar.
   - Mở DevTools → Network → WS xác nhận URL là `wss://.../ws/websocket` (hoặc fallback SockJS HTTPS `200`).
   - 3 người kéo thả đổi thứ tự Ngày 1 liên tục + 1 người bấm **Tối ưu lộ trình (OSRM)** cùng lúc → chờ 2 giây rồi F5 cả 7 tab: thứ tự phải giống hệt nhau, không trùng số thứ tự.
   - 1 người gửi 3 tin nhắn + 1 ảnh PNG, 1 người tạo Poll để cả 7 cùng vote/đổi vote, 1 người tạo khoản chi EQUAL/CUSTOM + thanh toán công nợ → kiểm tra tất cả cập nhật real-time, tổng phiếu = 7, tổng số dư ròng (`netBalance`) = 0.
   - Xác nhận không có tab nào bị rớt về "Mất kết nối" hoặc lỗi `1009`/`502`.

