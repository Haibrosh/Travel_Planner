package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FriendUserDto {
    private Long friendshipId;
    private Long userId;
    private String username;
    private String displayName;
    private String email;
    private String avatarUrl;
    /** NONE | PENDING_SENT | PENDING_RECEIVED | FRIENDS */
    private String relationStatus;
    private LocalDateTime since;
}
