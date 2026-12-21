package com.travel.planner.service;

import com.travel.planner.dto.AdminPlaceRequest;
import com.travel.planner.dto.AdminStatsResponse;
import com.travel.planner.dto.AdminUserResponse;
import com.travel.planner.dto.AdminUserStatusRequest;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.model.Destination;
import com.travel.planner.model.User;
import com.travel.planner.repository.DestinationRepository;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.repository.PlaceRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Nghiệp vụ quản trị hệ thống dành riêng cho ROLE_ADMIN:
 * thống kê, quản lý trạng thái khóa tài khoản người dùng và CRUD thủ công địa điểm.
 */
@Service
@RequiredArgsConstructor
public class AdminService {

    private static final Set<String> VALID_CATEGORIES = Set.of("restaurant", "hotel", "cafe", "attraction");
    private static final BigDecimal DEFAULT_MANUAL_RANKING = new BigDecimal("0.5000");

    private final UserRepository userRepository;
    private final TripRepository tripRepository;
    private final PlaceRepository placeRepository;
    private final DestinationRepository destinationRepository;
    private final ItineraryItemRepository itineraryItemRepository;

    @Transactional(readOnly = true)
    public AdminStatsResponse getStats() {
        long totalUsers = userRepository.count();
        long lockedUsers = userRepository.countByIsLockedTrue();
        long activeUsers = Math.max(0L, totalUsers - lockedUsers);
        long totalTrips = tripRepository.count();
        long totalPlaces = placeRepository.count();
        long totalDestinations = destinationRepository.count();

        return AdminStatsResponse.builder()
                .totalUsers(totalUsers)
                .activeUsers(activeUsers)
                .lockedUsers(lockedUsers)
                .totalTrips(totalTrips)
                .totalPlaces(totalPlaces)
                .totalDestinations(totalDestinations)
                .build();
    }

    @Transactional(readOnly = true)
    public Page<AdminUserResponse> getUsers(String keyword, String role, Boolean isLocked, Pageable pageable) {
        String cleanKeyword = trimToEmpty(keyword);
        String cleanRole = normalizeRoleFilter(role);
        boolean applyLockedFilter = isLocked != null;
        boolean lockedValue = Boolean.TRUE.equals(isLocked);

        Pageable resolvedPageable = pageable != null
                ? pageable
                : PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt"));

        return userRepository.searchUsers(cleanKeyword, cleanRole, applyLockedFilter, lockedValue, resolvedPageable)
                .map(AdminUserResponse::fromEntity);
    }

    @Transactional
    public AdminUserResponse updateUserStatus(Long targetUserId, AdminUserStatusRequest request, User currentAdmin) {
        if (targetUserId == null) {
            throw new IllegalArgumentException("ID người dùng không được để trống.");
        }
        boolean targetLocked = resolveTargetLockedState(request);

        if (currentAdmin != null && targetUserId.equals(currentAdmin.getUserId()) && targetLocked) {
            throw new IllegalArgumentException("Không thể tự khóa tài khoản quản trị viên của chính mình.");
        }

        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy người dùng với ID: " + targetUserId));

        targetUser.setIsLocked(targetLocked);
        User saved = userRepository.save(targetUser);
        return AdminUserResponse.fromEntity(saved);
    }

    @Transactional
    public PlaceDetailResponse createPlace(AdminPlaceRequest request) {
        NormalizedPlaceInput input = validateAndNormalizePlace(request);
        Destination destination = resolveDestination(input.provinceCode);

        String sourceId = "manual-" + UUID.randomUUID();
        Long placeId = placeRepository.insertManualPlace(
                sourceId,
                input.name,
                input.category,
                input.subcategory,
                input.address,
                input.phone,
                input.website,
                input.openingHours,
                input.latitude,
                input.longitude,
                destination.getProvinceCode(),
                input.rating,
                input.reviewCount,
                input.photoUrl
        );

        if (placeId == null) {
            throw new IllegalStateException("Không thể tạo mới địa điểm trong cơ sở dữ liệu.");
        }

        BigDecimal ratingPart = computeRatingPart(input.rating);
        BigDecimal rankingScore = computeManualRankingScore(input.rating, ratingPart);
        placeRepository.insertDefaultPlaceRanking(placeId, rankingScore, ratingPart);

        return loadPlaceDetail(placeId);
    }

