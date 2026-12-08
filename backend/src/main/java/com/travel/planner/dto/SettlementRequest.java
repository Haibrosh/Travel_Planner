package com.travel.planner.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * Chức năng: DTO nhận dữ liệu đầu vào khi ghi nhận một giao dịch thanh toán công nợ giữa 2 thành viên.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementRequest {

    @NotNull(message = "Người trả (fromUserId) không được để trống")
    private Long fromUserId;

    @NotNull(message = "Người nhận (toUserId) không được để trống")
    private Long toUserId;

    @NotNull(message = "Số tiền thanh toán (amount) không được để trống")
    @DecimalMin(value = "1", message = "Số tiền thanh toán (amount) phải lớn hơn 0")
    private BigDecimal amount;
}
