package com.travel.planner.controller;

import com.travel.planner.config.GlobalExceptionHandler;
import com.travel.planner.dto.NotificationListResponse;
import com.travel.planner.dto.NotificationResponse;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtAuthenticationFilter;
import com.travel.planner.security.JwtService;
import com.travel.planner.security.SecurityConfig;
import com.travel.planner.service.NotificationService;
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
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.lang.reflect.Method;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = NotificationController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = "app.cors.allowed-origins=http://localhost:3000")
class NotificationControllerTest {

    private static final String USER_TOKEN = "user-jwt-token";

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private NotificationService notificationService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsService userDetailsService;

    private CustomUserDetails userDetails;

    @BeforeEach
    void setUp() {
        User user = User.builder()
                .userId(2L)
                .email("collab@travel.com")
                .username("Collab")
                .password("hashed")
                .role("ROLE_USER")
                .isLocked(false)
                .build();
        userDetails = new CustomUserDetails(user);

        when(jwtService.extractUsername(USER_TOKEN)).thenReturn("collab@travel.com");
        when(userDetailsService.loadUserByUsername("collab@travel.com")).thenReturn(userDetails);
        when(jwtService.isTokenValid(USER_TOKEN, userDetails)).thenReturn(true);
    }

    @Test
    @DisplayName("1. Chưa đăng nhập gọi /api/v1/notifications -> 401 Unauthorized")
    void unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/notifications"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/api/v1/notifications/1/read"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/api/v1/notifications/trips/10/read-all"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("2. GET /api/v1/notifications trả về danh sách và unreadByTripId theo từng tripId")
    void getNotifications_returnsItemsAndUnreadByTripId() throws Exception {
        NotificationResponse item = NotificationResponse.builder()
                .id(101L)
                .tripId(10L)
                .tripName("Đà Nẵng")
                .recipientId(2L)
                .actorId(1L)
                .actorName("Owner")
                .type(NotificationService.TYPE_ITINERARY_ADDED)
                .message("Owner đã thêm Cầu Rồng vào ngày 1.")
                .isRead(false)
                .createdAt(LocalDateTime.of(2026, 12, 8, 10, 0))
                .build();

        NotificationListResponse response = NotificationListResponse.builder()
                .items(List.of(item))
                .totalUnread(3L)
                .unreadByTripId(Map.of(10L, 2L, 20L, 1L))
                .build();

        when(notificationService.getNotifications(any(User.class), isNull(), eq(false), eq(50)))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/notifications")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUnread").value(3))
                .andExpect(jsonPath("$.unreadByTripId['10']").value(2))
                .andExpect(jsonPath("$.unreadByTripId['20']").value(1))
                .andExpect(jsonPath("$.items[0].id").value(101))
                .andExpect(jsonPath("$.items[0].tripId").value(10))
                .andExpect(jsonPath("$.items[0].isRead").value(false));
    }

    @Test
    @DisplayName("3. PATCH /api/v1/notifications/{id}/read xử lý 200 / 403 / 404")
    void markAsRead_returns200_403_404() throws Exception {
        NotificationResponse updated = NotificationResponse.builder()
                .id(101L)
                .tripId(10L)
                .recipientId(2L)
                .type(NotificationService.TYPE_CHAT_MESSAGE)
                .message("Tin nhắn mới")
                .isRead(true)
                .build();

        when(notificationService.markAsRead(eq(101L), any(User.class))).thenReturn(updated);
        when(notificationService.markAsRead(eq(202L), any(User.class)))
                .thenThrow(new AccessDeniedException("Bạn không có quyền thao tác trên thông báo của người dùng khác."));
        when(notificationService.markAsRead(eq(999L), any(User.class)))
                .thenThrow(new EntityNotFoundException("Không tìm thấy thông báo với ID: 999"));

        mockMvc.perform(patch("/api/v1/notifications/101/read")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(101))
                .andExpect(jsonPath("$.isRead").value(true));

        mockMvc.perform(patch("/api/v1/notifications/202/read")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(patch("/api/v1/notifications/999/read")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    @DisplayName("4. PATCH /api/v1/notifications/trips/{tripId}/read-all và /read-all -> 200 OK / 403 Forbidden")
    void markAllAsRead_returns200And403() throws Exception {
        when(notificationService.markAllAsReadForTrip(eq(10L), any(User.class))).thenReturn(4);
        when(notificationService.markAllAsReadForTrip(eq(99L), any(User.class)))
                .thenThrow(new AccessDeniedException("Bạn không có quyền xem hoặc thao tác trên chuyến đi này."));
        when(notificationService.markAllAsRead(any(User.class))).thenReturn(6);

        mockMvc.perform(patch("/api/v1/notifications/trips/10/read-all")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tripId").value(10))
                .andExpect(jsonPath("$.markedCount").value(4));

        mockMvc.perform(patch("/api/v1/notifications/trips/99/read-all")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/notifications/read-all")
                        .header("Authorization", "Bearer " + USER_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.markedCount").value(6));
    }

    @Test
    @DisplayName("5. Kiểm tra Swagger (@Tag, @Operation) trên NotificationController")
    void notificationController_hasOpenApiAnnotations() {
        Tag tag = NotificationController.class.getAnnotation(Tag.class);
        assertThat(tag).isNotNull();
        assertThat(tag.name()).isEqualTo("Notifications");

        for (String methodName : List.of("getNotifications", "markAsRead", "markAllAsReadForTrip", "markAllAsRead")) {
            Method method = java.util.Arrays.stream(NotificationController.class.getDeclaredMethods())
                    .filter(m -> m.getName().equals(methodName))
                    .findFirst()
                    .orElseThrow();
            Operation operation = method.getAnnotation(Operation.class);
            assertThat(operation).as("Method %s should have @Operation", methodName).isNotNull();
            assertThat(operation.summary()).isNotBlank();
        }
    }
}
