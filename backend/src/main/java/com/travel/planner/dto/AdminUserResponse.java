package com.travel.planner.dto;

import com.travel.planner.model.User;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * DTO trả về thông tin người dùng trong trang quản trị (không bao gồm mật khẩu).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Thông tin tài khoản người dùng dành cho quản trị viên")
public class AdminUserResponse {

    @Schema(description = "ID người dùng", example = "1")
    private Long userId;

    @Schema(description = "Email đăng nhập", example = "user@travel.com")
    private String email;

    @Schema(description = "Tên hiển thị", example = "traveler")
    private String username;

    @Schema(description = "Vai trò hệ thống", example = "ROLE_USER")
    private String role;

    @Schema(description = "Ảnh đại diện")
    private String avatarUrl;

    @Schema(description = "Trạng thái bị khóa (true = bị khóa, false = hoạt động)", example = "false")
    private Boolean isLocked;

    @Schema(description = "Trạng thái dạng chuỗi: ACTIVE hoặc LOCKED", example = "ACTIVE")
    private String status;

    @Schema(description = "Thời điểm tạo tài khoản")
    private LocalDateTime createdAt;

    @Schema(description = "Thời điểm cập nhật gần nhất")
    private LocalDateTime updatedAt;

    public static AdminUserResponse fromEntity(User user) {
        if (user == null) {
            return null;
        }
        boolean locked = Boolean.TRUE.equals(user.getIsLocked());
        String resolvedRole = (user.getRole() == null || user.getRole().isBlank())
                ? "ROLE_USER"
                : user.getRole();
        return AdminUserResponse.builder()
                .userId(user.getUserId())
                .email(user.getEmail())
                .username(user.getUsername())
                .role(resolvedRole)
                .avatarUrl(user.getAvatarUrl())
                .isLocked(locked)
                .status(locked ? "LOCKED" : "ACTIVE")
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .build();
    }
}
