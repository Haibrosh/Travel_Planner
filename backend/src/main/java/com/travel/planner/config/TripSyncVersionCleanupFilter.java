package com.travel.planner.config;

import com.travel.planner.service.TripSyncVersionService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Đảm bảo dọn dẹp ThreadLocal sync version sau mỗi HTTP request,
 * kể cả khi controller ném ngoại lệ hoặc response không đi qua ResponseBodyAdvice.
 */
@Component
public class TripSyncVersionCleanupFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        try {
            filterChain.doFilter(request, response);
        } finally {
            TripSyncVersionService.clearCurrentRequestVersion();
        }
    }
}

