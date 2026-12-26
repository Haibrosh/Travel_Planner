package com.travel.planner.controller;

import com.travel.planner.dto.FriendRequestsOverviewResponse;
import com.travel.planner.dto.FriendUserDto;
import com.travel.planner.dto.SendFriendRequestDto;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.FriendService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping({"/api/v1/friends", "/api/friends"})
@RequiredArgsConstructor
@Tag(name = "Friends", description = "Quản lý danh sách bạn bè và lời mời kết bạn")
public class FriendController {

    private final FriendService friendService;

    @GetMapping
    @Operation(summary = "Lấy danh sách bạn bè đã kết nối của người dùng hiện tại")
    public ResponseEntity<List<FriendUserDto>> listFriends(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                friendService.listFriends(currentUser != null ? currentUser.getUser() : null)
        );
    }

    @GetMapping("/requests")
    @Operation(summary = "Lấy danh sách lời mời kết bạn đến và đã gửi")
    public ResponseEntity<FriendRequestsOverviewResponse> getFriendRequests(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                friendService.getFriendRequests(currentUser != null ? currentUser.getUser() : null)
        );
    }

    @GetMapping("/search")
    @Operation(summary = "Tìm kiếm người dùng theo tên hiển thị, username hoặc email để kết bạn")
    public ResponseEntity<List<FriendUserDto>> searchUsers(
            @RequestParam(value = "q", defaultValue = "") String query,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                friendService.searchUsers(query, currentUser != null ? currentUser.getUser() : null)
        );
    }

    @PostMapping("/requests")
    @Operation(summary = "Gửi lời mời kết bạn tới một người dùng")
    public ResponseEntity<FriendUserDto> sendFriendRequest(
            @Valid @RequestBody SendFriendRequestDto request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                friendService.sendFriendRequest(
                        request.getTargetUserId(),
                        currentUser != null ? currentUser.getUser() : null
                )
        );
    }

    @PostMapping("/requests/{friendshipId}/accept")
    @Operation(summary = "Chấp nhận lời mời kết bạn đến")
    public ResponseEntity<FriendUserDto> acceptFriendRequest(
            @PathVariable("friendshipId") Long friendshipId,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                friendService.acceptFriendRequest(
                        friendshipId,
                        currentUser != null ? currentUser.getUser() : null
                )
        );
    }

    @DeleteMapping("/requests/{friendshipId}")
    @Operation(summary = "Từ chối lời mời kết bạn đến hoặc thu hồi lời mời đã gửi")
    public ResponseEntity<Map<String, String>> cancelOrDeclineRequest(
            @PathVariable("friendshipId") Long friendshipId,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        friendService.cancelOrDeclineRequest(
                friendshipId,
                currentUser != null ? currentUser.getUser() : null
        );
        return ResponseEntity.ok(Map.of("message", "Đã xóa lời mời kết bạn."));
    }

    @DeleteMapping("/{friendUserId}")
    @Operation(summary = "Hủy kết bạn với một người dùng")
    public ResponseEntity<Map<String, String>> removeFriend(
            @PathVariable("friendUserId") Long friendUserId,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        friendService.removeFriend(
                friendUserId,
                currentUser != null ? currentUser.getUser() : null
        );
        return ResponseEntity.ok(Map.of("message", "Đã hủy kết bạn."));
    }
}
