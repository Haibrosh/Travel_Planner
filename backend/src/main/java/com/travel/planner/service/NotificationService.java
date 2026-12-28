package com.travel.planner.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.NotificationListResponse;
import com.travel.planner.dto.NotificationPreferencesDto;
import com.travel.planner.dto.NotificationResponse;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripMember;
import com.travel.planner.model.TripNotification;
import com.travel.planner.model.User;
import com.travel.planner.repository.TripMemberRepository;
import com.travel.planner.repository.TripNotificationRepository;
import com.travel.planner.repository.TripUnreadCountProjection;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Service quản lý thông báo cập nhật chuyến đi (Trip / Itinerary / Expense / Chat) cho /my-trips.
 */
@Service
@RequiredArgsConstructor
public class NotificationService {

    public static final String TYPE_TRIP_UPDATED = "TRIP_UPDATED";
    public static final String TYPE_MEMBER_JOINED = "MEMBER_JOINED";
    public static final String TYPE_MEMBER_LEFT = "MEMBER_LEFT";

    public static final String TYPE_ITINERARY_ADDED = "ITINERARY_ADDED";
    public static final String TYPE_ITINERARY_UPDATED = "ITINERARY_UPDATED";
    public static final String TYPE_ITINERARY_DELETED = "ITINERARY_DELETED";
    public static final String TYPE_ITINERARY_REORDERED = "ITINERARY_REORDERED";
    public static final String TYPE_ITINERARY_OPTIMIZED = "ITINERARY_OPTIMIZED";

    public static final String TYPE_BUDGET_UPDATED = "BUDGET_UPDATED";
    public static final String TYPE_EXPENSE_ADDED = "EXPENSE_ADDED";
    public static final String TYPE_EXPENSE_UPDATED = "EXPENSE_UPDATED";
    public static final String TYPE_EXPENSE_DELETED = "EXPENSE_DELETED";
    public static final String TYPE_SETTLEMENT_UPDATED = "SETTLEMENT_UPDATED";

    public static final String TYPE_CHAT_MESSAGE = "CHAT_MESSAGE";
    public static final String TYPE_POLL_CREATED = "POLL_CREATED";
    public static final String TYPE_POLL_CLOSED = "POLL_CLOSED";
    public static final String TYPE_POLL_DELETED = "POLL_DELETED";

    private static final int DEFAULT_LIMIT = 50;
    private static final int MAX_LIMIT = 200;
    private static final int CHAT_PREVIEW_MAX_LEN = 80;
    private static final ObjectMapper PREFS_OBJECT_MAPPER = new ObjectMapper();

    private final TripNotificationRepository tripNotificationRepository;
    private final TripMemberRepository tripMemberRepository;
    private final TripSecurityService tripSecurityService;
    private final TripEventPublisher tripEventPublisher;

    /**
     * Tạo thông báo cho tất cả thành viên đang hoạt động (OWNER + COLLABORATOR ACTIVE) của chuyến đi,
     * loại trừ chính người thực hiện thao tác (actor).
     */
    @Transactional
    public void notifyTripMembers(Trip trip, User actor, String type, String message) {
        if (trip == null || trip.getTripId() == null
                || type == null || type.isBlank()
                || message == null || message.isBlank()) {
            return;
        }

        Map<Long, User> recipientsById = new LinkedHashMap<>();
        if (trip.getOwner() != null && trip.getOwner().getUserId() != null) {
            recipientsById.put(trip.getOwner().getUserId(), trip.getOwner());
        }

        List<TripMember> activeMembers = tripMemberRepository.findByTripIdAndStatusWithUser(
                trip.getTripId(), TripSecurityService.STATUS_ACTIVE);
        if (activeMembers != null) {
            for (TripMember member : activeMembers) {
                if (member != null && member.getUser() != null && member.getUser().getUserId() != null) {
                    recipientsById.putIfAbsent(member.getUser().getUserId(), member.getUser());
                }
            }
        }

        if (actor != null && actor.getUserId() != null) {
            recipientsById.remove(actor.getUserId());
        }

        if (recipientsById.isEmpty()) {
            return;
        }

        String normalizedType = type.trim();
        String normalizedMessage = message.trim();
        List<TripNotification> notifications = new ArrayList<>(recipientsById.size());
        for (User recipient : recipientsById.values()) {
            if (!shouldNotifyRecipient(recipient, normalizedType)) {
                continue;
            }
            notifications.add(TripNotification.builder()
                    .trip(trip)
                    .recipient(recipient)
                    .actor(actor)
                    .type(normalizedType)
                    .message(normalizedMessage)
                    .isRead(false)
                    .build());
        }
        if (notifications.isEmpty()) {
            return;
        }
        List<TripNotification> saved = tripNotificationRepository.saveAll(notifications);
        List<TripNotification> toPublish = (saved != null && !saved.isEmpty()) ? saved : notifications;
        LocalDateTime fallbackCreatedAt = LocalDateTime.now();
        for (TripNotification item : toPublish) {
            NotificationResponse payload = NotificationResponse.fromEntity(item);
            if (payload.getCreatedAt() == null) {
                payload.setCreatedAt(fallbackCreatedAt);
            }
            tripEventPublisher.publishUserNotification(payload.getRecipientId(), payload);
        }
    }

