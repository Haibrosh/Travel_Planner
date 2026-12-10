package com.travel.planner.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO tùy chọn hỗ trợ gửi token qua request body khi tham gia chuyến đi.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class JoinTripRequest {
    @Size(max = 2048, message = "Token lời mời không hợp lệ")
    private String token;
}
