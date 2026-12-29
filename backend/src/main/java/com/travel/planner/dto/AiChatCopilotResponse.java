package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiChatCopilotResponse {

    private Long tripId;
    private int analyzedMessageCount;
    private String summary;
    private List<String> keyDecisions;
    private List<String> openQuestions;
    private List<ProposedAction> actions;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProposedAction {
        private String actionId;
        private String type; // CREATE_EXPENSE | CREATE_POLL | ADD_CHECKLIST | ADD_ITINERARY_ITEM
        private String title;
        private String rationale;
        private ExpenseActionPayload expense;
        private PollActionPayload poll;
        private ChecklistActionPayload checklist;
        private ItineraryActionPayload itinerary;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExpenseActionPayload {
        private String title;
        private BigDecimal amount;
        private String category; // FOOD | TRANSPORT | ACCOMMODATION | TICKET | SHOPPING | OTHER
        private String categoryLabel;
        private Long paidByUserId;
        private String paidByName;
        private String splitMethod; // EQUAL
        private String expenseDate; // YYYY-MM-DD
        private String notes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PollActionPayload {
        private String question;
        private List<String> options;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChecklistActionPayload {
        private String name;
        private String category;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ItineraryActionPayload {
        private Long placeId;
        private String placeName;
        private String provinceName;
        private String category;
        private Integer dayNumber;
        private String startTime; // HH:mm
        private String endTime; // HH:mm
        private String note;
    }
}
