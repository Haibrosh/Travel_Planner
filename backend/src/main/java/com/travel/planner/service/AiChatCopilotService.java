package com.travel.planner.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.travel.planner.dto.AiChatCopilotRequest;
import com.travel.planner.dto.AiChatCopilotResponse;
import com.travel.planner.dto.AiChatCopilotResponse.ChecklistActionPayload;
import com.travel.planner.dto.AiChatCopilotResponse.ExpenseActionPayload;
import com.travel.planner.dto.AiChatCopilotResponse.ItineraryActionPayload;
import com.travel.planner.dto.AiChatCopilotResponse.PollActionPayload;
import com.travel.planner.dto.AiChatCopilotResponse.ProposedAction;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.model.ChecklistItem;
import com.travel.planner.model.Destination;
import com.travel.planner.model.ExpenseCategory;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripDestination;
import com.travel.planner.model.TripMember;
import com.travel.planner.model.TripMessage;
import com.travel.planner.model.TripPoll;
import com.travel.planner.model.User;
import com.travel.planner.repository.ChecklistItemRepository;
import com.travel.planner.repository.PlaceProjection;
import com.travel.planner.repository.PlaceRepository;
import com.travel.planner.repository.TripDestinationRepository;
import com.travel.planner.repository.TripMemberRepository;
import com.travel.planner.repository.TripMessageRepository;
import com.travel.planner.repository.TripPollRepository;
import com.travel.planner.security.TripSecurityService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Chặng 4 (#3): AI Thư ký nhóm trong Chat (Chat-to-Action Copilot).
 * - Đọc lịch sử tin nhắn nhóm và/hoặc lệnh trực tiếp (@ai ...) để tóm tắt các quyết định, câu hỏi còn mở
 * - Trích xuất các hành động có cấu trúc: tạo khoản chi, tạo bình chọn, thêm đồ hành lý, thêm điểm lịch trình
 * - Mọi hành động đều ở dạng đề xuất xem trước để người dùng chủ động bấm xác nhận thực thi
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AiChatCopilotService {

    public static final String ACTION_CREATE_EXPENSE = "CREATE_EXPENSE";
    public static final String ACTION_CREATE_POLL = "CREATE_POLL";
    public static final String ACTION_ADD_CHECKLIST = "ADD_CHECKLIST";
    public static final String ACTION_ADD_ITINERARY_ITEM = "ADD_ITINERARY_ITEM";

    private static final int DEFAULT_MESSAGE_LIMIT = 35;
    private static final int MIN_MESSAGE_LIMIT = 1;
    private static final int MAX_MESSAGE_LIMIT = 50;
    private static final int MAX_ACTIONS = 8;
    private static final int MAX_CANDIDATE_PLACES = 25;
    private static final BigDecimal MAX_EXPENSE_AMOUNT = new BigDecimal("999999999999");
    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");
    private static final Pattern TIME_HH_MM = Pattern.compile("^(\\d{1,2}):(\\d{2})");

    private static final String SYSTEM_INSTRUCTION = """
            Bạn là Thư ký AI thông minh trong phòng chat nhóm du lịch của ứng dụng Travel Planner.
            NHIỆM VỤ: Đọc hội thoại nhóm và/hoặc YÊU CẦU TRỰC TIẾP để tóm tắt ngắn gọn tình hình chốt kế hoạch và trích xuất danh sách hành động có thể bấm tạo ngay trong app.
            QUY TẮC BẮT BUỘC:
            1. Viết tiếng Việt tự nhiên, ngắn gọn, đi thẳng vào việc cần làm (không sáo rỗng).
            2. `keyDecisions`: liệt kê các điểm cả nhóm đã thống nhất (0-5 ý ngắn).
            3. `openQuestions`: liệt kê các vấn đề còn đang bàn / chưa chốt (0-5 ý ngắn).
            4. `actions`: tối đa 8 đề xuất hành động thuộc đúng 4 loại `type`:
               - `CREATE_EXPENSE`: khi có khoản tiền đã chi/ứng (quy đổi rõ sang số nguyên VND, VD "600k" -> 600000, "1tr2" -> 1200000).
                 `expense`: { "title": "string", "amount": 600000, "category": "FOOD|TRANSPORT|ACCOMMODATION|TICKET|SHOPPING|OTHER", "paidByUserId": 123, "expenseDate": "YYYY-MM-DD", "notes": "string" }
                 (nếu người nói xưng "mình"/"tôi" hoặc không nêu rõ người trả thì dùng `paidByUserId` của NGƯỜI YÊU CẦU HIỆN TẠI).
               - `CREATE_POLL`: khi cần cả nhóm bình chọn giữa 2-8 lựa chọn (giờ đi, quán ăn, khách sạn...). KHÔNG lặp lại câu hỏi bình chọn đang mở.
                 `poll`: { "question": "string", "options": ["Lựa chọn 1", "Lựa chọn 2"] }
               - `ADD_CHECKLIST`: khi nhắc nhớ mang đồ dùng/giấy tờ. KHÔNG gợi ý lại đồ đã có trong checklist.
                 `checklist`: { "name": "string", "category": "Thời tiết|Trang phục|Giấy tờ|Y tế|Đồ điện tử|Cá nhân" }
               - `ADD_ITINERARY_ITEM`: khi muốn thêm địa điểm tham quan/ăn uống vào lịch trình.
                 `itinerary`: { "placeId": 123 (nếu có trong DANH SÁCH ĐỊA ĐIỂM GỢI Ý, else null), "placeQuery": "tên địa điểm ngắn gọn để tìm trong DB", "dayNumber": 1, "startTime": "08:30", "endTime": "10:00", "note": "string" }
            5. Chỉ trích xuất hành động có căn cứ rõ từ hội thoại hoặc yêu cầu trực tiếp; KHÔNG tự bịa số tiền hay sự kiện không được nhắc.
            6. CHỈ TRẢ VỀ JSON hợp lệ theo đúng cấu trúc:
            {
              "summary": "string",
              "keyDecisions": ["string"],
              "openQuestions": ["string"],
              "actions": [
                {
                  "type": "CREATE_EXPENSE",
                  "title": "string",
                  "rationale": "string",
                  "expense": { ... },
                  "poll": null,
                  "checklist": null,
                  "itinerary": null
                }
              ]
            }
            """;

    private final AiGatewayService aiGatewayService;
    private final TripSecurityService tripSecurityService;
    private final TripMessageRepository tripMessageRepository;
    private final TripMemberRepository tripMemberRepository;
    private final TripDestinationRepository tripDestinationRepository;
    private final ChecklistItemRepository checklistItemRepository;
    private final TripPollRepository tripPollRepository;
    private final PlaceRepository placeRepository;
    private final PlaceService placeService;

    @Transactional(readOnly = true)
    public AiChatCopilotResponse analyzeChat(
            Long tripId,
            AiChatCopilotRequest request,
            User currentUser
    ) {
        if (currentUser == null || currentUser.getUserId() == null) {
            throw new AccessDeniedException("Bạn cần đăng nhập để sử dụng AI Thư ký nhóm.");
        }

        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);
        String instruction = request != null && request.getInstruction() != null
                ? request.getInstruction().trim()
                : "";
        int messageLimit = resolveMessageLimit(request != null ? request.getMessageLimit() : null);

        Page<TripMessage> page = tripMessageRepository.findByTripIdWithSender(
                tripId,
                PageRequest.of(0, messageLimit)
        );
        List<TripMessage> chronologicalMessages = new ArrayList<>(page.getContent());
        Collections.reverse(chronologicalMessages);

        List<TripMessage> textMessages = chronologicalMessages.stream()
                .filter(m -> m != null
                        && "TEXT".equalsIgnoreCase(m.getMessageType())
                        && m.getContent() != null
                        && !m.getContent().isBlank())
                .toList();

        if (instruction.isEmpty() && textMessages.isEmpty()) {
            return AiChatCopilotResponse.builder()
                    .tripId(tripId)
                    .analyzedMessageCount(0)
                    .summary("Chưa có tin nhắn văn bản nào trong chat nhóm để tóm tắt. Bạn có thể nhắn vài câu trao đổi hoặc nhập yêu cầu trực tiếp (VD: \"ăn trưa 450k chia đều, nhắc mang áo mưa\").")
                    .keyDecisions(List.of())
                    .openQuestions(List.of())
                    .actions(List.of())
                    .build();
        }

        int totalDays = resolveTotalDays(trip);
        Map<Long, String> memberNamesById = loadActiveMembers(trip, currentUser);
        List<Destination> orderedDestinations = loadOrderedDestinations(trip);
        List<ChecklistItem> existingChecklist = checklistItemRepository.findByTrip_TripIdOrderByItemIdAsc(tripId);
        List<TripPoll> existingPolls = tripPollRepository.findByTripIdWithCreator(tripId);

        Set<String> existingChecklistLower = existingChecklist.stream()
                .map(ChecklistItem::getName)
                .filter(n -> n != null && !n.isBlank())
                .map(AiChatCopilotService::normalizeKey)
                .collect(Collectors.toSet());

        Set<String> openPollQuestionsLower = existingPolls.stream()
                .filter(p -> p != null && TripPollService.STATUS_OPEN.equalsIgnoreCase(p.getStatus()))
                .map(TripPoll::getQuestion)
                .filter(q -> q != null && !q.isBlank())
                .map(AiChatCopilotService::normalizeKey)
                .collect(Collectors.toSet());

        Map<Long, PlaceDetailResponse> candidateById = loadCandidatePlaces(orderedDestinations);

        String userPrompt = buildUserPrompt(
                trip,
                totalDays,
                orderedDestinations,
                memberNamesById,
                currentUser,
                textMessages,
                instruction,
                existingChecklist,
                existingPolls,
                candidateById
        );

        RawAiChatCopilotOutput rawOutput = aiGatewayService.generateStructuredJson(
                currentUser.getUserId(),
                SYSTEM_INSTRUCTION,
                userPrompt,
                RawAiChatCopilotOutput.class
        );

        List<String> tripProvinceCodes = orderedDestinations.stream()
                .map(Destination::getProvinceCode)
                .filter(c -> c != null && !c.isBlank())
                .toList();

        Function<String, PlaceDetailResponse> placeResolver =
                query -> resolvePlaceFromDatabase(query, tripProvinceCodes);

        return validateAndNormalize(
                tripId,
                textMessages.size(),
                totalDays,
                currentUser.getUserId(),
                memberNamesById,
                existingChecklistLower,
                openPollQuestionsLower,
                candidateById,
                placeResolver,
                rawOutput
        );
    }

    AiChatCopilotResponse validateAndNormalize(
            Long tripId,
            int analyzedMessageCount,
            int totalDays,
            Long currentUserId,
            Map<Long, String> memberNamesById,
            Set<String> existingChecklistLower,
            Set<String> openPollQuestionsLower,
            Map<Long, PlaceDetailResponse> candidateById,
            Function<String, PlaceDetailResponse> placeResolver,
            RawAiChatCopilotOutput raw
    ) {
        String summary = (raw != null && raw.getSummary() != null && !raw.getSummary().isBlank())
                ? raw.getSummary().trim()
                : "Đã rà soát nội dung trao đổi của nhóm.";

        List<String> keyDecisions = sanitizeShortList(raw != null ? raw.getKeyDecisions() : null, 5);
        List<String> openQuestions = sanitizeShortList(raw != null ? raw.getOpenQuestions() : null, 5);

        List<ProposedAction> actions = new ArrayList<>();
        Set<String> seenChecklistKeys = new HashSet<>(existingChecklistLower != null ? existingChecklistLower : Set.of());
        Set<String> seenPollKeys = new HashSet<>(openPollQuestionsLower != null ? openPollQuestionsLower : Set.of());

        if (raw != null && raw.getActions() != null) {
            for (RawProposedAction rawAction : raw.getActions()) {
                if (actions.size() >= MAX_ACTIONS || rawAction == null || rawAction.getType() == null) {
                    continue;
                }
                String type = rawAction.getType().trim().toUpperCase(Locale.ROOT);
                ProposedAction built = switch (type) {
                    case ACTION_CREATE_EXPENSE -> buildExpenseAction(rawAction, currentUserId, memberNamesById);
                    case ACTION_CREATE_POLL -> buildPollAction(rawAction, seenPollKeys);
                    case ACTION_ADD_CHECKLIST -> buildChecklistAction(rawAction, seenChecklistKeys);
                    case ACTION_ADD_ITINERARY_ITEM -> buildItineraryAction(rawAction, totalDays, candidateById, placeResolver);
                    default -> null;
                };
                if (built != null) {
                    built.setActionId("act-" + (actions.size() + 1));
                    actions.add(built);
                }
            }
        }

        return AiChatCopilotResponse.builder()
                .tripId(tripId)
                .analyzedMessageCount(analyzedMessageCount)
                .summary(summary)
                .keyDecisions(keyDecisions)
                .openQuestions(openQuestions)
                .actions(actions)
                .build();
    }

    private ProposedAction buildExpenseAction(
            RawProposedAction rawAction,
            Long currentUserId,
            Map<Long, String> memberNamesById
    ) {
        RawExpensePayload exp = rawAction.getExpense();
        if (exp == null || exp.getTitle() == null || exp.getTitle().isBlank() || exp.getAmount() == null) {
            return null;
        }

        BigDecimal roundedAmount = exp.getAmount().setScale(0, RoundingMode.HALF_UP);
        if (roundedAmount.compareTo(BigDecimal.ONE) < 0 || roundedAmount.compareTo(MAX_EXPENSE_AMOUNT) > 0) {
            return null;
        }

        String cleanTitle = truncate(exp.getTitle().trim(), 255);
        ExpenseCategory category = ExpenseCategory.fromDatabaseValue(exp.getCategory());

        Long resolvedPayerId = currentUserId;
        if (exp.getPaidByUserId() != null && memberNamesById != null && memberNamesById.containsKey(exp.getPaidByUserId())) {
            resolvedPayerId = exp.getPaidByUserId();
        }
        String payerName = (memberNamesById != null && resolvedPayerId != null)
                ? memberNamesById.getOrDefault(resolvedPayerId, "Thành viên")
                : "Bạn";

        String expenseDate = resolveExpenseDate(exp.getExpenseDate());
        String notes = exp.getNotes() != null && !exp.getNotes().isBlank()
                ? truncate(exp.getNotes().trim(), 500)
                : null;

        String actionTitle = (rawAction.getTitle() != null && !rawAction.getTitle().isBlank())
                ? rawAction.getTitle().trim()
                : "Ghi khoản chi: " + cleanTitle;

        return ProposedAction.builder()
                .type(ACTION_CREATE_EXPENSE)
                .title(actionTitle)
                .rationale(resolveRationale(rawAction.getRationale(), "Trích xuất khoản chi để chia đều cho cả nhóm."))
                .expense(ExpenseActionPayload.builder()
                        .title(cleanTitle)
                        .amount(roundedAmount)
                        .category(category.name())
                        .categoryLabel(category.getLabel())
                        .paidByUserId(resolvedPayerId)
                        .paidByName(payerName)
                        .splitMethod("EQUAL")
                        .expenseDate(expenseDate)
                        .notes(notes)
                        .build())
                .build();
    }

    private ProposedAction buildPollAction(RawProposedAction rawAction, Set<String> seenPollKeys) {
        RawPollPayload poll = rawAction.getPoll();
        if (poll == null || poll.getQuestion() == null || poll.getQuestion().isBlank() || poll.getOptions() == null) {
            return null;
        }

        String cleanQuestion = truncate(poll.getQuestion().trim(), 500);
        String questionKey = normalizeKey(cleanQuestion);
        if (seenPollKeys.contains(questionKey)) {
            return null;
        }

        List<String> cleanedOptions = new ArrayList<>();
        Set<String> seenOptLower = new HashSet<>();
        for (String opt : poll.getOptions()) {
            if (opt == null || opt.isBlank()) {
                continue;
            }
            String trimmed = truncate(opt.trim(), 255);
            if (seenOptLower.add(normalizeKey(trimmed))) {
                cleanedOptions.add(trimmed);
            }
            if (cleanedOptions.size() >= 8) {
                break;
            }
        }

        if (cleanedOptions.size() < 2) {
            return null;
        }

        seenPollKeys.add(questionKey);
        String actionTitle = (rawAction.getTitle() != null && !rawAction.getTitle().isBlank())
                ? rawAction.getTitle().trim()
                : "Tạo bình chọn: " + cleanQuestion;

        return ProposedAction.builder()
                .type(ACTION_CREATE_POLL)
                .title(actionTitle)
                .rationale(resolveRationale(rawAction.getRationale(), "Giúp cả nhóm biểu quyết nhanh thay vì bàn rời rạc."))
                .poll(PollActionPayload.builder()
                        .question(cleanQuestion)
                        .options(cleanedOptions)
                        .build())
                .build();
    }

    private ProposedAction buildChecklistAction(RawProposedAction rawAction, Set<String> seenChecklistKeys) {
        RawChecklistPayload item = rawAction.getChecklist();
        if (item == null || item.getName() == null || item.getName().isBlank()) {
            return null;
        }

        String cleanName = truncate(item.getName().trim(), 255);
        String key = normalizeKey(cleanName);
        if (!seenChecklistKeys.add(key)) {
            return null;
        }

        String category = normalizePackingCategory(item.getCategory());
        String actionTitle = (rawAction.getTitle() != null && !rawAction.getTitle().isBlank())
                ? rawAction.getTitle().trim()
                : "Thêm hành lý: " + cleanName;

        return ProposedAction.builder()
                .type(ACTION_ADD_CHECKLIST)
                .title(actionTitle)
                .rationale(resolveRationale(rawAction.getRationale(), "Tránh quên đồ dùng đã được nhắc trong cuộc trò chuyện."))
                .checklist(ChecklistActionPayload.builder()
                        .name(cleanName)
                        .category(category)
                        .build())
                .build();
    }

    private ProposedAction buildItineraryAction(
            RawProposedAction rawAction,
            int totalDays,
            Map<Long, PlaceDetailResponse> candidateById,
            Function<String, PlaceDetailResponse> placeResolver
    ) {
        RawItineraryPayload iti = rawAction.getItinerary();
        if (iti == null) {
            return null;
        }

        PlaceDetailResponse resolved = null;
        if (iti.getPlaceId() != null && candidateById != null) {
            resolved = candidateById.get(iti.getPlaceId());
        }

        if (resolved == null && placeResolver != null) {
            String query = (iti.getPlaceQuery() != null && !iti.getPlaceQuery().isBlank())
                    ? iti.getPlaceQuery().trim()
                    : (iti.getPlaceName() != null ? iti.getPlaceName().trim() : "");
            if (!query.isEmpty()) {
                resolved = placeResolver.apply(query);
            }
        }

        if (resolved == null || resolved.getPlaceId() == null) {
            return null;
        }

        int safeTotalDays = Math.max(1, totalDays);
        int dayNumber = iti.getDayNumber() != null ? iti.getDayNumber() : 1;
        dayNumber = Math.max(1, Math.min(safeTotalDays, dayNumber));

        String startTime = normalizeTimeHhMm(iti.getStartTime());
        String endTime = normalizeTimeHhMm(iti.getEndTime());
        if (startTime != null && endTime != null && endTime.compareTo(startTime) < 0) {
            endTime = null;
        }

        String provinceName = (resolved.getDestination() != null && resolved.getDestination().getName() != null)
                ? resolved.getDestination().getName()
                : null;
        String note = iti.getNote() != null && !iti.getNote().isBlank()
                ? truncate(iti.getNote().trim(), 500)
                : null;

        String actionTitle = (rawAction.getTitle() != null && !rawAction.getTitle().isBlank())
                ? rawAction.getTitle().trim()
                : "Thêm vào Ngày " + dayNumber + ": " + resolved.getName();

        return ProposedAction.builder()
                .type(ACTION_ADD_ITINERARY_ITEM)
                .title(actionTitle)
                .rationale(resolveRationale(rawAction.getRationale(), "Khớp với địa điểm thực tế trong hệ thống."))
                .itinerary(ItineraryActionPayload.builder()
                        .placeId(resolved.getPlaceId())
                        .placeName(resolved.getName())
                        .provinceName(provinceName)
                        .category(resolved.getCategory() != null ? resolved.getCategory() : "attraction")
                        .dayNumber(dayNumber)
                        .startTime(startTime)
                        .endTime(endTime)
                        .note(note)
                        .build())
                .build();
    }

    private PlaceDetailResponse resolvePlaceFromDatabase(String query, List<String> tripProvinceCodes) {
        if (placeRepository == null || query == null || query.isBlank()) {
            return null;
        }
        String cleanQuery = query.trim();
        try {
            if (tripProvinceCodes != null) {
                for (String code : tripProvinceCodes) {
                    List<PlaceProjection> matches = placeRepository.searchPlacesHybrid(
                            cleanQuery,
                            code,
                            null,
                            1,
                            false
                    );
                    if (matches != null && !matches.isEmpty()) {
                        return PlaceDetailResponse.fromProjection(matches.get(0));
                    }
                }
            }
            List<PlaceProjection> globalMatches = placeRepository.searchPlacesHybrid(
                    cleanQuery,
                    null,
                    null,
                    1,
                    false
            );
            if (globalMatches != null && !globalMatches.isEmpty()) {
                return PlaceDetailResponse.fromProjection(globalMatches.get(0));
            }
        } catch (Exception ex) {
            log.debug("Không tìm được địa điểm '{}' cho AI Chat Copilot: {}", cleanQuery, ex.getMessage());
        }
        return null;
    }

    private Map<Long, PlaceDetailResponse> loadCandidatePlaces(List<Destination> orderedDestinations) {
        Map<Long, PlaceDetailResponse> candidates = new LinkedHashMap<>();
        if (placeService == null || orderedDestinations == null || orderedDestinations.isEmpty()) {
            return candidates;
        }

        int perProvince = Math.max(6, (int) Math.ceil((double) MAX_CANDIDATE_PLACES / orderedDestinations.size()));
        for (Destination dest : orderedDestinations) {
            if (dest == null || dest.getProvinceCode() == null || candidates.size() >= MAX_CANDIDATE_PLACES) {
                continue;
            }
            try {
                Page<PlaceDetailResponse> found = placeService.getPlaces(
                        null,
                        dest.getProvinceCode(),
                        null,
                        null,
                        false,
                        PageRequest.of(0, perProvince)
                );
                for (PlaceDetailResponse p : found.getContent()) {
                    if (p != null && p.getPlaceId() != null && candidates.size() < MAX_CANDIDATE_PLACES) {
                        candidates.putIfAbsent(p.getPlaceId(), p);
                    }
                }
            } catch (Exception ex) {
                log.debug("Bỏ qua tải địa điểm ứng viên tỉnh {}: {}", dest.getProvinceCode(), ex.getMessage());
            }
        }
        return candidates;
    }

    private Map<Long, String> loadActiveMembers(Trip trip, User currentUser) {
        Map<Long, String> members = new LinkedHashMap<>();
        try {
            List<TripMember> active = tripMemberRepository.findByTripIdAndStatusWithUser(
                    trip.getTripId(),
                    TripSecurityService.STATUS_ACTIVE
            );
            if (active != null) {
                for (TripMember tm : active) {
                    if (tm != null && tm.getUser() != null && tm.getUser().getUserId() != null) {
                        members.put(tm.getUser().getUserId(), tm.getUser().getUsername());
                    }
                }
            }
        } catch (Exception ex) {
            log.debug("Không tải được danh sách thành viên cho AI Chat Copilot: {}", ex.getMessage());
        }

        if (trip.getOwner() != null && trip.getOwner().getUserId() != null) {
            members.putIfAbsent(trip.getOwner().getUserId(), trip.getOwner().getUsername());
        }
        if (currentUser != null && currentUser.getUserId() != null) {
            members.putIfAbsent(currentUser.getUserId(), currentUser.getUsername());
        }
        return members;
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

    private String buildUserPrompt(
            Trip trip,
            int totalDays,
            List<Destination> orderedDestinations,
            Map<Long, String> memberNamesById,
            User currentUser,
            List<TripMessage> textMessages,
            String instruction,
            List<ChecklistItem> existingChecklist,
            List<TripPoll> existingPolls,
            Map<Long, PlaceDetailResponse> candidateById
    ) {
        StringBuilder sb = new StringBuilder(3072);
        String routeLabel = orderedDestinations.isEmpty()
                ? "Việt Nam"
                : orderedDestinations.stream().map(Destination::getName).collect(Collectors.joining(" -> "));

        sb.append("THÔNG TIN CHUYẾN ĐI:\n");
        sb.append("- Tên: ").append(trip.getName()).append('\n');
        sb.append("- Tuyến điểm đến: ").append(routeLabel).append('\n');
        sb.append("- Thời gian: ").append(trip.getStartDate()).append(" đến ").append(trip.getEndDate())
                .append(" (").append(totalDays).append(" ngày)\n");
        sb.append("- Ngày hôm nay: ").append(LocalDate.now()).append('\n');
        sb.append("- NGƯỜI YÊU CẦU HIỆN TẠI: userId=").append(currentUser.getUserId())
                .append(" (").append(currentUser.getUsername()).append(")\n");

        sb.append("\nTHÀNH VIÊN NHÓM:\n");
        for (Map.Entry<Long, String> e : memberNamesById.entrySet()) {
            sb.append("- userId=").append(e.getKey()).append(" | tên=").append(e.getValue()).append('\n');
        }

        sb.append("\nĐỒ ĐÃ CÓ TRONG CHECKLIST (không gợi ý lại):\n");
        if (existingChecklist.isEmpty()) {
            sb.append("- (Trống)\n");
        } else {
            for (ChecklistItem item : existingChecklist) {
                if (item.getName() != null && !item.getName().isBlank()) {
                    sb.append("- ").append(item.getName().trim()).append('\n');
                }
            }
        }

        sb.append("\nBÌNH CHỌN ĐANG MỞ (không tạo trùng):\n");
        List<TripPoll> openPolls = existingPolls.stream()
                .filter(p -> p != null && TripPollService.STATUS_OPEN.equalsIgnoreCase(p.getStatus()))
                .toList();
        if (openPolls.isEmpty()) {
            sb.append("- (Không có)\n");
        } else {
            for (TripPoll p : openPolls) {
                sb.append("- ").append(p.getQuestion()).append('\n');
            }
        }

        sb.append("\nDANH SÁCH ĐỊA ĐIỂM GỢI Ý (ưu tiên dùng placeId nếu khớp):\n");
        if (candidateById.isEmpty()) {
            sb.append("- (Không có catalog sẵn — nếu cần thêm địa điểm hãy điền placeQuery ngắn gọn)\n");
        } else {
            for (PlaceDetailResponse p : candidateById.values()) {
                String prov = (p.getDestination() != null && p.getDestination().getName() != null)
                        ? p.getDestination().getName()
                        : "";
                sb.append("- placeId=").append(p.getPlaceId())
                        .append(" | ").append(p.getName())
                        .append(" | ").append(p.getCategory() != null ? p.getCategory() : "attraction");
                if (!prov.isBlank()) {
                    sb.append(" | ").append(prov);
                }
                sb.append('\n');
            }
        }

        sb.append("\nLỊCH SỬ TIN NHẮN NHÓM GẦN NHẤT (cũ -> mới):\n");
        if (textMessages.isEmpty()) {
            sb.append("- (Chưa có tin nhắn)\n");
        } else {
            for (TripMessage msg : textMessages) {
                String senderName = msg.getSender() != null ? msg.getSender().getUsername() : "Thành viên";
                Long senderId = msg.getSender() != null ? msg.getSender().getUserId() : null;
                sb.append('[').append(senderName);
                if (senderId != null) {
                    sb.append(" #").append(senderId);
                }
                sb.append("]: ").append(msg.getContent().trim().replace('\n', ' ')).append('\n');
            }
        }

        if (!instruction.isEmpty()) {
            sb.append("\nYÊU CẦU TRỰC TIẾP TỪ NGƯỜI DÙNG (ƯU TIÊN CAO NHẤT):\n");
            sb.append(instruction).append('\n');
        }

        return sb.toString();
    }

    private static int resolveMessageLimit(Integer requested) {
        if (requested == null) {
            return DEFAULT_MESSAGE_LIMIT;
        }
        return Math.max(MIN_MESSAGE_LIMIT, Math.min(MAX_MESSAGE_LIMIT, requested));
    }

    private static int resolveTotalDays(Trip trip) {
        if (trip.getStartDate() == null || trip.getEndDate() == null) {
            return 1;
        }
        long diff = ChronoUnit.DAYS.between(trip.getStartDate(), trip.getEndDate()) + 1;
        return (int) Math.max(1, diff);
    }

    private static String resolveExpenseDate(String rawDate) {
        if (rawDate != null && !rawDate.isBlank()) {
            try {
                return LocalDate.parse(rawDate.trim()).toString();
            } catch (Exception ignored) {
                // fallback sang ngày hiện tại
            }
        }
        return LocalDate.now().toString();
    }

    private static String normalizeTimeHhMm(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        Matcher matcher = TIME_HH_MM.matcher(raw.trim());
        if (!matcher.find()) {
            return null;
        }
        int hour = Integer.parseInt(matcher.group(1));
        int minute = Integer.parseInt(matcher.group(2));
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
            return null;
        }
        return LocalTime.of(hour, minute).format(TIME_FORMAT);
    }

    private static String normalizePackingCategory(String raw) {
        if (raw == null || raw.isBlank()) {
            return "Cá nhân";
        }
        return switch (raw.trim().toLowerCase(Locale.ROOT)) {
            case "thời tiết" -> "Thời tiết";
            case "trang phục" -> "Trang phục";
            case "giấy tờ" -> "Giấy tờ";
            case "y tế" -> "Y tế";
            case "đồ điện tử" -> "Đồ điện tử";
            default -> "Cá nhân";
        };
    }

    private static List<String> sanitizeShortList(List<String> input, int maxSize) {
        if (input == null || input.isEmpty()) {
            return List.of();
        }
        List<String> cleaned = new ArrayList<>();
        for (String item : input) {
            if (item != null && !item.isBlank()) {
                cleaned.add(item.trim());
                if (cleaned.size() >= maxSize) {
                    break;
                }
            }
        }
        return cleaned;
    }

    private static String resolveRationale(String raw, String fallback) {
        return (raw != null && !raw.isBlank()) ? raw.trim() : fallback;
    }

    private static String normalizeKey(String text) {
        return text == null ? "" : text.trim().toLowerCase(Locale.ROOT);
    }

    private static String truncate(String text, int maxLen) {
        if (text == null || text.length() <= maxLen) {
            return text;
        }
        return text.substring(0, maxLen).trim();
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawAiChatCopilotOutput {
        private String summary;
        private List<String> keyDecisions;
        private List<String> openQuestions;
        private List<RawProposedAction> actions;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawProposedAction {
        private String type;
        private String title;
        private String rationale;
        private RawExpensePayload expense;
        private RawPollPayload poll;
        private RawChecklistPayload checklist;
        private RawItineraryPayload itinerary;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawExpensePayload {
        private String title;
        private BigDecimal amount;
        private String category;
        private Long paidByUserId;
        private String expenseDate;
        private String notes;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawPollPayload {
        private String question;
        private List<String> options;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawChecklistPayload {
        private String name;
        private String category;
    }

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    static class RawItineraryPayload {
        private Long placeId;
        private String placeName;
        private String placeQuery;
        private Integer dayNumber;
        private String startTime;
        private String endTime;
        private String note;
    }
}
