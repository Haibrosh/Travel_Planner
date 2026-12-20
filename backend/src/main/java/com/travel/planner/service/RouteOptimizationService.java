package com.travel.planner.service;

import com.travel.planner.dto.ItineraryDirectionsResponse;
import com.travel.planner.dto.ItineraryItemResponse;
import com.travel.planner.dto.OptimizationResponse;
import com.travel.planner.dto.RouteCoordinateDto;
import com.travel.planner.dto.RouteLegResponse;
import com.travel.planner.dto.RouteOptimizationResponse;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.ItineraryItem;
import com.travel.planner.model.Place;
import com.travel.planner.model.Trip;
import com.travel.planner.model.User;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.security.TripSecurityService;
import com.travel.planner.util.RouteOptimizer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

/**
 * Chức năng: Tối ưu thứ tự các địa điểm của một ngày trong chuyến đi
 * (Haversine + Nearest Neighbor + 2-opt), gọi OSRM lấy hình học đường đi thật + km + thời gian di chuyển,
 * và cung cấp dữ liệu chỉ đường theo từng chặng.
 */
@Slf4j
@Service
public class RouteOptimizationService {

    private final ItineraryItemRepository itineraryItemRepository;
    private final TripSecurityService tripSecurityService;
    private final TripEventPublisher tripEventPublisher;
    private final NotificationService notificationService;
    private final OsrmRoutingService osrmRoutingService;
    private final PlatformTransactionManager transactionManager;
    private final TripRepository tripRepository;
    private final TripSyncVersionService tripSyncVersionService;

    @Autowired
    public RouteOptimizationService(
            ItineraryItemRepository itineraryItemRepository,
            TripSecurityService tripSecurityService,
            TripEventPublisher tripEventPublisher,
            NotificationService notificationService,
            OsrmRoutingService osrmRoutingService,
            @Autowired(required = false) PlatformTransactionManager transactionManager,
            @Autowired(required = false) TripRepository tripRepository,
            @Autowired(required = false) TripSyncVersionService tripSyncVersionService
    ) {
        this.itineraryItemRepository = itineraryItemRepository;
        this.tripSecurityService = tripSecurityService;
        this.tripEventPublisher = tripEventPublisher;
        this.notificationService = notificationService;
        this.osrmRoutingService = osrmRoutingService;
        this.transactionManager = transactionManager;
        this.tripRepository = tripRepository;
        this.tripSyncVersionService = tripSyncVersionService;
    }

    RouteOptimizationService(
            ItineraryItemRepository itineraryItemRepository,
            TripSecurityService tripSecurityService,
            TripEventPublisher tripEventPublisher,
            NotificationService notificationService,
            OsrmRoutingService osrmRoutingService
    ) {
        this(
                itineraryItemRepository,
                tripSecurityService,
                tripEventPublisher,
                notificationService,
                osrmRoutingService,
                null,
                null,
                null
        );
    }

    private record StopSnapshot(
            Long itemId,
            Long placeId,
            String placeName,
            double latitude,
            double longitude,
            Double positionIndex,
            ItineraryItemResponse itemDto
    ) {
        RouteOptimizer.Coordinate toCoordinate() {
            return new RouteOptimizer.Coordinate(latitude, longitude);
        }

        RouteOptimizationResponse.OptimizedStop toOptimizedStop() {
            return RouteOptimizationResponse.OptimizedStop.builder()
                    .itemId(itemId)
                    .placeId(placeId)
                    .placeName(placeName)
                    .latitude(latitude)
                    .longitude(longitude)
                    .positionIndex(positionIndex)
                    .build();
        }

        RouteOptimizationResponse.RouteCoordinate toRouteCoordinate() {
            return RouteOptimizationResponse.RouteCoordinate.builder()
                    .latitude(latitude)
                    .longitude(longitude)
                    .build();
        }
    }

    private record OptimizationSnapshot(
            Trip trip,
            double distanceBeforeKm,
            double distanceAfterKm,
            List<StopSnapshot> orderedStops,
            Long syncVersion
    ) {
    }

    private record DirectionsSnapshot(
            List<StopSnapshot> stops
    ) {
    }