    /**
     * Lấy danh sách thông báo và số lượng thông báo chưa đọc theo từng tripId của người dùng hiện tại.
     */
    @Transactional(readOnly = true)
    public NotificationListResponse getNotifications(
            User currentUser,
            Long tripId,
            Boolean unreadOnly,
            Integer limit
    ) {
        Long recipientId = requireAuthenticatedUserId(currentUser);

        if (tripId != null) {
            tripSecurityService.getTripIfMember(tripId, currentUser);
        }

        int resolvedLimit = resolveLimit(limit);
        boolean onlyUnread = Boolean.TRUE.equals(unreadOnly);
        Pageable pageable = PageRequest.of(0, resolvedLimit);

        List<TripNotification> records;
        if (tripId != null) {
            records = onlyUnread
                    ? tripNotificationRepository.findUnreadByRecipientAndTripWithDetails(recipientId, tripId, pageable)
                    : tripNotificationRepository.findByRecipientAndTripWithDetails(recipientId, tripId, pageable);
        } else {
            records = onlyUnread
                    ? tripNotificationRepository.findUnreadByRecipientWithDetails(recipientId, pageable)
                    : tripNotificationRepository.findByRecipientWithDetails(recipientId, pageable);
        }

        List<NotificationResponse> items = records.stream()
                .map(NotificationResponse::fromEntity)
                .toList();

        List<TripUnreadCountProjection> unreadRows =
                tripNotificationRepository.countUnreadByTripForRecipient(recipientId);
        Map<Long, Long> unreadByTripId = new LinkedHashMap<>();
        long totalUnread = 0L;
        if (unreadRows != null) {
            for (TripUnreadCountProjection row : unreadRows) {
                if (row != null && row.getTripId() != null && row.getUnreadCount() != null && row.getUnreadCount() > 0) {
                    unreadByTripId.put(row.getTripId(), row.getUnreadCount());
                    totalUnread += row.getUnreadCount();
                }
            }
        }

        return NotificationListResponse.builder()
                .recipientId(recipientId)
                .items(items)
                .totalUnread(totalUnread)
                .unreadByTripId(unreadByTripId)
                .build();
    }

    /**
     * Đánh dấu một thông báo là đã đọc (chỉ người nhận của thông báo mới có quyền).
     */
    @Transactional
    public NotificationResponse markAsRead(Long notificationId, User currentUser) {
        Long recipientId = requireAuthenticatedUserId(currentUser);

        TripNotification notification = tripNotificationRepository.findByIdWithDetails(notificationId)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy thông báo với ID: " + notificationId));

        if (notification.getRecipient() == null || !recipientId.equals(notification.getRecipient().getUserId())) {
            throw new AccessDeniedException("Bạn không có quyền thao tác trên thông báo của người dùng khác.");
        }

        boolean changed = !Boolean.TRUE.equals(notification.getIsRead());
        if (changed) {
            notification.setIsRead(true);
            tripNotificationRepository.save(notification);
        }

        NotificationResponse response = NotificationResponse.fromEntity(notification);
        if (changed) {
            tripEventPublisher.publishUserNotification(recipientId, response);
        }
        return response;
    }

