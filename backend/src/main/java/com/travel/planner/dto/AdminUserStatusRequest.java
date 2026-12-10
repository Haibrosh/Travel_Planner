package com.travel.planner.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO yêu cầu khóa hoặc mở khóa tài khoản người dùng từ Admin.
 * Hỗ trợ gửi theo boolean {@code isLocked} (hoặc {@code locked}) hoặc chuỗi {@code status} ("LOCKED" / "ACTIVE").
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Yêu cầu thay đổi trạng thái khóa/mở khóa tài khoản người dùng")
public class AdminUserStatusRequest {

    @JsonAlias({"locked"})
    @Schema(description = "true để khóa tài khoản, false để mở khóa tài khoản", example = "true")
    private Boolean isLocked;

    @Size(max = 20, message = "Trạng thái (status) không được vượt quá 20 ký tự")
    @Schema(description = "Trạng thái thay thế tùy chọn: LOCKED hoặc ACTIVE", example = "LOCKED", allowableValues = {"ACTIVE", "LOCKED"})
    private String status;
}
