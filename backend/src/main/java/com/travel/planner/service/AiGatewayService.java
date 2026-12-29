package com.travel.planner.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Nền tảng AI dùng chung cho toàn bộ tính năng thông minh của Travel Planner (Chặng 4).
 * - Gọi Gemini REST API qua header x-goog-api-key (tương thích cả khóa AQ.* lẫn AIza*)
 * - Ép đầu ra JSON có cấu trúc (responseMimeType = application/json), bỏ qua các block thought nội bộ
 * - Tự động chuyển sang model dự phòng khi model chính quá tải (503/429/404/timeout)
 * - Giới hạn tần suất (sliding window rate-limit) theo từng user để bảo vệ quota
 */
@Service
@Slf4j
public class AiGatewayService {

    private static final long RATE_WINDOW_MILLIS = 60_000L;

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String baseUrl;
    private final String primaryModel;
    private final List<String> modelChain;
    private final int maxRequestsPerMinute;
    private final Clock clock;

    private final ConcurrentHashMap<Long, Deque<Long>> userRequestWindows = new ConcurrentHashMap<>();

    @Autowired
    public AiGatewayService(
            RestClient.Builder restClientBuilder,
            ObjectMapper objectMapper,
            @Value("${app.ai.api-key:}") String apiKey,
            @Value("${app.ai.base-url:https://generativelanguage.googleapis.com}") String baseUrl,
            @Value("${app.ai.model:gemini-3-flash-preview}") String primaryModel,
            @Value("${app.ai.fallback-models:gemini-3.1-flash-lite,gemini-flash-latest}") String fallbackModelsCsv,
            @Value("${app.ai.timeout-ms:25000}") long timeoutMs,
            @Value("${app.ai.rate-limit-per-minute:10}") int maxRequestsPerMinute
    ) {
        this(
                buildRestClient(restClientBuilder, timeoutMs),
                objectMapper,
                apiKey,
                baseUrl,
                primaryModel,
                fallbackModelsCsv,
                maxRequestsPerMinute,
                Clock.systemUTC()
        );
    }

    AiGatewayService(
            RestClient restClient,
            ObjectMapper objectMapper,
            String apiKey,
            String baseUrl,
            String primaryModel,
            String fallbackModelsCsv,
            int maxRequestsPerMinute,
            Clock clock
    ) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.baseUrl = normalizeBaseUrl(baseUrl);
        this.primaryModel = normalizeModelName(
                primaryModel != null && !primaryModel.isBlank() ? primaryModel : "gemini-3-flash-preview"
        );
        this.modelChain = buildModelChain(this.primaryModel, fallbackModelsCsv);
        this.maxRequestsPerMinute = Math.max(1, maxRequestsPerMinute);
        this.clock = clock;
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    public String getPrimaryModel() {
        return primaryModel;
    }

    public List<String> getModelChain() {
        return modelChain;
    }

