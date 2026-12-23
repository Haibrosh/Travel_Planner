package com.travel.planner.config;

import com.travel.planner.service.TripSyncVersionService;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

/**
 * Gắn header {@code X-Trip-Sync-Version} vào phản hồi HTTP khi request vừa tạo/cập nhật
 * trạng thái đồng bộ của chuyến đi (hỗ trợ Frontend xử lý Last-Write-Wins).
 */
@RestControllerAdvice
public class TripSyncVersionResponseAdvice implements ResponseBodyAdvice<Object> {

    public static final String SYNC_VERSION_HEADER = "X-Trip-Sync-Version";

    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    public Object beforeBodyWrite(
            Object body,
            MethodParameter returnType,
            MediaType selectedContentType,
            Class<? extends HttpMessageConverter<?>> selectedConverterType,
            ServerHttpRequest request,
            ServerHttpResponse response
    ) {
        Long version = TripSyncVersionService.consumeCurrentRequestVersion();
        if (version != null && response != null && response.getHeaders() != null) {
            response.getHeaders().set(SYNC_VERSION_HEADER, String.valueOf(version));
        }
        return body;
    }
}

