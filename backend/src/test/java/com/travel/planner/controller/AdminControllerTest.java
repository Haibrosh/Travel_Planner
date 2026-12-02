package com.travel.planner.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.config.GlobalExceptionHandler;
import com.travel.planner.dto.AdminPlaceRequest;
import com.travel.planner.dto.AdminStatsResponse;
import com.travel.planner.dto.AdminUserResponse;
import com.travel.planner.dto.AdminUserStatusRequest;
import com.travel.planner.dto.PlaceDetailResponse;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtAuthenticationFilter;
import com.travel.planner.security.JwtService;
import com.travel.planner.security.SecurityConfig;
import com.travel.planner.service.AdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AdminController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = "app.cors.allowed-origins=http://localhost:3000")
class AdminControllerTest {

    private static final String ADMIN_TOKEN = "admin-jwt-token";
    private static final String USER_TOKEN = "user-jwt-token";
    private static final String LOCKED_ADMIN_TOKEN = "locked-admin-jwt-token";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private AdminService adminService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsService userDetailsService;

    private CustomUserDetails adminDetails;
    private CustomUserDetails userDetails;
    private CustomUserDetails lockedAdminDetails;

    @BeforeEach
    void setUp() {
        User admin = User.builder()
                .userId(1L)
                .email("admin@travel.com")
                .username("admin")
                .password("hashed")
                .role("ROLE_ADMIN")
                .isLocked(false)
                .build();
        adminDetails = new CustomUserDetails(admin);

        User normalUser = User.builder()
                .userId(2L)
                .email("user@travel.com")
                .username("normaluser")
                .password("hashed")
                .role("ROLE_USER")
                .isLocked(false)
                .build();
        userDetails = new CustomUserDetails(normalUser);

        User lockedAdmin = User.builder()
                .userId(3L)
                .email("locked-admin@travel.com")
                .username("lockedadmin")
                .password("hashed")
                .role("ROLE_ADMIN")
                .isLocked(true)
                .build();
        lockedAdminDetails = new CustomUserDetails(lockedAdmin);

        when(jwtService.extractUsername(ADMIN_TOKEN)).thenReturn("admin@travel.com");
        when(userDetailsService.loadUserByUsername("admin@travel.com")).thenReturn(adminDetails);
        when(jwtService.isTokenValid(ADMIN_TOKEN, adminDetails)).thenReturn(true);

        when(jwtService.extractUsername(USER_TOKEN)).thenReturn("user@travel.com");
        when(userDetailsService.loadUserByUsername("user@travel.com")).thenReturn(userDetails);
        when(jwtService.isTokenValid(USER_TOKEN, userDetails)).thenReturn(true);

        when(jwtService.extractUsername(LOCKED_ADMIN_TOKEN)).thenReturn("locked-admin@travel.com");
        when(userDetailsService.loadUserByUsername("locked-admin@travel.com")).thenReturn(lockedAdminDetails);
        when(jwtService.isTokenValid(LOCKED_ADMIN_TOKEN, lockedAdminDetails)).thenReturn(true);
    }

