package com.travel.planner.controller;

import com.travel.planner.dto.CreatePollRequest;
import com.travel.planner.dto.TripPollResponse;
import com.travel.planner.dto.VotePollRequest;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.TripPollService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/trips/{tripId}/polls")
@RequiredArgsConstructor
@Tag(name = "Trip Polls", description = "Quản lý bình chọn (single-choice) trong chuyến đi")
public class TripPollController {

    private final TripPollService tripPollService;

    @GetMapping
    @Operation(summary = "Lấy danh sách cuộc bình chọn và thống kê phiếu bầu của chuyến đi")
    public ResponseEntity<List<TripPollResponse>> getPolls(
            @PathVariable("tripId") Long tripId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(tripPollService.getPolls(tripId, currentUser.getUser()));
    }

    @PostMapping
    @Operation(summary = "Tạo cuộc bình chọn mới trong chuyến đi")
    public ResponseEntity<TripPollResponse> createPoll(
            @PathVariable("tripId") Long tripId,
            @Valid @RequestBody CreatePollRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        TripPollResponse created = tripPollService.createPoll(tripId, request, currentUser.getUser());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/{pollId}/vote")
    @Operation(summary = "Bình chọn hoặc đổi lựa chọn trong cuộc bình chọn")
    public ResponseEntity<TripPollResponse> vote(
            @PathVariable("tripId") Long tripId,
            @PathVariable("pollId") Long pollId,
            @Valid @RequestBody VotePollRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(tripPollService.vote(tripId, pollId, request, currentUser.getUser()));
    }

    @DeleteMapping("/{pollId}/vote")
    @Operation(summary = "Hủy lựa chọn đã bình chọn của thành viên hiện tại")
    public ResponseEntity<TripPollResponse> unvote(
            @PathVariable("tripId") Long tripId,
            @PathVariable("pollId") Long pollId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(tripPollService.unvote(tripId, pollId, currentUser.getUser()));
    }

    @PatchMapping("/{pollId}/close")
    @Operation(summary = "Đóng bình chọn")
    public ResponseEntity<TripPollResponse> closePoll(
            @PathVariable("tripId") Long tripId,
            @PathVariable("pollId") Long pollId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(tripPollService.closePoll(tripId, pollId, currentUser.getUser()));
    }

    @DeleteMapping("/{pollId}")
    @Operation(summary = "Xóa bình chọn")
    public ResponseEntity<Map<String, String>> deletePoll(
            @PathVariable("tripId") Long tripId,
            @PathVariable("pollId") Long pollId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        tripPollService.deletePoll(tripId, pollId, currentUser.getUser());
        return ResponseEntity.ok(Map.of("message", "Xóa bình chọn thành công."));
    }
}
