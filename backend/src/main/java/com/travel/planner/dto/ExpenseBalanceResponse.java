package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

// DTO tổng hợp số dư từng thành viên và danh sách gợi ý thanh toán tối giản nợ của chuyến đi

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExpenseBalanceResponse {

    private Long tripId;
    private BigDecimal totalExpenseAmount;
    private List<MemberBalanceResponse> memberBalances;
    private List<DebtSuggestionResponse> suggestedSettlements;
}
