package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiAuditAndPackResponse {

    private Long tripId;
    private int overallScore;
    private ScoreBreakdown scores;
    private String summary;
    private boolean weatherIncluded;
    private List<DayWeatherDigest> weatherHighlights;
    private List<AuditFinding> findings;
    private List<PackingSuggestion> packingSuggestions;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ScoreBreakdown {
        private int pace;
        private int weatherFit;
        private int timingLogic;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DayWeatherDigest {
        private int dayNumber;
        private String date;
        private String conditionLabel;
        private Double tempMinC;
        private Double tempMaxC;
        private Integer precipProbability;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuditFinding {
        /** HIGH | MEDIUM | TIP */
        private String severity;
        private Integer dayNumber;
        private Long placeId;
        private String title;
        private String detail;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PackingSuggestion {
        private String name;
        /** Thời tiết | Trang phục | Giấy tờ | Y tế | Đồ điện tử | Cá nhân */
        private String category;
        private String reason;
        /** ESSENTIAL | RECOMMENDED */
        private String priority;
    }
}
