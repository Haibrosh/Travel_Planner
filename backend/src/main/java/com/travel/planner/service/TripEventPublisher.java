package com.travel.planner.service;

import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.User;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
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
public class TripEventPublisher {

    private final SimpMessagingTemplate messagingTemplate;
    private final TripSyncVersionService tripSyncVersionService;

    public TripEventPublisher(SimpMessagingTemplate messagingTemplate) {
        this(messagingTemplate, null);
    }

    @Autowired
    public TripEventPublisher(
            SimpMessagingTemplate messagingTemplate,
            @Autowired(required = false) TripSyncVersionService tripSyncVersionService) {
        this.messagingTemplate = messagingTemplate;
        this.tripSyncVersionService = tripSyncVersionService;
    }

    /**
     * Destination prefix cho kênh trip.
     * Message sẽ được gửi tới: /topic/trips/{tripId}
     */
    private static final String TRIP_TOPIC_PREFIX = "/topic/trips/";

    /**
     * Destination cho kênh thông báo cá nhân của từng người dùng:
     * /topic/users/{userId}/notifications
     */
    private static final String USER_NOTIFICATIONS_TOPIC_PREFIX = "/topic/users/";
    private static final String USER_NOTIFICATIONS_TOPIC_SUFFIX = "/notifications";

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
        publish(tripId, eventType, payload, triggeredBy, null);
    }

    /**
     * Phát một sự kiện kèm version đồng bộ tường minh (LWW) tới tất cả thành viên đang subscribe chuyến đi.
     */
    public void publish(Long tripId, String eventType, Object payload, String triggeredBy, Long explicitVersion) {
        if (tripId == null) {
            log.warn("Bỏ qua phát sự kiện [{}] vì tripId bị null", eventType);
            return;
        }
        TripEvent event = buildEvent(tripId, eventType, payload, triggeredBy, explicitVersion);
        dispatch(TRIP_TOPIC_PREFIX + tripId, event, "sự kiện [" + eventType + "]");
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
        TripEvent event = buildEvent(tripId, eventType, payload, triggeredBy, null);
        dispatch(TRIP_TOPIC_PREFIX + tripId + "/" + subChannel, event, "sự kiện [" + eventType + "]");
    }

    /**
     * Đẩy thông báo cá nhân hoặc trạng thái đã đọc tới kênh
     * {@code /topic/users/{userId}/notifications}.
     *
     * @param userId  ID người nhận
     * @param payload DTO {@code NotificationResponse} hoặc thông điệp đồng bộ trạng thái đọc
     */
    public void publishUserNotification(Long userId, Object payload) {
        if (userId == null || payload == null) {
            log.warn("Bỏ qua đẩy thông báo cá nhân vì userId hoặc payload bị null");
            return;
        }
        String destination = USER_NOTIFICATIONS_TOPIC_PREFIX + userId + USER_NOTIFICATIONS_TOPIC_SUFFIX;
        dispatch(destination, payload, "thông báo cá nhân");
    }

    private TripEvent buildEvent(Long tripId, String eventType, Object payload, String triggeredBy, Long explicitVersion) {
        Long resolvedVersion = null;
        if (explicitVersion != null) {
            resolvedVersion = explicitVersion;
            TripSyncVersionService.recordCurrentRequestVersion(explicitVersion);
        } else if (tripSyncVersionService != null && !TripEvent.PRESENCE_UPDATED.equals(eventType)) {
            resolvedVersion = tripSyncVersionService.nextVersion(tripId);
        }
        return TripEvent.builder()
                .eventType(eventType)
                .tripId(tripId)
                .payload(payload)
                .triggeredBy(triggeredBy)
                .timestamp(Instant.now())
                .version(resolvedVersion)
                .build();
    }

    private void dispatch(String destination, Object payload, String label) {
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    sendNow(destination, payload, label);
                }
            });
            return;
        }
        sendNow(destination, payload, label);
    }

    private void sendNow(String destination, Object payload, String label) {
        try {
            messagingTemplate.convertAndSend(destination, payload);
            log.info("Đã phát {} tới {}", label, destination);
        } catch (Exception ex) {
            log.error("Không thể phát {} tới {}: {}", label, destination, ex.getMessage(), ex);
        }
    }
}