    @Transactional
    public PlaceDetailResponse updatePlace(Long placeId, AdminPlaceRequest request) {
        if (placeId == null) {
            throw new IllegalArgumentException("ID địa điểm không được để trống.");
        }
        NormalizedPlaceInput input = validateAndNormalizePlace(request);
        Destination destination = resolveDestination(input.provinceCode);

        if (!placeRepository.existsById(placeId)) {
            throw new EntityNotFoundException("Không tìm thấy địa điểm với ID: " + placeId);
        }

        int updated = placeRepository.updatePlaceById(
                placeId,
                input.name,
                input.category,
                input.subcategory,
                input.address,
                input.phone,
                input.website,
                input.openingHours,
                input.latitude,
                input.longitude,
                destination.getProvinceCode(),
                input.rating,
                input.reviewCount,
                input.photoUrl
        );

        if (updated == 0) {
            throw new EntityNotFoundException("Không tìm thấy địa điểm với ID: " + placeId);
        }

        return loadPlaceDetail(placeId);
    }

    @Transactional
    public void deletePlace(Long placeId) {
        if (placeId == null) {
            throw new IllegalArgumentException("ID địa điểm không được để trống.");
        }
        if (!placeRepository.existsById(placeId)) {
            throw new EntityNotFoundException("Không tìm thấy địa điểm với ID: " + placeId);
        }
        if (itineraryItemRepository.existsByPlace_PlaceId(placeId)) {
            throw new DataIntegrityViolationException(
                    "Không thể xóa địa điểm đang được sử dụng trong lịch trình của người dùng.");
        }
        int deleted = placeRepository.deletePlaceById(placeId);
        if (deleted == 0) {
            throw new EntityNotFoundException("Không tìm thấy địa điểm với ID: " + placeId);
        }
    }

    private PlaceDetailResponse loadPlaceDetail(Long placeId) {
        return placeRepository.findPlaceDetailById(placeId, false)
                .map(PlaceDetailResponse::fromProjection)
                .orElseGet(() -> placeRepository.findById(placeId)
                        .map(PlaceDetailResponse::fromEntity)
                        .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy địa điểm với ID: " + placeId)));
    }

    private Destination resolveDestination(String provinceCodeOrSlug) {
        return destinationRepository.findById(provinceCodeOrSlug)
                .or(() -> destinationRepository.findBySlug(provinceCodeOrSlug))
                .orElseThrow(() -> new EntityNotFoundException(
                        "Không tìm thấy tỉnh/thành phố với mã hoặc slug: " + provinceCodeOrSlug));
    }

    private boolean resolveTargetLockedState(AdminUserStatusRequest request) {
        if (request == null || (request.getIsLocked() == null
                && (request.getStatus() == null || request.getStatus().isBlank()))) {
            throw new IllegalArgumentException("Vui lòng cung cấp 'isLocked' (true/false) hoặc 'status' (ACTIVE/LOCKED).");
        }

        Boolean statusLocked = null;
        if (request.getStatus() != null && !request.getStatus().isBlank()) {
            String normalizedStatus = request.getStatus().trim().toUpperCase(Locale.ROOT);
            if ("LOCKED".equals(normalizedStatus)) {
                statusLocked = Boolean.TRUE;
            } else if ("ACTIVE".equals(normalizedStatus)) {
                statusLocked = Boolean.FALSE;
            } else {
                throw new IllegalArgumentException("Trạng thái (status) chỉ chấp nhận 'ACTIVE' hoặc 'LOCKED'.");
            }
        }

        if (request.getIsLocked() != null && statusLocked != null && !request.getIsLocked().equals(statusLocked)) {
            throw new IllegalArgumentException("Giá trị 'isLocked' và 'status' không khớp nhau.");
        }

        return request.getIsLocked() != null ? request.getIsLocked() : statusLocked;
    }

    private NormalizedPlaceInput validateAndNormalizePlace(AdminPlaceRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu địa điểm không được để trống.");
        }
        String name = trimToNull(request.getName());
        if (name == null) {
            throw new IllegalArgumentException("Tên địa điểm không được để trống.");
        }
        String rawCategory = trimToNull(request.getCategory());
        if (rawCategory == null) {
            throw new IllegalArgumentException("Danh mục (category) không được để trống.");
        }
        String category = rawCategory.toLowerCase(Locale.ROOT);
        if (!VALID_CATEGORIES.contains(category)) {
            throw new IllegalArgumentException(
                    "Danh mục (category) phải thuộc một trong các giá trị: restaurant, hotel, cafe, attraction.");
        }
        Double lat = request.getLatitude();
        if (lat == null || !Double.isFinite(lat) || lat < -90.0 || lat > 90.0) {
            throw new IllegalArgumentException("Vĩ độ (latitude) phải nằm trong khoảng [-90, 90].");
        }
        Double lon = request.getLongitude();
        if (lon == null || !Double.isFinite(lon) || lon < -180.0 || lon > 180.0) {
            throw new IllegalArgumentException("Kinh độ (longitude) phải nằm trong khoảng [-180, 180].");
        }
        String provinceCode = trimToNull(request.getProvinceCode());
        if (provinceCode == null) {
            throw new IllegalArgumentException("Mã tỉnh/thành phố (provinceCode) không được để trống.");
        }
        BigDecimal rating = request.getRating();
        if (rating != null && (rating.compareTo(BigDecimal.ZERO) < 0 || rating.compareTo(new BigDecimal("5.0")) > 0)) {
            throw new IllegalArgumentException("Đánh giá (rating) phải nằm trong khoảng [0, 5].");
        }
        Integer reviewCount = request.getReviewCount();
        if (reviewCount != null && reviewCount < 0) {
            throw new IllegalArgumentException("Số lượng đánh giá (reviewCount) phải >= 0.");
        }

        return new NormalizedPlaceInput(
                name,
                category,
                trimToNull(request.getSubcategory()),
                trimToNull(request.getAddress()),
                trimToNull(request.getPhone()),
                trimToNull(request.getWebsite()),
                trimToNull(request.getOpeningHours()),
                lat,
                lon,
                provinceCode,
                rating != null ? rating.setScale(2, RoundingMode.HALF_UP) : null,
                reviewCount,
                trimToNull(request.getPhotoUrl())
        );
    }

