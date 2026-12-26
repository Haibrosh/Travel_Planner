package com.travel.planner.controller;

import com.travel.planner.dto.ChangePasswordRequest;
import com.travel.planner.dto.NotificationPreferencesDto;
import com.travel.planner.dto.UpdateProfileRequest;
import com.travel.planner.dto.UserProfileResponse;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequestMapping({"/api/v1/users", "/api/users"})
@RequiredArgsConstructor
@Tag(name = "Users", description = "Quản lý hồ sơ cá nhân, ảnh đại diện, mật khẩu và cài đặt tài khoản")
public class UserController {

    private final UserService userService;

    @GetMapping("/me")
    @Operation(summary = "Lấy thông tin hồ sơ tài khoản đang đăng nhập")
    public ResponseEntity<UserProfileResponse> getMyProfile(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(userService.getMyProfile(currentUser != null ? currentUser.getUser() : null));
    }

    @PutMapping("/me")
    @Operation(summary = "Cập nhật họ tên hiển thị, tên đăng nhập, email và ảnh đại diện")
    public ResponseEntity<UserProfileResponse> updateMyProfile(
            @Valid @RequestBody UpdateProfileRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                userService.updateMyProfile(request, currentUser != null ? currentUser.getUser() : null)
        );
    }

    @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Tải lên ảnh đại diện mới cho tài khoản đang đăng nhập")
    public ResponseEntity<UserProfileResponse> uploadMyAvatar(
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                userService.uploadMyAvatar(file, currentUser != null ? currentUser.getUser() : null)
        );
    }

    @PutMapping("/me/password")
    @Operation(summary = "Đổi mật khẩu tài khoản đang đăng nhập")
    public ResponseEntity<Map<String, String>> changeMyPassword(
            @Valid @RequestBody ChangePasswordRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        userService.changeMyPassword(request, currentUser != null ? currentUser.getUser() : null);
        return ResponseEntity.ok(Map.of("message", "Đã đổi mật khẩu thành công."));
    }

    @PutMapping("/me/notification-preferences")
    @Operation(summary = "Lưu tùy chọn bật/tắt nhóm thông báo của tài khoản")
    public ResponseEntity<UserProfileResponse> updateNotificationPreferences(
            @RequestBody NotificationPreferencesDto request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        return ResponseEntity.ok(
                userService.updateNotificationPreferences(request, currentUser != null ? currentUser.getUser() : null)
        );
    }

    @DeleteMapping("/me")
    @Operation(summary = "Xóa vĩnh viễn tài khoản đang đăng nhập")
    public ResponseEntity<Map<String, String>> deleteMyAccount(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        userService.deleteMyAccount(currentUser != null ? currentUser.getUser() : null);
        return ResponseEntity.ok(Map.of("message", "Đã xóa tài khoản thành công."));
    }
}