    @Test
    @DisplayName("1. Chưa đăng nhập gọi toàn bộ 6 API Admin -> 401 Unauthorized")
    void unauthenticatedRequests_return401() throws Exception {
        String validPlaceJson = objectMapper.writeValueAsString(samplePlaceRequest());

        mockMvc.perform(get("/api/v1/admin/stats")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/users")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/users/2/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isLocked\":true}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/places")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPlaceJson))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/v1/admin/places/10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPlaceJson))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/admin/places/10")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("2. Tài khoản ROLE_USER gọi toàn bộ 6 API Admin -> 403 Forbidden với JSON ErrorResponse")
    void roleUserRequests_return403Forbidden() throws Exception {
        String validPlaceJson = objectMapper.writeValueAsString(samplePlaceRequest());

        mockMvc.perform(get("/api/v1/admin/stats")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.error").value("Forbidden"))
                .andExpect(jsonPath("$.message").isNotEmpty());

        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/admin/users/2/status")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isLocked\":true}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/places")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPlaceJson))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/admin/places/10")
                        .header("Authorization", "Bearer " + USER_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPlaceJson))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/admin/places/10")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("3. Tài khoản ROLE_ADMIN đã bị khóa gọi API -> 401 Unauthorized")
    void lockedAdminRequest_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/admin/stats")
                        .header("Authorization", "Bearer " + LOCKED_ADMIN_TOKEN))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("4. ROLE_ADMIN gọi GET /api/v1/admin/stats -> 200 OK")
    void getStats_asAdmin_returns200() throws Exception {
        AdminStatsResponse stats = AdminStatsResponse.builder()
                .totalUsers(10L)
                .activeUsers(9L)
                .lockedUsers(1L)
                .totalTrips(25L)
                .totalPlaces(35516L)
                .totalDestinations(34L)
                .build();
        when(adminService.getStats()).thenReturn(stats);

        mockMvc.perform(get("/api/v1/admin/stats")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(10))
                .andExpect(jsonPath("$.activeUsers").value(9))
                .andExpect(jsonPath("$.lockedUsers").value(1))
                .andExpect(jsonPath("$.totalTrips").value(25))
                .andExpect(jsonPath("$.totalPlaces").value(35516))
                .andExpect(jsonPath("$.totalDestinations").value(34));
    }

    @Test
    @DisplayName("5. ROLE_ADMIN gọi GET /api/v1/admin/users -> 200 OK & trả về trang dữ liệu không lộ password")
    void getUsers_asAdmin_returns200() throws Exception {
        AdminUserResponse userDto = AdminUserResponse.builder()
                .userId(2L)
                .email("user@travel.com")
                .username("normaluser")
                .role("ROLE_USER")
                .isLocked(false)
                .status("ACTIVE")
                .build();
        when(adminService.getUsers(eq("user"), isNull(), eq(false), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(userDto), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN)
                        .param("keyword", "user")
                        .param("isLocked", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].userId").value(2))
                .andExpect(jsonPath("$.content[0].email").value("user@travel.com"))
                .andExpect(jsonPath("$.content[0].isLocked").value(false))
                .andExpect(jsonPath("$.content[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$.content[0].password").doesNotExist());
    }

    @Test
    @DisplayName("6. ROLE_ADMIN gọi PATCH /api/v1/admin/users/{id}/status -> 200 OK")
    void updateUserStatus_asAdmin_returns200() throws Exception {
        AdminUserResponse locked = AdminUserResponse.builder()
                .userId(2L)
                .email("user@travel.com")
                .username("normaluser")
                .role("ROLE_USER")
                .isLocked(true)
                .status("LOCKED")
                .build();
        when(adminService.updateUserStatus(eq(2L), any(AdminUserStatusRequest.class), any(User.class)))
                .thenReturn(locked);

        mockMvc.perform(patch("/api/v1/admin/users/2/status")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isLocked\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(2))
                .andExpect(jsonPath("$.isLocked").value(true))
                .andExpect(jsonPath("$.status").value("LOCKED"));
    }

    @Test
    @DisplayName("7. ROLE_ADMIN gọi POST/PUT/DELETE /api/v1/admin/places -> 201 / 200 / 200")
    void placeCrud_asAdmin_returnsSuccess() throws Exception {
        AdminPlaceRequest request = samplePlaceRequest();
        PlaceDetailResponse detail = PlaceDetailResponse.builder()
                .id(5001L)
                .placeId(5001L)
                .source("manual")
                .name(request.getName())
                .category("attraction")
                .latitude(request.getLatitude())
                .longitude(request.getLongitude())
                .provinceCode("79")
                .build();

        when(adminService.createPlace(any(AdminPlaceRequest.class))).thenReturn(detail);
        when(adminService.updatePlace(eq(5001L), any(AdminPlaceRequest.class))).thenReturn(detail);
        doNothing().when(adminService).deletePlace(5001L);

        String payload = objectMapper.writeValueAsString(request);

        mockMvc.perform(post("/api/v1/admin/places")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.placeId").value(5001))
                .andExpect(jsonPath("$.source").value("manual"))
                .andExpect(jsonPath("$.provinceCode").value("79"));

        mockMvc.perform(put("/api/v1/admin/places/5001")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.placeId").value(5001));

        mockMvc.perform(delete("/api/v1/admin/places/5001")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Xóa địa điểm thành công."));
    }

    @Test
    @DisplayName("8. ROLE_ADMIN gửi dữ liệu sai / không tìm thấy / xung đột FK -> 400 / 404 / 409")
    void adminErrorResponses_return400_404_409() throws Exception {
        AdminPlaceRequest invalidPlace = AdminPlaceRequest.builder()
                .name("   ")
                .category("invalid_cat")
                .latitude(10.0)
                .longitude(106.0)
                .provinceCode("79")
                .build();

        mockMvc.perform(post("/api/v1/admin/places")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidPlace)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Validation Error"));

        when(adminService.updateUserStatus(eq(999L), any(AdminUserStatusRequest.class), any(User.class)))
                .thenThrow(new EntityNotFoundException("Không tìm thấy người dùng với ID: 999"));

        mockMvc.perform(patch("/api/v1/admin/users/999/status")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isLocked\":true}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));

        doThrow(new DataIntegrityViolationException("Không thể xóa địa điểm đang được sử dụng trong lịch trình của người dùng."))
                .when(adminService).deletePlace(101584L);

        mockMvc.perform(delete("/api/v1/admin/places/101584")
                        .header("Authorization", "Bearer " + ADMIN_TOKEN))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error").value("Conflict"));
    }

    @Test
    @DisplayName("9. Kiểm tra Swagger (@Tag, @Operation) và @PreAuthorize trên AdminController")
    void adminController_hasOpenApiAndPreAuthorizeAnnotations() throws Exception {
        Tag tag = AdminController.class.getAnnotation(Tag.class);
        assertThat(tag).isNotNull();
        assertThat(tag.name()).isEqualTo("Admin");

        PreAuthorize preAuthorize = AdminController.class.getAnnotation(PreAuthorize.class);
        assertThat(preAuthorize).isNotNull();
        assertThat(preAuthorize.value()).isEqualTo("hasRole('ADMIN')");

        List<String> expectedEndpoints = List.of(
                "getStats", "getUsers", "updateUserStatus", "createPlace", "updatePlace", "deletePlace"
        );
        for (String methodName : expectedEndpoints) {
            Method method = java.util.Arrays.stream(AdminController.class.getDeclaredMethods())
                    .filter(m -> m.getName().equals(methodName))
                    .findFirst()
                    .orElseThrow();
            Operation operation = method.getAnnotation(Operation.class);
            assertThat(operation).as("Method %s should have @Operation", methodName).isNotNull();
            assertThat(operation.summary()).isNotBlank();
        }
    }

    private AdminPlaceRequest samplePlaceRequest() {
        return AdminPlaceRequest.builder()
                .name("Bảo tàng Chứng tích Chiến tranh")
                .category("attraction")
                .subcategory("museum")
                .address("28 Võ Văn Tần, Quận 3, TP.HCM")
                .latitude(10.779512)
                .longitude(106.692094)
                .provinceCode("79")
                .rating(new BigDecimal("4.7"))
                .reviewCount(1250)
                .build();
    }
}