    /**
     * Tối ưu thứ tự các địa điểm trong ngày, trả về {@link RouteOptimizationResponse}
     * kèm đường đi thực tế OSRM (hoặc fallback đường thẳng khi OSRM lỗi).
     */
    public RouteOptimizationResponse optimizeDayRoute(Long tripId, Integer dayNumber, User currentUser) {
        OptimizationSnapshot snapshot = executeInTransaction(false,
                () -> optimizeAndPersistInTx(tripId, dayNumber, currentUser));

        List<RouteOptimizer.Coordinate> orderedCoords = snapshot.orderedStops().stream()
                .map(StopSnapshot::toCoordinate)
                .toList();
        OsrmRoutingService.RouteResult routeResult = osrmRoutingService.getRoute(orderedCoords);

        List<RouteLegResponse> legs = buildLegResponses(snapshot.orderedStops(), routeResult.legs());
        List<RouteOptimizationResponse.OptimizedStop> stops = snapshot.orderedStops().stream()
                .map(StopSnapshot::toOptimizedStop)
                .toList();
        List<RouteOptimizationResponse.RouteCoordinate> routeCoordinates = snapshot.orderedStops().stream()
                .map(StopSnapshot::toRouteCoordinate)
                .toList();

        RouteOptimizationResponse response = RouteOptimizationResponse.builder()
                .tripId(tripId)
                .dayNumber(dayNumber)
                .totalDistanceKm(round2(snapshot.distanceAfterKm()))
                .stops(stops)
                .routeCoordinates(routeCoordinates)
                .roadGeometry(routeResult.roadGeometry())
                .realDistanceKm(routeResult.realDistanceKm())
                .durationMinutes(routeResult.durationMinutes())
                .legs(legs)
                .fallbackUsed(routeResult.fallbackUsed())
                .routingSource(routeResult.routingSource())
                .build();

        publishOptimizationUpdates(snapshot.trip(), tripId, dayNumber, response, currentUser, snapshot.syncVersion());
        return response;
    }

    /**
     * Tối ưu thứ tự các địa điểm trong ngày cho {@code POST /api/v1/trips/{tripId}/optimize},
     * giữ nguyên các field tương thích ngược và bổ sung đường đi thật OSRM.
     */
    public OptimizationResponse optimizeDayForController(Long tripId, Integer dayNumber, User currentUser) {
        OptimizationSnapshot snapshot = executeInTransaction(false,
                () -> optimizeAndPersistInTx(tripId, dayNumber, currentUser));

        List<RouteOptimizer.Coordinate> orderedCoords = snapshot.orderedStops().stream()
                .map(StopSnapshot::toCoordinate)
                .toList();
        OsrmRoutingService.RouteResult routeResult = osrmRoutingService.getRoute(orderedCoords);

        List<RouteLegResponse> legs = buildLegResponses(snapshot.orderedStops(), routeResult.legs());
        List<ItineraryItemResponse> orderedItems = snapshot.orderedStops().stream()
                .map(StopSnapshot::itemDto)
                .toList();
        List<OptimizationResponse.RouteCoordinate> routeCoordinates = snapshot.orderedStops().stream()
                .map(s -> OptimizationResponse.RouteCoordinate.builder()
                        .latitude(s.latitude())
                        .longitude(s.longitude())
                        .build())
                .toList();

        double beforeRounded = round2(snapshot.distanceBeforeKm());
        double afterRounded = round2(snapshot.distanceAfterKm());
        double savedRounded = Math.max(0.0, round2(snapshot.distanceBeforeKm() - snapshot.distanceAfterKm()));

        OptimizationResponse response = OptimizationResponse.builder()
                .orderedItems(orderedItems)
                .routeCoordinates(routeCoordinates)
                .distanceBeforeKm(beforeRounded)
                .distanceAfterKm(afterRounded)
                .distanceSavedKm(savedRounded)
                .roadGeometry(routeResult.roadGeometry())
                .realDistanceKm(routeResult.realDistanceKm())
                .durationMinutes(routeResult.durationMinutes())
                .legs(legs)
                .fallbackUsed(routeResult.fallbackUsed())
                .routingSource(routeResult.routingSource())
                .build();

        publishOptimizationUpdates(snapshot.trip(), tripId, dayNumber, response, currentUser, snapshot.syncVersion());
        return response;
    }

