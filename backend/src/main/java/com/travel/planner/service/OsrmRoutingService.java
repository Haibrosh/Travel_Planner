package com.travel.planner.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.RouteCoordinateDto;
import com.travel.planner.util.RouteOptimizer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Service gọi OSRM Route API để lấy hình học đường đi thật (GeoJSON),
 * quãng đường bộ (km), thời gian di chuyển (phút) và tên tuyến đường chính từng chặng.
 * Hỗ trợ timeout 3s, cache theo tọa độ và fallback đường thẳng an toàn khi OSRM lỗi.
 */
@Slf4j
@Service
public class OsrmRoutingService {

    public static final String SOURCE_OSRM = "OSRM";
    public static final String SOURCE_FALLBACK = "FALLBACK_STRAIGHT_LINE";
    public static final String SOURCE_NONE = "NONE";
    public static final double FALLBACK_SPEED_KMH = 30.0;

    private static final String DEFAULT_BASE_URL = "https://router.project-osrm.org";
    private static final String DEFAULT_PROFILE = "driving";

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final String profile;
    private final long cacheTtlMillis;
    private final int cacheMaxSize;

    private final Object cacheLock = new Object();
    private final Map<String, CacheEntry> routeCache;

    public record LegResult(
            double realDistanceKm,
            double durationMinutes,
            String summary,
            List<RouteCoordinateDto> roadGeometry
    ) {
    }

    public record RouteResult(
            List<RouteCoordinateDto> roadGeometry,
            double realDistanceKm,
            double durationMinutes,
            List<LegResult> legs,
            boolean fallbackUsed,
            String routingSource
    ) {
    }

    private record CacheEntry(RouteResult result, long expiresAtMillis) {
    }

    @Autowired
    public OsrmRoutingService(
            RestClient.Builder restClientBuilder,
            ObjectMapper objectMapper,
            @Value("${app.osrm.base-url:https://router.project-osrm.org}") String baseUrl,
            @Value("${app.osrm.profile:driving}") String profile,
            @Value("${app.osrm.timeout-ms:3000}") long timeoutMs,
            @Value("${app.osrm.cache-ttl-minutes:30}") long cacheTtlMinutes,
            @Value("${app.osrm.cache-max-size:500}") int cacheMaxSize
    ) {
        this(
                buildRestClient(restClientBuilder, timeoutMs),
                objectMapper,
                baseUrl,
                profile,
                Math.max(0L, cacheTtlMinutes) * 60_000L,
                cacheMaxSize
        );
    }

