package com.travel.planner.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CorsOriginValidatorTest {

    @Test
    @DisplayName("Chuẩn hóa danh sách origin ngăn cách bằng dấu phẩy, trim khoảng trắng và xóa dấu / cuối")
    void resolveAllowedOrigins_normalizesValidOrigins() {
        List<String> origins = CorsOriginValidator.resolveAllowedOrigins(
                " https://travel-planner.vercel.app/ , http://localhost:3000/ , https://travel-planner.vercel.app ",
                false
        );

        assertThat(origins).containsExactly(
                "https://travel-planner.vercel.app",
                "http://localhost:3000"
        );
    }

    @Test
    @DisplayName("Từ chối wildcard (*) hoặc giá trị rỗng trong CORS_ALLOWED_ORIGINS")
    void resolveAllowedOrigins_rejectsWildcardAndBlank() {
        assertThatThrownBy(() -> CorsOriginValidator.resolveAllowedOrigins("*", false))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("wildcard");

        assertThatThrownBy(() -> CorsOriginValidator.resolveAllowedOrigins("https://*.vercel.app", true))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("wildcard");

        assertThatThrownBy(() -> CorsOriginValidator.resolveAllowedOrigins("   ", false))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("không được để trống");
    }

    @Test
    @DisplayName("Production profile: chỉ chấp nhận domain HTTPS hợp lệ, từ chối localhost và HTTP")
    void resolveAllowedOrigins_productionEnforcesStrictHttpsAndNoLocalhost() {
        List<String> prodOrigins = CorsOriginValidator.resolveAllowedOrigins(
                "https://travel-planner.vercel.app/",
                true
        );
        assertThat(prodOrigins).containsExactly("https://travel-planner.vercel.app");

        assertThatThrownBy(() -> CorsOriginValidator.resolveAllowedOrigins("http://localhost:3000", true))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("HTTPS");

        assertThatThrownBy(() -> CorsOriginValidator.resolveAllowedOrigins("https://localhost:3000", true))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("localhost");

        assertThatThrownBy(() -> CorsOriginValidator.resolveAllowedOrigins("http://travel-planner.vercel.app", true))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("HTTPS");
    }

    @Test
    @DisplayName("Phát hiện chính xác profile prod / production")
    void isProductionProfile_detectsProdProfiles() {
        MockEnvironment devEnv = new MockEnvironment();
        devEnv.setActiveProfiles("staging");
        assertThat(CorsOriginValidator.isProductionProfile(devEnv)).isFalse();

        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");
        assertThat(CorsOriginValidator.isProductionProfile(prodEnv)).isTrue();
    }
}
