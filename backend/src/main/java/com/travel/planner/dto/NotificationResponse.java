package com.travel.planner.dto;

import com.travel.planner.model.Trip;
import com.travel.planner.model.TripNotification;
import com.travel.planner.model.User;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * DTO trả thông tin chi tiết một thông báo chuyến đi về cho Client.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationResponse {

    private Long id;
    private Long tripId;
    private String tripName;
    private Long recipientId;
    private Long actorId;
    private String actorName;
    private String actorAvatarUrl;
    private String type;
    private String message;
    private Boolean isRead;
    private LocalDateTime createdAt;

    public static NotificationResponse fromEntity(TripNotification notification) {
        Trip trip = notification.getTrip();
        User recipient = notification.getRecipient();
        User actor = notification.getActor();

        String resolvedActorName = null;
        if (actor != null) {
            if (actor.getUsername() != null && !actor.getUsername().isBlank()) {
                resolvedActorName = actor.getUsername();
            } else {
                resolvedActorName = actor.getEmail();
            }
        }

        return NotificationResponse.builder()
                .id(notification.getId())
                .tripId(trip != null ? trip.getTripId() : null)
                .tripName(trip != null ? trip.getName() : null)
                .recipientId(recipient != null ? recipient.getUserId() : null)
                .actorId(actor != null ? actor.getUserId() : null)
                .actorName(resolvedActorName)
                .actorAvatarUrl(actor != null ? actor.getAvatarUrl() : null)
                .type(notification.getType())
                .message(notification.getMessage())
                .isRead(Boolean.TRUE.equals(notification.getIsRead()))
                .createdAt(notification.getCreatedAt())
                .build();
    }
}
