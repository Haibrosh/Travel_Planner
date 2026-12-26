package com.travel.planner.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.WeatherForecastResponse;
import com.travel.planner.dto.WeatherForecastResponse.DailySummary;
import com.travel.planner.dto.WeatherForecastResponse.HourlyPoint;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Service lấy dự báo thời tiết theo tọa độ & ngày từ Open-Meteo (miễn phí, không cần API key).
 * Cache toàn bộ 16 ngày theo lưới tọa độ làm tròn 2 chữ số thập phân (~1.1 km) trong 3 giờ
 * để chuyển đổi giữa các ngày/địa điểm gần nhau đạt độ trễ ~0ms.
 */
@Service
@Slf4j
public class WeatherService {

    public static final String REASON_OK = "OK";
    public static final String REASON_OUT_OF_RANGE_FUTURE = "OUT_OF_RANGE_FUTURE";
    public static final String REASON_PAST_DATE = "PAST_DATE";
    public static final String REASON_UPSTREAM_UNAVAILABLE = "UPSTREAM_UNAVAILABLE";

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_FORECAST_DAYS_AHEAD = 15;

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final long cacheTtlMillis;
    private final int cacheMaxSize;
    private final Clock clock;

    private final Object cacheLock = new Object();
    private final Map<String, LocationForecastCacheEntry> forecastCache;

    public record WmoDescriptor(String conditionType, String conditionLabel) {
    }

    private record ParsedDayForecast(DailySummary daily, List<HourlyPoint> hourly) {
    }

    private record LocationForecastCacheEntry(
            Map<String, ParsedDayForecast> byDate,
            long expiresAtMillis
    ) {
    }

    @Autowired
    public WeatherService(
            RestClient.Builder restClientBuilder,
            ObjectMapper objectMapper,
            @Value("${app.weather.base-url:https://api.open-meteo.com}") String baseUrl,
            @Value("${app.weather.timeout-ms:4500}") long timeoutMs,
            @Value("${app.weather.cache-ttl-minutes:180}") long cacheTtlMinutes,
            @Value("${app.weather.cache-max-size:400}") int cacheMaxSize
    ) {
        this(
                buildRestClient(restClientBuilder, timeoutMs),
                objectMapper,
                baseUrl,
                Math.max(0L, cacheTtlMinutes) * 60_000L,
                cacheMaxSize,
                Clock.system(VIETNAM_ZONE)
        );
    }

