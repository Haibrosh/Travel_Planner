package com.travel.planner.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class SendFriendRequestDto {
    @NotNull(message = "Thiếu mã người dùng muốn kết bạn (targetUserId).")
    private Long targetUserId;
}