    /**
     * Tính chỉ đường thực tế (OSRM) theo từng chặng cho thứ tự địa điểm hiện tại của ngày
     * mà không thay đổi DB hay phát sự kiện.
     */
    public ItineraryDirectionsResponse getDayDirections(Long tripId, Integer dayNumber, User currentUser) {
        DirectionsSnapshot snapshot = executeInTransaction(true, () -> {
            Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);
            validateDayNumber(trip, dayNumber);

            List<ItineraryItem> dayItems = itineraryItemRepository
                    .findByTripTripIdAndDayNumberOrderByPositionIndexAsc(tripId, dayNumber);
            List<StopSnapshot> stops = dayItems.stream()
                    .map(RouteOptimizationService::toSnapshot)
                    .toList();
            return new DirectionsSnapshot(stops);
        });

        List<RouteOptimizer.Coordinate> coords = snapshot.stops().stream()
                .map(StopSnapshot::toCoordinate)
                .toList();
        OsrmRoutingService.RouteResult routeResult = osrmRoutingService.getRoute(coords);

        List<RouteLegResponse> legs = buildLegResponses(snapshot.stops(), routeResult.legs());
        List<RouteOptimizationResponse.OptimizedStop> stops = snapshot.stops().stream()
                .map(StopSnapshot::toOptimizedStop)
                .toList();

