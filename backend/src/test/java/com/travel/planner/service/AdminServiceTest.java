package com.travel.planner.service;

import com.travel.planner.dto.AdminPlaceRequest;
import com.travel.planner.dto.AdminStatsResponse;
import com.travel.planner.dto.AdminUserResponse;
import com.travel.planner.dto.AdminUserStatusRequest;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.model.Destination;
import com.travel.planner.model.Place;
import com.travel.planner.model.User;
import com.travel.planner.repository.DestinationRepository;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.repository.PlaceProjection;
import com.travel.planner.repository.PlaceRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private TripRepository tripRepository;

    @Mock
    private PlaceRepository placeRepository;

    @Mock
    private DestinationRepository destinationRepository;

    @Mock
    private ItineraryItemRepository itineraryItemRepository;

    @InjectMocks
    private AdminService adminService;

    @Test
    @DisplayName("1. getStats -> trả về tổng số users (active/locked), trips, places, destinations")
    void getStats_returnsAggregatedCounts() {
        when(userRepository.count()).thenReturn(25L);
        when(userRepository.countByIsLockedTrue()).thenReturn(4L);
        when(tripRepository.count()).thenReturn(60L);
        when(placeRepository.count()).thenReturn(35516L);
        when(destinationRepository.count()).thenReturn(34L);

        AdminStatsResponse stats = adminService.getStats();

        assertThat(stats.getTotalUsers()).isEqualTo(25L);
        assertThat(stats.getLockedUsers()).isEqualTo(4L);
        assertThat(stats.getActiveUsers()).isEqualTo(21L);
        assertThat(stats.getTotalTrips()).isEqualTo(60L);
        assertThat(stats.getTotalPlaces()).isEqualTo(35516L);
        assertThat(stats.getTotalDestinations()).isEqualTo(34L);
    }

    @Test
    @DisplayName("2. getStats khi lockedUsers > totalUsers giả định -> activeUsers không âm")
    void getStats_clampsActiveUsersToZero() {
        when(userRepository.count()).thenReturn(1L);
        when(userRepository.countByIsLockedTrue()).thenReturn(3L);
        when(tripRepository.count()).thenReturn(0L);
        when(placeRepository.count()).thenReturn(0L);
        when(destinationRepository.count()).thenReturn(0L);

        AdminStatsResponse stats = adminService.getStats();
        assertThat(stats.getActiveUsers()).isZero();
    }

    @Test
    @DisplayName("3. getUsers -> chuẩn hóa keyword, role và tham số lọc isLocked")
    void getUsers_normalizesFiltersAndMapsEntities() {
        User u = User.builder()
                .userId(2L)
                .email("user@travel.com")
                .username("traveler")
                .password("secret")
                .role("ROLE_USER")
                .isLocked(false)
                .build();

        Page<User> userPage = new PageImpl<>(List.of(u), PageRequest.of(0, 10), 1);
        when(userRepository.searchUsers(eq("travel"), eq("ROLE_USER"), eq(true), eq(false), any(Pageable.class)))
                .thenReturn(userPage);

        Page<AdminUserResponse> result = adminService.getUsers("  travel  ", "user", false, PageRequest.of(0, 10));

        assertThat(result.getTotalElements()).isEqualTo(1);
        AdminUserResponse dto = result.getContent().get(0);
        assertThat(dto.getUserId()).isEqualTo(2L);
        assertThat(dto.getEmail()).isEqualTo("user@travel.com");
        assertThat(dto.getRole()).isEqualTo("ROLE_USER");
        assertThat(dto.getIsLocked()).isFalse();
        assertThat(dto.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    @DisplayName("4. getUsers với tham số null -> dùng mặc định và pageable mặc định")
    void getUsers_nullParams_usesDefaults() {
        when(userRepository.searchUsers(eq(""), eq(""), eq(false), eq(false), any(Pageable.class)))
                .thenReturn(Page.empty());

        Page<AdminUserResponse> result = adminService.getUsers(null, "   ", null, null);

        assertThat(result.isEmpty()).isTrue();
        verify(userRepository).searchUsers(eq(""), eq(""), eq(false), eq(false), any(Pageable.class));
    }

    @Test
    @DisplayName("5. updateUserStatus -> khóa tài khoản bằng isLocked=true")
    void updateUserStatus_lockByBoolean_success() {
        User admin = User.builder().userId(1L).role("ROLE_ADMIN").isLocked(false).build();
        User target = User.builder().userId(2L).email("u2@travel.com").username("u2").role("ROLE_USER").isLocked(false).build();

        when(userRepository.findById(2L)).thenReturn(Optional.of(target));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminUserResponse res = adminService.updateUserStatus(
                2L,
                AdminUserStatusRequest.builder().isLocked(true).build(),
                admin
        );

        assertThat(res.getIsLocked()).isTrue();
        assertThat(res.getStatus()).isEqualTo("LOCKED");
    }

    @Test
    @DisplayName("6. updateUserStatus -> mở khóa bằng status='ACTIVE' và khóa bằng status='LOCKED'")
    void updateUserStatus_byStatusString_success() {
        User admin = User.builder().userId(1L).role("ROLE_ADMIN").isLocked(false).build();
        User target = User.builder().userId(2L).email("u2@travel.com").username("u2").role("ROLE_USER").isLocked(true).build();

        when(userRepository.findById(2L)).thenReturn(Optional.of(target));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminUserResponse unlocked = adminService.updateUserStatus(
                2L,
                AdminUserStatusRequest.builder().status("active").build(),
                admin
        );
        assertThat(unlocked.getIsLocked()).isFalse();
        assertThat(unlocked.getStatus()).isEqualTo("ACTIVE");

        AdminUserResponse relocked = adminService.updateUserStatus(
                2L,
                AdminUserStatusRequest.builder().status("LOCKED").build(),
                admin
        );
        assertThat(relocked.getIsLocked()).isTrue();
        assertThat(relocked.getStatus()).isEqualTo("LOCKED");
    }

    @Test
    @DisplayName("7. updateUserStatus lỗi đầu vào (thiếu field, status sai, mâu thuẫn, tự khóa mình, không tìm thấy)")
    void updateUserStatus_validationAndEdgeCases() {
        User admin = User.builder().userId(1L).role("ROLE_ADMIN").isLocked(false).build();

        assertThatThrownBy(() -> adminService.updateUserStatus(2L, null, admin))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> adminService.updateUserStatus(2L, new AdminUserStatusRequest(), admin))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> adminService.updateUserStatus(
                2L, AdminUserStatusRequest.builder().status("BANNED").build(), admin))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> adminService.updateUserStatus(
                2L, AdminUserStatusRequest.builder().isLocked(true).status("ACTIVE").build(), admin))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> adminService.updateUserStatus(
                1L, AdminUserStatusRequest.builder().isLocked(true).build(), admin))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Không thể tự khóa");

        when(userRepository.findById(999L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> adminService.updateUserStatus(
                999L, AdminUserStatusRequest.builder().isLocked(true).build(), admin))
                .isInstanceOf(EntityNotFoundException.class);
    }

    @Test
    @DisplayName("8. updateUserStatus -> cho phép admin tự mở khóa chính mình nếu cần")
    void updateUserStatus_selfUnlock_allowed() {
        User admin = User.builder().userId(1L).email("admin@travel.com").username("admin").role("ROLE_ADMIN").isLocked(true).build();
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminUserResponse res = adminService.updateUserStatus(
                1L, AdminUserStatusRequest.builder().isLocked(false).build(), admin);

        assertThat(res.getIsLocked()).isFalse();
        assertThat(res.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    @DisplayName("9. createPlace -> tìm tỉnh theo provinceCode, insert PostGIS + ranking và trả PlaceDetailResponse")
    void createPlace_byProvinceCode_success() {
        Destination hcm = Destination.builder().provinceCode("79").slug("ho_chi_minh").name("TP. Hồ Chí Minh").build();
        when(destinationRepository.findById("79")).thenReturn(Optional.of(hcm));
        when(placeRepository.insertManualPlace(
                any(), eq("Bảo tàng Mỹ thuật"), eq("attraction"), eq("museum"),
                eq("97A Phó Đức Chính"), isNull(), isNull(), isNull(),
                eq(10.7699), eq(106.6992), eq("79"),
                eq(new BigDecimal("4.50")), eq(200), isNull()
        )).thenReturn(5001L);

        PlaceProjection proj = mock(PlaceProjection.class);
        when(proj.getPlaceId()).thenReturn(5001L);
        when(proj.getName()).thenReturn("Bảo tàng Mỹ thuật");
        when(proj.getCategory()).thenReturn("attraction");
        when(proj.getProvinceCode()).thenReturn("79");
        when(proj.getProvinceSlug()).thenReturn("ho_chi_minh");
        when(proj.getProvinceName()).thenReturn("TP. Hồ Chí Minh");
        when(proj.getRankingScore()).thenReturn(0.7000);
        when(placeRepository.findPlaceDetailById(5001L, false)).thenReturn(Optional.of(proj));

        AdminPlaceRequest req = AdminPlaceRequest.builder()
                .name("  Bảo tàng Mỹ thuật  ")
                .category("ATTRACTION")
                .subcategory("museum")
                .address("97A Phó Đức Chính")
                .latitude(10.7699)
                .longitude(106.6992)
                .provinceCode("79")
                .rating(new BigDecimal("4.5"))
                .reviewCount(200)
                .build();

        PlaceDetailResponse res = adminService.createPlace(req);

        assertThat(res.getPlaceId()).isEqualTo(5001L);
        assertThat(res.getName()).isEqualTo("Bảo tàng Mỹ thuật");
        assertThat(res.getProvinceCode()).isEqualTo("79");
        verify(placeRepository).insertDefaultPlaceRanking(
                eq(5001L), eq(new BigDecimal("0.7000")), eq(new BigDecimal("0.9000")));
    }

    @Test
    @DisplayName("10. createPlace -> hỗ trợ tìm tỉnh theo slug và fallback ranking khi rating null")
    void createPlace_bySlugAndNullRating_success() {
        Destination danang = Destination.builder().provinceCode("48").slug("da_nang").name("Đà Nẵng").build();
        when(destinationRepository.findById("da_nang")).thenReturn(Optional.empty());
        when(destinationRepository.findBySlug("da_nang")).thenReturn(Optional.of(danang));
        when(placeRepository.insertManualPlace(
                any(), eq("Cầu Rồng"), eq("attraction"), isNull(),
                isNull(), isNull(), isNull(), isNull(),
                eq(16.0611), eq(108.2275), eq("48"),
                isNull(), isNull(), isNull()
        )).thenReturn(5002L);
        when(placeRepository.findPlaceDetailById(5002L, false)).thenReturn(Optional.empty());
        Place entity = Place.builder()
                .placeId(5002L)
                .source("manual")
                .sourceId("manual-1")
                .name("Cầu Rồng")
                .category("attraction")
                .latitude(16.0611)
                .longitude(108.2275)
                .destination(danang)
                .build();
        when(placeRepository.findById(5002L)).thenReturn(Optional.of(entity));

        AdminPlaceRequest req = AdminPlaceRequest.builder()
                .name("Cầu Rồng")
                .category("attraction")
                .latitude(16.0611)
                .longitude(108.2275)
                .provinceCode("da_nang")
                .build();

        PlaceDetailResponse res = adminService.createPlace(req);

        assertThat(res.getPlaceId()).isEqualTo(5002L);
        assertThat(res.getProvinceCode()).isEqualTo("48");
        verify(placeRepository).insertDefaultPlaceRanking(
                eq(5002L), eq(new BigDecimal("0.5000")), eq(new BigDecimal("0.0000")));
    }

    @Test
    @DisplayName("11. createPlace -> từ chối category/tọa độ/rating không hợp lệ hoặc tỉnh không tồn tại")
    void createPlace_invalidInputAndMissingDestination() {
        AdminPlaceRequest badCategory = AdminPlaceRequest.builder()
                .name("Test")
                .category("mall")
                .latitude(10.0)
                .longitude(106.0)
                .provinceCode("79")
                .build();
        assertThatThrownBy(() -> adminService.createPlace(badCategory))
                .isInstanceOf(IllegalArgumentException.class);

        AdminPlaceRequest badCoords = AdminPlaceRequest.builder()
                .name("Test")
                .category("cafe")
                .latitude(95.0)
                .longitude(106.0)
                .provinceCode("79")
                .build();
        assertThatThrownBy(() -> adminService.createPlace(badCoords))
                .isInstanceOf(IllegalArgumentException.class);

        AdminPlaceRequest missingDest = AdminPlaceRequest.builder()
                .name("Test")
                .category("cafe")
                .latitude(10.0)
                .longitude(106.0)
                .provinceCode("00")
                .build();
        when(destinationRepository.findById("00")).thenReturn(Optional.empty());
        when(destinationRepository.findBySlug("00")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> adminService.createPlace(missingDest))
                .isInstanceOf(EntityNotFoundException.class);
    }

    @Test
    @DisplayName("12. updatePlace -> cập nhật thành công và báo 404 khi không tìm thấy place hoặc tỉnh")
    void updatePlace_successAndNotFound() {
        Destination hcm = Destination.builder().provinceCode("79").slug("ho_chi_minh").name("TP. Hồ Chí Minh").build();
        when(destinationRepository.findById("79")).thenReturn(Optional.of(hcm));
        when(placeRepository.existsById(101584L)).thenReturn(true);
        when(placeRepository.updatePlaceById(
                eq(101584L), eq("Tên mới"), eq("restaurant"), isNull(),
                eq("Địa chỉ mới"), isNull(), isNull(), isNull(),
                eq(10.77), eq(106.69), eq("79"), isNull(), isNull(), isNull()
        )).thenReturn(1);

        PlaceProjection proj = mock(PlaceProjection.class);
        when(proj.getPlaceId()).thenReturn(101584L);
        when(proj.getName()).thenReturn("Tên mới");
        when(placeRepository.findPlaceDetailById(101584L, false)).thenReturn(Optional.of(proj));

        AdminPlaceRequest req = AdminPlaceRequest.builder()
                .name("Tên mới")
                .category("restaurant")
                .address("Địa chỉ mới")
                .latitude(10.77)
                .longitude(106.69)
                .provinceCode("79")
                .build();

        PlaceDetailResponse updated = adminService.updatePlace(101584L, req);
        assertThat(updated.getPlaceId()).isEqualTo(101584L);
        assertThat(updated.getName()).isEqualTo("Tên mới");

        when(placeRepository.existsById(999L)).thenReturn(false);
        assertThatThrownBy(() -> adminService.updatePlace(999L, req))
                .isInstanceOf(EntityNotFoundException.class);
    }

    @Test
    @DisplayName("13. deletePlace -> xóa thành công, 404 nếu không tồn tại, 409 nếu đang có trong lịch trình")
    void deletePlace_successNotFoundAndConflict() {
        when(placeRepository.existsById(10L)).thenReturn(true);
        when(itineraryItemRepository.existsByPlace_PlaceId(10L)).thenReturn(false);
        when(placeRepository.deletePlaceById(10L)).thenReturn(1);

        adminService.deletePlace(10L);
        verify(placeRepository).deletePlaceById(10L);

        when(placeRepository.existsById(20L)).thenReturn(false);
        assertThatThrownBy(() -> adminService.deletePlace(20L))
                .isInstanceOf(EntityNotFoundException.class);

        when(placeRepository.existsById(30L)).thenReturn(true);
        when(itineraryItemRepository.existsByPlace_PlaceId(30L)).thenReturn(true);
        assertThatThrownBy(() -> adminService.deletePlace(30L))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("lịch trình");
        verify(placeRepository, never()).deletePlaceById(30L);
    }
}
