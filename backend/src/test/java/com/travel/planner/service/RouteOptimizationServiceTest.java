package com.travel.planner.service;

import com.travel.planner.dto.ItineraryDirectionsResponse;
import com.travel.planner.dto.OptimizationResponse;
import com.travel.planner.dto.RouteCoordinateDto;
import com.travel.planner.dto.RouteOptimizationResponse;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.Destination;
import com.travel.planner.model.ItineraryItem;
import com.travel.planner.model.Place;
import com.travel.planner.model.Trip;
import com.travel.planner.model.User;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.security.TripSecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RouteOptimizationServiceTest {

    @Mock
    private ItineraryItemRepository itineraryItemRepository;

    @Mock
    private TripSecurityService tripSecurityService;

    @Mock
    private TripEventPublisher tripEventPublisher;

    @Mock
    private NotificationService notificationService;

    @Mock
    private OsrmRoutingService osrmRoutingService;

    private RouteOptimizationService routeOptimizationService;

    private User actor;
    private Trip trip;
    private ItineraryItem item1;
    private ItineraryItem item2;
    private ItineraryItem item3;

    @BeforeEach
    void setUp() {
        routeOptimizationService = new RouteOptimizationService(
                itineraryItemRepository,
                tripSecurityService,
                tripEventPublisher,
                notificationService,
                osrmRoutingService
        );

        actor = User.builder().userId(1L).username("khanh").email("khanh@travel.com").build();
        Destination dest = Destination.builder().provinceCode("48").slug("da_nang").name("Đà Nẵng").build();
        trip = Trip.builder()
                .tripId(10L)
                .owner(actor)
                .destination(dest)
                .name("Đà Nẵng 3N2Đ")
                .startDate(LocalDate.of(2026, 12, 10))
                .endDate(LocalDate.of(2026, 12, 12))
                .build();

        item1 = ItineraryItem.builder()
                .itemId(101L)
                .trip(trip)
                .dayNumber(1)
                .positionIndex(1.0)
                .place(Place.builder().placeId(1L).name("Cầu Rồng").latitude(16.0611).longitude(108.2270).destination(dest).build())
                .build();
        item2 = ItineraryItem.builder()
                .itemId(102L)
                .trip(trip)
                .dayNumber(1)
                .positionIndex(2.0)
                .place(Place.builder().placeId(2L).name("Bà Nà Hills").latitude(15.9977).longitude(107.9881).destination(dest).build())
                .build();
        item3 = ItineraryItem.builder()
                .itemId(103L)
                .trip(trip)
                .dayNumber(1)
                .positionIndex(3.0)
                .place(Place.builder().placeId(3L).name("Biển Mỹ Khê").latitude(16.0595).longitude(108.2468).destination(dest).build())
                .build();
    }

    @Test
    @DisplayName("1. optimizeDayForController tối ưu 2-opt, tích hợp OSRM và phát sự kiện + thông báo")
    void optimizeDayForController_optimizesAndEnrichesWithOsrm() {
        when(tripSecurityService.getTripIfMember(10L, actor)).thenReturn(trip);
        when(itineraryItemRepository.findByTripTripIdAndDayNumberOrderByPositionIndexAsc(10L, 1))
                .thenReturn(List.of(item1, item2, item3));

        OsrmRoutingService.RouteResult osrmResult = new OsrmRoutingService.RouteResult(
                List.of(
                        new RouteCoordinateDto(16.0611, 108.2270),
                        new RouteCoordinateDto(16.0600, 108.2350),
                        new RouteCoordinateDto(16.0595, 108.2468),
                        new RouteCoordinateDto(15.9977, 107.9881)
                ),
                32.45,
                48.5,
                List.of(
                        new OsrmRoutingService.LegResult(2.3, 5.0, "Đường Võ Văn Kiệt",
                                List.of(new RouteCoordinateDto(16.0611, 108.2270), new RouteCoordinateDto(16.0595, 108.2468))),
                        new OsrmRoutingService.LegResult(30.15, 43.5, "Đường Hoàng Văn Thái",
                                List.of(new RouteCoordinateDto(16.0595, 108.2468), new RouteCoordinateDto(15.9977, 107.9881)))
                ),
                false,
                OsrmRoutingService.SOURCE_OSRM
        );
        when(osrmRoutingService.getRoute(anyList())).thenReturn(osrmResult);

        OptimizationResponse response = routeOptimizationService.optimizeDayForController(10L, 1, actor);

        assertThat(response.getOrderedItems()).hasSize(3);
        assertThat(response.getOrderedItems().get(1).getPlace().getName()).isEqualTo("Biển Mỹ Khê");
        assertThat(response.getDistanceAfterKm()).isLessThanOrEqualTo(response.getDistanceBeforeKm());
        assertThat(response.getRoadGeometry()).hasSize(4);
        assertThat(response.getRealDistanceKm()).isEqualTo(32.45);
        assertThat(response.getDurationMinutes()).isEqualTo(48.5);
        assertThat(response.isFallbackUsed()).isFalse();
        assertThat(response.getRoutingSource()).isEqualTo(OsrmRoutingService.SOURCE_OSRM);
        assertThat(response.getLegs()).hasSize(2);
        assertThat(response.getLegs().get(0).getFromPlaceName()).isEqualTo("Cầu Rồng");
        assertThat(response.getLegs().get(0).getToPlaceName()).isEqualTo("Biển Mỹ Khê");
        assertThat(response.getLegs().get(0).getSummary()).isEqualTo("Đường Võ Văn Kiệt");

        verify(itineraryItemRepository).saveAll(anyList());
        verify(tripEventPublisher).publish(eq(10L), eq(TripEvent.ITINERARY_OPTIMIZED), eq(response), eq("khanh@travel.com"));
        verify(notificationService).notifyTripMembers(
                eq(trip), eq(actor), eq(NotificationService.TYPE_ITINERARY_OPTIMIZED), any(String.class));
    }

    @Test
    @DisplayName("2. optimizeDayRoute trả RouteOptimizationResponse kèm thông tin OSRM")
    void optimizeDayRoute_returnsRoadGeometryAndMetrics() {
        when(tripSecurityService.getTripIfMember(10L, actor)).thenReturn(trip);
        when(itineraryItemRepository.findByTripTripIdAndDayNumberOrderByPositionIndexAsc(10L, 1))
                .thenReturn(List.of(item1, item3));

        OsrmRoutingService.RouteResult fallbackResult = new OsrmRoutingService.RouteResult(
                List.of(new RouteCoordinateDto(16.0611, 108.2270), new RouteCoordinateDto(16.0595, 108.2468)),
                2.12,
                4.2,
                List.of(new OsrmRoutingService.LegResult(2.12, 4.2, null,
                        List.of(new RouteCoordinateDto(16.0611, 108.2270), new RouteCoordinateDto(16.0595, 108.2468)))),
                true,
                OsrmRoutingService.SOURCE_FALLBACK
        );
        when(osrmRoutingService.getRoute(anyList())).thenReturn(fallbackResult);

        RouteOptimizationResponse response = routeOptimizationService.optimizeDayRoute(10L, 1, actor);

        assertThat(response.getTripId()).isEqualTo(10L);
        assertThat(response.getDayNumber()).isEqualTo(1);
        assertThat(response.getRealDistanceKm()).isEqualTo(2.12);
        assertThat(response.getDurationMinutes()).isEqualTo(4.2);
        assertThat(response.isFallbackUsed()).isTrue();
        assertThat(response.getRoutingSource()).isEqualTo(OsrmRoutingService.SOURCE_FALLBACK);
        assertThat(response.getLegs()).hasSize(1);
    }

    @Test
    @DisplayName("3. getDayDirections giữ nguyên thứ tự hiện tại, không ghi DB, không phát WebSocket/Notification")
    void getDayDirections_preservesOrderAndIsReadOnly() {
        when(tripSecurityService.getTripIfMember(10L, actor)).thenReturn(trip);
        when(itineraryItemRepository.findByTripTripIdAndDayNumberOrderByPositionIndexAsc(10L, 1))
                .thenReturn(List.of(item1, item3));

        OsrmRoutingService.RouteResult osrmResult = new OsrmRoutingService.RouteResult(
                List.of(
                        new RouteCoordinateDto(16.0611, 108.2270),
                        new RouteCoordinateDto(16.0603, 108.2360),
                        new RouteCoordinateDto(16.0595, 108.2468)
                ),
                2.4,
                5.0,
                List.of(new OsrmRoutingService.LegResult(
                        2.4,
                        5.0,
                        "Đường Võ Văn Kiệt",
                        List.of(
                                new RouteCoordinateDto(16.0611, 108.2270),
                                new RouteCoordinateDto(16.0603, 108.2360),
                                new RouteCoordinateDto(16.0595, 108.2468)
                        )
                )),
                false,
                OsrmRoutingService.SOURCE_OSRM
        );
        when(osrmRoutingService.getRoute(anyList())).thenReturn(osrmResult);

        ItineraryDirectionsResponse response = routeOptimizationService.getDayDirections(10L, 1, actor);

        assertThat(response.getTripId()).isEqualTo(10L);
        assertThat(response.getDayNumber()).isEqualTo(1);
        assertThat(response.getRoutingSource()).isEqualTo(OsrmRoutingService.SOURCE_OSRM);
        assertThat(response.isFallbackUsed()).isFalse();
        assertThat(response.getRealDistanceKm()).isEqualTo(2.4);
        assertThat(response.getDurationMinutes()).isEqualTo(5.0);
        assertThat(response.getRoadGeometry()).hasSize(3);
        assertThat(response.getStops()).extracting(RouteOptimizationResponse.OptimizedStop::getPlaceName)
                .containsExactly("Cầu Rồng", "Biển Mỹ Khê");
        assertThat(response.getLegs()).hasSize(1);
        assertThat(response.getLegs().get(0).getSummary()).isEqualTo("Đường Võ Văn Kiệt");

        verify(itineraryItemRepository, never()).saveAll(anyList());
        verifyNoInteractions(tripEventPublisher);
        verifyNoInteractions(notificationService);
    }

    @Test
    @DisplayName("4. Từ chối dayNumber < 1 hoặc vượt quá tổng số ngày chuyến đi")
    void invalidDayNumber_throwsIllegalArgumentException() {
        when(tripSecurityService.getTripIfMember(10L, actor)).thenReturn(trip);

        assertThatThrownBy(() -> routeOptimizationService.getDayDirections(10L, 0, actor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("dayNumber");

        assertThatThrownBy(() -> routeOptimizationService.optimizeDayForController(10L, 4, actor))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("vượt quá");
    }
}

