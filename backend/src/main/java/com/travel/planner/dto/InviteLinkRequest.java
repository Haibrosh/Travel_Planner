package com.travel.planner.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO tùy chọn khi chủ chuyến đi tạo link mời cộng tác.
 * Mặc định role là COLLABORATOR nếu không truyền.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InviteLinkRequest {
    @Size(max = 30, message = "Vai trò mời (role) không được vượt quá 30 ký tự")
    private String role;
}
