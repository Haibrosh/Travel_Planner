package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Thông tin một chặng di chuyển giữa 2 địa điểm liên tiếp trong ngày.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RouteLegResponse {
    private int fromIndex;
    private int toIndex;
    private Long fromItemId;
    private Long fromPlaceId;
    private String fromPlaceName;
    private Long toItemId;
    private Long toPlaceId;
    private String toPlaceName;
    private double realDistanceKm;
    private double durationMinutes;
    private String summary;
    private List<RouteCoordinateDto> roadGeometry;
}

