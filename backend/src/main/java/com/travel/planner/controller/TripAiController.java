package com.travel.planner.controller;

import com.travel.planner.dto.AiApplyItineraryRequest;
import com.travel.planner.dto.AiAuditAndPackResponse;
import com.travel.planner.dto.AiChatCopilotRequest;
import com.travel.planner.dto.AiChatCopilotResponse;
import com.travel.planner.dto.AiGenerateItineraryRequest;
import com.travel.planner.dto.AiItineraryDraftResponse;
import com.travel.planner.dto.AiStatusResponse;
import com.travel.planner.dto.ItineraryItemResponse;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.AiChatCopilotService;
import com.travel.planner.service.AiItineraryArchitectService;
import com.travel.planner.service.AiTripAuditService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping({"/api/v1", "/api"})
@RequiredArgsConstructor
@Tag(name = "Trip AI Assistant", description = "Nền tảng AI & Kiến trúc sư hành trình đa tỉnh (Chặng 4)")
public class TripAiController {

    private final AiItineraryArchitectService aiItineraryArchitectService;
    private final AiTripAuditService aiTripAuditService;
    private final AiChatCopilotService aiChatCopilotService;

    @GetMapping("/ai/status")
    @Operation(summary = "Kiểm tra trạng thái sẵn sàng của nền tảng AI trên máy chủ")
    public ResponseEntity<AiStatusResponse> getAiStatus() {
        return ResponseEntity.ok(aiItineraryArchitectService.getAiStatus());
    }

    @PostMapping("/trips/{tripId}/ai/generate-itinerary")
    @Operation(summary = "Sinh bản nháp lịch trình đa tỉnh bằng AI (100% địa điểm thật từ places_v2)")
    public ResponseEntity<AiItineraryDraftResponse> generateItineraryDraft(
            @PathVariable("tripId") Long tripId,
            @Valid @RequestBody(required = false) AiGenerateItineraryRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                aiItineraryArchitectService.generateItineraryDraft(
                        tripId,
                        request,
                        currentUser != null ? currentUser.getUser() : null
                )
        );
    }

    @PostMapping("/trips/{tripId}/ai/apply-itinerary")
    @Operation(summary = "Áp dụng hàng loạt bản nháp lịch trình AI đã duyệt vào chuyến đi trong 1 giao dịch")
    public ResponseEntity<List<ItineraryItemResponse>> applyItineraryDraft(
            @PathVariable("tripId") Long tripId,
            @Valid @RequestBody AiApplyItineraryRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                aiItineraryArchitectService.applyItineraryDraft(
                        tripId,
                        request,
                        currentUser != null ? currentUser.getUser() : null
                )
        );
    }

    @PostMapping("/trips/{tripId}/ai/audit-and-pack")
    @Operation(summary = "Chấm điểm độ hợp lý hành trình và gợi ý checklist hành lý theo thời tiết & địa hình")
    public ResponseEntity<AiAuditAndPackResponse> auditAndPack(
            @PathVariable("tripId") Long tripId,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                aiTripAuditService.auditAndSuggestPacking(
                        tripId,
                        currentUser != null ? currentUser.getUser() : null
                )
        );
    }

    @PostMapping("/trips/{tripId}/ai/chat-copilot")
    @Operation(summary = "AI Thư ký nhóm: tóm tắt chat và đề xuất tạo chi phí, bình chọn, hành lý, điểm lịch trình")
    public ResponseEntity<AiChatCopilotResponse> analyzeChatCopilot(
            @PathVariable("tripId") Long tripId,
            @Valid @RequestBody(required = false) AiChatCopilotRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                aiChatCopilotService.analyzeChat(
                        tripId,
                        request,
                        currentUser != null ? currentUser.getUser() : null
                )
        );
    }
}
