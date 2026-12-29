package com.travel.planner.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class AddFriendToTripRequest {
    @NotNull(message = "Thiếu mã bạn bè cần thêm vào chuyến đi (friendUserId).")
    private Long friendUserId;
}
