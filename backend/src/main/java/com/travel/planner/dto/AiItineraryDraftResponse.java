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
public class AiItineraryDraftResponse {

    private Long tripId;
    private String summary;
    private String scope;
    private List<DraftDay> days;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DraftDay {
        private int dayNumber;
        private String date;
        private String provinceName;
        private String themeTitle;
        private List<DraftStop> stops;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DraftStop {
        private Long placeId;
        private String placeName;
        private String category;
        private String subcategory;
        private String address;
        private String provinceName;
        private Double latitude;
        private Double longitude;
        private BigDecimal rating;
        private Integer reviewCount;
        private String photoUrl;
        private String startTime;
        private String endTime;
        private String reason;
    }
}
