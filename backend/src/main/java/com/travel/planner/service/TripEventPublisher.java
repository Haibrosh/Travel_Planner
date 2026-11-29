package com.travel.planner.service;

import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.User;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;

/**
 * Service phát sự kiện real-time tới tất cả client đang subscribe kênh
 * {@code /topic/trips/{tripId}} thông qua WebSocket (STOMP).
 *
 * <p>Cách dùng trong các service khác:</p>
 * <pre>{@code
 *   // Sau khi thêm item vào lịch trình:
 *   tripEventPublisher.publish(tripId, TripEvent.PLACE_ADDED, savedItemResponse,
 *           TripEventPublisher.resolveActor(currentUser));
 *
 *   // Sau khi xóa chi phí:
 *   tripEventPublisher.publish(tripId, TripEvent.EXPENSE_DELETED, expenseId,
 *           TripEventPublisher.resolveActor(currentUser));
 * }</pre>
 *
 * <p>Khi được gọi trong một Spring transaction đang hoạt động, sự kiện sẽ được phát ngay
 * sau khi transaction commit thành công ({@code afterCommit}) để tránh phát sự kiện ma
 * nếu rollback và đảm bảo client nhận được dữ liệu đã commit.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TripEventPublisher {

    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Destination prefix cho kênh trip.
     * Message sẽ được gửi tới: /topic/trips/{tripId}
     */
    private static final String TRIP_TOPIC_PREFIX = "/topic/trips/";

    /**
     * Trích xuất định danh người thực hiện sự kiện từ {@link User}.
     * Ưu tiên email; nếu email null/trống thì fallback sang username.
     *
     * @param user người dùng thực hiện thao tác
     * @return email, username, hoặc {@code null} nếu {@code user == null}
     */
    public static String resolveActor(User user) {
        if (user == null) {
            return null;
        }
        if (user.getEmail() != null && !user.getEmail().isBlank()) {
            return user.getEmail();
        }
        return user.getUsername();
    }

    /**
     * Phát một sự kiện tới tất cả thành viên đang mở (subscribe) chuyến đi.
     *
     * @param tripId      ID chuyến đi
     * @param eventType   loại sự kiện (PLACE_ADDED, ITEM_MOVED, BUDGET_UPDATED, ...)
     * @param payload     dữ liệu kèm theo (DTO response hoặc ID)
     * @param triggeredBy email/tên người gây ra sự kiện
     */
    public void publish(Long tripId, String eventType, Object payload, String triggeredBy) {
        if (tripId == null) {
            log.warn("Bỏ qua phát sự kiện [{}] vì tripId bị null", eventType);
            return;
        }
        TripEvent event = buildEvent(tripId, eventType, payload, triggeredBy);
        dispatch(TRIP_TOPIC_PREFIX + tripId, event);
    }

    /**
     * Phát sự kiện tới một sub-channel cụ thể trong trip.
     * Ví dụ: /topic/trips/{tripId}/expenses, /topic/trips/{tripId}/itinerary
     *
     * @param tripId      ID chuyến đi
     * @param subChannel  tên sub-channel (ví dụ: "expenses", "itinerary", "checklist")
     * @param eventType   loại sự kiện
     * @param payload     dữ liệu kèm theo
     * @param triggeredBy email/tên người gây ra sự kiện
     */
    public void publishToSubChannel(Long tripId, String subChannel,
                                    String eventType, Object payload, String triggeredBy) {
        if (tripId == null) {
            log.warn("Bỏ qua phát sự kiện [{}] tới subChannel '{}' vì tripId bị null", eventType, subChannel);
            return;
        }
        TripEvent event = buildEvent(tripId, eventType, payload, triggeredBy);
        dispatch(TRIP_TOPIC_PREFIX + tripId + "/" + subChannel, event);
    }

    private TripEvent buildEvent(Long tripId, String eventType, Object payload, String triggeredBy) {
        return TripEvent.builder()
                .eventType(eventType)
                .tripId(tripId)
                .payload(payload)
                .triggeredBy(triggeredBy)
                .timestamp(Instant.now())
                .build();
    }

    private void dispatch(String destination, TripEvent event) {
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    sendNow(destination, event);
                }
            });
            return;
        }
        sendNow(destination, event);
    }

    private void sendNow(String destination, TripEvent event) {
        try {
            messagingTemplate.convertAndSend(destination, event);
            log.info("Đã phát sự kiện [{}] tới {} bởi '{}'", event.getEventType(), destination, event.getTriggeredBy());
        } catch (Exception ex) {
            log.error("Không thể phát sự kiện [{}] tới {}: {}", event.getEventType(), destination, ex.getMessage(), ex);
        }
    }
}