    /**
     * Gọi Gemini sinh JSON theo cấu trúc và parse trực tiếp sang DTO mục tiêu.
     */
    public <T> T generateStructuredJson(
            Long userId,
            String systemInstruction,
            String userPrompt,
            Class<T> responseType
    ) {
        String rawJson = generateRawJsonText(userId, systemInstruction, userPrompt);
        String sanitized = stripMarkdownCodeFences(rawJson);
        try {
            return objectMapper.readValue(sanitized, responseType);
        } catch (Exception ex) {
            log.warn("Không thể parse JSON từ phản hồi AI: {}", ex.getMessage());
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "AI trả về dữ liệu chưa đúng cấu trúc, vui lòng bấm tạo lại."
            );
        }
    }

    /**
     * Gọi Gemini với chuỗi model chính -> dự phòng và trả về chuỗi JSON sạch.
     */
    public String generateRawJsonText(
            Long userId,
            String systemInstruction,
            String userPrompt
    ) {
        if (!isConfigured()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Tính năng AI chưa được cấu hình khóa GEMINI_API_KEY trên máy chủ."
            );
        }
        if (userPrompt == null || userPrompt.isBlank()) {
            throw new IllegalArgumentException("Nội dung yêu cầu AI không được để trống.");
        }

        enforceRateLimit(userId);

        Map<String, Object> requestPayload = buildGenerateContentPayload(systemInstruction, userPrompt);
        String requestBodyJson;
        try {
            requestBodyJson = objectMapper.writeValueAsString(requestPayload);
        } catch (Exception ex) {
            throw new IllegalStateException("Không thể đóng gói yêu cầu gửi tới AI.", ex);
        }

        ResponseStatusException lastError = null;
        for (int idx = 0; idx < modelChain.size(); idx++) {
            String modelName = modelChain.get(idx);
            boolean hasNextFallback = idx + 1 < modelChain.size();
            try {
                URI uri = URI.create(baseUrl + "/v1beta/models/" + modelName + ":generateContent");
                String responseBody = restClient.post()
                        .uri(uri)
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.APPLICATION_JSON)
                        .header("x-goog-api-key", apiKey)
                        .body(requestBodyJson)
                        .retrieve()
                        .body(String.class);

                String extracted = extractNonThoughtText(responseBody);
                if (extracted != null && !extracted.isBlank()) {
                    return extracted.trim();
                }
                lastError = new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "AI không trả về nội dung phù hợp, vui lòng thử lại."
                );
            } catch (HttpStatusCodeException httpEx) {
                int code = httpEx.getStatusCode().value();
                log.warn("Gemini model {} trả mã HTTP {}", modelName, code);
                if (hasNextFallback && isRetryableModelFailure(code)) {
                    continue;
                }
                if (code == 429) {
                    throw new ResponseStatusException(
                            HttpStatus.TOO_MANY_REQUESTS,
                            "Hệ thống AI đang đạt giới hạn lượt gọi tạm thời. Vui lòng thử lại sau ít giây."
                    );
                }
                if (code == 401 || code == 403) {
                    throw new ResponseStatusException(
                            HttpStatus.SERVICE_UNAVAILABLE,
                            "Khóa kết nối AI không hợp lệ hoặc chưa được cấp quyền."
                    );
                }
                lastError = new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Dịch vụ AI tạm thời bận (HTTP " + code + "), vui lòng thử lại sau giây lát."
                );
            } catch (ResourceAccessException timeoutEx) {
                log.warn("Gemini model {} quá thời gian chờ: {}", modelName, timeoutEx.getMessage());
                if (hasNextFallback) {
                    continue;
                }
                lastError = new ResponseStatusException(
                        HttpStatus.GATEWAY_TIMEOUT,
                        "AI phản hồi quá thời gian chờ, vui lòng thử lại."
                );
            } catch (ResponseStatusException rse) {
                throw rse;
            } catch (Exception ex) {
                log.warn("Lỗi gọi Gemini model {}: {}", modelName, ex.getMessage());
                if (hasNextFallback) {
                    continue;
                }
                lastError = new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Không thể kết nối tới dịch vụ AI lúc này, vui lòng thử lại."
                );
            }
        }

        throw lastError != null
                ? lastError
                : new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Dịch vụ AI hiện không khả dụng.");
    }

    void enforceRateLimit(Long userId) {
        if (userId == null) {
            return;
        }
        long now = clock.millis();
        Deque<Long> timestamps = userRequestWindows.computeIfAbsent(userId, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > RATE_WINDOW_MILLIS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= maxRequestsPerMinute) {
                throw new ResponseStatusException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Bạn đang gửi yêu cầu AI quá nhanh (tối đa " + maxRequestsPerMinute
                                + " lần/phút). Vui lòng đợi vài giây rồi thử lại."
                );
            }
            timestamps.addLast(now);
        }
    }

    String extractNonThoughtText(String rawResponseJson) throws Exception {
        if (rawResponseJson == null || rawResponseJson.isBlank()) {
            return null;
        }
        JsonNode root = objectMapper.readTree(rawResponseJson);
        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            return null;
        }
        JsonNode parts = candidates.get(0).path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) {
            return null;
        }

        StringBuilder sb = new StringBuilder();
        for (JsonNode part : parts) {
            if (part.path("thought").asBoolean(false)) {
                continue;
            }
            JsonNode textNode = part.get("text");
            if (textNode != null && textNode.isTextual()) {
                sb.append(textNode.asText());
            }
        }
        if (sb.length() == 0) {
            JsonNode fallbackText = parts.get(parts.size() - 1).get("text");
            if (fallbackText != null && fallbackText.isTextual()) {
                return fallbackText.asText();
            }
        }
        return sb.toString();
    }

    static String stripMarkdownCodeFences(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            } else {
                trimmed = trimmed.substring(3);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
        }
        return trimmed.trim();
    }

    private static Map<String, Object> buildGenerateContentPayload(String systemInstruction, String userPrompt) {
        Map<String, Object> payload = new LinkedHashMap<>();
        if (systemInstruction != null && !systemInstruction.isBlank()) {
            payload.put("systemInstruction", Map.of(
                    "parts", List.of(Map.of("text", systemInstruction.trim()))
            ));
        }
        payload.put("contents", List.of(
                Map.of(
                        "role", "user",
                        "parts", List.of(Map.of("text", userPrompt.trim()))
                )
        ));
        Map<String, Object> genConfig = new LinkedHashMap<>();
        genConfig.put("responseMimeType", "application/json");
        genConfig.put("temperature", 0.35);
        payload.put("generationConfig", genConfig);
        return payload;
    }

    private static boolean isRetryableModelFailure(int statusCode) {
        return statusCode == 404
                || statusCode == 408
                || statusCode == 429
                || statusCode == 500
                || statusCode == 502
                || statusCode == 503
                || statusCode == 504;
    }

    private static List<String> buildModelChain(String primary, String fallbacksCsv) {
        Set<String> ordered = new LinkedHashSet<>();
        ordered.add(normalizeModelName(primary));
        if (fallbacksCsv != null && !fallbacksCsv.isBlank()) {
            for (String item : fallbacksCsv.split(",")) {
                String clean = normalizeModelName(item);
                if (!clean.isEmpty()) {
                    ordered.add(clean);
                }
            }
        }
        return new ArrayList<>(ordered);
    }

    private static String normalizeModelName(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        if (trimmed.startsWith("models/")) {
            return trimmed.substring("models/".length());
        }
        return trimmed;
    }

    private static String normalizeBaseUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            return "https://generativelanguage.googleapis.com";
        }
        return raw.trim().replaceAll("/+$", "");
    }

    private static RestClient buildRestClient(RestClient.Builder builder, long timeoutMs) {
        long safeTimeoutMs = timeoutMs > 0 ? timeoutMs : 25_000L;
        Duration connectTimeout = Duration.ofMillis(Math.min(8_000L, safeTimeoutMs));
        Duration readTimeout = Duration.ofMillis(safeTimeoutMs);
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(connectTimeout)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(readTimeout);
        return builder.clone()
                .requestFactory(requestFactory)
                .build();
    }
}
