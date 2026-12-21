package com.travel.planner.controller;

import com.travel.planner.dto.AdminPlaceRequest;
import com.travel.planner.dto.AdminStatsResponse;
import com.travel.planner.dto.AdminUserResponse;
import com.travel.planner.dto.AdminUserStatusRequest;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.service.AdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Chức năng: Bộ REST API Quản trị hệ thống tại '/api/v1/admin' (chỉ cho phép ROLE_ADMIN truy cập).
 */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin", description = "Các API quản trị hệ thống (chỉ cho phép ROLE_ADMIN truy cập)")
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/stats")
    @Operation(
            summary = "Thống kê tổng quan hệ thống",
            description = "Trả về tổng số users (active/locked), tổng số trips, tổng số places và destinations."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Lấy thống kê thành công"),
            @ApiResponse(responseCode = "401", description = "Chưa đăng nhập hoặc JWT không hợp lệ"),
            @ApiResponse(responseCode = "403", description = "Không có quyền ROLE_ADMIN")
    })
    public ResponseEntity<AdminStatsResponse> getStats() {
        return ResponseEntity.ok(adminService.getStats());
    }

    @GetMapping("/users")
    @Operation(
            summary = "Lấy danh sách tài khoản người dùng",
            description = "Hỗ trợ tìm kiếm theo email/username, lọc theo role hoặc trạng thái khóa (isLocked) và phân trang."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Lấy danh sách người dùng thành công"),
            @ApiResponse(responseCode = "401", description = "Chưa đăng nhập hoặc JWT không hợp lệ"),
            @ApiResponse(responseCode = "403", description = "Không có quyền ROLE_ADMIN")
    })
    public ResponseEntity<Page<AdminUserResponse>> getUsers(
            @Parameter(description = "Từ khóa tìm kiếm theo email hoặc username", example = "travel")
            @RequestParam(value = "keyword", required = false) String keyword,
            @Parameter(description = "Lọc theo vai trò (VD: ROLE_USER hoặc ROLE_ADMIN)", example = "ROLE_USER")
            @RequestParam(value = "role", required = false) String role,
            @Parameter(description = "Lọc theo trạng thái khóa (true/false)", example = "false")
            @RequestParam(value = "isLocked", required = false) Boolean isLocked,
            @ParameterObject
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(adminService.getUsers(keyword, role, isLocked, pageable));
    }

    @PatchMapping("/users/{id}/status")
    @Operation(
            summary = "Khóa hoặc mở khóa tài khoản người dùng",
            description = "Cập nhật trạng thái isLocked (true = khóa, false = mở khóa) hoặc status (LOCKED/ACTIVE) cho tài khoản theo ID."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Cập nhật trạng thái tài khoản thành công"),
            @ApiResponse(responseCode = "400", description = "Dữ liệu không hợp lệ hoặc tự khóa chính mình"),
            @ApiResponse(responseCode = "401", description = "Chưa đăng nhập hoặc JWT không hợp lệ"),
            @ApiResponse(responseCode = "403", description = "Không có quyền ROLE_ADMIN"),
            @ApiResponse(responseCode = "404", description = "Không tìm thấy người dùng")
    })
    public ResponseEntity<AdminUserResponse> updateUserStatus(
            @Parameter(description = "ID của tài khoản người dùng", example = "2")
            @PathVariable("id") Long id,
            @Valid @RequestBody AdminUserStatusRequest request,
            @Parameter(hidden = true) @AuthenticationPrincipal CustomUserDetails currentAdmin
    ) {
        return ResponseEntity.ok(adminService.updateUserStatus(
                id,
                request,
                currentAdmin != null ? currentAdmin.getUser() : null
        ));
    }

    @PostMapping("/places")
    @Operation(
            summary = "Thêm mới thủ công địa điểm",
            description = "Tạo mới địa điểm vào analytics.places_v2 kèm điểm ranking mặc định."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Thêm mới địa điểm thành công"),
            @ApiResponse(responseCode = "400", description = "Dữ liệu đầu vào không hợp lệ"),
            @ApiResponse(responseCode = "401", description = "Chưa đăng nhập hoặc JWT không hợp lệ"),
            @ApiResponse(responseCode = "403", description = "Không có quyền ROLE_ADMIN"),
            @ApiResponse(responseCode = "404", description = "Không tìm thấy tỉnh/thành phố")
    })
    public ResponseEntity<PlaceDetailResponse> createPlace(@Valid @RequestBody AdminPlaceRequest request) {
        PlaceDetailResponse created = adminService.createPlace(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/places/{id}")
    @Operation(
            summary = "Cập nhật thông tin địa điểm",
            description = "Cập nhật thông tin và tọa độ hình học cho địa điểm trong analytics.places_v2 theo ID."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Cập nhật địa điểm thành công"),
            @ApiResponse(responseCode = "400", description = "Dữ liệu đầu vào không hợp lệ"),
            @ApiResponse(responseCode = "401", description = "Chưa đăng nhập hoặc JWT không hợp lệ"),
            @ApiResponse(responseCode = "403", description = "Không có quyền ROLE_ADMIN"),
            @ApiResponse(responseCode = "404", description = "Không tìm thấy địa điểm hoặc tỉnh/thành phố")
    })
    public ResponseEntity<PlaceDetailResponse> updatePlace(
            @Parameter(description = "ID của địa điểm", example = "101584")
            @PathVariable("id") Long id,
            @Valid @RequestBody AdminPlaceRequest request
    ) {
        return ResponseEntity.ok(adminService.updatePlace(id, request));
    }

    @DeleteMapping("/places/{id}")
    @Operation(
            summary = "Xóa thủ công địa điểm",
            description = "Xóa địa điểm khỏi analytics.places_v2 theo ID (từ chối nếu địa điểm đang được dùng trong lịch trình)."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Xóa địa điểm thành công"),
            @ApiResponse(responseCode = "401", description = "Chưa đăng nhập hoặc JWT không hợp lệ"),
            @ApiResponse(responseCode = "403", description = "Không có quyền ROLE_ADMIN"),
            @ApiResponse(responseCode = "404", description = "Không tìm thấy địa điểm"),
            @ApiResponse(responseCode = "409", description = "Địa điểm đang được sử dụng trong lịch trình")
    })
    public ResponseEntity<Map<String, String>> deletePlace(
            @Parameter(description = "ID của địa điểm", example = "101584")
            @PathVariable("id") Long id
    ) {
        adminService.deletePlace(id);
        return ResponseEntity.ok(Map.of("message", "Xóa địa điểm thành công."));
    }
}
