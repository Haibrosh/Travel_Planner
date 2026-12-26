package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationPreferencesDto {
    @Builder.Default
    private boolean chatMessages = true;

    @Builder.Default
    private boolean budgetUpdates = true;

    @Builder.Default
    private boolean tripActivity = true;
}
