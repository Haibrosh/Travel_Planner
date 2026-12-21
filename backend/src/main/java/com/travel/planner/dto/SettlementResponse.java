package com.travel.planner.dto;

import com.travel.planner.model.Settlement;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Chức năng: DTO trả thông tin một giao dịch thanh toán công nợ đã được ghi nhận trong chuyến đi.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementResponse {

    private Long settlementId;
    private Long tripId;
    private Long fromUserId;
    private String fromUsername;
    private String fromAvatarUrl;
    private Long toUserId;
    private String toUsername;
    private String toAvatarUrl;
    private BigDecimal amount;
    private LocalDateTime settledAt;

    public static SettlementResponse fromEntity(Settlement settlement) {
        if (settlement == null) {
            return null;
        }
        return SettlementResponse.builder()
                .settlementId(settlement.getSettlementId())
                .tripId(settlement.getTrip() != null ? settlement.getTrip().getTripId() : null)
                .fromUserId(settlement.getFromUser() != null ? settlement.getFromUser().getUserId() : null)
                .fromUsername(settlement.getFromUser() != null ? settlement.getFromUser().getUsername() : null)
                .fromAvatarUrl(settlement.getFromUser() != null ? settlement.getFromUser().getAvatarUrl() : null)
                .toUserId(settlement.getToUser() != null ? settlement.getToUser().getUserId() : null)
                .toUsername(settlement.getToUser() != null ? settlement.getToUser().getUsername() : null)
                .toAvatarUrl(settlement.getToUser() != null ? settlement.getToUser().getAvatarUrl() : null)
                .amount(settlement.getAmount())
                .settledAt(settlement.getSettledAt())
                .build();
    }
}
