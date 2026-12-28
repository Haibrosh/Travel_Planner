package com.travel.planner.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.travel.planner.dto.AiAuditAndPackResponse;
import com.travel.planner.dto.AiAuditAndPackResponse.AuditFinding;
import com.travel.planner.dto.AiAuditAndPackResponse.DayWeatherDigest;
import com.travel.planner.dto.AiAuditAndPackResponse.PackingSuggestion;
import com.travel.planner.dto.AiAuditAndPackResponse.ScoreBreakdown;
import com.travel.planner.dto.WeatherForecastResponse;
import com.travel.planner.model.ChecklistItem;
import com.travel.planner.model.Destination;
import com.travel.planner.model.ItineraryItem;
import com.travel.planner.model.Place;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripDestination;
import com.travel.planner.model.User;
import com.travel.planner.repository.ChecklistItemRepository;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.repository.TripDestinationRepository;
import com.travel.planner.repository.TripMemberRepository;
import com.travel.planner.security.TripSecurityService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Chặng 4 (#5): AI Chấm điểm độ hợp lý hành trình & Sinh Checklist hành lý thông minh
 * theo dữ liệu thời tiết Open-Meteo thực tế, địa hình và lịch trình của chuyến đi.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AiTripAuditService {

    private static final int MAX_AUDIT_DAYS = 14;
    private static final int MAX_PACKING_SUGGESTIONS = 14;

    private static final String SYSTEM_INSTRUCTION = """
            Bạn là Chuyên gia Kiểm định Lịch trình & Chuẩn bị Hành lý Du lịch Việt Nam của Travel Planner.
            NHIỆM VỤ: Phân tích khách quan lịch trình chuyến đi (độ hợp lý nhịp độ, khung giờ, quãng đường di chuyển, điều kiện thời tiết) và đề xuất danh sách hành lý thực tế, đúng ngữ cảnh.
            QUY TẮC BẮT BUỘC:
            1. Chấm điểm công tâm từ 0-100 cho `overallScore`, `scores.pace` (nhịp độ), `scores.weatherFit` (phù hợp thời tiết), `scores.timingLogic` (logic khung giờ & khoảng cách).
            2. `findings`: đưa ra 2 đến 5 nhận xét CỤ THỂ, hữu ích bằng tiếng Việt tự nhiên (không nói chung chung sáo rỗng).
               - `severity`: chỉ dùng "HIGH" (lỗi/rủi ro rõ rệt), "MEDIUM" (nên cân nhắc điều chỉnh), hoặc "TIP" (mẹo hay).
               - Nếu gắn với ngày cụ thể, điền đúng `dayNumber` (trong phạm vi chuyến đi) và `placeId` thật từ dữ liệu gửi lên (hoặc null nếu áp dụng chung).
            3. `packingSuggestions`: gợi ý từ 6 đến 12 món hành lý THỰC TẾ, gắn trực tiếp với nhiệt độ, xác suất mưa, địa hình (biển/núi/chùa/đi bộ nhiều), hoặc di chuyển liên tỉnh.
               - TUYỆT ĐỐI KHÔNG gợi ý lại các món đã có trong "DANH SÁCH ĐỒ ĐÃ CÓ".
               - `category`: chỉ chọn đúng 1 trong 6 nhãn: "Thời tiết", "Trang phục", "Giấy tờ", "Y tế", "Đồ điện tử", "Cá nhân".
               - `priority`: chỉ chọn "ESSENTIAL" (thiết yếu) hoặc "RECOMMENDED" (nên mang).
               - `reason`: giải thích ngắn gọn 1 câu gắn đúng dữ liệu chuyến đi (VD: nhiệt độ, % mưa, tên điểm đến hoặc chặng liên tỉnh).
            4. CHỈ TRẢ VỀ JSON hợp lệ khớp chính xác cấu trúc sau:
            {
              "overallScore": 82,
              "scores": { "pace": 85, "weatherFit": 75, "timingLogic": 86 },
              "summary": "string",
              "findings": [
                {
                  "severity": "HIGH",
                  "dayNumber": 1,
                  "placeId": 123,
                  "title": "string",
                  "detail": "string"
                }
              ],
              "packingSuggestions": [
                {
                  "name": "string",
                  "category": "Thời tiết",
                  "reason": "string",
                  "priority": "ESSENTIAL"
                }
              ]
            }
            """;

    private final AiGatewayService aiGatewayService;
    private final TripSecurityService tripSecurityService;
    private final TripDestinationRepository tripDestinationRepository;
    private final ItineraryItemRepository itineraryItemRepository;
    private final ChecklistItemRepository checklistItemRepository;
    private final TripMemberRepository tripMemberRepository;
    private final WeatherService weatherService;

    @Transactional(readOnly = true)
    public AiAuditAndPackResponse auditAndSuggestPacking(Long tripId, User currentUser) {
        if (currentUser == null || currentUser.getUserId() == null) {
            throw new AccessDeniedException("Bạn cần đăng nhập để sử dụng tính năng AI.");
        }
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);

        int rawDays = (int) ChronoUnit.DAYS.between(trip.getStartDate(), trip.getEndDate()) + 1;
        int totalDays = Math.max(1, Math.min(MAX_AUDIT_DAYS, rawDays));

        List<Destination> orderedDestinations = loadOrderedDestinations(trip);
        List<ItineraryItem> allItems = itineraryItemRepository.findAllByTripIdWithPlace(tripId);
        List<ChecklistItem> existingChecklist = checklistItemRepository.findByTrip_TripIdOrderByItemIdAsc(tripId);

        int memberCount = 1;
        try {
            memberCount = Math.max(1, tripMemberRepository
                    .findByTripIdAndStatusWithUser(tripId, TripSecurityService.STATUS_ACTIVE)
                    .size());
        } catch (Exception ignored) {
            memberCount = 1;
        }

        Map<Integer, List<ItineraryItem>> byDay = new HashMap<>();
        Set<Long> scheduledPlaceIds = new HashSet<>();
        double[] fallbackCoord = null;

        for (ItineraryItem item : allItems) {
            if (item == null || item.getDayNumber() == null || item.getDayNumber() < 1) {
                continue;
            }
            byDay.computeIfAbsent(item.getDayNumber(), k -> new ArrayList<>()).add(item);
            Place p = item.getPlace();
            if (p != null) {
                if (p.getPlaceId() != null) {
                    scheduledPlaceIds.add(p.getPlaceId());
                }
                if (fallbackCoord == null && isValidCoord(p.getLatitude(), p.getLongitude())) {
                    fallbackCoord = new double[]{p.getLatitude(), p.getLongitude()};
                }
            }
        }

        for (List<ItineraryItem> dayList : byDay.values()) {
            dayList.sort(Comparator.comparingDouble(i -> i.getPositionIndex() != null ? i.getPositionIndex() : 0.0));
        }

        List<DayWeatherDigest> weatherHighlights = collectWeatherHighlights(trip, totalDays, byDay, fallbackCoord);

        Set<String> existingItemNamesLower = existingChecklist.stream()
                .map(ChecklistItem::getName)
                .filter(n -> n != null && !n.isBlank())
                .map(n -> n.trim().toLowerCase(Locale.ROOT))
                .collect(Collectors.toSet());

        String userPrompt = buildUserPrompt(
                trip,
                orderedDestinations,
                totalDays,
                memberCount,
                byDay,
                weatherHighlights,
                existingChecklist
        );

        RawAiAuditOutput rawOutput = aiGatewayService.generateStructuredJson(
                currentUser.getUserId(),
                SYSTEM_INSTRUCTION,
                userPrompt,
                RawAiAuditOutput.class
        );

        return validateAndNormalizeAudit(
                trip.getTripId(),
                totalDays,
                scheduledPlaceIds,
                existingItemNamesLower,
                weatherHighlights,
                rawOutput
        );
    }

    private List<DayWeatherDigest> collectWeatherHighlights(
            Trip trip,
            int totalDays,
            Map<Integer, List<ItineraryItem>> byDay,
            double[] fallbackCoord
    ) {
        List<DayWeatherDigest> digests = new ArrayList<>();
        if (weatherService == null) {
            return digests;
        }
        for (int dayNum = 1; dayNum <= totalDays; dayNum++) {
            double[] dayCoord = findFirstCoord(byDay.get(dayNum));
            if (dayCoord == null) {
                dayCoord = fallbackCoord;
            }
            if (dayCoord == null) {
                continue;
            }
            LocalDate date = trip.getStartDate().plusDays(dayNum - 1L);
            try {
                WeatherForecastResponse forecast = weatherService.getForecast(
                        dayCoord[0],
                        dayCoord[1],
                        date.toString()
                );
                if (forecast != null && forecast.isAvailable() && forecast.getDaily() != null) {
                    digests.add(DayWeatherDigest.builder()
                            .dayNumber(dayNum)
                            .date(date.toString())
                            .conditionLabel(forecast.getDaily().getConditionLabel())
                            .tempMinC(forecast.getDaily().getTempMinC())
                            .tempMaxC(forecast.getDaily().getTempMaxC())
                            .precipProbability(forecast.getDaily().getMaxPrecipitationProbability())
                            .build());
                }
            } catch (Exception ex) {
                log.debug("Bỏ qua thời tiết ngày {} khi kiểm tra AI: {}", dayNum, ex.getMessage());
            }
        }
        return digests;
    }

    private String buildUserPrompt(
            Trip trip,
            List<Destination> orderedDestinations,
            int totalDays,
            int memberCount,
            Map<Integer, List<ItineraryItem>> byDay,
            List<DayWeatherDigest> weatherHighlights,
            List<ChecklistItem> existingChecklist
    ) {
        StringBuilder sb = new StringBuilder(3072);
        String routeLabel = orderedDestinations.isEmpty()
                ? "Việt Nam"
                : orderedDestinations.stream()
                .map(Destination::getName)
                .collect(Collectors.joining(" -> "));

        sb.append("THÔNG TIN CHUYẾN ĐI:\n");
        sb.append("- Tên chuyến đi: ").append(trip.getName()).append('\n');
        sb.append("- Tuyến điểm đến: ").append(routeLabel)
                .append(orderedDestinations.size() > 1 ? " (di chuyển liên tỉnh)" : "").append('\n');
        sb.append("- Thời gian: ").append(trip.getStartDate()).append(" đến ").append(trip.getEndDate())
                .append(" (").append(totalDays).append(" ngày)\n");
        sb.append("- Số thành viên tham gia: ").append(memberCount).append('\n');
        if (trip.getBudget() != null && trip.getBudget().signum() > 0) {
            sb.append("- Ngân sách dự kiến cả nhóm: ").append(trip.getBudget()).append(" VND\n");
        }
        if (trip.getDescription() != null && !trip.getDescription().isBlank()) {
            sb.append("- Ghi chú: ").append(trip.getDescription().trim()).append('\n');
        }

        sb.append("\nDỰ BÁO THỜI TIẾT THỰC TẾ (Open-Meteo):\n");
        if (weatherHighlights.isEmpty()) {
            sb.append("- Chưa có dự báo 16 ngày (ngoài cửa sổ dự báo hoặc chưa có tọa độ điểm dừng) — hãy tư vấn dựa theo địa hình, tuyến tỉnh và loại điểm tham quan.\n");
        } else {
            for (DayWeatherDigest w : weatherHighlights) {
                sb.append(String.format(
                        Locale.ROOT,
                        "- Ngày %d (%s): %s, nhiệt độ %s°C - %s°C, khả năng mưa %s%%\n",
                        w.getDayNumber(),
                        w.getDate(),
                        w.getConditionLabel() != null ? w.getConditionLabel() : "Ôn hòa",
                        w.getTempMinC() != null ? w.getTempMinC() : "?",
                        w.getTempMaxC() != null ? w.getTempMaxC() : "?",
                        w.getPrecipProbability() != null ? w.getPrecipProbability() : 0
                ));
            }
        }

        sb.append("\nLỊCH TRÌNH HIỆN TẠI:\n");
        boolean anyStop = false;
        for (int dayNum = 1; dayNum <= totalDays; dayNum++) {
            List<ItineraryItem> dayItems = byDay.getOrDefault(dayNum, List.of());
            sb.append("Ngày ").append(dayNum).append(" (").append(trip.getStartDate().plusDays(dayNum - 1L)).append("): ");
            if (dayItems.isEmpty()) {
                sb.append("Chưa xếp địa điểm.\n");
                continue;
            }
            anyStop = true;
            sb.append('\n');
            ItineraryItem prev = null;
            for (ItineraryItem item : dayItems) {
                Place p = item.getPlace();
                if (p == null) continue;
                String timeRange = (item.getStartTime() != null || item.getEndTime() != null)
                        ? ((item.getStartTime() != null ? item.getStartTime().toString().substring(0, 5) : "?")
                        + "-"
                        + (item.getEndTime() != null ? item.getEndTime().toString().substring(0, 5) : "?"))
                        : "chưa gắn giờ";
                String prov = (p.getDestination() != null && p.getDestination().getName() != null)
                        ? p.getDestination().getName()
                        : "";
                sb.append("  • placeId=").append(p.getPlaceId())
                        .append(" | ").append(timeRange)
                        .append(" | ").append(p.getName())
                        .append(" | loại=").append(p.getCategory() != null ? p.getCategory() : "attraction");
                if (p.getSubcategory() != null && !p.getSubcategory().isBlank()) {
                    sb.append('/').append(p.getSubcategory());
                }
                if (!prov.isBlank()) {
                    sb.append(" | tỉnh=").append(prov);
                }
                if (prev != null && prev.getPlace() != null
                        && isValidCoord(prev.getPlace().getLatitude(), prev.getPlace().getLongitude())
                        && isValidCoord(p.getLatitude(), p.getLongitude())) {
                    double km = haversineKm(
                            prev.getPlace().getLatitude(), prev.getPlace().getLongitude(),
                            p.getLatitude(), p.getLongitude()
                    );
                    sb.append(String.format(Locale.ROOT, " | cách_điểm_trước=%.1fkm", km));
                }
                sb.append('\n');
                prev = item;
            }
        }
        if (!anyStop) {
            sb.append("(Chuyến đi chưa có điểm tham quan nào được lên lịch — hãy góp ý nhẹ cách bắt đầu và gợi ý hành lý cơ bản theo điểm đến/thời tiết.)\n");
        }

        sb.append("\nDANH SÁCH ĐỒ ĐÃ CÓ TRONG CHECKLIST (TUYỆT ĐỐI KHÔNG GỢI Ý LẠI):\n");
        if (existingChecklist.isEmpty()) {
            sb.append("- (Trống)\n");
        } else {
            for (ChecklistItem item : existingChecklist) {
                if (item.getName() != null && !item.getName().isBlank()) {
                    sb.append("- ").append(item.getName().trim()).append('\n');
                }
            }
        }

        return sb.toString();
    }

    AiAuditAndPackResponse validateAndNormalizeAudit(
            Long tripId,
            int totalDays,
            Set<Long> scheduledPlaceIds,
            Set<String> existingItemNamesLower,
            List<DayWeatherDigest> weatherHighlights,
            RawAiAuditOutput raw
    ) {
        RawScores rawScores = raw != null ? raw.getScores() : null;
        int pace = clampScore(rawScores != null ? rawScores.getPace() : null, 75);
        int weatherFit = clampScore(rawScores != null ? rawScores.getWeatherFit() : null, 75);
        int timingLogic = clampScore(rawScores != null ? rawScores.getTimingLogic() : null, 75);
        int avgFallback = Math.round((pace + weatherFit + timingLogic) / 3.0f);
        int overall = clampScore(raw != null ? raw.getOverallScore() : null, avgFallback);

        String summary = (raw != null && raw.getSummary() != null && !raw.getSummary().isBlank())
                ? raw.getSummary().trim()
                : "Hành trình đã sẵn sàng để rà soát thời tiết và chuẩn bị hành lý.";

        List<AuditFinding> findings = new ArrayList<>();
        if (raw != null && raw.getFindings() != null) {
            for (RawFinding rf : raw.getFindings()) {
                if (rf == null || rf.getTitle() == null || rf.getTitle().isBlank()) {
                    continue;
                }
                Integer validDay = (rf.getDayNumber() != null && rf.getDayNumber() >= 1 && rf.getDayNumber() <= totalDays)
                        ? rf.getDayNumber()
                        : null;
                Long validPlaceId = (rf.getPlaceId() != null && scheduledPlaceIds.contains(rf.getPlaceId()))
                        ? rf.getPlaceId()
                        : null;
                findings.add(AuditFinding.builder()
                        .severity(normalizeSeverity(rf.getSeverity()))
                        .dayNumber(validDay)
                        .placeId(validPlaceId)
                        .title(rf.getTitle().trim())
                        .detail(rf.getDetail() != null ? rf.getDetail().trim() : "")
                        .build());
                if (findings.size() >= 6) {
                    break;
                }
            }
        }

        List<PackingSuggestion> suggestions = new ArrayList<>();
        Set<String> seenNames = new HashSet<>(existingItemNamesLower);
        if (raw != null && raw.getPackingSuggestions() != null) {
            for (RawPackingItem rp : raw.getPackingSuggestions()) {
                if (rp == null || rp.getName() == null || rp.getName().isBlank()) {
                    continue;
                }
                String cleanName = rp.getName().trim();
                String key = cleanName.toLowerCase(Locale.ROOT);
                if (!seenNames.add(key)) {
                    continue;
                }
                suggestions.add(PackingSuggestion.builder()
                        .name(cleanName)
                        .category(normalizePackingCategory(rp.getCategory()))
                        .reason(rp.getReason() != null && !rp.getReason().isBlank()
                                ? rp.getReason().trim()
                                : "Phù hợp với lịch trình và thời tiết chuyến đi.")
                        .priority(normalizePriority(rp.getPriority()))
                        .build());
            }
        }

        suggestions.sort(Comparator.comparingInt(s -> "ESSENTIAL".equals(s.getPriority()) ? 0 : 1));
        if (suggestions.size() > MAX_PACKING_SUGGESTIONS) {
            suggestions = new ArrayList<>(suggestions.subList(0, MAX_PACKING_SUGGESTIONS));
        }

        return AiAuditAndPackResponse.builder()
                .tripId(tripId)
                .overallScore(overall)
                .scores(ScoreBreakdown.builder()
                        .pace(pace)
                        .weatherFit(weatherFit)
                        .timingLogic(timingLogic)
                        .build())
                .summary(summary)
                .weatherIncluded(!weatherHighlights.isEmpty())
                .weatherHighlights(weatherHighlights)
                .findings(findings)
                .packingSuggestions(suggestions)
                .build();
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

    private static double[] findFirstCoord(List<ItineraryItem> items) {
        if (items == null) return null;
        for (ItineraryItem item : items) {
            Place p = item != null ? item.getPlace() : null;
            if (p != null && isValidCoord(p.getLatitude(), p.getLongitude())) {
                return new double[]{p.getLatitude(), p.getLongitude()};
            }
        }
        return null;
    }

    private static boolean isValidCoord(Double lat, Double lng) {
        return lat != null && lng != null
                && Double.isFinite(lat) && Double.isFinite(lng)
                && Math.abs(lat) <= 90.0 && Math.abs(lng) <= 180.0;
    }

    private static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private static int clampScore(Integer value, int fallback) {
        int raw = value != null ? value : fallback;
        return Math.max(0, Math.min(100, raw));
    }

    private static String normalizeSeverity(String raw) {
        if (raw == null) return "TIP";
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "HIGH" -> "HIGH";
            case "MEDIUM" -> "MEDIUM";
            default -> "TIP";
        };
    }

    private static String normalizePriority(String raw) {
        if (raw == null) return "RECOMMENDED";
        return "ESSENTIAL".equalsIgnoreCase(raw.trim()) ? "ESSENTIAL" : "RECOMMENDED";
    }

    private static String normalizePackingCategory(String raw) {
        if (raw == null || raw.isBlank()) return "Cá nhân";
        String cleaned = raw.trim();
        return switch (cleaned.toLowerCase(Locale.ROOT)) {
            case "thời tiết" -> "Thời tiết";
            case "trang phục" -> "Trang phục";
            case "giấy tờ" -> "Giấy tờ";
            case "y tế" -> "Y tế";
            case "đồ điện tử" -> "Đồ điện tử";
            default -> "Cá nhân";
        };
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawAiAuditOutput {
        private Integer overallScore;
        private RawScores scores;
        private String summary;
        private List<RawFinding> findings;
        private List<RawPackingItem> packingSuggestions;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawScores {
        private Integer pace;
        private Integer weatherFit;
        private Integer timingLogic;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawFinding {
        private String severity;
        private Integer dayNumber;
        private Long placeId;
        private String title;
        private String detail;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawPackingItem {
        private String name;
        private String category;
        private String reason;
        private String priority;
    }
}
