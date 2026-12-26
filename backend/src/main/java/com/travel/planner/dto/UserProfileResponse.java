package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserProfileResponse {
    private Long userId;
    private String username;
    private String displayName;
    private String email;
    private String avatarUrl;
    private String role;
    private NotificationPreferencesDto notificationPrefs;
    /** Cấp token JWT mới khi người dùng đổi email (vì JWT subject = email). */
    private String newToken;
}
