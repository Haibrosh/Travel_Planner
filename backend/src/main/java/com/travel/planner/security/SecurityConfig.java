package com.travel.planner.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.ErrorResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Chức năng: Cấu hình an ninh tổng thể (Security Filter Chain, CORS, BCrypt, Stateless Session, Phân quyền).
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final UserDetailsService userDetailsService;
    private final Environment environment;

    // Danh sách origin FE được phép gọi API, đọc từ application.yml (app.cors.allowed-origins)
    @Value("${app.cors.allowed-origins}")
    private String allowedOrigins;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, ObjectMapper objectMapper) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            // Bật CORS, dùng bean corsConfigurationSource() bên dưới
            .cors(Customizer.withDefaults())
            .authorizeHttpRequests(auth -> auth
                // Công khai các API Auth, API báo lỗi và tài liệu Swagger
                .requestMatchers("/auth/**", "/error").permitAll()
                // Cho phép WebSocket handshake không cần JWT HTTP (xác thực ở tầng STOMP)
                .requestMatchers("/ws/**").permitAll()
                .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                // Công khai API tra cứu điểm đến / tỉnh thành
                // Mở thêm API địa điểm, chỉ cho GET (API chỉ đọc); map cả /api/v1/** (FE đang gọi) và /api/** (tương thích ngược)
                .requestMatchers(HttpMethod.GET,
                        "/api/v1/destinations/**", "/api/destinations/**",
                        "/api/v1/places/**", "/api/places/**",
                        "/api/v1/weather/**", "/api/weather/**").permitAll()
                // Phân quyền Admin: chỉ ROLE_ADMIN được truy cập toàn bộ API quản trị
                .requestMatchers("/api/v1/admin/**", "/admin/**").hasRole("ADMIN")
                // Mọi request còn lại đều phải có JWT Token hợp lệ
                .anyRequest().authenticated()
            )
            // Thiếu hoặc sai token -> trả 401 để FE biết cần đăng nhập lại; thiếu quyền -> trả 403 JSON chuẩn
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(HttpStatus.FORBIDDEN.value());
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.setCharacterEncoding("UTF-8");
                    ErrorResponse errorBody = ErrorResponse.builder()
                            .status(HttpStatus.FORBIDDEN.value())
                            .error("Forbidden")
                            .message("Bạn không có quyền quản trị viên (ROLE_ADMIN) để truy cập tài nguyên này.")
                            .timestamp(LocalDateTime.now())
                            .build();
                    objectMapper.writeValue(response.getWriter(), errorBody);
                })
            )
            // Không lưu session trên server vì dùng JWT (Stateless)
            .sessionManagement(sess -> sess.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authenticationProvider(authenticationProvider())
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    // Hàm đặc biệt: Cho phép FE (mặc định http://localhost:3000) gọi API từ trình duyệt
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        List<String> origins = CorsOriginValidator.resolveAllowedOrigins(
                allowedOrigins,
                CorsOriginValidator.isProductionProfile(environment));
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"));
        config.setExposedHeaders(List.of("X-Trip-Sync-Version"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L); // Cache preflight 1 giờ

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider();
        authProvider.setUserDetailsService(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    // Hàm đặc biệt: Mã hóa mật khẩu bằng thuật toán BCrypt một chiều
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
