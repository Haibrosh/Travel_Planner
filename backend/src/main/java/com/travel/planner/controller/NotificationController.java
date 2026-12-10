package com.travel.planner.controller;

import com.travel.planner.dto.NotificationListResponse;
import com.travel.planner.dto.NotificationResponse;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.NotificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * REST API quản lý thông báo chuyến đi cho /my-trips tại '/api/v1/notifications'.
 */
@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
@Tag(name = "Notifications", description = "Quản lý thông báo cập nhật chuyến đi cho /my-trips")
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    @Operation(
            summary = "Lấy danh sách thông báo và số chưa đọc theo từng chuyến đi",
            description = "Trả về danh sách thông báo của người dùng hiện tại kèm totalUnread và unreadByTripId."
    )
    public ResponseEntity<NotificationListResponse> getNotifications(
            @Parameter(description = "Lọc theo ID chuyến đi (tùy chọn)", example = "10")
            @RequestParam(value = "tripId", required = false) Long tripId,
            @Parameter(description = "Chỉ lấy thông báo chưa đọc", example = "false")
            @RequestParam(value = "unreadOnly", required = false, defaultValue = "false") Boolean unreadOnly,
            @Parameter(description = "Số lượng tối đa (mặc định 50, tối đa 200)", example = "50")
            @RequestParam(value = "limit", required = false, defaultValue = "50") Integer limit,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(notificationService.getNotifications(
                currentUser != null ? currentUser.getUser() : null,
                tripId,
                unreadOnly,
                limit
        ));
    }

    @PatchMapping("/{id}/read")
    @Operation(summary = "Đánh dấu một thông báo là đã đọc")
    public ResponseEntity<NotificationResponse> markAsRead(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(notificationService.markAsRead(
                id,
                currentUser != null ? currentUser.getUser() : null
        ));
    }

    @PatchMapping("/trips/{tripId}/read-all")
    @Operation(summary = "Đánh dấu tất cả thông báo của một chuyến đi là đã đọc")
    public ResponseEntity<Map<String, Object>> markAllAsReadForTrip(
            @PathVariable("tripId") Long tripId,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        int markedCount = notificationService.markAllAsReadForTrip(
                tripId,
                currentUser != null ? currentUser.getUser() : null
        );
        return ResponseEntity.ok(Map.of(
                "tripId", tripId,
                "markedCount", markedCount,
                "message", "Đã đánh dấu tất cả thông báo của chuyến đi là đã đọc."
        ));
    }

    @PatchMapping("/read-all")
    @Operation(summary = "Đánh dấu tất cả thông báo của người dùng là đã đọc")
    public ResponseEntity<Map<String, Object>> markAllAsRead(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        int markedCount = notificationService.markAllAsRead(
                currentUser != null ? currentUser.getUser() : null
        );
        return ResponseEntity.ok(Map.of(
                "markedCount", markedCount,
                "message", "Đã đánh dấu tất cả thông báo là đã đọc."
        ));
    }
}
