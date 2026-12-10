package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * Chức năng: DTO trả thông tin tổng hợp số dư chi tiêu và công nợ của một thành viên trong chuyến đi.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MemberBalanceResponse {

    private Long userId;
    private String username;
    private String avatarUrl;
    private String status;
    private BigDecimal totalPaid;
    private BigDecimal totalOwed;
    private BigDecimal totalSettledOut;
    private BigDecimal totalSettledIn;
    private BigDecimal netBalance;
}
