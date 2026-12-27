package com.travel.planner.service;

import com.travel.planner.dto.TripEvent;
import com.travel.planner.dto.TripRequest;
import com.travel.planner.dto.TripResponse;
import com.travel.planner.model.Destination;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripDestination;
import com.travel.planner.model.TripDestinationId;
import com.travel.planner.model.User;
import com.travel.planner.repository.DestinationRepository;
import com.travel.planner.repository.ExpenseRepository;
import com.travel.planner.repository.ExpenseSplitRepository;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.repository.SettlementRepository;
import com.travel.planner.repository.TripDestinationRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Chức năng: Xử lý các nghiệp vụ quản lý chuyến đi (Tạo, Xem, Cập nhật, Xóa),
 * hỗ trợ cả hành trình đơn tỉnh và hành trình liên tỉnh theo thứ tự chặng (V19).
 */
@Service
public class TripService {

    private static final BigDecimal MAX_BUDGET = new BigDecimal("999999999999999");

    private final TripRepository tripRepository;
    private final DestinationRepository destinationRepository;
    private final ItineraryItemRepository itineraryItemRepository;
    private final ExpenseRepository expenseRepository;
    private final ExpenseSplitRepository expenseSplitRepository;
    private final SettlementRepository settlementRepository;
    private final TripSecurityService tripSecurityService;
    private final TripEventPublisher tripEventPublisher;
    private final NotificationService notificationService;
    private final EntityManager entityManager;
    private final TripDestinationRepository tripDestinationRepository;

    public TripService(
            TripRepository tripRepository,
            DestinationRepository destinationRepository,
            ItineraryItemRepository itineraryItemRepository,
            ExpenseRepository expenseRepository,
            ExpenseSplitRepository expenseSplitRepository,
            SettlementRepository settlementRepository,
            TripSecurityService tripSecurityService,
            TripEventPublisher tripEventPublisher,
            NotificationService notificationService,
            EntityManager entityManager
    ) {
        this(
                tripRepository,
                destinationRepository,
                itineraryItemRepository,
                expenseRepository,
                expenseSplitRepository,
                settlementRepository,
                tripSecurityService,
                tripEventPublisher,
                notificationService,
                entityManager,
                null
        );
    }

    @Autowired
    public TripService(
            TripRepository tripRepository,
            DestinationRepository destinationRepository,
            ItineraryItemRepository itineraryItemRepository,
            ExpenseRepository expenseRepository,
            ExpenseSplitRepository expenseSplitRepository,
            SettlementRepository settlementRepository,
            TripSecurityService tripSecurityService,
            TripEventPublisher tripEventPublisher,
            NotificationService notificationService,
            EntityManager entityManager,
            @Autowired(required = false) TripDestinationRepository tripDestinationRepository
    ) {
        this.tripRepository = tripRepository;
        this.destinationRepository = destinationRepository;
        this.itineraryItemRepository = itineraryItemRepository;
        this.expenseRepository = expenseRepository;
        this.expenseSplitRepository = expenseSplitRepository;
        this.settlementRepository = settlementRepository;
        this.tripSecurityService = tripSecurityService;
        this.tripEventPublisher = tripEventPublisher;
        this.notificationService = notificationService;
        this.entityManager = entityManager;
        this.tripDestinationRepository = tripDestinationRepository;
    }

    // Tạo chuyến đi mới cho user đang đăng nhập (hỗ trợ đơn tỉnh & liên tỉnh)
    @Transactional
    public TripResponse createTrip(TripRequest request, User currentUser) {
        validateDateRange(request.getStartDate(), request.getEndDate());
        List<Destination> orderedDestinations = resolveOrderedDestinations(request, null);
        Destination primaryDestination = orderedDestinations.get(0);

        Trip trip = Trip.builder()
                .owner(currentUser)
                .destination(primaryDestination)
                .name(request.getName().trim())
                .description(request.getDescription())
                .startDate(request.getStartDate())
                .endDate(request.getEndDate())
                .budget(normalizeBudget(request.getBudget()))
                .status("PLANNING")
                .build();

        Trip savedTrip = tripRepository.saveAndFlush(trip);
        if (entityManager != null) {
            entityManager.refresh(savedTrip);
        }
        syncTripDestinations(savedTrip, orderedDestinations);
        return TripResponse.fromEntityWithDestinations(savedTrip, orderedDestinations);
    }

    // Lấy danh sách tất cả chuyến đi mà user là chủ sở hữu hoặc thành viên đang ACTIVE
    @Transactional(readOnly = true)
    public List<TripResponse> getMyTrips(User currentUser) {
        List<Trip> trips = tripRepository.findAllAccessibleByUserWithDetails(currentUser.getUserId());
        return mapTripsWithDestinations(trips);
    }

