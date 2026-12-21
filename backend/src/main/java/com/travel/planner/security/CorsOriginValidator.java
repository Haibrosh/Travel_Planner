package com.travel.planner.security;

import org.springframework.core.env.Environment;

import java.net.URI;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Chuẩn hóa và kiểm tra danh sách CORS allowed origins dùng chung cho HTTP và WebSocket.
 */
public final class CorsOriginValidator {

    private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]");

    private CorsOriginValidator() {
    }

    public static boolean isProductionProfile(Environment environment) {
        if (environment == null) {
            return false;
        }
        return Arrays.stream(environment.getActiveProfiles())
                .map(profile -> profile.trim().toLowerCase(Locale.ROOT))
                .anyMatch(profile -> "prod".equals(profile) || "production".equals(profile));
    }

    public static List<String> resolveAllowedOrigins(String rawAllowedOrigins, boolean productionProfile) {
        if (rawAllowedOrigins == null || rawAllowedOrigins.isBlank()) {
            throw new IllegalStateException("Cấu hình CORS_ALLOWED_ORIGINS không được để trống.");
        }

        Set<String> normalized = new LinkedHashSet<>();
        for (String token : rawAllowedOrigins.split(",")) {
            String candidate = token.trim();
            while (candidate.endsWith("/")) {
                candidate = candidate.substring(0, candidate.length() - 1);
            }
            if (!candidate.isEmpty()) {
                normalized.add(candidate);
            }
        }

        if (normalized.isEmpty()) {
            throw new IllegalStateException("Cấu hình CORS_ALLOWED_ORIGINS không có origin hợp lệ.");
        }

        for (String origin : normalized) {
            validateOrigin(origin, productionProfile);
        }

        return List.copyOf(normalized);
    }

    private static void validateOrigin(String origin, boolean productionProfile) {
        if ("*".equals(origin) || origin.contains("*")) {
            throw new IllegalStateException(
                    "Không cho phép dùng wildcard (*) trong CORS_ALLOWED_ORIGINS khi bật allowCredentials.");
        }

        URI uri;
        try {
            uri = URI.create(origin);
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("Origin không đúng định dạng URL: " + origin, ex);
        }

        String scheme = uri.getScheme();
        String host = uri.getHost();
        String path = uri.getPath();

        if (scheme == null
                || (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme))
                || host == null || host.isBlank()
                || (path != null && !path.isEmpty())
                || uri.getQuery() != null
                || uri.getFragment() != null
                || uri.getUserInfo() != null) {
            throw new IllegalStateException("Origin không đúng định dạng URL: " + origin);
        }

        if (productionProfile) {
            if (!"https".equalsIgnoreCase(scheme)) {
                throw new IllegalStateException(
                        "Trên môi trường Production, CORS_ALLOWED_ORIGINS bắt buộc dùng HTTPS: " + origin);
            }
            if (LOCAL_HOSTS.contains(host.toLowerCase(Locale.ROOT))) {
                throw new IllegalStateException(
                        "Trên môi trường Production, không cho phép mở CORS cho localhost: " + origin);
            }
        }
    }
}
