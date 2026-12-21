package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * DTO kết quả chỉ đường thực tế (OSRM hoặc fallback đường thẳng) cho một ngày trong chuyến đi.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ItineraryDirectionsResponse {
    private Long tripId;
    private Integer dayNumber;
    private String routingSource;
    private boolean fallbackUsed;
    private double realDistanceKm;
    private double durationMinutes;
    private List<RouteCoordinateDto> roadGeometry;
    private List<RouteOptimizationResponse.OptimizedStop> stops;
    private List<RouteLegResponse> legs;
}