    /**
     * Đánh dấu tất cả thông báo chưa đọc của một chuyến đi là đã đọc cho người dùng hiện tại.
     */
    @Transactional
    public int markAllAsReadForTrip(Long tripId, User currentUser) {
        tripSecurityService.getTripIfMember(tripId, currentUser);
        Long recipientId = currentUser.getUserId();
        int updated = tripNotificationRepository.markAllAsReadByRecipientAndTrip(recipientId, tripId);
        if (updated > 0) {
            tripEventPublisher.publishUserNotification(recipientId, Map.of(
                    "eventType", "NOTIFICATIONS_READ",
                    "recipientId", recipientId,
                    "tripId", tripId,
                    "markedCount", updated
            ));
        }
        return updated;
    }

    /**
     * Đánh dấu tất cả thông báo chưa đọc của người dùng hiện tại là đã đọc.
     */
    @Transactional
    public int markAllAsRead(User currentUser) {
        Long recipientId = requireAuthenticatedUserId(currentUser);
        int updated = tripNotificationRepository.markAllAsReadByRecipient(recipientId);
        if (updated > 0) {
            tripEventPublisher.publishUserNotification(recipientId, Map.of(
                    "eventType", "NOTIFICATIONS_READ_ALL",
                    "recipientId", recipientId,
                    "markedCount", updated
            ));
        }
        return updated;
    }

    public static boolean shouldNotifyRecipient(User recipient, String normalizedType) {
        if (recipient == null) {
            return false;
        }
        String rawPrefs = recipient.getNotificationPrefs();
        if (rawPrefs == null || rawPrefs.isBlank()) {
            return true;
        }
        NotificationPreferencesDto prefs;
        try {
            prefs = PREFS_OBJECT_MAPPER.readValue(rawPrefs, NotificationPreferencesDto.class);
        } catch (Exception ignored) {
            return true;
        }
        if (prefs == null) {
            return true;
        }

        String upper = normalizedType != null ? normalizedType.trim().toUpperCase() : "";
        if (TYPE_CHAT_MESSAGE.equals(upper)
                || TYPE_POLL_CREATED.equals(upper)
                || TYPE_POLL_CLOSED.equals(upper)
                || TYPE_POLL_DELETED.equals(upper)) {
            return prefs.isChatMessages();
        }
        if (TYPE_BUDGET_UPDATED.equals(upper)
                || TYPE_EXPENSE_ADDED.equals(upper)
                || TYPE_EXPENSE_UPDATED.equals(upper)
                || TYPE_EXPENSE_DELETED.equals(upper)
                || TYPE_SETTLEMENT_UPDATED.equals(upper)) {
            return prefs.isBudgetUpdates();
        }
        return prefs.isTripActivity();
    }

    public static String resolveActorName(User actor) {
        if (actor == null) {
            return "Thành viên";
        }
        if (actor.getUsername() != null && !actor.getUsername().isBlank()) {
            return actor.getUsername().trim();
        }
        if (actor.getEmail() != null && !actor.getEmail().isBlank()) {
            return actor.getEmail().trim();
        }
        return "Thành viên";
    }

    public static String buildChatPreview(String content) {
        if (content == null || content.isBlank()) {
            return "";
        }
        String trimmed = content.trim();
        if (trimmed.length() <= CHAT_PREVIEW_MAX_LEN) {
            return trimmed;
        }
        return trimmed.substring(0, CHAT_PREVIEW_MAX_LEN) + "...";
    }

    private Long requireAuthenticatedUserId(User currentUser) {
        if (currentUser == null || currentUser.getUserId() == null) {
            throw new AccessDeniedException("Bạn cần đăng nhập để thực hiện thao tác này.");
        }
        return currentUser.getUserId();
    }

    private int resolveLimit(Integer limit) {
        if (limit == null) {
            return DEFAULT_LIMIT;
        }
        if (limit < 1) {
            return 1;
        }
        return Math.min(limit, MAX_LIMIT);
    }
}
