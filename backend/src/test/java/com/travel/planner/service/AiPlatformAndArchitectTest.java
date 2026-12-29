package com.travel.planner.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.travel.planner.dto.AiAuditAndPackResponse;
import com.travel.planner.dto.AiChatCopilotResponse;
import com.travel.planner.dto.AiItineraryDraftResponse;
import com.travel.planner.dto.DestinationSummaryResponse;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.model.Destination;
import com.travel.planner.model.Trip;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AiPlatformAndArchitectTest {

    private HttpServer mockServer;
    private String mockBaseUrl;
    private AtomicReference<String> lastApiKeyHeader;

    @BeforeEach
    void setUp() throws Exception {
        lastApiKeyHeader = new AtomicReference<>("");
        mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);

        // Model chính giả lập quá tải 503 để test cơ chế tự động chuyển sang model dự phòng
        mockServer.createContext("/v1beta/models/primary-busy:generateContent", exchange -> {
            byte[] body = "{\"error\":{\"code\":503,\"message\":\"Busy\"}}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(503, body.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });

        // Model dự phòng trả kèm thought block + JSON có fence để kiểm chứng lọc thought & strip fence
        mockServer.createContext("/v1beta/models/fallback-fast:generateContent", exchange -> {
            lastApiKeyHeader.set(exchange.getRequestHeaders().getFirst("x-goog-api-key"));
            String geminiJson = """
                    {
                      "candidates": [
                        {
                          "content": {
                            "parts": [
                              { "thought": true, "text": "Internal reasoning should be ignored" },
                              { "text": "```json\\n{\\"summary\\":\\"Hành trình biển và phố cổ\\",\\"days\\":[]}\\n```" }
                            ]
                          }
                        }
                      ]
                    }
                    """;
            byte[] body = geminiJson.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });

        mockServer.start();
        mockBaseUrl = "http://127.0.0.1:" + mockServer.getAddress().getPort();
    }

    @AfterEach
    void tearDown() {
        if (mockServer != null) {
            mockServer.stop(0);
        }
    }

    @Test
    void aiGatewayFallsBackOn503SkipsThoughtBlocksAndEnforcesRateLimit() {
        Clock fixedClock = Clock.fixed(Instant.parse("2026-12-28T05:00:00Z"), ZoneOffset.UTC);
        AiGatewayService gateway = new AiGatewayService(
                RestClient.create(),
                new ObjectMapper(),
                "test-secret-header-key",
                mockBaseUrl,
                "models/primary-busy",
                "fallback-fast",
                2,
                fixedClock
        );

        AiItineraryArchitectService.RawAiItineraryOutput out1 = gateway.generateStructuredJson(
                99L,
                "System prompt",
                "User prompt 1",
                AiItineraryArchitectService.RawAiItineraryOutput.class
        );
        assertThat(lastApiKeyHeader.get()).isEqualTo("test-secret-header-key");
        assertThat(out1.getSummary()).isEqualTo("Hành trình biển và phố cổ");

        // Lần gọi thứ 2 trong cùng cửa sổ 60s vẫn hợp lệ (max = 2)
        gateway.generateRawJsonText(99L, "System", "User prompt 2");

        // Lần gọi thứ 3 vượt ngưỡng 2 lần/phút -> ném 429 TOO_MANY_REQUESTS
        assertThatThrownBy(() -> gateway.generateRawJsonText(99L, "System", "User prompt 3"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
    }

    @Test
    void architectServiceDropsHallucinatedAndDuplicatePlacesAndRepairsOverlappingTimes() {
        AiItineraryArchitectService service = new AiItineraryArchitectService(
                null, null, null, null, null, null, null, null, null, null
        );

        Destination daNang = Destination.builder().provinceCode("48").name("Đà Nẵng").slug("da-nang").build();
        Trip trip = Trip.builder()
                .tripId(55L)
                .destination(daNang)
                .name("Đà Nẵng 2 ngày")
                .startDate(LocalDate.of(2026, 12, 29))
                .endDate(LocalDate.of(2026, 12, 30))
                .build();

        Map<Long, PlaceDetailResponse> catalog = new LinkedHashMap<>();
        catalog.put(101L, PlaceDetailResponse.builder()
                .placeId(101L)
                .name("Bãi biển Mỹ Khê")
                .category("attraction")
                .destination(DestinationSummaryResponse.builder().provinceCode("48").name("Đà Nẵng").build())
                .rating(new BigDecimal("4.7"))
                .build());
        catalog.put(102L, PlaceDetailResponse.builder()
                .placeId(102L)
                .name("Hải sản Bé Mặn")
                .category("restaurant")
                .destination(DestinationSummaryResponse.builder().provinceCode("48").name("Đà Nẵng").build())
                .rating(new BigDecimal("4.4"))
                .build());

        AiItineraryArchitectService.RawAiStop validFirst = new AiItineraryArchitectService.RawAiStop();
        validFirst.setPlaceId(101L);
        validFirst.setStartTime("08:30");
        validFirst.setEndTime("11:00");
        validFirst.setReason("Tắm biển buổi sáng sớm");

        AiItineraryArchitectService.RawAiStop hallucinated = new AiItineraryArchitectService.RawAiStop();
        hallucinated.setPlaceId(999999L); // Không có trong catalog -> phải bị loại bỏ
        hallucinated.setStartTime("11:15");
        hallucinated.setEndTime("12:00");

        AiItineraryArchitectService.RawAiStop overlappingTime = new AiItineraryArchitectService.RawAiStop();
        overlappingTime.setPlaceId(102L);
        overlappingTime.setStartTime("10:15"); // Bị trùng với 11:00 của điểm trước -> phải tự dời sang >= 11:30
        overlappingTime.setEndTime("10:45");
        overlappingTime.setReason("Ăn trưa hải sản tươi");

        AiItineraryArchitectService.RawAiStop duplicate = new AiItineraryArchitectService.RawAiStop();
        duplicate.setPlaceId(101L); // Trùng ID đã dùng -> phải bị loại bỏ

        AiItineraryArchitectService.RawAiDay day1 = new AiItineraryArchitectService.RawAiDay();
        day1.setDayNumber(1);
        day1.setProvinceName("Đà Nẵng");
        day1.setThemeTitle("Ngày 1: Biển xanh & Hải sản");
        day1.setStops(List.of(validFirst, hallucinated, overlappingTime, duplicate));

        AiItineraryArchitectService.RawAiItineraryOutput raw = new AiItineraryArchitectService.RawAiItineraryOutput();
        raw.setSummary("Lịch trình tối ưu dọc bờ biển Đà Nẵng.");
        raw.setDays(List.of(day1));

        AiItineraryDraftResponse draft = service.validateAndEnrichDraft(
                trip,
                AiItineraryArchitectService.SCOPE_ALL_DAYS,
                List.of(1, 2),
                List.of(daNang),
                8 * 60 + 30,
                catalog,
                raw
        );

        assertThat(draft.getDays()).hasSize(1);
        AiItineraryDraftResponse.DraftDay enrichedDay = draft.getDays().get(0);
        assertThat(enrichedDay.getThemeTitle()).isEqualTo("Biển xanh & Hải sản");
        assertThat(enrichedDay.getStops()).hasSize(2);
        assertThat(enrichedDay.getStops().get(0).getPlaceId()).isEqualTo(101L);
        assertThat(enrichedDay.getStops().get(0).getStartTime()).isEqualTo("08:30");
        assertThat(enrichedDay.getStops().get(0).getEndTime()).isEqualTo("11:00");

        // Điểm thứ 2 được tự động lùi giờ sang 11:30 (11:00 + 30 phút đệm) và kết thúc sau giờ bắt đầu
        assertThat(enrichedDay.getStops().get(1).getPlaceId()).isEqualTo(102L);
        assertThat(enrichedDay.getStops().get(1).getStartTime()).isEqualTo("11:30");
        assertThat(enrichedDay.getStops().get(1).getEndTime()).isEqualTo("12:45");
    }

    @Test
    void tripAuditServiceClampsScoresValidatesRefsAndDeduplicatesChecklist() {
        AiTripAuditService auditService = new AiTripAuditService(
                null, null, null, null, null, null, null
        );

        AiTripAuditService.RawScores rawScores = new AiTripAuditService.RawScores();
        rawScores.setPace(125);       // phải clamp về 100
        rawScores.setWeatherFit(-10); // phải clamp về 0
        rawScores.setTimingLogic(80);

        AiTripAuditService.RawFinding validFinding = new AiTripAuditService.RawFinding();
        validFinding.setSeverity("high");
        validFinding.setDayNumber(2);
        validFinding.setPlaceId(101L);
        validFinding.setTitle("Mưa to vào buổi chiều Ngày 2");
        validFinding.setDetail("Khả năng mưa 80% lúc tham quan ngoài trời.");

        AiTripAuditService.RawFinding badRefFinding = new AiTripAuditService.RawFinding();
        badRefFinding.setSeverity("unknown_level");
        badRefFinding.setDayNumber(99);       // ngoài tổng số ngày -> null
        badRefFinding.setPlaceId(999999L);    // không thuộc chuyến đi -> null
        badRefFinding.setTitle("Nhận xét chung");
        badRefFinding.setDetail("Nên mang giày thể thao.");

        AiTripAuditService.RawPackingItem existingDup = new AiTripAuditService.RawPackingItem();
        existingDup.setName("  áo mưa gọn  "); // trùng đồ đã có -> phải loại
        existingDup.setCategory("Thời tiết");
        existingDup.setPriority("ESSENTIAL");

        AiTripAuditService.RawPackingItem recItem = new AiTripAuditService.RawPackingItem();
        recItem.setName("Sạc dự phòng");
        recItem.setCategory("Đồ điện tử");
        recItem.setReason("Di chuyển ngoài trời cả ngày.");
        recItem.setPriority("RECOMMENDED");

        AiTripAuditService.RawPackingItem essentialItem = new AiTripAuditService.RawPackingItem();
        essentialItem.setName("Giày chống trượt");
        essentialItem.setCategory("UnknownCat"); // fallback -> "Cá nhân"
        essentialItem.setReason("Đi đường đèo ẩm ướt.");
        essentialItem.setPriority("ESSENTIAL");

        AiTripAuditService.RawPackingItem selfDup = new AiTripAuditService.RawPackingItem();
        selfDup.setName("sạc dự phòng"); // trùng ngay trong gợi ý -> phải loại
        selfDup.setCategory("Đồ điện tử");
        selfDup.setPriority("ESSENTIAL");

        AiTripAuditService.RawAiAuditOutput raw = new AiTripAuditService.RawAiAuditOutput();
        raw.setOverallScore(null); // fallback = round((100 + 0 + 80) / 3) = 60
        raw.setScores(rawScores);
        raw.setSummary("Lịch trình cần điều chỉnh tránh mưa chiều Ngày 2.");
        raw.setFindings(List.of(validFinding, badRefFinding));
        raw.setPackingSuggestions(List.of(existingDup, recItem, essentialItem, selfDup));

        AiAuditAndPackResponse res = auditService.validateAndNormalizeAudit(
                24L,
                3,
                java.util.Set.of(101L),
                java.util.Set.of("áo mưa gọn"),
                List.of(),
                raw
        );

        assertThat(res.getOverallScore()).isEqualTo(60);
        assertThat(res.getScores().getPace()).isEqualTo(100);
        assertThat(res.getScores().getWeatherFit()).isEqualTo(0);
        assertThat(res.getScores().getTimingLogic()).isEqualTo(80);
        assertThat(res.isWeatherIncluded()).isFalse();

        assertThat(res.getFindings()).hasSize(2);
        assertThat(res.getFindings().get(0).getSeverity()).isEqualTo("HIGH");
        assertThat(res.getFindings().get(0).getDayNumber()).isEqualTo(2);
        assertThat(res.getFindings().get(0).getPlaceId()).isEqualTo(101L);
        assertThat(res.getFindings().get(1).getSeverity()).isEqualTo("TIP");
        assertThat(res.getFindings().get(1).getDayNumber()).isNull();
        assertThat(res.getFindings().get(1).getPlaceId()).isNull();

        assertThat(res.getPackingSuggestions()).hasSize(2);
        assertThat(res.getPackingSuggestions().get(0).getName()).isEqualTo("Giày chống trượt");
        assertThat(res.getPackingSuggestions().get(0).getPriority()).isEqualTo("ESSENTIAL");
        assertThat(res.getPackingSuggestions().get(0).getCategory()).isEqualTo("Cá nhân");
        assertThat(res.getPackingSuggestions().get(1).getName()).isEqualTo("Sạc dự phòng");
        assertThat(res.getPackingSuggestions().get(1).getPriority()).isEqualTo("RECOMMENDED");
    }

    @Test
    void chatCopilotNormalizesValidActionsDropsDuplicatesAndHallucinatedPlaces() {
        AiChatCopilotService copilot = new AiChatCopilotService(
                null, null, null, null, null, null, null, null, null
        );

        Map<Long, String> members = new LinkedHashMap<>();
        members.put(1L, "hai");
        members.put(2L, "minh");

        Map<Long, PlaceDetailResponse> catalog = new LinkedHashMap<>();
        catalog.put(101L, PlaceDetailResponse.builder()
                .placeId(101L)
                .name("Bãi biển Mỹ Khê")
                .category("attraction")
                .destination(DestinationSummaryResponse.builder().provinceCode("48").name("Đà Nẵng").build())
                .build());

        // 1. CREATE_EXPENSE hợp lệ + payer ngoài nhóm -> fallback về currentUserId (1L)
        AiChatCopilotService.RawExpensePayload expOk = new AiChatCopilotService.RawExpensePayload();
        expOk.setTitle("Lẩu gà lá é");
        expOk.setAmount(new BigDecimal("600000.4"));
        expOk.setCategory("ăn uống");
        expOk.setPaidByUserId(999L);
        expOk.setExpenseDate("2026-12-28");
        AiChatCopilotService.RawProposedAction actExpOk = new AiChatCopilotService.RawProposedAction();
        actExpOk.setType("CREATE_EXPENSE");
        actExpOk.setExpense(expOk);

        // 2. CREATE_EXPENSE số tiền <= 0 -> bị loại
        AiChatCopilotService.RawExpensePayload expZero = new AiChatCopilotService.RawExpensePayload();
        expZero.setTitle("Không hợp lệ");
        expZero.setAmount(BigDecimal.ZERO);
        AiChatCopilotService.RawProposedAction actExpBad = new AiChatCopilotService.RawProposedAction();
        actExpBad.setType("CREATE_EXPENSE");
        actExpBad.setExpense(expZero);

        // 3. CREATE_POLL trùng câu hỏi đang mở -> bị loại
        AiChatCopilotService.RawPollPayload pollDup = new AiChatCopilotService.RawPollPayload();
        pollDup.setQuestion("  Đi đâu tối nay?  ");
        pollDup.setOptions(List.of("Chợ đêm", "Phố đi bộ"));
        AiChatCopilotService.RawProposedAction actPollDup = new AiChatCopilotService.RawProposedAction();
        actPollDup.setType("CREATE_POLL");
        actPollDup.setPoll(pollDup);

        // 4. CREATE_POLL dưới 2 lựa chọn hợp lệ -> bị loại
        AiChatCopilotService.RawPollPayload pollShort = new AiChatCopilotService.RawPollPayload();
        pollShort.setQuestion("Chốt xe đi sáng mai");
        pollShort.setOptions(List.of("7h", "7H", "  "));
        AiChatCopilotService.RawProposedAction actPollShort = new AiChatCopilotService.RawProposedAction();
        actPollShort.setType("CREATE_POLL");
        actPollShort.setPoll(pollShort);

        // 5. CREATE_POLL hợp lệ có dedupe options
        AiChatCopilotService.RawPollPayload pollOk = new AiChatCopilotService.RawPollPayload();
        pollOk.setQuestion("Sáng mai xuất phát mấy giờ?");
        pollOk.setOptions(List.of("07:00", "08:00", "07:00", "08:30"));
        AiChatCopilotService.RawProposedAction actPollOk = new AiChatCopilotService.RawProposedAction();
        actPollOk.setType("CREATE_POLL");
        actPollOk.setPoll(pollOk);

        // 6. ADD_CHECKLIST trùng đồ đã có -> bị loại
        AiChatCopilotService.RawChecklistPayload chkDup = new AiChatCopilotService.RawChecklistPayload();
        chkDup.setName("Kem chống nắng");
        chkDup.setCategory("Cá nhân");
        AiChatCopilotService.RawProposedAction actChkDup = new AiChatCopilotService.RawProposedAction();
        actChkDup.setType("ADD_CHECKLIST");
        actChkDup.setChecklist(chkDup);

        // 7. ADD_CHECKLIST hợp lệ với category lạ -> fallback "Cá nhân"
        AiChatCopilotService.RawChecklistPayload chkOk = new AiChatCopilotService.RawChecklistPayload();
        chkOk.setName("Áo mưa bộ");
        chkOk.setCategory("Khác lạ");
        AiChatCopilotService.RawProposedAction actChkOk = new AiChatCopilotService.RawProposedAction();
        actChkOk.setType("ADD_CHECKLIST");
        actChkOk.setChecklist(chkOk);

        // 8. ADD_ITINERARY_ITEM dùng placeId thật + clamp dayNumber (9 -> 3)
        AiChatCopilotService.RawItineraryPayload itiCatalog = new AiChatCopilotService.RawItineraryPayload();
        itiCatalog.setPlaceId(101L);
        itiCatalog.setDayNumber(9);
        itiCatalog.setStartTime("16:00");
        itiCatalog.setEndTime("15:00"); // endTime < startTime -> null
        AiChatCopilotService.RawProposedAction actItiCatalog = new AiChatCopilotService.RawProposedAction();
        actItiCatalog.setType("ADD_ITINERARY_ITEM");
        actItiCatalog.setItinerary(itiCatalog);

        // 9. ADD_ITINERARY_ITEM dùng placeQuery được resolver tìm thấy
        AiChatCopilotService.RawItineraryPayload itiQuery = new AiChatCopilotService.RawItineraryPayload();
        itiQuery.setPlaceQuery("Cầu Rồng");
        itiQuery.setDayNumber(2);
        itiQuery.setStartTime("20:00");
        itiQuery.setEndTime("21:30");
        AiChatCopilotService.RawProposedAction actItiQuery = new AiChatCopilotService.RawProposedAction();
        actItiQuery.setType("ADD_ITINERARY_ITEM");
        actItiQuery.setItinerary(itiQuery);

        // 10. ADD_ITINERARY_ITEM địa điểm bịa không tìm thấy -> bị loại
        AiChatCopilotService.RawItineraryPayload itiFake = new AiChatCopilotService.RawItineraryPayload();
        itiFake.setPlaceQuery("Địa điểm không tồn tại XYZ");
        itiFake.setDayNumber(1);
        AiChatCopilotService.RawProposedAction actItiFake = new AiChatCopilotService.RawProposedAction();
        actItiFake.setType("ADD_ITINERARY_ITEM");
        actItiFake.setItinerary(itiFake);

        AiChatCopilotService.RawAiChatCopilotOutput raw = new AiChatCopilotService.RawAiChatCopilotOutput();
        raw.setSummary("Nhóm đã chốt ăn tối lẩu gà và đang chọn giờ xuất phát sáng mai.");
        raw.setKeyDecisions(List.of("Ăn tối lẩu gà lá é"));
        raw.setOpenQuestions(List.of("Giờ khởi hành sáng mai"));
        raw.setActions(List.of(
                actExpOk, actExpBad, actPollDup, actPollShort, actPollOk,
                actChkDup, actChkOk, actItiCatalog, actItiQuery, actItiFake
        ));

        AiChatCopilotResponse res = copilot.validateAndNormalize(
                24L,
                6,
                3,
                1L,
                members,
                java.util.Set.of("kem chống nắng"),
                java.util.Set.of("đi đâu tối nay?"),
                catalog,
                q -> "Cầu Rồng".equals(q)
                        ? PlaceDetailResponse.builder()
                        .placeId(202L)
                        .name("Cầu Rồng")
                        .category("attraction")
                        .destination(DestinationSummaryResponse.builder().provinceCode("48").name("Đà Nẵng").build())
                        .build()
                        : null,
                raw
        );

        assertThat(res.getAnalyzedMessageCount()).isEqualTo(6);
        assertThat(res.getActions()).hasSize(5);

        assertThat(res.getActions().get(0).getType()).isEqualTo("CREATE_EXPENSE");
        assertThat(res.getActions().get(0).getExpense().getAmount()).isEqualByComparingTo("600000");
        assertThat(res.getActions().get(0).getExpense().getCategory()).isEqualTo("FOOD");
        assertThat(res.getActions().get(0).getExpense().getPaidByUserId()).isEqualTo(1L);
        assertThat(res.getActions().get(0).getExpense().getPaidByName()).isEqualTo("hai");

        assertThat(res.getActions().get(1).getType()).isEqualTo("CREATE_POLL");
        assertThat(res.getActions().get(1).getPoll().getOptions()).containsExactly("07:00", "08:00", "08:30");

        assertThat(res.getActions().get(2).getType()).isEqualTo("ADD_CHECKLIST");
        assertThat(res.getActions().get(2).getChecklist().getName()).isEqualTo("Áo mưa bộ");
        assertThat(res.getActions().get(2).getChecklist().getCategory()).isEqualTo("Cá nhân");

        assertThat(res.getActions().get(3).getType()).isEqualTo("ADD_ITINERARY_ITEM");
        assertThat(res.getActions().get(3).getItinerary().getPlaceId()).isEqualTo(101L);
        assertThat(res.getActions().get(3).getItinerary().getDayNumber()).isEqualTo(3);
        assertThat(res.getActions().get(3).getItinerary().getEndTime()).isNull();

        assertThat(res.getActions().get(4).getType()).isEqualTo("ADD_ITINERARY_ITEM");
        assertThat(res.getActions().get(4).getItinerary().getPlaceId()).isEqualTo(202L);
        assertThat(res.getActions().get(4).getItinerary().getPlaceName()).isEqualTo("Cầu Rồng");
    }
}
