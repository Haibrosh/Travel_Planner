package com.travel.planner.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO thống kê tổng quan hệ thống dành cho Admin.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Thống kê tổng quan hệ thống (users, trips, places)")
public class AdminStatsResponse {

    @Schema(description = "Tổng số tài khoản người dùng", example = "120")
    private long totalUsers;

    @Schema(description = "Số tài khoản đang hoạt động (chưa bị khóa)", example = "115")
    private long activeUsers;

    @Schema(description = "Số tài khoản đang bị khóa", example = "5")
    private long lockedUsers;

    @Schema(description = "Tổng số chuyến đi đã được tạo", example = "340")
    private long totalTrips;

    @Schema(description = "Tổng số địa điểm du lịch trong hệ thống", example = "35516")
    private long totalPlaces;

    @Schema(description = "Tổng số tỉnh/thành phố điểm đến", example = "34")
    private long totalDestinations;
}
