package com.travel.planner.controller;

import com.travel.planner.dto.AddFriendToTripRequest;
import com.travel.planner.dto.CollaboratorResponse;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.FriendService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips")
@RequiredArgsConstructor
@Tag(name = "Trip Collaborators", description = "Thêm nhanh bạn bè vào nhóm chuyến đi")
public class TripFriendInviteController {

    private final FriendService friendService;

    @PostMapping("/{tripId}/collaborators/friends")
    @Operation(summary = "Chủ chuyến đi (OWNER) thêm trực tiếp 1 người bạn vào nhóm mà không cần gửi link mời")
    public ResponseEntity<CollaboratorResponse> addFriendToTrip(
            @PathVariable("tripId") Long tripId,
            @Valid @RequestBody AddFriendToTripRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                friendService.addFriendToTrip(
                        tripId,
                        request.getFriendUserId(),
                        currentUser != null ? currentUser.getUser() : null
                )
        );
    }
}