    // Xem thông tin chi tiết một chuyến đi (OWNER hoặc COLLABORATOR đang ACTIVE)
    @Transactional(readOnly = true)
    public TripResponse getTripById(Long tripId, User currentUser) {
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);
        return mapSingleTripWithDestinations(trip);
    }

    // Cập nhật thông tin chuyến đi và tự động điều chỉnh lịch trình nếu thay đổi ngày
    @Transactional
    public TripResponse updateTrip(Long tripId, TripRequest request, User currentUser) {
        Trip trip = tripSecurityService.getTripIfOwner(tripId, currentUser);

        validateDateRange(request.getStartDate(), request.getEndDate());
        List<Destination> orderedDestinations = resolveOrderedDestinations(request, trip.getDestination());
        Destination primaryDestination = orderedDestinations.get(0);

        if (trip.getDestination() == null
                || !primaryDestination.getProvinceCode().equals(trip.getDestination().getProvinceCode())) {
            trip.setDestination(primaryDestination);
        }

        boolean datesChanged = !request.getStartDate().equals(trip.getStartDate())
                || !request.getEndDate().equals(trip.getEndDate());

        trip.setName(request.getName().trim());
        trip.setDescription(request.getDescription());
        trip.setStartDate(request.getStartDate());
        trip.setEndDate(request.getEndDate());
        if (request.getBudget() != null) {
            trip.setBudget(normalizeBudget(request.getBudget()));
        }
        if (request.getStatus() != null && !request.getStatus().isBlank()) {
            trip.setStatus(normalizeStatus(request.getStatus()));
        }
        tripRepository.saveAndFlush(trip);
        syncTripDestinations(trip, orderedDestinations);

        if (datesChanged) {
            adjustItineraryToDateRange(tripId, request.getStartDate(), request.getEndDate());
        }

        Trip updated = tripRepository.findByIdWithDetails(tripId)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy chuyến đi với ID: " + tripId));
        TripResponse response = TripResponse.fromEntityWithDestinations(updated, orderedDestinations);
        tripEventPublisher.publish(tripId, TripEvent.TRIP_UPDATED, response,
                TripEventPublisher.resolveActor(currentUser));
        String actorName = NotificationService.resolveActorName(currentUser);
        String tripName = updated.getName() != null ? updated.getName() : "#" + tripId;
        String notifMessage = datesChanged
                ? actorName + " đã cập nhật thông tin và thời gian chuyến đi \"" + tripName + "\"."
                : actorName + " đã cập nhật thông tin chuyến đi \"" + tripName + "\".";
        notificationService.notifyTripMembers(
                updated,
                currentUser,
                NotificationService.TYPE_TRIP_UPDATED,
                notifMessage
        );
        return response;
    }

    // Cập nhật nhanh trạng thái chuyến đi ('PLANNING' hoặc 'COMPLETED') - chỉ chủ sở hữu
    @Transactional
    public TripResponse updateTripStatus(Long tripId, String status, User currentUser) {
        Trip trip = tripSecurityService.getTripIfOwner(tripId, currentUser);
        String normalizedStatus = normalizeStatus(status);
        trip.setStatus(normalizedStatus);
        tripRepository.saveAndFlush(trip);

        Trip updated = tripRepository.findByIdWithDetails(tripId)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy chuyến đi với ID: " + tripId));
        TripResponse response = mapSingleTripWithDestinations(updated);
        tripEventPublisher.publish(tripId, TripEvent.TRIP_UPDATED, response,
                TripEventPublisher.resolveActor(currentUser));
        return response;
    }

    // Xóa chuyến đi (chỉ chủ sở hữu mới có quyền xóa)
    @Transactional
    public void deleteTrip(Long tripId, User currentUser) {
        Trip trip = tripSecurityService.getTripIfOwner(tripId, currentUser);
        settlementRepository.deleteAllByTripId(tripId);
        expenseSplitRepository.deleteAllByTripId(tripId);
        expenseRepository.deleteAllByTripId(tripId);
        if (tripDestinationRepository != null) {
            tripDestinationRepository.deleteAllByTripId(tripId);
        }
        tripRepository.delete(trip);
        tripEventPublisher.publish(tripId, TripEvent.TRIP_DELETED, tripId,
                TripEventPublisher.resolveActor(currentUser));
    }

    private List<Destination> resolveOrderedDestinations(TripRequest request, Destination existingDestination) {
        Set<String> uniqueCodes = new LinkedHashSet<>();
        if (request.getProvinceCodes() != null && !request.getProvinceCodes().isEmpty()) {
            for (String raw : request.getProvinceCodes()) {
                if (raw != null && !raw.isBlank()) {
                    String code = raw.trim();
                    if (code.length() > 2) {
                        throw new IllegalArgumentException("Mã tỉnh không hợp lệ: " + code);
                    }
                    uniqueCodes.add(code);
                }
            }
        }
        if (uniqueCodes.isEmpty() && request.getProvinceCode() != null && !request.getProvinceCode().isBlank()) {
            String single = request.getProvinceCode().trim();
            if (single.length() > 2) {
                throw new IllegalArgumentException("Mã tỉnh không hợp lệ: " + single);
            }
            uniqueCodes.add(single);
        }
        if (uniqueCodes.isEmpty()) {
            throw new IllegalArgumentException("Mã tỉnh/điểm đến (provinceCode) không được để trống.");
        }

        List<Destination> resolved = new ArrayList<>(uniqueCodes.size());
        for (String code : uniqueCodes) {
            if (existingDestination != null && code.equals(existingDestination.getProvinceCode())) {
                resolved.add(existingDestination);
            } else {
                resolved.add(validateAndGetDestination(code));
            }
        }
        return resolved;
    }

    private void syncTripDestinations(Trip trip, List<Destination> orderedDestinations) {
        if (tripDestinationRepository == null || trip == null || trip.getTripId() == null) {
            return;
        }
        tripDestinationRepository.deleteAllByTripId(trip.getTripId());
        tripDestinationRepository.flush();

        List<TripDestination> rows = new ArrayList<>(orderedDestinations.size());
        for (int i = 0; i < orderedDestinations.size(); i++) {
            Destination dest = orderedDestinations.get(i);
            rows.add(TripDestination.builder()
                    .id(new TripDestinationId(trip.getTripId(), dest.getProvinceCode()))
                    .trip(trip)
                    .destination(dest)
                    .positionIndex(i)
                    .build());
        }
        tripDestinationRepository.saveAllAndFlush(rows);
    }

    private TripResponse mapSingleTripWithDestinations(Trip trip) {
        if (trip == null) {
            return null;
        }
        List<TripResponse> mapped = mapTripsWithDestinations(List.of(trip));
        return mapped.isEmpty() ? TripResponse.fromEntity(trip) : mapped.get(0);
    }

    private List<TripResponse> mapTripsWithDestinations(List<Trip> trips) {
        if (trips == null || trips.isEmpty()) {
            return List.of();
        }
        if (tripDestinationRepository == null) {
            return trips.stream().map(TripResponse::fromEntity).toList();
        }

        List<Long> tripIds = trips.stream()
                .map(Trip::getTripId)
                .filter(id -> id != null)
                .toList();
        if (tripIds.isEmpty()) {
            return trips.stream().map(TripResponse::fromEntity).toList();
        }

        List<TripDestination> rows = tripDestinationRepository.findByTripIdsWithDestination(tripIds);
        Map<Long, List<Destination>> byTripId = new HashMap<>();
        if (rows != null) {
            for (TripDestination row : rows) {
                if (row != null && row.getId() != null && row.getDestination() != null) {
                    byTripId.computeIfAbsent(row.getId().getTripId(), k -> new ArrayList<>())
                            .add(row.getDestination());
                }
            }
        }

        return trips.stream()
                .map(t -> TripResponse.fromEntityWithDestinations(t, byTripId.get(t.getTripId())))
                .toList();
    }

    // Tự động chuyển các địa điểm vượt quá số ngày mới về danh sách chưa xếp ngày
    private void adjustItineraryToDateRange(Long tripId, LocalDate startDate, LocalDate endDate) {
        int totalDays = (int) ChronoUnit.DAYS.between(startDate, endDate) + 1;
        itineraryItemRepository.unassignItemsExceedingMaxDays(tripId, totalDays);
    }

    // Kiểm tra tính hợp lệ của khoảng thời gian (ngày kết thúc phải >= ngày bắt đầu)
    private void validateDateRange(LocalDate startDate, LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new IllegalArgumentException("Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.");
        }
    }

    // Kiểm tra và lấy thông tin điểm đến theo mã tỉnh
    private Destination validateAndGetDestination(String provinceCode) {
        return destinationRepository.findById(provinceCode)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy điểm đến với mã tỉnh: " + provinceCode));
    }

    // Chuẩn hóa và kiểm tra trạng thái chuyến đi hợp lệ ('PLANNING' hoặc 'COMPLETED')
    public static String normalizeStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            throw new IllegalArgumentException("Trạng thái chuyến đi không được để trống.");
        }
        String normalized = rawStatus.trim().toUpperCase();
        if (!"PLANNING".equals(normalized) && !"COMPLETED".equals(normalized)) {
            throw new IllegalArgumentException("Trạng thái chuyến đi chỉ chấp nhận PLANNING hoặc COMPLETED.");
        }
        return normalized;
    }

    // Chuẩn hóa ngân sách dự kiến (NUMERIC(15, 0), >= 0, cho phép null nếu chưa thiết lập)
    public static BigDecimal normalizeBudget(BigDecimal rawBudget) {
        if (rawBudget == null) {
            return null;
        }
        if (rawBudget.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Ngân sách dự kiến không được âm.");
        }
        if (rawBudget.compareTo(MAX_BUDGET) > 0) {
            throw new IllegalArgumentException("Ngân sách dự kiến vượt quá giới hạn cho phép (tối đa 15 chữ số).");
        }
        if (rawBudget.compareTo(BigDecimal.ZERO) == 0) {
            return BigDecimal.ZERO;
        }
        if (rawBudget.compareTo(BigDecimal.ONE) < 0) {
            throw new IllegalArgumentException("Ngân sách dự kiến phải là số nguyên không âm (không có phần thập phân).");
        }
        BigDecimal normalized = rawBudget.stripTrailingZeros();
        if (normalized.scale() > 0) {
            throw new IllegalArgumentException("Ngân sách dự kiến phải là số nguyên không âm (không có phần thập phân).");
        }
        return normalized.setScale(0);
    }
}
