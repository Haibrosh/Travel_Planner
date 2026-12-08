package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

// DTO mô tả một gợi ý thanh toán công nợ tối giản ("fromUser cần trả toUser số tiền amount").

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DebtSuggestionResponse {

    private Long fromUserId;
    private String fromUsername;
    private String fromAvatarUrl;
    private Long toUserId;
    private String toUsername;
    private String toAvatarUrl;
    private BigDecimal amount;
}