        return ItineraryDirectionsResponse.builder()
                .tripId(tripId)
                .dayNumber(dayNumber)
                .routingSource(routeResult.routingSource())
                .fallbackUsed(routeResult.fallbackUsed())
                .realDistanceKm(routeResult.realDistanceKm())
                .durationMinutes(routeResult.durationMinutes())
                .roadGeometry(routeResult.roadGeometry())
                .stops(stops)
                .legs(legs)
                .build();
    }

    private OptimizationSnapshot optimizeAndPersistInTx(Long tripId, Integer dayNumber, User currentUser) {
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);
        validateDayNumber(trip, dayNumber);
        if (tripRepository != null && tripId != null) {
            tripRepository.findByIdForUpdate(tripId);
        }

        List<ItineraryItem> dayItems = itineraryItemRepository
                .findByTripTripIdAndDayNumberOrderByPositionIndexAsc(tripId, dayNumber);

        List<RouteOptimizer.Coordinate> beforePoints = dayItems.stream()
                .map(RouteOptimizationService::toCoordinate)
                .toList();
        double beforeKm = RouteOptimizer.totalPathDistance(beforePoints);

        List<Integer> bestOrder = RouteOptimizer.optimizeOrder(beforePoints);
        List<ItineraryItem> reordered = new ArrayList<>(bestOrder.size());
        for (int itemIndex : bestOrder) {
            ItineraryItem item = dayItems.get(itemIndex);
            item.setPositionIndex((double) (reordered.size() + 1));
            reordered.add(item);
        }
        itineraryItemRepository.saveAll(reordered);

        Long syncVersion = tripSyncVersionService != null
                ? tripSyncVersionService.nextItineraryVersion(tripId)
                : null;

        List<RouteOptimizer.Coordinate> afterPoints = reordered.stream()
                .map(RouteOptimizationService::toCoordinate)
                .toList();
        double afterKm = RouteOptimizer.totalPathDistance(afterPoints);

        List<StopSnapshot> orderedStops = reordered.stream()
                .map(RouteOptimizationService::toSnapshot)
                .toList();

        return new OptimizationSnapshot(trip, beforeKm, afterKm, orderedStops, syncVersion);
    }

    private void publishOptimizationUpdates(
            Trip trip,
            Long tripId,
            Integer dayNumber,
            Object payload,
            User currentUser,
            Long syncVersion
    ) {
        if (tripSyncVersionService != null
                && syncVersion != null
                && !tripSyncVersionService.isCurrentItineraryVersion(tripId, syncVersion)) {
            log.warn("Bỏ qua broadcast ITINERARY_OPTIMIZED cũ (version={}) cho tripId={} vì đã có thao tác kéo thả mới hơn.",
                    syncVersion, tripId);
            return;
        }
        String actor = TripEventPublisher.resolveActor(currentUser);
        if (syncVersion != null) {
            tripEventPublisher.publish(tripId, TripEvent.ITINERARY_OPTIMIZED, payload, actor, syncVersion);
        } else {
            tripEventPublisher.publish(tripId, TripEvent.ITINERARY_OPTIMIZED, payload, actor);
        }
        notificationService.notifyTripMembers(
                trip,
                currentUser,
                NotificationService.TYPE_ITINERARY_OPTIMIZED,
                NotificationService.resolveActorName(currentUser)
                        + " đã tối ưu lộ trình ngày " + dayNumber + " của chuyến đi."
        );
    }

    private <T> T executeInTransaction(boolean readOnly, Supplier<T> action) {
        if (transactionManager == null) {
            return action.get();
        }
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setReadOnly(readOnly);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
        return template.execute(status -> action.get());
    }

    private static void validateDayNumber(Trip trip, Integer dayNumber) {
        if (dayNumber == null || dayNumber < 1) {
            throw new IllegalArgumentException("Ngày lịch trình (dayNumber) phải lớn hơn hoặc bằng 1.");
        }
        if (trip.getStartDate() != null && trip.getEndDate() != null) {
            long totalDays = ChronoUnit.DAYS.between(trip.getStartDate(), trip.getEndDate()) + 1;
            if (dayNumber > totalDays) {
                throw new IllegalArgumentException(String.format(
                        "Ngày lịch trình (dayNumber = %d) vượt quá tổng số ngày của chuyến đi (%d ngày).",
                        dayNumber, totalDays));
            }
        }
    }

    private static List<RouteLegResponse> buildLegResponses(
            List<StopSnapshot> stops,
            List<OsrmRoutingService.LegResult> routeLegs
    ) {
        if (stops == null || stops.size() < 2 || routeLegs == null || routeLegs.isEmpty()) {
            return List.of();
        }
        int legCount = Math.min(stops.size() - 1, routeLegs.size());
        List<RouteLegResponse> responses = new ArrayList<>(legCount);
        for (int i = 0; i < legCount; i++) {
            StopSnapshot from = stops.get(i);
            StopSnapshot to = stops.get(i + 1);
            OsrmRoutingService.LegResult leg = routeLegs.get(i);
            List<RouteCoordinateDto> legGeometry = leg.roadGeometry() != null
                    ? leg.roadGeometry()
                    : List.of();

            responses.add(RouteLegResponse.builder()
                    .fromIndex(i)
                    .toIndex(i + 1)
                    .fromItemId(from.itemId())
                    .fromPlaceId(from.placeId())
                    .fromPlaceName(from.placeName())
                    .toItemId(to.itemId())
                    .toPlaceId(to.placeId())
                    .toPlaceName(to.placeName())
                    .realDistanceKm(leg.realDistanceKm())
                    .durationMinutes(leg.durationMinutes())
                    .summary(leg.summary())
                    .roadGeometry(legGeometry)
                    .build());
        }
        return List.copyOf(responses);
    }

    private static StopSnapshot toSnapshot(ItineraryItem item) {
        Place place = item.getPlace();
        double lat = place != null && place.getLatitude() != null ? place.getLatitude() : Double.NaN;
        double lon = place != null && place.getLongitude() != null ? place.getLongitude() : Double.NaN;
        return new StopSnapshot(
                item.getItemId(),
                place != null ? place.getPlaceId() : null,
                place != null ? place.getName() : null,
                lat,
                lon,
                item.getPositionIndex(),
                ItineraryItemResponse.fromEntity(item)
        );
    }

    private static RouteOptimizer.Coordinate toCoordinate(ItineraryItem item) {
        Place place = item.getPlace();
        double lat = place != null && place.getLatitude() != null ? place.getLatitude() : Double.NaN;
        double lon = place != null && place.getLongitude() != null ? place.getLongitude() : Double.NaN;
        return new RouteOptimizer.Coordinate(lat, lon);
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
