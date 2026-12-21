package com.travel.planner.controller;

import com.travel.planner.dto.SendMessageRequest;
import com.travel.planner.dto.TripMessageResponse;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.TripChatService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.security.Principal;

@RestController
@RequiredArgsConstructor
@Tag(name = "Trip Chat", description = "Quản lý tin nhắn chat trong chuyến đi (REST + WebSocket STOMP)")
public class TripChatController {

    private final TripChatService tripChatService;

    @GetMapping("/api/v1/trips/{tripId}/messages")
    @Operation(summary = "Lấy lịch sử tin nhắn của chuyến đi (phân trang, mới nhất trước)")
    public ResponseEntity<Page<TripMessageResponse>> getMessages(
            @PathVariable("tripId") Long tripId,
            @PageableDefault(size = 30) Pageable pageable,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(
                tripChatService.getMessages(tripId, pageable, currentUser.getUser()));
    }

    @PostMapping("/api/v1/trips/{tripId}/messages")
    @Operation(summary = "Gửi tin nhắn vào chuyến đi qua REST (tự động broadcast real-time qua WebSocket)")
    public ResponseEntity<TripMessageResponse> sendMessageRest(
            @PathVariable("tripId") Long tripId,
            @Valid @RequestBody SendMessageRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        TripMessageResponse created = tripChatService.sendMessage(tripId, request, currentUser.getUser());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping(value = "/api/v1/trips/{tripId}/messages/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload ảnh và gửi tin nhắn dạng IMAGE vào chuyến đi")
    public ResponseEntity<TripMessageResponse> sendImageMessage(
            @PathVariable("tripId") Long tripId,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        TripMessageResponse created = tripChatService.sendImageMessage(tripId, file, currentUser.getUser());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    /**
     * Client gửi tin nhắn qua STOMP destination: /app/trips/{tripId}/chat.
     * Server lưu DB và broadcast tới /topic/trips/{tripId}.
     */
    @MessageMapping("/trips/{tripId}/chat")
    public void sendMessageWs(
            @DestinationVariable("tripId") Long tripId,
            @Valid @Payload SendMessageRequest request,
            Principal principal) {
        User currentUser = extractUserFromPrincipal(principal);
        tripChatService.sendMessage(tripId, request, currentUser);
    }

    private User extractUserFromPrincipal(Principal principal) {
        if (principal instanceof Authentication auth
                && auth.getPrincipal() instanceof CustomUserDetails userDetails) {
            return userDetails.getUser();
        }
        throw new AccessDeniedException("Bạn cần xác thực WebSocket hợp lệ để gửi tin nhắn.");
    }
}
