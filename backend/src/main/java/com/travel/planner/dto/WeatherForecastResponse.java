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
public class WeatherForecastResponse {

    private boolean available;
    private String reason;
    private String message;
    private String date;
    private double latitude;
    private double longitude;
    private DailySummary daily;
    private List<HourlyPoint> hourly;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DailySummary {
        private int weatherCode;
        private String conditionType;
        private String conditionLabel;
        private Double tempMinC;
        private Double tempMaxC;
        private Integer maxPrecipitationProbability;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class HourlyPoint {
        private int hour;
        private String time;
        private Double tempC;
        private Integer precipitationProbability;
        private int weatherCode;
        private String conditionType;
        private String conditionLabel;
        private Double windSpeedKmh;
    }
}
