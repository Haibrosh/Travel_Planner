package com.travel.planner.dto;

import com.travel.planner.model.ItineraryItem;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Collections;
import java.util.List;

/**
 * Response payload for the itinerary optimisation endpoint.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OptimizationResponse {
    private List<ItineraryItemResponse> orderedItems;
    private List<RouteCoordinate> routeCoordinates;
    private double distanceBeforeKm;
    private double distanceAfterKm;
    private double distanceSavedKm;
    private List<RouteCoordinateDto> roadGeometry;
    private double realDistanceKm;
    private double durationMinutes;
    private List<RouteLegResponse> legs;
    private boolean fallbackUsed;
    private String routingSource;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RouteCoordinate {
        private Double latitude;
        private Double longitude;
    }

    public static OptimizationResponse fromEntities(
            List<ItineraryItem> entities,
            double distanceBeforeKm,
            double distanceAfterKm
    ) {
        return fromEntities(
                entities,
                distanceBeforeKm,
                distanceAfterKm,
                Collections.emptyList(),
                0.0,
                0.0,
                Collections.emptyList(),
                false,
                "NONE"
        );
    }

    public static OptimizationResponse fromEntities(
            List<ItineraryItem> entities,
            double distanceBeforeKm,
            double distanceAfterKm,
            List<RouteCoordinateDto> roadGeometry,
            double realDistanceKm,
            double durationMinutes,
            List<RouteLegResponse> legs,
            boolean fallbackUsed,
            String routingSource
    ) {
        List<ItineraryItemResponse> dtoList = entities == null
                ? Collections.emptyList()
                : entities.stream()
                        .map(ItineraryItemResponse::fromEntity)
                        .toList();
        double beforeRounded = Math.round(distanceBeforeKm * 100.0) / 100.0;
        double afterRounded = Math.round(distanceAfterKm * 100.0) / 100.0;
        double savedRounded = Math.max(0.0, Math.round((distanceBeforeKm - distanceAfterKm) * 100.0) / 100.0);

        return OptimizationResponse.builder()
                .orderedItems(dtoList)
                .routeCoordinates(entities == null
                        ? Collections.emptyList()
                        : entities.stream()
                                .map(item -> RouteCoordinate.builder()
                                        .latitude(item.getPlace().getLatitude())
                                        .longitude(item.getPlace().getLongitude())
                                        .build())
                                .toList())
                .distanceBeforeKm(beforeRounded)
                .distanceAfterKm(afterRounded)
                .distanceSavedKm(savedRounded)
                .roadGeometry(roadGeometry != null ? roadGeometry : Collections.emptyList())
                .realDistanceKm(realDistanceKm)
                .durationMinutes(durationMinutes)
                .legs(legs != null ? legs : Collections.emptyList())
                .fallbackUsed(fallbackUsed)
                .routingSource(routingSource)
                .build();
    }
}
