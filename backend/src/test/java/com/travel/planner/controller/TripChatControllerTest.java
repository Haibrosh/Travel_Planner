package com.travel.planner.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.SendMessageRequest;
import com.travel.planner.dto.TripMessageResponse;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtAuthenticationFilter;
import com.travel.planner.security.JwtService;
import com.travel.planner.service.TripChatService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(TripChatController.class)
@AutoConfigureMockMvc(addFilters = false)
class TripChatControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TripChatController tripChatController;

    @MockBean
    private TripChatService tripChatService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsService userDetailsService;

    @MockBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    private ObjectMapper objectMapper;
    private UsernamePasswordAuthenticationToken authentication;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        User user = User.builder()
                .userId(1L)
                .email("test@travel.com")
                .username("testuser")
                .build();
        CustomUserDetails userDetails = new CustomUserDetails(user);
        authentication = new UsernamePasswordAuthenticationToken(
                userDetails, null, userDetails.getAuthorities());
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("1. GET /api/v1/trips/{tripId}/messages -> 200 OK trả về lịch sử phân trang")
    void getMessages_returnsPagedHistory() throws Exception {
        TripMessageResponse msg = TripMessageResponse.builder()
                .messageId(100L)
                .tripId(10L)
                .senderId(1L)
                .senderName("testuser")
                .content("Hẹn 6h sáng ở cổng nhé")
                .messageType("TEXT")
                .createdAt(LocalDateTime.of(2026, 12, 6, 8, 30))
                .build();
        Page<TripMessageResponse> page = new PageImpl<>(List.of(msg), PageRequest.of(0, 30), 1);

        when(tripChatService.getMessages(eq(10L), any(Pageable.class), any(User.class))).thenReturn(page);

        mockMvc.perform(get("/api/v1/trips/10/messages"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].messageId").value(100))
                .andExpect(jsonPath("$.content[0].content").value("Hẹn 6h sáng ở cổng nhé"))
                .andExpect(jsonPath("$.content[0].messageType").value("TEXT"))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    @DisplayName("2. POST /api/v1/trips/{tripId}/messages -> 201 Created")
    void sendMessageRest_returnsCreated() throws Exception {
        SendMessageRequest request = SendMessageRequest.builder()
                .content("Mọi người mang áo khoác nhé")
                .messageType("TEXT")
                .build();

        TripMessageResponse created = TripMessageResponse.builder()
                .messageId(101L)
                .tripId(10L)
                .senderId(1L)
                .senderName("testuser")
                .content("Mọi người mang áo khoác nhé")
                .messageType("TEXT")
                .createdAt(LocalDateTime.of(2026, 12, 6, 8, 35))
                .build();

        when(tripChatService.sendMessage(eq(10L), any(SendMessageRequest.class), any(User.class)))
                .thenReturn(created);

        mockMvc.perform(post("/api/v1/trips/10/messages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.messageId").value(101))
                .andExpect(jsonPath("$.content").value("Mọi người mang áo khoác nhé"));
    }

    @Test
    @DisplayName("3. POST /api/v1/trips/{tripId}/messages với content rỗng -> 400 Validation Error")
    void sendMessageRest_blankContent_returnsBadRequest() throws Exception {
        SendMessageRequest request = SendMessageRequest.builder()
                .content("   ")
                .build();

        mockMvc.perform(post("/api/v1/trips/10/messages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Validation Error"));
    }

    @Test
    @DisplayName("4. POST /api/v1/trips/{tripId}/messages/image -> 201 Created")
    void sendImageMessage_returnsCreated() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.png", MediaType.IMAGE_PNG_VALUE, new byte[]{1, 2, 3});
        TripMessageResponse created = TripMessageResponse.builder()
                .messageId(102L)
                .tripId(10L)
                .senderId(1L)
                .senderName("testuser")
                .content("https://res.cloudinary.com/demo/image/upload/photo.png")
                .messageType("IMAGE")
                .build();

        when(tripChatService.sendImageMessage(eq(10L), any(), any(User.class))).thenReturn(created);

        mockMvc.perform(multipart("/api/v1/trips/10/messages/image").file(file))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.messageId").value(102))
                .andExpect(jsonPath("$.messageType").value("IMAGE"));
    }

    @Test
    @DisplayName("5. WebSocket @MessageMapping /trips/{tripId}/chat gọi service khi hợp lệ & từ chối khi thiếu Principal")
    void sendMessageWs_handlesPrincipal() {
        SendMessageRequest request = SendMessageRequest.builder()
                .content("Tin nhắn realtime")
                .build();

        tripChatController.sendMessageWs(10L, request, authentication);
        verify(tripChatService).sendMessage(eq(10L), eq(request), any(User.class));

        assertThatThrownBy(() -> tripChatController.sendMessageWs(10L, request, null))
                .isInstanceOf(AccessDeniedException.class);
    }
}

