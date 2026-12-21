package com.travel.planner.controller;

import com.travel.planner.dto.ItineraryDirectionsResponse;
import com.travel.planner.dto.OptimizationResponse;
import com.travel.planner.dto.RouteCoordinateDto;
import com.travel.planner.dto.RouteLegResponse;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtAuthenticationFilter;
import com.travel.planner.security.JwtService;
import com.travel.planner.service.OsrmRoutingService;
import com.travel.planner.service.RouteOptimizationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ItineraryOptimizationController.class)
@AutoConfigureMockMvc(addFilters = false)
class ItineraryOptimizationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private RouteOptimizationService routeOptimizationService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsService userDetailsService;

    @MockBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @BeforeEach
    void setUp() {
        User user = User.builder()
                .userId(1L)
                .email("member@travel.com")
                .username("member")
                .build();
        CustomUserDetails details = new CustomUserDetails(user);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities())
        );
    }

    @Test
    @DisplayName("1. POST /api/v1/trips/{tripId}/optimize?dayNumber=1 -> 200 OK kèm roadGeometry, realDistanceKm, durationMinutes")
    void optimizeDay_returnsOkWithOsrmData() throws Exception {
        OptimizationResponse payload = OptimizationResponse.builder()
                .orderedItems(List.of())
                .routeCoordinates(List.of())
                .distanceBeforeKm(5.0)
                .distanceAfterKm(3.2)
                .distanceSavedKm(1.8)
                .roadGeometry(List.of(
                        new RouteCoordinateDto(16.0544, 108.2022),
                        new RouteCoordinateDto(16.0611, 108.2270)
                ))
                .realDistanceKm(4.15)
                .durationMinutes(9.5)
                .legs(List.of(
                        RouteLegResponse.builder()
                                .fromIndex(0)
                                .toIndex(1)
                                .fromPlaceName("Chợ Hàn")
                                .toPlaceName("Cầu Rồng")
                                .realDistanceKm(4.15)
                                .durationMinutes(9.5)
                                .summary("Đường Trần Phú")
                                .roadGeometry(List.of(
                                        new RouteCoordinateDto(16.0544, 108.2022),
                                        new RouteCoordinateDto(16.0611, 108.2270)
                                ))
                                .build()
                ))
                .fallbackUsed(false)
                .routingSource(OsrmRoutingService.SOURCE_OSRM)
                .build();

        when(routeOptimizationService.optimizeDayForController(eq(10L), eq(1), any(User.class)))
                .thenReturn(payload);

        mockMvc.perform(post("/api/v1/trips/10/optimize").param("dayNumber", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.realDistanceKm").value(4.15))
                .andExpect(jsonPath("$.durationMinutes").value(9.5))
                .andExpect(jsonPath("$.fallbackUsed").value(false))
                .andExpect(jsonPath("$.routingSource").value("OSRM"))
                .andExpect(jsonPath("$.roadGeometry[0].latitude").value(16.0544))
                .andExpect(jsonPath("$.legs[0].summary").value("Đường Trần Phú"));
    }

    @Test
    @DisplayName("2. POST /api/v1/trips/{tripId}/itinerary/directions?dayNumber=1 -> 200 OK trả từng chặng OSRM")
    void getDirections_returnsOkWithLegs() throws Exception {
        ItineraryDirectionsResponse payload = ItineraryDirectionsResponse.builder()
                .tripId(10L)
                .dayNumber(1)
                .routingSource(OsrmRoutingService.SOURCE_OSRM)
                .fallbackUsed(false)
                .realDistanceKm(6.8)
                .durationMinutes(14.0)
                .roadGeometry(List.of(
                        new RouteCoordinateDto(16.0544, 108.2022),
                        new RouteCoordinateDto(16.0595, 108.2468)
                ))
                .stops(List.of())
                .legs(List.of(
                        RouteLegResponse.builder()
                                .fromIndex(0)
                                .toIndex(1)
                                .fromItemId(101L)
                                .toItemId(102L)
                                .fromPlaceName("Cầu Rồng")
                                .toPlaceName("Biển Mỹ Khê")
                                .realDistanceKm(6.8)
                                .durationMinutes(14.0)
                                .summary("Đường Võ Văn Kiệt")
                                .roadGeometry(List.of(
                                        new RouteCoordinateDto(16.0544, 108.2022),
                                        new RouteCoordinateDto(16.0595, 108.2468)
                                ))
                                .build()
                ))
                .build();

        when(routeOptimizationService.getDayDirections(eq(10L), eq(1), any(User.class)))
                .thenReturn(payload);

        mockMvc.perform(post("/api/v1/trips/10/itinerary/directions").param("dayNumber", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tripId").value(10))
                .andExpect(jsonPath("$.dayNumber").value(1))
                .andExpect(jsonPath("$.routingSource").value("OSRM"))
                .andExpect(jsonPath("$.realDistanceKm").value(6.8))
                .andExpect(jsonPath("$.durationMinutes").value(14.0))
                .andExpect(jsonPath("$.legs[0].fromPlaceName").value("Cầu Rồng"))
                .andExpect(jsonPath("$.legs[0].toPlaceName").value("Biển Mỹ Khê"))
                .andExpect(jsonPath("$.legs[0].summary").value("Đường Võ Văn Kiệt"));
    }

    @Test
    @DisplayName("3. Tham số dayNumber không hợp lệ -> 400 Bad Request; không phải thành viên -> 403 Forbidden")
    void directions_invalidDayAndForbidden_returnExpectedStatus() throws Exception {
        when(routeOptimizationService.getDayDirections(eq(10L), eq(0), any(User.class)))
                .thenThrow(new IllegalArgumentException("Ngày lịch trình (dayNumber) phải lớn hơn hoặc bằng 1."));

        mockMvc.perform(post("/api/v1/trips/10/itinerary/directions").param("dayNumber", "0"))
                .andExpect(status().isBadRequest());

        when(routeOptimizationService.getDayDirections(eq(99L), eq(1), any(User.class)))
                .thenThrow(new AccessDeniedException("Không có quyền truy cập"));

        mockMvc.perform(post("/api/v1/trips/99/itinerary/directions").param("dayNumber", "1"))
                .andExpect(status().isForbidden());
    }
}

