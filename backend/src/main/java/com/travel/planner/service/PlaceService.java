package com.travel.planner.service;

import com.travel.planner.dto.MapCenterResponse;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.dto.PlaceNearbyResponse;
import com.travel.planner.dto.PlaceSearchResponse;
import com.travel.planner.repository.PlaceProjection;
import com.travel.planner.repository.PlaceRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class PlaceService {

    private final PlaceRepository placeRepository;

    @Value("${app.places.safe-photo-only:false}")
    private boolean defaultSafePhotoOnly;

    @Transactional(readOnly = true)
    public PlaceDetailResponse getPlaceById(Long id) {
        return getPlaceById(id, null);
    }

    @Transactional(readOnly = true)
    public PlaceDetailResponse getPlaceById(Long id, Boolean safePhotoOnly) {
        boolean effectiveSafePhotoOnly = resolveSafePhotoOnly(safePhotoOnly);
        return placeRepository.findPlaceDetailById(id, effectiveSafePhotoOnly)
                .map(PlaceDetailResponse::fromProjection)
                .orElseGet(() -> placeRepository.findById(id)
                        .map(entity -> {
                            PlaceDetailResponse response = PlaceDetailResponse.fromEntity(entity);
                            if (effectiveSafePhotoOnly && !"wikimedia_commons".equals(entity.getPhotoSource())) {
                                response.setPhotoUrl(null);
                                response.setPhotoSource(null);
                                response.setPhotoAttribution(null);
                            }
                            return response;
                        })
                        .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy địa điểm với ID: " + id)));
    }

    @Transactional(readOnly = true)
    public Page<PlaceDetailResponse> getPlaces(
            String keyword,
            String destinationId,
            String category,
            String sortParam,
            Pageable pageable
    ) {
        return getPlaces(keyword, destinationId, category, sortParam, null, pageable);
    }

    @Transactional(readOnly = true)
    public Page<PlaceDetailResponse> getPlaces(
            String keyword,
            String destinationId,
            String category,
            String sortParam,
            Boolean safePhotoOnly,
            Pageable pageable
    ) {
        return getPlaces(
                keyword,
                destinationId,
                category,
                sortParam,
                safePhotoOnly,
                null,
                null,
                null,
                null,
                pageable
        );
    }

    @Transactional(readOnly = true)
    public Page<PlaceDetailResponse> getPlaces(
            String keyword,
            String destinationId,
            String category,
            String sortParam,
            Boolean safePhotoOnly,
            Double nearLat,
            Double nearLon,
            Integer radiusMeters,
            List<Long> excludeIds,
            Pageable pageable
    ) {
        String cleanKeyword = (keyword != null && !keyword.trim().isEmpty()) ? keyword.trim() : null;
        String cleanDestinationId = (destinationId != null && !destinationId.trim().isEmpty()) ? destinationId.trim() : null;
        String cleanCategory = normalizeCategory(category);
        String cleanSort = resolveSortParam(sortParam, pageable);

        if ((nearLat != null) != (nearLon != null)) {
            throw new IllegalArgumentException("Cần truyền đầy đủ nearLat và nearLon.");
        }

        boolean hasNear = (nearLat != null && nearLon != null);
        double safeNearLat = 0.0;
        double safeNearLon = 0.0;
        int safeRadius = 15000;
        if (hasNear) {
            validateLatitude(nearLat, "nearLat");
            validateLongitude(nearLon, "nearLon");
            safeNearLat = nearLat;
            safeNearLon = nearLon;
            safeRadius = (radiusMeters != null && radiusMeters > 0)
                    ? Math.min(Math.max(radiusMeters, 1000), 60000)
                    : 15000;
        }

        List<Long> cleanExcludeIds = (excludeIds == null)
                ? List.of()
                : excludeIds.stream()
                        .filter(id -> id != null && id > 0)
                        .distinct()
                        .limit(300)
                        .toList();
        boolean hasExcludeIds = !cleanExcludeIds.isEmpty();
        List<Long> safeExcludeIds = hasExcludeIds ? cleanExcludeIds : List.of(-1L);

        int page = pageable != null ? Math.max(0, pageable.getPageNumber()) : 0;
        int rawSize = (pageable != null && pageable.getPageSize() > 0) ? pageable.getPageSize() : 20;
        int size = Math.min(rawSize, 50);
        Pageable finalPageable = PageRequest.of(page, size);

        Page<PlaceProjection> placePage = placeRepository.searchPlaces(
                cleanKeyword,
                cleanDestinationId,
                cleanCategory,
                cleanSort,
                resolveSafePhotoOnly(safePhotoOnly),
                hasNear,
                safeNearLat,
                safeNearLon,
                safeRadius,
                hasExcludeIds,
                safeExcludeIds,
                finalPageable
        );

        return placePage.map(PlaceDetailResponse::fromProjection);
    }

    private void validateLatitude(Double value, String name) {
        if (value == null || !Double.isFinite(value) || value < -90.0 || value > 90.0) {
            throw new IllegalArgumentException("Vĩ độ (" + name + ") phải nằm trong khoảng [-90, 90].");
        }
    }

    private void validateLongitude(Double value, String name) {
        if (value == null || !Double.isFinite(value) || value < -180.0 || value > 180.0) {
            throw new IllegalArgumentException("Kinh độ (" + name + ") phải nằm trong khoảng [-180, 180].");
        }
    }

    @Transactional(readOnly = true)
    public PlaceSearchResponse searchPlacesHybrid(String q, String provinceCode, String category, Integer limit) {
        return searchPlacesHybrid(q, provinceCode, category, limit, null);
    }

    @Transactional(readOnly = true)
    public PlaceSearchResponse searchPlacesHybrid(String q, String provinceCode, String category, Integer limit, Boolean safePhotoOnly) {
        if (q == null || q.trim().length() < 2) {
            throw new IllegalArgumentException("Từ khóa tìm kiếm (q) phải có độ dài tối thiểu 2 ký tự.");
        }

        String cleanQ = q.trim();
        String cleanProvince = (provinceCode != null && !provinceCode.trim().isEmpty()) ? provinceCode.trim() : null;
        String cleanCategory = normalizeCategory(category);
        int finalLimit = (limit != null && limit > 0) ? Math.min(limit, 30) : 10;

        List<PlaceDetailResponse> items = placeRepository.searchPlacesHybrid(
                        cleanQ, cleanProvince, cleanCategory, finalLimit, resolveSafePhotoOnly(safePhotoOnly))
                .stream()
                .map(PlaceDetailResponse::fromProjection)
                .toList();

        return PlaceSearchResponse.builder()
                .query(cleanQ)
                .provinceCode(cleanProvince)
                .category(cleanCategory)
                .items(items)
                .build();
    }

    @Transactional(readOnly = true)
    public PlaceNearbyResponse findNearbyPlaces(Double lat, Double lon, Integer radiusMeters, String category, Long excludePlaceId, Integer limit) {
        return findNearbyPlaces(lat, lon, radiusMeters, category, excludePlaceId, limit, null);
    }

    @Transactional(readOnly = true)
    public PlaceNearbyResponse findNearbyPlaces(Double lat, Double lon, Integer radiusMeters, String category, Long excludePlaceId, Integer limit, Boolean safePhotoOnly) {
        if (lat == null || lat < -90.0 || lat > 90.0) {
            throw new IllegalArgumentException("Vĩ độ (lat) phải nằm trong khoảng [-90, 90].");
        }
        if (lon == null || lon < -180.0 || lon > 180.0) {
            throw new IllegalArgumentException("Kinh độ (lon) phải nằm trong khoảng [-180, 180].");
        }

        int finalRadius = (radiusMeters != null && radiusMeters > 0) ? Math.min(radiusMeters, 20000) : 2000;
        String cleanCategory = normalizeCategory(category);
        int finalLimit = (limit != null && limit > 0) ? Math.min(limit, 50) : 15;

        List<PlaceDetailResponse> items = placeRepository.findNearbyPlaces(
                        lat, lon, finalRadius, cleanCategory, excludePlaceId, finalLimit, resolveSafePhotoOnly(safePhotoOnly))
                .stream()
                .map(PlaceDetailResponse::fromProjection)
                .toList();

        return PlaceNearbyResponse.builder()
                .center(MapCenterResponse.builder().lat(lat).lon(lon).build())
                .radiusMeters(finalRadius)
                .category(cleanCategory)
                .items(items)
                .build();
    }

    @Transactional(readOnly = true)
    public List<PlaceDetailResponse> getRecommendations(String provinceSlugOrCode, String category, Integer limit, Integer offset) {
        return getRecommendations(provinceSlugOrCode, category, limit, offset, null);
    }

    @Transactional(readOnly = true)
    public List<PlaceDetailResponse> getRecommendations(String provinceSlugOrCode, String category, Integer limit, Integer offset, Boolean safePhotoOnly) {
        String cleanCategory = (category != null && !category.trim().isEmpty()) ? category.trim() : "attraction";
        int finalLimit = (limit != null && limit > 0) ? Math.min(limit, 50) : 10;
        int finalOffset = (offset != null && offset >= 0) ? offset : 0;

        return placeRepository.findRecommendations(
                        provinceSlugOrCode, cleanCategory, finalLimit, finalOffset, resolveSafePhotoOnly(safePhotoOnly))
                .stream()
                .map(PlaceDetailResponse::fromProjection)
                .toList();
    }

    private boolean resolveSafePhotoOnly(Boolean safePhotoOnly) {
        return safePhotoOnly != null ? safePhotoOnly : defaultSafePhotoOnly;
    }

    private String resolveSortParam(String sortParam, Pageable pageable) {
        if (sortParam != null && !sortParam.trim().isEmpty()) {
            String s = sortParam.trim().toLowerCase();
            if ("name_asc".equals(s) || "name,asc".equals(s)) {
                return "name_asc";
            }
            if ("name_desc".equals(s) || "name,desc".equals(s)) {
                return "name_desc";
            }
            if ("rating_asc".equals(s) || "rating,asc".equals(s)) {
                return "rating_asc";
            }
            if ("rating_desc".equals(s) || "rating,desc".equals(s) || "rating".equals(s)) {
                return "rating_desc";
            }
            if ("ranking_desc".equals(s) || "ranking,desc".equals(s) || "popular".equals(s)) {
                return "ranking_desc";
            }
        }

        if (pageable != null && pageable.getSort().isSorted()) {
            Sort.Order order = pageable.getSort().iterator().next();
            String prop = order.getProperty().toLowerCase();
            boolean isAsc = order.isAscending();
            if (prop.contains("name")) {
                return isAsc ? "name_asc" : "name_desc";
            }
            if (prop.contains("rating")) {
                return isAsc ? "rating_asc" : "rating_desc";
            }
            if (prop.contains("ranking") || prop.contains("popular")) {
                return "ranking_desc";
            }
        }

        // Mặc định: ranking_desc (Điểm xếp hạng cao nhất lên đầu)
        return "ranking_desc";
    }

    private String normalizeCategory(String category) {
        if (category == null || category.trim().isEmpty() || "all".equalsIgnoreCase(category.trim())) {
            return null;
        }
        return category.trim();
    }
}
