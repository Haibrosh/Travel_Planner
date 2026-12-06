package com.travel.planner.dto;

import com.travel.planner.model.TripMessage;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TripMessageResponse {

    private Long messageId;
    private Long tripId;
    private Long senderId;
    private String senderName;
    private String senderAvatarUrl;
    private String content;
    private String messageType;
    private LocalDateTime createdAt;

    public static TripMessageResponse fromEntity(TripMessage entity) {
        return TripMessageResponse.builder()
                .messageId(entity.getMessageId())
                .tripId(entity.getTrip().getTripId())
                .senderId(entity.getSender().getUserId())
                .senderName(entity.getSender().getUsername())
                .senderAvatarUrl(entity.getSender().getAvatarUrl())
                .content(entity.getContent())
                .messageType(entity.getMessageType())
                .createdAt(entity.getCreatedAt())
                .build();
    }
}
