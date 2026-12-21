package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Tọa độ một điểm trên đường đi (vĩ độ, kinh độ).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RouteCoordinateDto {
    private Double latitude;
    private Double longitude;
}

