package com.travel.planner.controller;

import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.dto.PlaceNearbyResponse;
import com.travel.planner.dto.PlaceSearchResponse;
import com.travel.planner.service.PlaceService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
// Map song song: FE (explore.service.ts) goi /api/v1/places, giu /api/places de khong vo client cu
@RequestMapping({"/api/v1/places", "/api/places"})
@RequiredArgsConstructor
@Tag(name = "Places", description = "APIs địa điểm du lịch")
public class PlaceController {

    private final PlaceService placeService;

    @GetMapping
    @Operation(summary = "Tìm kiếm & lọc danh sách địa điểm", description = "Mặc định sắp xếp theo ranking_score DESC, hỗ trợ lọc theo tỉnh, category, tâm gần ngày (nearLat/nearLon/radiusMeters), loại trừ placeId đã chọn, tìm theo tên/địa chỉ và phân trang.")
    public ResponseEntity<Page<PlaceDetailResponse>> getPlaces(
            @Parameter(description = "Từ khóa tìm kiếm tên hoặc địa chỉ địa điểm", example = "Chợ Bến Thành") @RequestParam(value = "keyword", required = false) String keyword,
            @Parameter(description = "Alias của keyword", hidden = true) @RequestParam(value = "q", required = false) String q,
            @Parameter(description = "Mã tỉnh hoặc slug", example = "79") @RequestParam(value = "destinationId", required = false) String destinationId,
            @Parameter(description = "Danh mục lọc", example = "restaurant") @RequestParam(value = "category", required = false) String category,
            @Parameter(description = "Sắp xếp: 'ranking_desc' (mặc định), 'rating_desc' hoặc 'name_asc'", example = "ranking_desc") @RequestParam(value = "sort", required = false) String sort,
            @Parameter(description = "Chỉ trả ảnh an toàn bản quyền (wikimedia_commons)") @RequestParam(value = "safePhotoOnly", required = false) Boolean safePhotoOnly,
            @Parameter(description = "Vĩ độ tâm ưu tiên gần ngày") @RequestParam(value = "nearLat", required = false) Double nearLat,
            @Parameter(description = "Kinh độ tâm ưu tiên gần ngày") @RequestParam(value = "nearLon", required = false) Double nearLon,
            @Parameter(description = "Bán kính lọc quanh tâm (mét, mặc định 15000, tối đa 60000)") @RequestParam(value = "radiusMeters", required = false) Integer radiusMeters,
            @Parameter(description = "Danh sách placeId cần loại trừ (phân cách bằng dấu phẩy)") @RequestParam(value = "excludeIds", required = false) List<Long> excludeIds,
            Pageable pageable) {
        String searchTerm = (keyword != null && !keyword.trim().isEmpty()) ? keyword : q;
        return ResponseEntity.ok(placeService.getPlaces(
                searchTerm,
                destinationId,
                category,
                sort,
                safePhotoOnly,
                nearLat,
                nearLon,
                radiusMeters,
                excludeIds,
                pageable
        ));
    }

    @GetMapping("/search")
    @Operation(summary = "Tìm kiếm địa điểm Hybrid (Trigram + Ranking Score)", description = "Kết hợp độ tương đồng text trigram và ranking score để trả về kết quả autocomplete tối ưu nhất.")
    public ResponseEntity<PlaceSearchResponse> searchPlaces(
            @Parameter(description = "Từ khóa tìm kiếm (tối thiểu 2 ký tự)", example = "bảo tàng", required = true) @RequestParam("q") String q,
            @Parameter(description = "Mã tỉnh để lọc phạm vi (optional)", example = "79") @RequestParam(value = "provinceCode", required = false) String provinceCode,
            @Parameter(description = "Mã tỉnh alias (optional)", hidden = true) @RequestParam(value = "province_code", required = false) String provinceCodeSnake,
            @Parameter(description = "Danh mục lọc (optional)", example = "attraction") @RequestParam(value = "category", required = false) String category,
            @Parameter(description = "Số lượng tối đa (mặc định 10, tối đa 30)", example = "10") @RequestParam(value = "limit", required = false, defaultValue = "10") Integer limit,
            @Parameter(description = "Chỉ trả ảnh an toàn bản quyền (wikimedia_commons)") @RequestParam(value = "safePhotoOnly", required = false) Boolean safePhotoOnly) {
        String finalProvince = (provinceCode != null && !provinceCode.trim().isEmpty()) ? provinceCode : provinceCodeSnake;
        return ResponseEntity.ok(placeService.searchPlacesHybrid(q, finalProvince, category, limit, safePhotoOnly));
    }

    @GetMapping("/nearby")
    @Operation(summary = "Tìm địa điểm lân cận theo tọa độ (GiST Index && ST_Expand + ST_DWithin)", description = "Tìm các địa điểm trong bán kính radiusMeters xung quanh tọa độ (lat, lon), sắp xếp theo ranking và khoảng cách.")
    public ResponseEntity<PlaceNearbyResponse> getNearbyPlaces(
            @Parameter(description = "Vĩ độ WGS84", example = "10.779365", required = true) @RequestParam("lat") Double lat,
            @Parameter(description = "Kinh độ WGS84", example = "106.692281", required = true) @RequestParam("lon") Double lon,
            @Parameter(description = "Bán kính tính theo mét (mặc định 2000m, tối đa 20000m)", example = "2000") @RequestParam(value = "radiusMeters", required = false, defaultValue = "2000") Integer radiusMeters,
            @Parameter(description = "Alias bán kính (optional)", hidden = true) @RequestParam(value = "radius_meters", required = false) Integer radiusMetersSnake,
            @Parameter(description = "Danh mục lọc (optional)", example = "attraction") @RequestParam(value = "category", required = false) String category,
            @Parameter(description = "Loại trừ placeId trung tâm (optional)", example = "101584") @RequestParam(value = "excludePlaceId", required = false) Long excludePlaceId,
            @Parameter(description = "Alias loại trừ placeId (optional)", hidden = true) @RequestParam(value = "exclude_place_id", required = false) Long excludePlaceIdSnake,
            @Parameter(description = "Số lượng tối đa (mặc định 15, tối đa 50)", example = "15") @RequestParam(value = "limit", required = false, defaultValue = "15") Integer limit,
            @Parameter(description = "Chỉ trả ảnh an toàn bản quyền (wikimedia_commons)") @RequestParam(value = "safePhotoOnly", required = false) Boolean safePhotoOnly) {
        Integer finalRadius = radiusMetersSnake != null ? radiusMetersSnake : radiusMeters;
        Long finalExclude = excludePlaceIdSnake != null ? excludePlaceIdSnake : excludePlaceId;
        return ResponseEntity.ok(placeService.findNearbyPlaces(lat, lon, finalRadius, category, finalExclude, limit, safePhotoOnly));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Lấy chi tiết 1 địa điểm theo ID (kèm ranking & bài viết Wikipedia)", description = "Trả về thông tin chi tiết địa điểm kèm phân rã điểm ranking và bài viết Wikipedia tóm tắt nếu có.")
    public ResponseEntity<PlaceDetailResponse> getPlaceById(
            @PathVariable("id") Long id,
            @Parameter(description = "Chỉ trả ảnh an toàn bản quyền (wikimedia_commons)") @RequestParam(value = "safePhotoOnly", required = false) Boolean safePhotoOnly) {
        return ResponseEntity.ok(placeService.getPlaceById(id, safePhotoOnly));
    }
}