    OsrmRoutingService(
            RestClient restClient,
            ObjectMapper objectMapper,
            String baseUrl,
            String profile,
            long cacheTtlMillis,
            int cacheMaxSize
    ) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
        this.baseUrl = normalizeBaseUrl(baseUrl);
        this.profile = normalizeProfile(profile);
        this.cacheTtlMillis = Math.max(0L, cacheTtlMillis);
        this.cacheMaxSize = Math.max(1, cacheMaxSize);
        this.routeCache = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, CacheEntry> eldest) {
                return size() > OsrmRoutingService.this.cacheMaxSize;
            }
        };
    }

    private static RestClient buildRestClient(RestClient.Builder builder, long timeoutMs) {
        long safeTimeoutMs = timeoutMs > 0 ? timeoutMs : 3000L;
        Duration timeout = Duration.ofMillis(safeTimeoutMs);
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(timeout)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(timeout);
        return builder.requestFactory(requestFactory).build();
    }

    /**
     * Lấy lộ trình đường bộ thực tế qua danh sách tọa độ theo đúng thứ tự truyền vào.
     * Tự động fallback sang đường thẳng nếu OSRM lỗi, timeout hoặc tọa độ không hợp lệ.
     */
    public RouteResult getRoute(List<RouteOptimizer.Coordinate> coordinates) {
        if (coordinates == null || coordinates.isEmpty()) {
            return new RouteResult(List.of(), 0.0, 0.0, List.of(), false, SOURCE_NONE);
        }

        if (coordinates.size() == 1) {
            RouteOptimizer.Coordinate single = coordinates.get(0);
            List<RouteCoordinateDto> singleGeom = isValidCoordinate(single)
                    ? List.of(toDto(single))
                    : List.of();
            return new RouteResult(singleGeom, 0.0, 0.0, List.of(), false, SOURCE_NONE);
        }

        if (!allCoordinatesValid(coordinates)) {
            log.warn("Phát hiện tọa độ không hợp lệ khi gọi OSRM ({} điểm), chuyển sang fallback đường thẳng.",
                    coordinates.size());
            return buildStraightLineFallback(coordinates);
        }

        String cacheKey = buildCacheKey(coordinates);
        RouteResult cached = getCached(cacheKey);
        if (cached != null) {
            return cached;
        }

        String requestUrl = buildRequestUrl(coordinates);
        try {
            String rawBody = restClient.get()
                    .uri(requestUrl)
                    .retrieve()
                    .body(String.class);

            RouteResult parsed = parseOsrmResponse(rawBody, coordinates);
            if (parsed != null) {
                putCache(cacheKey, parsed);
                return parsed;
            }
            log.warn("Phản hồi OSRM không hợp lệ cho {} điểm, chuyển sang fallback đường thẳng.", coordinates.size());
        } catch (Exception ex) {
            log.warn("Lỗi hoặc timeout khi gọi OSRM ({}): {}", requestUrl, ex.getMessage());
        }

        return buildStraightLineFallback(coordinates);
    }

    void clearCache() {
        synchronized (cacheLock) {
            routeCache.clear();
        }
    }

    private RouteResult parseOsrmResponse(String rawBody, List<RouteOptimizer.Coordinate> stops) {
        if (rawBody == null || rawBody.isBlank()) {
            return null;
        }
        try {
            JsonNode root = objectMapper.readTree(rawBody);
            if (!"Ok".equals(root.path("code").asText())) {
                return null;
            }

            JsonNode routes = root.path("routes");
            if (!routes.isArray() || routes.isEmpty()) {
                return null;
            }

            JsonNode route = routes.get(0);
            List<RouteCoordinateDto> roadGeometry = parseGeoJsonCoordinates(
                    route.path("geometry").path("coordinates"));
            if (roadGeometry.size() < 2) {
                return null;
            }

            double distanceMeters = route.path("distance").asDouble(-1.0);
            double durationSeconds = route.path("duration").asDouble(-1.0);
            if (!Double.isFinite(distanceMeters) || distanceMeters < 0.0
                    || !Double.isFinite(durationSeconds) || durationSeconds < 0.0) {
                return null;
            }

            JsonNode legsNode = route.path("legs");
            int expectedLegs = stops.size() - 1;
            if (!legsNode.isArray() || legsNode.size() != expectedLegs) {
                return null;
            }

            List<LegResult> legs = new ArrayList<>(expectedLegs);
            for (int i = 0; i < expectedLegs; i++) {
                JsonNode legNode = legsNode.get(i);
                double legDistMeters = legNode.path("distance").asDouble(-1.0);
                double legDurSeconds = legNode.path("duration").asDouble(-1.0);
                if (!Double.isFinite(legDistMeters) || legDistMeters < 0.0
                        || !Double.isFinite(legDurSeconds) || legDurSeconds < 0.0) {
                    return null;
                }

                String rawSummary = legNode.path("summary").asText("");
                String summary = rawSummary.isBlank() ? null : rawSummary.trim();

                List<RouteCoordinateDto> legGeometry = parseLegGeometryFromSteps(legNode.path("steps"));
                if (legGeometry.size() < 2) {
                    legGeometry = List.of(toDto(stops.get(i)), toDto(stops.get(i + 1)));
                }

                legs.add(new LegResult(
                        round2(legDistMeters / 1000.0),
                        round1(legDurSeconds / 60.0),
                        summary,
                        legGeometry
                ));
            }

            return new RouteResult(
                    roadGeometry,
                    round2(distanceMeters / 1000.0),
                    round1(durationSeconds / 60.0),
                    List.copyOf(legs),
                    false,
                    SOURCE_OSRM
            );
        } catch (Exception ex) {
            log.warn("Không thể phân tích JSON phản hồi từ OSRM: {}", ex.getMessage());
            return null;
        }
    }

    private List<RouteCoordinateDto> parseLegGeometryFromSteps(JsonNode stepsNode) {
        if (!stepsNode.isArray() || stepsNode.isEmpty()) {
            return List.of();
        }
        List<RouteCoordinateDto> points = new ArrayList<>();
        for (JsonNode step : stepsNode) {
            List<RouteCoordinateDto> stepCoords = parseGeoJsonCoordinates(
                    step.path("geometry").path("coordinates"));
            for (RouteCoordinateDto point : stepCoords) {
                appendIfDistinct(points, point);
            }
        }
        return points.size() >= 2 ? List.copyOf(points) : List.of();
    }

    private List<RouteCoordinateDto> parseGeoJsonCoordinates(JsonNode coordsNode) {
        if (!coordsNode.isArray() || coordsNode.isEmpty()) {
            return List.of();
        }
        List<RouteCoordinateDto> points = new ArrayList<>(coordsNode.size());
        for (JsonNode pair : coordsNode) {
            if (!pair.isArray() || pair.size() < 2) {
                return List.of();
            }
            double lon = pair.get(0).asDouble(Double.NaN);
            double lat = pair.get(1).asDouble(Double.NaN);
            if (!isValidLatLon(lat, lon)) {
                return List.of();
            }
            appendIfDistinct(points, RouteCoordinateDto.builder()
                    .latitude(lat)
                    .longitude(lon)
                    .build());
        }
        return List.copyOf(points);
    }

    private RouteResult buildStraightLineFallback(List<RouteOptimizer.Coordinate> coordinates) {
        List<RouteCoordinateDto> roadGeometry = coordinates.stream()
                .filter(OsrmRoutingService::isValidCoordinate)
                .map(OsrmRoutingService::toDto)
                .toList();

        int legCount = Math.max(0, coordinates.size() - 1);
        List<LegResult> legs = new ArrayList<>(legCount);
        double rawTotalKm = 0.0;

        for (int i = 0; i < legCount; i++) {
            RouteOptimizer.Coordinate from = coordinates.get(i);
            RouteOptimizer.Coordinate to = coordinates.get(i + 1);
            if (isValidCoordinate(from) && isValidCoordinate(to)) {
                double legKmRaw = RouteOptimizer.haversine(from, to);
                rawTotalKm += legKmRaw;
                double legKm = round2(legKmRaw);
                double legMin = round1((legKmRaw / FALLBACK_SPEED_KMH) * 60.0);
                legs.add(new LegResult(
                        legKm,
                        legMin,
                        null,
                        List.of(toDto(from), toDto(to))
                ));
            } else {
                legs.add(new LegResult(0.0, 0.0, null, List.of()));
            }
        }

        double totalKm = round2(rawTotalKm);
        double totalMinutes = round1((rawTotalKm / FALLBACK_SPEED_KMH) * 60.0);

        return new RouteResult(
                roadGeometry,
                totalKm,
                totalMinutes,
                List.copyOf(legs),
                true,
                SOURCE_FALLBACK
        );
    }

    private String buildRequestUrl(List<RouteOptimizer.Coordinate> coordinates) {
        String coordParam = coordinates.stream()
                .map(c -> String.format(Locale.US, "%.6f,%.6f", c.longitude(), c.latitude()))
                .collect(Collectors.joining(";"));
        return baseUrl + "/route/v1/" + profile + "/" + coordParam
                + "?overview=full&geometries=geojson&steps=true";
    }

    private String buildCacheKey(List<RouteOptimizer.Coordinate> coordinates) {
        String coordKey = coordinates.stream()
                .map(c -> String.format(Locale.US, "%.5f,%.5f", c.latitude(), c.longitude()))
                .collect(Collectors.joining(";"));
        return profile + ":" + coordKey;
    }

    private RouteResult getCached(String key) {
        if (cacheTtlMillis <= 0L) {
            return null;
        }
        long now = System.currentTimeMillis();
        synchronized (cacheLock) {
            CacheEntry entry = routeCache.get(key);
            if (entry == null) {
                return null;
            }
            if (now >= entry.expiresAtMillis()) {
                routeCache.remove(key);
                return null;
            }
            return entry.result();
        }
    }

    private void putCache(String key, RouteResult result) {
        if (cacheTtlMillis <= 0L || result == null || result.fallbackUsed() || !SOURCE_OSRM.equals(result.routingSource())) {
            return;
        }
        long expiresAt = System.currentTimeMillis() + cacheTtlMillis;
        synchronized (cacheLock) {
            routeCache.put(key, new CacheEntry(result, expiresAt));
        }
    }

    private static void appendIfDistinct(List<RouteCoordinateDto> points, RouteCoordinateDto next) {
        if (!points.isEmpty()) {
            RouteCoordinateDto prev = points.get(points.size() - 1);
            if (Double.compare(prev.getLatitude(), next.getLatitude()) == 0
                    && Double.compare(prev.getLongitude(), next.getLongitude()) == 0) {
                return;
            }
        }
        points.add(next);
    }

    private static boolean allCoordinatesValid(List<RouteOptimizer.Coordinate> coordinates) {
        for (RouteOptimizer.Coordinate c : coordinates) {
            if (!isValidCoordinate(c)) {
                return false;
            }
        }
        return true;
    }

    private static boolean isValidCoordinate(RouteOptimizer.Coordinate c) {
        return c != null && isValidLatLon(c.latitude(), c.longitude());
    }

    private static boolean isValidLatLon(double lat, double lon) {
        return Double.isFinite(lat) && Math.abs(lat) <= 90.0
                && Double.isFinite(lon) && Math.abs(lon) <= 180.0;
    }

    private static RouteCoordinateDto toDto(RouteOptimizer.Coordinate c) {
        return RouteCoordinateDto.builder()
                .latitude(c.latitude())
                .longitude(c.longitude())
                .build();
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    private static String normalizeBaseUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return DEFAULT_BASE_URL;
        }
        String trimmed = rawUrl.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed.isEmpty() ? DEFAULT_BASE_URL : trimmed;
    }

    private static String normalizeProfile(String rawProfile) {
        if (rawProfile == null || rawProfile.isBlank()) {
            return DEFAULT_PROFILE;
        }
        return rawProfile.trim().toLowerCase(Locale.ROOT);
    }
}