    private BigDecimal computeRatingPart(BigDecimal rating) {
        if (rating == null) {
            return BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        }
        return rating.divide(new BigDecimal("5.0"), 4, RoundingMode.HALF_UP);
    }

    private BigDecimal computeManualRankingScore(BigDecimal rating, BigDecimal ratingPart) {
        if (rating == null) {
            return DEFAULT_MANUAL_RANKING;
        }
        BigDecimal weighted = new BigDecimal("0.2500")
                .add(ratingPart.multiply(new BigDecimal("0.5000")))
                .setScale(4, RoundingMode.HALF_UP);
        if (weighted.compareTo(BigDecimal.ONE) > 0) {
            return BigDecimal.ONE.setScale(4, RoundingMode.HALF_UP);
        }
        if (weighted.compareTo(BigDecimal.ZERO) < 0) {
            return BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        }
        return weighted;
    }

    private String normalizeRoleFilter(String role) {
        String clean = trimToNull(role);
        if (clean == null) {
            return "";
        }
        String upper = clean.toUpperCase(Locale.ROOT);
        return upper.startsWith("ROLE_") ? upper : "ROLE_" + upper;
    }

    private String trimToEmpty(String value) {
        return value == null ? "" : value.trim();
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static final class NormalizedPlaceInput {
        private final String name;
        private final String category;
        private final String subcategory;
        private final String address;
        private final String phone;
        private final String website;
        private final String openingHours;
        private final Double latitude;
        private final Double longitude;
        private final String provinceCode;
        private final BigDecimal rating;
        private final Integer reviewCount;
        private final String photoUrl;

        private NormalizedPlaceInput(
                String name,
                String category,
                String subcategory,
                String address,
                String phone,
                String website,
                String openingHours,
                Double latitude,
                Double longitude,
                String provinceCode,
                BigDecimal rating,
                Integer reviewCount,
                String photoUrl
        ) {
            this.name = name;
            this.category = category;
            this.subcategory = subcategory;
            this.address = address;
            this.phone = phone;
            this.website = website;
            this.openingHours = openingHours;
            this.latitude = latitude;
            this.longitude = longitude;
            this.provinceCode = provinceCode;
            this.rating = rating;
            this.reviewCount = reviewCount;
            this.photoUrl = photoUrl;
        }
    }
}
