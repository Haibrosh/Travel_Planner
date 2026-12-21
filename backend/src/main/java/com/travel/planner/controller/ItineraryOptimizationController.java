package com.travel.planner.controller;

import com.travel.planner.dto.ItineraryDirectionsResponse;
import com.travel.planner.dto.OptimizationResponse;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.RouteOptimizationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * API tối ưu thứ tự tham quan và tính chỉ đường thực tế OSRM theo ngày của chuyến đi.
 *
 * POST /api/v1/trips/{tripId}/optimize?dayNumber={day}
 * POST /api/v1/trips/{tripId}/itinerary/directions?dayNumber={day}
 */
@RestController
@RequestMapping("/api/v1/trips")
@RequiredArgsConstructor
@Tag(name = "Itinerary Optimization", description = "Tối ưu lộ trình di chuyển trong ngày (2-opt) và chỉ đường OSRM")
public class ItineraryOptimizationController {

    private final RouteOptimizationService routeOptimizationService;

    @PostMapping("/{tripId}/optimize")
    @Operation(summary = "Tối ưu thứ tự các địa điểm trong một ngày của chuyến đi (kèm đường đi thực tế OSRM)")
    public ResponseEntity<OptimizationResponse> optimiseDay(
            @PathVariable("tripId") Long tripId,
            @RequestParam("dayNumber") Integer dayNumber,
            @AuthenticationPrincipal CustomUserDetails currentUser) {

        User actorUser = currentUser != null ? currentUser.getUser() : null;
        return ResponseEntity.ok(routeOptimizationService.optimizeDayForController(tripId, dayNumber, actorUser));
    }

    @PostMapping("/{tripId}/itinerary/directions")
    @Operation(summary = "Tính đường đi thực tế OSRM theo từng chặng cho một ngày của chuyến đi")
    public ResponseEntity<ItineraryDirectionsResponse> getDirections(
            @PathVariable("tripId") Long tripId,
            @RequestParam("dayNumber") Integer dayNumber,
            @AuthenticationPrincipal CustomUserDetails currentUser) {

        User actorUser = currentUser != null ? currentUser.getUser() : null;
        return ResponseEntity.ok(routeOptimizationService.getDayDirections(tripId, dayNumber, actorUser));
    }
}
