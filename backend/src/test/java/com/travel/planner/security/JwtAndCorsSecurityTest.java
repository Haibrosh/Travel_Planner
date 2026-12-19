package com.travel.planner.security;

import com.travel.planner.config.GlobalExceptionHandler;
import com.travel.planner.controller.AdminController;
import com.travel.planner.model.User;
import com.travel.planner.service.AdminService;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.SecretKey;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class JwtAndCorsSecurityTest {

    private static final String TEST_SECRET =
            "f2d8c9a1b4e6f0123456789abcdef0123456789abcdef0123456789abcdef012";
    private static final String DEV_FALLBACK_SECRET =
            "84518923c5837651a51187493a3848b61c15f91752b5757b32d20b601f2f8118";

    @Nested
    class JwtServiceUnitTests {

        private JwtService jwtService;
        private CustomUserDetails userDetails;

        @BeforeEach
        void setUp() {
            jwtService = new JwtService();
            ReflectionTestUtils.setField(jwtService, "secretKey", TEST_SECRET);
            ReflectionTestUtils.setField(jwtService, "jwtExpiration", 60_000L);

            User user = User.builder()
                    .userId(10L)
                    .email("user@travel.com")
                    .username("traveler")
                    .password("hashed")
                    .role("ROLE_USER")
                    .isLocked(false)
                    .build();
            userDetails = new CustomUserDetails(user);
        }

        @Test
        @DisplayName("Token hợp lệ trích xuất username đúng và isTokenValid = true")
        void validToken_passesValidation() {
            String token = jwtService.generateToken(userDetails);

            assertThat(jwtService.extractUsername(token)).isEqualTo("user@travel.com");
            assertThat(jwtService.isTokenValid(token, userDetails)).isTrue();
        }

        @Test
        @DisplayName("Token hết hạn: extractUsername ném ExpiredJwtException và isTokenValid trả false")
        void expiredToken_isRejected() {
            ReflectionTestUtils.setField(jwtService, "jwtExpiration", -5_000L);
            String expiredToken = jwtService.generateToken(userDetails);

            assertThatThrownBy(() -> jwtService.extractUsername(expiredToken))
                    .isInstanceOf(ExpiredJwtException.class);
            assertThat(jwtService.isTokenValid(expiredToken, userDetails)).isFalse();
        }

        @Test
        @DisplayName("Token sai chữ ký hoặc thiếu claim exp trả false an toàn (không NPE)")
        void tamperedOrMissingExpirationToken_returnsFalse() {
            String token = jwtService.generateToken(userDetails);
            String tampered = token.substring(0, token.length() - 2) + "xx";
            assertThat(jwtService.isTokenValid(tampered, userDetails)).isFalse();

            SecretKey key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(TEST_SECRET));
            String noExpToken = Jwts.builder()
                    .subject("user@travel.com")
                    .issuedAt(new Date())
                    .signWith(key)
                    .compact();
            assertThat(jwtService.isTokenValid(noExpToken, userDetails)).isFalse();
        }

        @Test
        @DisplayName("Invite token (subject = trip-invite) không thể dùng làm Access Token")
        void inviteToken_cannotAuthenticateAsAccessToken() {
            InviteTokenService inviteTokenService = new InviteTokenService();
            ReflectionTestUtils.setField(inviteTokenService, "secretKey", TEST_SECRET);
            String inviteToken = inviteTokenService.generateInviteToken(99L);

            User fakeInviteUser = User.builder()
                    .userId(999L)
                    .email(JwtService.INVITE_TOKEN_SUBJECT)
                    .username("attacker")
                    .password("x")
                    .role("ROLE_USER")
                    .build();

            assertThat(jwtService.isTokenValid(inviteToken, new CustomUserDetails(fakeInviteUser))).isFalse();
        }

        @Test
        @DisplayName("Production profile: từ chối JWT_SECRET mặc định của dev hoặc secret quá ngắn")
        void validateConfiguration_onProdRejectsDevOrShortSecret() {
            MockEnvironment prodEnv = new MockEnvironment();
            prodEnv.setActiveProfiles("prod");
            ReflectionTestUtils.setField(jwtService, "environment", prodEnv);

            ReflectionTestUtils.setField(jwtService, "secretKey", DEV_FALLBACK_SECRET);
            assertThatThrownBy(() -> jwtService.validateConfiguration())
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("mặc định");

            ReflectionTestUtils.setField(jwtService, "secretKey", "short-secret");
            assertThatThrownBy(() -> jwtService.validateConfiguration())
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("32 bytes");
        }
    }

    @Nested
    @WebMvcTest(controllers = AdminController.class)
    @Import({SecurityConfig.class, JwtAuthenticationFilter.class, GlobalExceptionHandler.class})
    @TestPropertySource(properties = "app.cors.allowed-origins=https://travel-planner.vercel.app")
    class CorsAndFilterMvcTests {

        @Autowired
        private MockMvc mockMvc;

        @MockBean
        private AdminService adminService;

        @MockBean
        private JwtService jwtService;

        @MockBean
        private UserDetailsService userDetailsService;

        @Test
        @DisplayName("CORS preflight cho phép đúng domain Vercel và chặn domain lạ")
        void corsPreflight_allowsOnlyConfiguredVercelOrigin() throws Exception {
            mockMvc.perform(options("/api/v1/admin/stats")
                            .header("Origin", "https://travel-planner.vercel.app")
                            .header("Access-Control-Request-Method", "GET"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Access-Control-Allow-Origin", "https://travel-planner.vercel.app"))
                    .andExpect(header().string("Access-Control-Allow-Credentials", "true"));

            mockMvc.perform(options("/api/v1/admin/stats")
                            .header("Origin", "https://attacker.evil.com")
                            .header("Access-Control-Request-Method", "GET"))
                    .andExpect(status().isForbidden())
                    .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        }

        @Test
        @DisplayName("JWT hết hạn -> 401 Unauthorized và không lộ thông tin nội bộ")
        void expiredJwt_returns401WithoutLeakingDetails() throws Exception {
            when(jwtService.extractUsername("expired-jwt"))
                    .thenThrow(new ExpiredJwtException(null, null, "JWT expired at 2026-01-01T00:00:00Z"));

            String body = mockMvc.perform(get("/api/v1/admin/stats")
                            .header("Authorization", "Bearer expired-jwt"))
                    .andExpect(status().isUnauthorized())
                    .andReturn()
                    .getResponse()
                    .getContentAsString();

            assertThat(body).doesNotContain("JWT expired at");
        }

        @Test
        @DisplayName("Invite token gửi vào header Authorization -> 401 và không query UserDetailsService")
        void inviteTokenInBearerHeader_returns401() throws Exception {
            when(jwtService.extractUsername("invite-jwt")).thenReturn(JwtService.INVITE_TOKEN_SUBJECT);

            mockMvc.perform(get("/api/v1/admin/stats")
                            .header("Authorization", "Bearer invite-jwt"))
                    .andExpect(status().isUnauthorized());

            verifyNoInteractions(userDetailsService);
        }
    }
}
