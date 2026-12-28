package com.travel.planner.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.travel.planner.dto.AiApplyItineraryRequest;
import com.travel.planner.dto.AiGenerateItineraryRequest;
import com.travel.planner.dto.AiItineraryDraftResponse;
import com.travel.planner.dto.AiItineraryDraftResponse.DraftDay;
import com.travel.planner.dto.AiItineraryDraftResponse.DraftStop;
import com.travel.planner.dto.AiStatusResponse;
import com.travel.planner.dto.ItineraryItemResponse;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.Destination;
import com.travel.planner.model.ItineraryItem;
import com.travel.planner.model.Place;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripDestination;
import com.travel.planner.model.User;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.repository.PlaceRepository;
import com.travel.planner.repository.TripDestinationRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityNotFoundException;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Chặng 4 (#4): AI Kiến trúc sư hành trình đa tỉnh (Grounded Multi-Province Itinerary Architect).
 * - Chỉ nạp các địa điểm có thật từ analytics.places_v2 theo đúng danh sách tỉnh của chuyến đi
 * - Hậu kiểm chặt chẽ placeId (0% hallucination, 0% trùng lặp) và tự sửa khung giờ chống xung đột
 * - Cho phép người dùng xem trước bản nháp và áp dụng hàng loạt trong 1 giao dịch DB nguyên tử
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AiItineraryArchitectService {

    public static final String SCOPE_EMPTY_DAYS_ONLY = "EMPTY_DAYS_ONLY";
    public static final String SCOPE_ALL_DAYS = "ALL_DAYS";

    private static final int MAX_AI_DAYS = 14;
    private static final Pattern TIME_HH_MM = Pattern.compile("^(\\d{1,2}):(\\d{2})");

    private static final String SYSTEM_INSTRUCTION = """
            Bạn là Kiến trúc sư Lịch trình Du lịch Việt Nam của ứng dụng Travel Planner.
            NHIỆM VỤ: Thiết kế lịch trình tham quan & ẩm thực thực tế, hợp lý về khoảng cách địa lý và khung giờ.
            QUY TẮC BẮT BUỘC:
            1. TUYỆT ĐỐI CHỈ ĐƯỢC CHỌN `placeId` (số nguyên) có sẵn trong danh sách ỨNG VIÊN ĐỊA ĐIỂM bên dưới. Không được tự bịa ID hoặc dùng trùng 1 `placeId` nhiều lần.
            2. Với hành trình liên tỉnh (nhiều tỉnh), hãy chia các ngày nối tiếp nhau theo đúng thứ tự chặng tỉnh/thành (không nhảy qua lại liên tỉnh giữa các buổi trong cùng ngày trừ ngày chuyển chặng).
            3. Trong cùng một ngày, gom các điểm có tọa độ (lat,lng) gần nhau để giảm thời gian di chuyển.
            4. Sắp xếp nhịp sinh hoạt tự nhiên theo khung giờ: buổi sáng tham quan (attraction) -> bữa trưa nhà hàng (restaurant, khoảng 11:30-13:15) -> chiều tham quan hoặc cà phê nghỉ chân (cafe) -> chiều muộn/tối ăn tối hoặc dạo phố. Chừa khoảng nghỉ di chuyển 25-45 phút giữa giờ kết thúc điểm trước và giờ bắt đầu điểm kế tiếp.
            5. Viết `summary`, `themeTitle` (ngắn gọn 4-9 từ, không đánh số "Ngày 1:" ở đầu vì UI đã có nhãn Ngày) và `reason` (mẹo tham quan hoặc lý do chọn trong 1 câu ngắn dưới 110 ký tự, tự nhiên, không sáo rỗng).
            6. CHỈ TRẢ VỀ JSON hợp lệ khớp chính xác cấu trúc sau:
            {
              "summary": "string",
              "days": [
                {
                  "dayNumber": 1,
                  "provinceName": "string",
                  "themeTitle": "string",
                  "stops": [
                    {
                      "placeId": 123,
                      "startTime": "08:30",
                      "endTime": "10:15",
                      "reason": "string"
                    }
                  ]
                }
              ]
            }
            """;

    private final AiGatewayService aiGatewayService;
    private final TripSecurityService tripSecurityService;
    private final TripRepository tripRepository;
    private final TripDestinationRepository tripDestinationRepository;
    private final ItineraryItemRepository itineraryItemRepository;
    private final PlaceRepository placeRepository;
    private final PlaceService placeService;
    private final TripEventPublisher tripEventPublisher;
    private final NotificationService notificationService;
    private final TripSyncVersionService tripSyncVersionService;

    public AiStatusResponse getAiStatus() {
        return AiStatusResponse.builder()
                .enabled(aiGatewayService.isConfigured())
                .primaryModel(aiGatewayService.getPrimaryModel())
                .build();
    }

    @Transactional(readOnly = true)
    public AiItineraryDraftResponse generateItineraryDraft(
            Long tripId,
            AiGenerateItineraryRequest request,
            User currentUser
    ) {
        if (currentUser == null || currentUser.getUserId() == null) {
            throw new AccessDeniedException("Bạn cần đăng nhập để sử dụng tính năng AI.");
        }
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);
        AiGenerateItineraryRequest safeReq = request != null ? request : new AiGenerateItineraryRequest();

        int totalTripDays = (int) ChronoUnit.DAYS.between(trip.getStartDate(), trip.getEndDate()) + 1;
        int cappedDays = Math.max(1, Math.min(MAX_AI_DAYS, totalTripDays));

        List<Destination> orderedDestinations = loadOrderedDestinations(trip);
        List<ItineraryItem> existingItems = itineraryItemRepository.findAllByTripIdWithPlace(tripId);

        Set<Integer> occupiedDays = new HashSet<>();
        Set<Long> existingScheduledPlaceIds = new HashSet<>();
        for (ItineraryItem item : existingItems) {
            if (item.getDayNumber() != null && item.getDayNumber() >= 1) {
                occupiedDays.add(item.getDayNumber());
                if (item.getPlace() != null && item.getPlace().getPlaceId() != null) {
                    existingScheduledPlaceIds.add(item.getPlace().getPlaceId());
                }
            }
        }

        String requestedScope = normalizeScope(safeReq.getScope(), !occupiedDays.isEmpty());
        List<Integer> targetDays = new ArrayList<>();
        for (int d = 1; d <= cappedDays; d++) {
            if (SCOPE_ALL_DAYS.equals(requestedScope) || !occupiedDays.contains(d)) {
                targetDays.add(d);
            }
        }

        if (targetDays.isEmpty()) {
            throw new IllegalArgumentException(
                    "Tất cả các ngày trong chuyến đi đều đã có địa điểm. Hãy chọn \"Thiết kế mới toàn bộ các ngày\" nếu muốn AI lập lại lịch trình."
            );
        }

        Set<Long> excludedPlaceIds = SCOPE_EMPTY_DAYS_ONLY.equals(requestedScope)
                ? existingScheduledPlaceIds
                : Set.of();

        int stopsPerDay = resolveStopsPerDay(safeReq.getPace());
        List<String> normalizedStyles = normalizeStyles(safeReq.getStyles());
        int startMinutes = parseTimeMinutesOrDefault(safeReq.getStartHour(), 8 * 60);

        Map<Long, PlaceDetailResponse> candidateById = buildCandidateCatalog(
                orderedDestinations,
                normalizedStyles,
                excludedPlaceIds,
                targetDays.size() * stopsPerDay
        );

        if (candidateById.isEmpty()) {
            throw new IllegalArgumentException(
                    "Chưa có đủ dữ liệu địa điểm gợi ý trong khu vực này để AI thiết kế lịch trình tự động."
            );
        }

        String userPrompt = buildUserPrompt(
                trip,
                orderedDestinations,
                targetDays,
                stopsPerDay,
                normalizedStyles,
                formatMinutes(startMinutes),
                safeReq.getExtraNote(),
                candidateById
        );

        RawAiItineraryOutput aiRaw = aiGatewayService.generateStructuredJson(
                currentUser.getUserId(),
                SYSTEM_INSTRUCTION,
                userPrompt,
                RawAiItineraryOutput.class
        );

        return validateAndEnrichDraft(
                trip,
                requestedScope,
                targetDays,
                orderedDestinations,
                startMinutes,
                candidateById,
                aiRaw
        );
    }

    @Transactional
    public List<ItineraryItemResponse> applyItineraryDraft(
            Long tripId,
            AiApplyItineraryRequest request,
            User currentUser
    ) {
        if (currentUser == null || currentUser.getUserId() == null) {
            throw new AccessDeniedException("Bạn cần đăng nhập để áp dụng lịch trình.");
        }
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);
        tripRepository.findByIdForUpdate(tripId);

        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách địa điểm cần áp dụng không được để trống.");
        }

        long totalDays = ChronoUnit.DAYS.between(trip.getStartDate(), trip.getEndDate()) + 1;
        Set<Integer> targetDayNumbers = new LinkedHashSet<>();
        Set<Long> requestedPlaceIds = new LinkedHashSet<>();

        for (AiApplyItineraryRequest.ApplyStopItem stop : request.getItems()) {
            if (stop.getDayNumber() == null || stop.getDayNumber() < 1 || stop.getDayNumber() > totalDays) {
                throw new IllegalArgumentException(
                        "Ngày lịch trình không hợp lệ: Ngày " + stop.getDayNumber()
                );
            }
            if (stop.getStartTime() != null && stop.getEndTime() != null
                    && stop.getEndTime().isBefore(stop.getStartTime())) {
                throw new IllegalArgumentException(
                        "Giờ kết thúc phải lớn hơn hoặc bằng giờ bắt đầu."
                );
            }
            targetDayNumbers.add(stop.getDayNumber());
            requestedPlaceIds.add(stop.getPlaceId());
        }

        Map<Long, Place> placesById = placeRepository.findAllByIdInWithDestination(requestedPlaceIds).stream()
                .collect(Collectors.toMap(Place::getPlaceId, Function.identity()));

        for (Long pid : requestedPlaceIds) {
            if (!placesById.containsKey(pid)) {
                throw new EntityNotFoundException("Không tìm thấy địa điểm với ID: " + pid);
            }
        }

        if (request.isReplaceTargetDays()) {
            if (request.isClearAllScheduledDays()) {
                itineraryItemRepository.deleteScheduledItemsByTripId(tripId);
            } else {
                itineraryItemRepository.deleteByTripIdAndDayNumbers(tripId, targetDayNumbers);
            }
        }

        Map<Integer, Double> nextPosByDay = new HashMap<>();
        if (!request.isReplaceTargetDays()) {
            for (Integer dayNum : targetDayNumbers) {
                double maxPos = itineraryItemRepository
                        .findMaxPositionIndexByTripIdAndDayNumber(tripId, dayNum)
                        .orElse(0.0);
                nextPosByDay.put(dayNum, maxPos);
            }
        }

        List<ItineraryItem> toInsert = new ArrayList<>(request.getItems().size());
        for (AiApplyItineraryRequest.ApplyStopItem stop : request.getItems()) {
            int dayNum = stop.getDayNumber();
            double nextPos = nextPosByDay.getOrDefault(dayNum, 0.0) + 1.0;
            nextPosByDay.put(dayNum, nextPos);

            String cleanNote = (stop.getNote() != null && !stop.getNote().isBlank())
                    ? stop.getNote().trim()
                    : null;

            toInsert.add(ItineraryItem.builder()
                    .trip(trip)
                    .place(placesById.get(stop.getPlaceId()))
                    .dayNumber(dayNum)
                    .positionIndex(nextPos)
                    .startTime(stop.getStartTime())
                    .endTime(stop.getEndTime())
                    .note(cleanNote)
                    .build());
        }

        itineraryItemRepository.saveAllAndFlush(toInsert);

        List<ItineraryItemResponse> updatedAll = itineraryItemRepository.findAllByTripIdWithPlace(tripId)
                .stream()
                .map(ItineraryItemResponse::fromEntity)
                .toList();

        Long version = tripSyncVersionService != null
                ? tripSyncVersionService.nextItineraryVersion(tripId)
                : null;
        if (version != null) {
            tripEventPublisher.publish(
                    tripId,
                    TripEvent.ITINERARY_REORDERED,
                    updatedAll,
                    TripEventPublisher.resolveActor(currentUser),
                    version
            );
        } else {
            tripEventPublisher.publish(
                    tripId,
                    TripEvent.ITINERARY_REORDERED,
                    updatedAll,
                    TripEventPublisher.resolveActor(currentUser)
            );
        }

        notificationService.notifyTripMembers(
                trip,
                currentUser,
                NotificationService.TYPE_ITINERARY_REORDERED,
                NotificationService.resolveActorName(currentUser)
                        + " đã áp dụng lịch trình gợi ý từ AI (" + toInsert.size() + " địa điểm)."
        );

        return updatedAll;
    }

    private List<Destination> loadOrderedDestinations(Trip trip) {
        if (tripDestinationRepository != null && trip.getTripId() != null) {
            List<TripDestination> rows = tripDestinationRepository
                    .findByTripIdsWithDestination(List.of(trip.getTripId()));
            if (rows != null && !rows.isEmpty()) {
                return rows.stream()
                        .map(TripDestination::getDestination)
                        .filter(d -> d != null && d.getProvinceCode() != null)
                        .toList();
            }
        }
        return trip.getDestination() != null ? List.of(trip.getDestination()) : List.of();
    }

    private Map<Long, PlaceDetailResponse> buildCandidateCatalog(
            List<Destination> orderedDestinations,
            List<String> styles,
            Set<Long> excludedPlaceIds,
            int targetStopCount
    ) {
        Map<Long, PlaceDetailResponse> catalog = new LinkedHashMap<>();
        int provCount = Math.max(1, orderedDestinations.size());
        boolean preferFood = styles.contains("FOOD_CAFE");
        boolean preferRelax = styles.contains("NATURE_RELAX");

        int attractionQuota = Math.max(10, Math.min(24, (preferFood ? 28 : 38) / provCount));
        int restaurantQuota = Math.max(6, Math.min(16, (preferFood ? 28 : 20) / provCount));
        int cafeQuota = Math.max(4, Math.min(10, (preferFood ? 16 : 12) / provCount));

        for (Destination dest : orderedDestinations) {
            String code = dest.getProvinceCode();
            appendCandidates(catalog, excludedPlaceIds,
                    placeService.getRecommendations(code, "attraction", attractionQuota, 0));
            appendCandidates(catalog, excludedPlaceIds,
                    placeService.getRecommendations(code, "restaurant", restaurantQuota, 0));
            appendCandidates(catalog, excludedPlaceIds,
                    placeService.getRecommendations(code, "cafe", cafeQuota, 0));
            if (preferRelax) {
                appendCandidates(catalog, excludedPlaceIds,
                        placeService.getRecommendations(code, "hotel", 3, 0));
            }
        }

        if (catalog.size() < Math.max(8, targetStopCount)) {
            for (Destination dest : orderedDestinations) {
                List<PlaceDetailResponse> fallback = placeService
                        .getPlaces(null, dest.getProvinceCode(), null, "popular", PageRequest.of(0, 25))
                        .getContent();
                appendCandidates(catalog, excludedPlaceIds, fallback);
            }
        }

        return catalog;
    }

    private static void appendCandidates(
            Map<Long, PlaceDetailResponse> catalog,
            Set<Long> excludedPlaceIds,
            List<PlaceDetailResponse> items
    ) {
        if (items == null) return;
        for (PlaceDetailResponse p : items) {
            if (p == null || p.getPlaceId() == null) continue;
            if (excludedPlaceIds.contains(p.getPlaceId())) continue;
            catalog.putIfAbsent(p.getPlaceId(), p);
        }
    }

    private String buildUserPrompt(
            Trip trip,
            List<Destination> orderedDestinations,
            List<Integer> targetDays,
            int stopsPerDay,
            List<String> styles,
            String startHour,
            String extraNote,
            Map<Long, PlaceDetailResponse> candidateById
    ) {
        StringBuilder sb = new StringBuilder(4096);
        String routeNames = orderedDestinations.stream()
                .map(d -> d.getName() + " (mã " + d.getProvinceCode() + ")")
                .collect(Collectors.joining(" -> "));

        sb.append("THÔNG TIN CHUYẾN ĐI:\n");
        sb.append("- Tên chuyến đi: ").append(trip.getName()).append('\n');
        sb.append("- Tuyến hành trình theo thứ tự: ").append(routeNames).append('\n');
        sb.append("- Thời gian: ").append(trip.getStartDate()).append(" đến ").append(trip.getEndDate()).append('\n');
        sb.append("- Các ngày cần thiết kế lịch trình (CHỈ tạo cho đúng các dayNumber này): ")
                .append(targetDays.stream().map(String::valueOf).collect(Collectors.joining(", ")))
                .append('\n');
        sb.append("- Nhịp độ mong muốn: khoảng ").append(stopsPerDay).append(" địa điểm/ngày, bắt đầu ngày lúc ")
                .append(startHour).append('\n');
        sb.append("- Phong cách ưu tiên: ").append(describeStylesInVietnamese(styles)).append('\n');
        if (trip.getBudget() != null && trip.getBudget().signum() > 0) {
            sb.append("- Tổng ngân sách dự kiến cả nhóm: ").append(trip.getBudget()).append(" VND\n");
        }
        if (extraNote != null && !extraNote.isBlank()) {
            sb.append("- Lưu ý riêng từ người dùng: ").append(extraNote.trim()).append('\n');
        }
        if (trip.getDescription() != null && !trip.getDescription().isBlank()) {
            sb.append("- Mô tả chuyến đi: ").append(trip.getDescription().trim()).append('\n');
        }

        sb.append("\nDANH SÁCH ỨNG VIÊN ĐỊA ĐIỂM HỢP LỆ (CHỈ ĐƯỢC CHỌN `placeId` TRONG DANH SÁCH NÀY):\n");
        for (PlaceDetailResponse p : candidateById.values()) {
            String provName = (p.getDestination() != null && p.getDestination().getName() != null)
                    ? p.getDestination().getName()
                    : (p.getProvinceCode() != null ? p.getProvinceCode() : "");
            sb.append("placeId=").append(p.getPlaceId())
                    .append(" | tỉnh=").append(provName)
                    .append(" | loại=").append(p.getCategory() != null ? p.getCategory() : "attraction");
            if (p.getSubcategory() != null && !p.getSubcategory().isBlank()) {
                sb.append('/').append(p.getSubcategory());
            }
            sb.append(" | tên=").append(p.getName());
            if (p.getLatitude() != null && p.getLongitude() != null) {
                sb.append(String.format(Locale.ROOT, " | tọa_độ=(%.4f,%.4f)", p.getLatitude(), p.getLongitude()));
            }
            if (p.getRating() != null) {
                sb.append(" | sao=").append(p.getRating());
            }
            sb.append('\n');
        }

        return sb.toString();
    }

    AiItineraryDraftResponse validateAndEnrichDraft(
            Trip trip,
            String scope,
            List<Integer> targetDays,
            List<Destination> orderedDestinations,
            int requestedStartMinutes,
            Map<Long, PlaceDetailResponse> candidateById,
            RawAiItineraryOutput aiRaw
    ) {
        if (aiRaw == null || aiRaw.getDays() == null || aiRaw.getDays().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "AI chưa sinh được danh sách ngày hợp lệ, vui lòng thử lại."
            );
        }

        Set<Integer> allowedDays = new HashSet<>(targetDays);
        Set<Long> usedPlaceIds = new HashSet<>();
        List<DraftDay> enrichedDays = new ArrayList<>();
        int totalValidStops = 0;

        List<RawAiDay> sortedRawDays = new ArrayList<>(aiRaw.getDays());
        sortedRawDays.sort(Comparator.comparingInt(d -> d != null && d.getDayNumber() != null ? d.getDayNumber() : Integer.MAX_VALUE));

        String fallbackProvName = !orderedDestinations.isEmpty()
                ? orderedDestinations.get(0).getName()
                : "";

        for (RawAiDay rawDay : sortedRawDays) {
            if (rawDay == null || rawDay.getDayNumber() == null) continue;
            int dayNum = rawDay.getDayNumber();
            if (!allowedDays.contains(dayNum)) continue;
            allowedDays.remove(dayNum);

            List<DraftStop> validStops = new ArrayList<>();
            int cursorMinutes = requestedStartMinutes;

            if (rawDay.getStops() != null) {
                for (RawAiStop rawStop : rawDay.getStops()) {
                    if (rawStop == null || rawStop.getPlaceId() == null) continue;
                    PlaceDetailResponse matched = candidateById.get(rawStop.getPlaceId());
                    if (matched == null || !usedPlaceIds.add(matched.getPlaceId())) {
                        continue;
                    }

                    int defaultDuration = "restaurant".equalsIgnoreCase(matched.getCategory())
                            || "cafe".equalsIgnoreCase(matched.getCategory()) ? 75 : 105;

                    int parsedStart = parseTimeMinutesOrDefault(rawStop.getStartTime(), cursorMinutes);
                    if (parsedStart < cursorMinutes) {
                        parsedStart = cursorMinutes;
                    }
                    parsedStart = Math.min(parsedStart, 21 * 60 + 30);

                    int parsedEnd = parseTimeMinutesOrDefault(rawStop.getEndTime(), parsedStart + defaultDuration);
                    if (parsedEnd <= parsedStart) {
                        parsedEnd = Math.min(23 * 60, parsedStart + defaultDuration);
                    }

                    cursorMinutes = Math.min(22 * 60 + 30, parsedEnd + 30);

                    String stopProvince = (matched.getDestination() != null && matched.getDestination().getName() != null)
                            ? matched.getDestination().getName()
                            : fallbackProvName;

                    String cleanReason = sanitizeReason(rawStop.getReason());

                    validStops.add(DraftStop.builder()
                            .placeId(matched.getPlaceId())
                            .placeName(matched.getName())
                            .category(matched.getCategory())
                            .subcategory(matched.getSubcategory())
                            .address(matched.getAddress())
                            .provinceName(stopProvince)
                            .latitude(matched.getLatitude())
                            .longitude(matched.getLongitude())
                            .rating(matched.getRating())
                            .reviewCount(matched.getReviewCount())
                            .photoUrl(matched.getPhotoUrl())
                            .startTime(formatMinutes(parsedStart))
                            .endTime(formatMinutes(parsedEnd))
                            .reason(cleanReason)
                            .build());
                }
            }

            if (validStops.isEmpty()) {
                continue;
            }

            totalValidStops += validStops.size();
            LocalDate dayDate = trip.getStartDate().plusDays(dayNum - 1L);
            String resolvedProv = (rawDay.getProvinceName() != null && !rawDay.getProvinceName().isBlank())
                    ? rawDay.getProvinceName().trim()
                    : validStops.get(0).getProvinceName();
            String cleanTheme = sanitizeThemeTitle(rawDay.getThemeTitle(), resolvedProv);

            enrichedDays.add(DraftDay.builder()
                    .dayNumber(dayNum)
                    .date(dayDate.toString())
                    .provinceName(resolvedProv)
                    .themeTitle(cleanTheme)
                    .stops(validStops)
                    .build());
        }

        if (totalValidStops == 0 || enrichedDays.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "AI chưa khớp được địa điểm phù hợp từ dữ liệu bản đồ. Vui lòng thử tạo lại."
            );
        }

        String summary = (aiRaw.getSummary() != null && !aiRaw.getSummary().isBlank())
                ? aiRaw.getSummary().trim()
                : "Lịch trình gợi ý đã được tối ưu theo cụm địa lý và nhịp độ chuyến đi của bạn.";

        return AiItineraryDraftResponse.builder()
                .tripId(trip.getTripId())
                .summary(summary)
                .scope(scope)
                .days(enrichedDays)
                .build();
    }

    private static String normalizeScope(String rawScope, boolean hasExistingItems) {
        if (rawScope != null && SCOPE_ALL_DAYS.equalsIgnoreCase(rawScope.trim())) {
            return SCOPE_ALL_DAYS;
        }
        if (rawScope != null && SCOPE_EMPTY_DAYS_ONLY.equalsIgnoreCase(rawScope.trim())) {
            return SCOPE_EMPTY_DAYS_ONLY;
        }
        return hasExistingItems ? SCOPE_EMPTY_DAYS_ONLY : SCOPE_ALL_DAYS;
    }

    private static int resolveStopsPerDay(String rawPace) {
        if (rawPace == null) return 4;
        return switch (rawPace.trim().toUpperCase(Locale.ROOT)) {
            case "RELAXED" -> 3;
            case "INTENSIVE" -> 5;
            default -> 4;
        };
    }

    private static List<String> normalizeStyles(List<String> rawStyles) {
        if (rawStyles == null || rawStyles.isEmpty()) {
            return List.of("ATTRACTION_CULTURE", "FOOD_CAFE");
        }
        List<String> cleaned = rawStyles.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(s -> s.trim().toUpperCase(Locale.ROOT))
                .distinct()
                .toList();
        return cleaned.isEmpty() ? List.of("ATTRACTION_CULTURE", "FOOD_CAFE") : cleaned;
    }

    private static String describeStylesInVietnamese(List<String> styles) {
        List<String> labels = new ArrayList<>();
        for (String s : styles) {
            switch (s) {
                case "FOOD_CAFE" -> labels.add("Ẩm thực bản địa & quán cà phê đẹp");
                case "ATTRACTION_CULTURE" -> labels.add("Danh thắng nổi bật & văn hóa lịch sử");
                case "NATURE_RELAX" -> labels.add("Thiên nhiên, nghỉ dưỡng & thư giãn");
                case "PHOTO_CHECKIN" -> labels.add("Góc chụp ảnh đẹp & điểm ngắm cảnh");
                default -> labels.add(s);
            }
        }
        return String.join(", ", labels);
    }

    static int parseTimeMinutesOrDefault(String rawTime, int fallbackMinutes) {
        if (rawTime == null || rawTime.isBlank()) {
            return fallbackMinutes;
        }
        Matcher m = TIME_HH_MM.matcher(rawTime.trim());
        if (!m.find()) {
            return fallbackMinutes;
        }
        try {
            int hh = Integer.parseInt(m.group(1));
            int mm = Integer.parseInt(m.group(2));
            if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
                return hh * 60 + mm;
            }
        } catch (NumberFormatException ignored) {
            // fallback
        }
        return fallbackMinutes;
    }

    static String formatMinutes(int totalMinutes) {
        int clamped = Math.max(0, Math.min(23 * 60 + 55, totalMinutes));
        int hh = clamped / 60;
        int mm = clamped % 60;
        return String.format(Locale.ROOT, "%02d:%02d", hh, mm);
    }

    private static String sanitizeThemeTitle(String rawTitle, String provinceName) {
        if (rawTitle == null || rawTitle.isBlank()) {
            return provinceName != null && !provinceName.isBlank()
                    ? "Khám phá " + provinceName
                    : "Lịch trình gợi ý";
        }
        String cleaned = rawTitle.trim().replaceFirst("^(?i)ngày\\s*\\d+\\s*[:\\-–·]\\s*", "");
        return cleaned.isEmpty() ? rawTitle.trim() : cleaned;
    }

    private static String sanitizeReason(String rawReason) {
        if (rawReason == null || rawReason.isBlank()) {
            return null;
        }
        String cleaned = rawReason.trim();
        return cleaned.length() <= 220 ? cleaned : cleaned.substring(0, 217) + "...";
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawAiItineraryOutput {
        private String summary;
        private List<RawAiDay> days;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawAiDay {
        private Integer dayNumber;
        private String provinceName;
        private String themeTitle;
        private List<RawAiStop> stops;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawAiStop {
        private Long placeId;
        private String startTime;
        private String endTime;
        private String reason;
    }
}