    WeatherService(
            RestClient restClient,
            ObjectMapper objectMapper,
            String baseUrl,
            long cacheTtlMillis,
            int cacheMaxSize,
            Clock clock
    ) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
        this.baseUrl = normalizeBaseUrl(baseUrl);
        this.cacheTtlMillis = Math.max(0L, cacheTtlMillis);
        this.cacheMaxSize = Math.max(1, cacheMaxSize);
        this.clock = clock;
        this.forecastCache = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, LocationForecastCacheEntry> eldest) {
                return size() > WeatherService.this.cacheMaxSize;
            }
        };
    }

    public WeatherForecastResponse getForecast(double latitude, double longitude, String rawDate) {
        if (!Double.isFinite(latitude) || Math.abs(latitude) > 90.0
                || !Double.isFinite(longitude) || Math.abs(longitude) > 180.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tọa độ vĩ độ/kinh độ không hợp lệ.");
        }

        final LocalDate targetDate;
        try {
            targetDate = LocalDate.parse(rawDate == null ? "" : rawDate.trim());
        } catch (DateTimeParseException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Định dạng ngày phải là YYYY-MM-DD.");
        }

        double roundedLat = Math.round(latitude * 100.0) / 100.0;
        double roundedLng = Math.round(longitude * 100.0) / 100.0;
        String dateKey = targetDate.toString();

        LocalDate today = LocalDate.now(clock.withZone(VIETNAM_ZONE));
        long daysOffset = ChronoUnit.DAYS.between(today, targetDate);

        if (daysOffset < -1) {
            return WeatherForecastResponse.builder()
                    .available(false)
                    .reason(REASON_PAST_DATE)
                    .message("Ngày này đã qua nên không còn dữ liệu dự báo thời tiết.")
                    .date(dateKey)
                    .latitude(roundedLat)
                    .longitude(roundedLng)
                    .hourly(Collections.emptyList())
                    .build();
        }

        if (daysOffset > MAX_FORECAST_DAYS_AHEAD) {
            return WeatherForecastResponse.builder()
                    .available(false)
                    .reason(REASON_OUT_OF_RANGE_FUTURE)
                    .message("Dự báo thời tiết chi tiết khả dụng trong vòng 16 ngày trước ngày đi.")
                    .date(dateKey)
                    .latitude(roundedLat)
                    .longitude(roundedLng)
                    .hourly(Collections.emptyList())
                    .build();
        }

        Map<String, ParsedDayForecast> locationDays = fetchOrGetCachedLocation(roundedLat, roundedLng);
        ParsedDayForecast matched = locationDays != null ? locationDays.get(dateKey) : null;

        if (matched == null) {
            return WeatherForecastResponse.builder()
                    .available(false)
                    .reason(REASON_UPSTREAM_UNAVAILABLE)
                    .message("Tạm thời chưa lấy được dữ liệu thời tiết cho ngày này.")
                    .date(dateKey)
                    .latitude(roundedLat)
                    .longitude(roundedLng)
                    .hourly(Collections.emptyList())
                    .build();
        }

        return WeatherForecastResponse.builder()
                .available(true)
                .reason(REASON_OK)
                .message("Dự báo thời tiết từ Open-Meteo (múi giờ Việt Nam).")
                .date(dateKey)
                .latitude(roundedLat)
                .longitude(roundedLng)
                .daily(matched.daily())
                .hourly(matched.hourly())
                .build();
    }

    private Map<String, ParsedDayForecast> fetchOrGetCachedLocation(double roundedLat, double roundedLng) {
        String cacheKey = String.format(Locale.ROOT, "%.2f,%.2f", roundedLat, roundedLng);
        long now = clock.millis();

        if (cacheTtlMillis > 0) {
            synchronized (cacheLock) {
                LocationForecastCacheEntry entry = forecastCache.get(cacheKey);
                if (entry != null) {
                    if (entry.expiresAtMillis() > now) {
                        return entry.byDate();
                    }
                    forecastCache.remove(cacheKey);
                }
            }
        }

        try {
            URI uri = URI.create(String.format(
                    Locale.ROOT,
                    "%s/v1/forecast?latitude=%.2f&longitude=%.2f"
                            + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
                            + "&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m"
                            + "&timezone=Asia%%2FHo_Chi_Minh&past_days=1&forecast_days=16",
                    baseUrl,
                    roundedLat,
                    roundedLng
            ));

            String rawBody = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(String.class);

            if (rawBody == null || rawBody.isBlank()) {
                return null;
            }

            Map<String, ParsedDayForecast> parsed = parseOpenMeteoPayload(rawBody);
            if (parsed.isEmpty()) {
                return null;
            }

            if (cacheTtlMillis > 0) {
                synchronized (cacheLock) {
                    forecastCache.put(
                            cacheKey,
                            new LocationForecastCacheEntry(parsed, clock.millis() + cacheTtlMillis)
                    );
                }
            }
            return parsed;
        } catch (Exception ex) {
            log.warn("Open-Meteo weather request failed for {}: {}", cacheKey, ex.getMessage());
            return null;
        }
    }

    Map<String, ParsedDayForecast> parseOpenMeteoPayload(String rawBody) throws Exception {
        JsonNode root = objectMapper.readTree(rawBody);
        Map<String, List<HourlyPoint>> hourlyByDate = new HashMap<>();

        JsonNode hourlyNode = root.path("hourly");
        JsonNode hourlyTimes = hourlyNode.path("time");
        JsonNode hourlyTemps = hourlyNode.path("temperature_2m");
        JsonNode hourlyPrecip = hourlyNode.path("precipitation_probability");
        JsonNode hourlyCodes = hourlyNode.path("weather_code");
        JsonNode hourlyWinds = hourlyNode.path("wind_speed_10m");

        if (hourlyTimes.isArray()) {
            for (int i = 0; i < hourlyTimes.size(); i++) {
                String isoLocal = hourlyTimes.get(i).asText("");
                // Open-Meteo format: "2026-12-26T08:00"
                if (isoLocal.length() < 16 || isoLocal.charAt(10) != 'T') continue;
                String dPart = isoLocal.substring(0, 10);
                String tPart = isoLocal.substring(11, 16);
                int hourNum;
                try {
                    hourNum = Integer.parseInt(tPart.substring(0, 2));
                } catch (NumberFormatException e) {
                    continue;
                }

                int code = getIntAt(hourlyCodes, i, 0);
                WmoDescriptor desc = describeWmoCode(code);

                HourlyPoint point = HourlyPoint.builder()
                        .hour(hourNum)
                        .time(tPart)
                        .tempC(getDoubleAt(hourlyTemps, i))
                        .precipitationProbability(getNullableIntAt(hourlyPrecip, i))
                        .weatherCode(code)
                        .conditionType(desc.conditionType())
                        .conditionLabel(desc.conditionLabel())
                        .windSpeedKmh(getDoubleAt(hourlyWinds, i))
                        .build();

                hourlyByDate.computeIfAbsent(dPart, k -> new ArrayList<>(24)).add(point);
            }
        }

        Map<String, ParsedDayForecast> result = new HashMap<>();
        JsonNode dailyNode = root.path("daily");
        JsonNode dailyTimes = dailyNode.path("time");
        JsonNode dailyCodes = dailyNode.path("weather_code");
        JsonNode dailyMax = dailyNode.path("temperature_2m_max");
        JsonNode dailyMin = dailyNode.path("temperature_2m_min");
        JsonNode dailyPrecipMax = dailyNode.path("precipitation_probability_max");

        if (dailyTimes.isArray()) {
            for (int i = 0; i < dailyTimes.size(); i++) {
                String dateStr = dailyTimes.get(i).asText("");
                if (dateStr.isBlank()) continue;

                int code = getIntAt(dailyCodes, i, 0);
                WmoDescriptor desc = describeWmoCode(code);

                DailySummary summary = DailySummary.builder()
                        .weatherCode(code)
                        .conditionType(desc.conditionType())
                        .conditionLabel(desc.conditionLabel())
                        .tempMaxC(getDoubleAt(dailyMax, i))
                        .tempMinC(getDoubleAt(dailyMin, i))
                        .maxPrecipitationProbability(getNullableIntAt(dailyPrecipMax, i))
                        .build();

                List<HourlyPoint> hours = hourlyByDate.getOrDefault(dateStr, Collections.emptyList());
                result.put(dateStr, new ParsedDayForecast(summary, Collections.unmodifiableList(hours)));
            }
        }

        return result;
    }

    public static WmoDescriptor describeWmoCode(int code) {
        if (code == 0) {
            return new WmoDescriptor("CLEAR", "Trời quang, nắng đẹp");
        }
        if (code == 1 || code == 2) {
            return new WmoDescriptor("PARTLY_CLOUDY", "Nắng nhẹ, ít mây");
        }
        if (code == 3) {
            return new WmoDescriptor("CLOUDY", "Trời nhiều mây");
        }
        if (code == 45 || code == 48) {
            return new WmoDescriptor("FOG", "Có sương mù");
        }
        if (code >= 51 && code <= 57) {
            return new WmoDescriptor("DRIZZLE", "Mưa phùn nhẹ");
        }
        if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
            return new WmoDescriptor("RAIN", code >= 65 || code == 82 ? "Mưa to" : "Có mưa rào");
        }
        if ((code >= 71 && code <= 77) || code == 85 || code == 86) {
            return new WmoDescriptor("SNOW", "Lạnh giá / Có tuyết");
        }
        if (code >= 95) {
            return new WmoDescriptor("STORM", "Có giông bão");
        }
        return new WmoDescriptor("PARTLY_CLOUDY", "Thời tiết ôn hòa");
    }

    private static Double getDoubleAt(JsonNode arrayNode, int index) {
        if (!arrayNode.isArray() || index >= arrayNode.size()) return null;
        JsonNode item = arrayNode.get(index);
        return item != null && item.isNumber() ? Math.round(item.asDouble() * 10.0) / 10.0 : null;
    }

    private static Integer getNullableIntAt(JsonNode arrayNode, int index) {
        if (!arrayNode.isArray() || index >= arrayNode.size()) return null;
        JsonNode item = arrayNode.get(index);
        return item != null && item.isNumber() ? item.asInt() : null;
    }

    private static int getIntAt(JsonNode arrayNode, int index, int fallback) {
        Integer v = getNullableIntAt(arrayNode, index);
        return v != null ? v : fallback;
    }

    private static String normalizeBaseUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            return "https://api.open-meteo.com";
        }
        return raw.trim().replaceAll("/+$", "");
    }

    private static RestClient buildRestClient(RestClient.Builder builder, long timeoutMs) {
        long safeTimeoutMs = timeoutMs > 0 ? timeoutMs : 4500L;
        Duration timeout = Duration.ofMillis(safeTimeoutMs);
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(timeout)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(timeout);
        return builder.clone()
                .requestFactory(requestFactory)
                .build();
    }
}
