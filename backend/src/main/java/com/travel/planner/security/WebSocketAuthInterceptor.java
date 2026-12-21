package com.travel.planner.security;

import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;

/**
 * Channel Interceptor xác thực JWT cho kết nối WebSocket STOMP.
 *
 * <p>Luồng hoạt động:</p>
 * <ol>
 *   <li><b>CONNECT</b>: Client gửi JWT trong STOMP header {@code Authorization: Bearer <token>}.
 *       Interceptor trích xuất, xác minh token, và gắn {@code Authentication} vào header
 *       để các message sau đó đều mang danh tính user.</li>
 *   <li><b>SUBSCRIBE</b>: Khi client đăng ký kênh {@code /topic/trips/{tripId}},
 *       interceptor kiểm tra user đã authenticate và là thành viên ACTIVE của trip đó.
 *       Nếu không hợp lệ, subscription bị từ chối.</li>
 *   <li><b>SEND</b>: Khi client gửi frame tới {@code /app/trips/{tripId}/...},
 *       interceptor kiểm tra user đã authenticate và là thành viên ACTIVE của trip đó.
 *       Nếu không hợp lệ, message bị từ chối trước khi vào controller.</li>
 * </ol>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketAuthInterceptor implements ChannelInterceptor {

    private static final String TOPIC_TRIPS_PREFIX = "/topic/trips/";
    private static final String APP_TRIPS_PREFIX = "/app/trips/";
    private static final String TOPIC_USERS_PREFIX = "/topic/users/";
    private static final String USER_DESTINATION_PREFIX = "/user/";
    private static final String QUEUE_PREFIX = "/queue/";
    private static final String NOTIFICATIONS_SUFFIX = "/notifications";

    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;
    private final TripSecurityService tripSecurityService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor =
                MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();
        if (command == null) {
            return message;
        }

        switch (command) {
            case CONNECT -> handleConnect(accessor);
            case SUBSCRIBE -> handleSubscribe(accessor);
            case SEND -> handleSend(accessor);
            default -> { /* không xử lý các command khác */ }
        }

        return message;
    }

    // ===================== CONNECT: Xác thực JWT =====================

    /**
     * Trích xuất JWT từ STOMP CONNECT header {@code Authorization},
     * xác minh tính hợp lệ, rồi gắn {@link UsernamePasswordAuthenticationToken}
     * vào accessor để mọi frame sau đều có danh tính user.
     */
    private void handleConnect(StompHeaderAccessor accessor) {
        String authHeader = accessor.getFirstNativeHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            log.warn("WebSocket CONNECT bị từ chối: thiếu hoặc sai định dạng Authorization header");
            throw new IllegalArgumentException("Thiếu JWT token trong STOMP CONNECT header.");
        }

        String token = authHeader.substring(7);

        String username;
        try {
            username = jwtService.extractUsername(token);
        } catch (JwtException | IllegalArgumentException e) {
            log.warn("WebSocket CONNECT bị từ chối: JWT không hợp lệ hoặc đã hết hạn");
            throw new IllegalArgumentException("JWT token không hợp lệ hoặc đã hết hạn.");
        }

        if (username == null || username.isBlank() || JwtService.INVITE_TOKEN_SUBJECT.equals(username)) {
            log.warn("WebSocket CONNECT bị từ chối: JWT thiếu subject hoặc là invite token");
            throw new IllegalArgumentException("JWT token không hợp lệ hoặc đã hết hạn.");
        }

        UserDetails userDetails;
        try {
            userDetails = userDetailsService.loadUserByUsername(username);
        } catch (UsernameNotFoundException e) {
            log.warn("WebSocket CONNECT bị từ chối: không tìm thấy tài khoản cho token");
            throw new IllegalArgumentException("JWT token không hợp lệ hoặc đã hết hạn.");
        } catch (RuntimeException e) {
            log.error("WebSocket CONNECT lỗi hệ thống khi xác thực JWT", e);
            throw new IllegalArgumentException("Không thể xác thực kết nối lúc này. Vui lòng thử lại sau.");
        }

        if (!jwtService.isTokenValid(token, userDetails)) {
            log.warn("WebSocket CONNECT bị từ chối: JWT không hợp lệ cho user '{}'", username);
            throw new IllegalArgumentException("JWT token không hợp lệ hoặc đã hết hạn.");
        }

        if (!userDetails.isAccountNonLocked() || !userDetails.isEnabled()) {
            log.warn("WebSocket CONNECT bị từ chối: tài khoản '{}' đã bị khóa", username);
            throw new IllegalArgumentException("Tài khoản đã bị khóa hoặc vô hiệu hóa.");
        }

        // Gắn Authentication vào accessor → tất cả các frame trong session này
        // đều có thể truy xuất Principal thông qua accessor.getUser()
        UsernamePasswordAuthenticationToken authToken =
                new UsernamePasswordAuthenticationToken(
                        userDetails,
                        null,
                        userDetails.getAuthorities()
                );
        accessor.setUser(authToken);

        log.info("WebSocket CONNECT thành công cho user '{}'", username);
    }

    // ===================== SUBSCRIBE: Kiểm tra quyền truy cập Trip =====================

    /**
     * Kiểm tra quyền khi client đăng ký kênh {@code /topic/trips/{tripId}}.
     * Chỉ cho phép user đã authenticate VÀ là thành viên ACTIVE (hoặc owner) của trip.
     */
    private void handleSubscribe(StompHeaderAccessor accessor) {
        authorizeTripDestination(
                accessor,
                TOPIC_TRIPS_PREFIX,
                "SUBSCRIBE",
                "Bạn cần đăng nhập trước khi đăng ký lắng nghe kênh trip.",
                "Định dạng kênh không hợp lệ: ",
                "Bạn không có quyền truy cập chuyến đi với ID: "
        );
        authorizeUserNotificationSubscription(accessor);
    }

    // ===================== SEND: Kiểm tra quyền gửi message vào Trip =====================

    /**
     * Kiểm tra quyền khi client gửi frame tới {@code /app/trips/{tripId}/...}.
     * Chỉ cho phép user đã authenticate VÀ là thành viên ACTIVE (hoặc owner) của trip.
     */
    private void handleSend(StompHeaderAccessor accessor) {
        String destination = accessor.getDestination();
        if (destination != null && destination.startsWith(TOPIC_TRIPS_PREFIX)) {
            throw new IllegalArgumentException("Kênh sự kiện chuyến đi chỉ nhận dữ liệu từ máy chủ.");
        }
        if (destination != null && destination.startsWith(TOPIC_USERS_PREFIX)) {
            throw new IllegalArgumentException("Kênh thông báo cá nhân chỉ nhận dữ liệu từ máy chủ.");
        }
        if (destination != null && (destination.startsWith(USER_DESTINATION_PREFIX) || destination.startsWith(QUEUE_PREFIX))) {
            throw new IllegalArgumentException("Kênh thông báo cá nhân chỉ nhận dữ liệu từ máy chủ.");
        }
        authorizeTripDestination(
                accessor,
                APP_TRIPS_PREFIX,
                "SEND",
                "Bạn cần đăng nhập trước khi gửi tin nhắn vào chuyến đi.",
                "Định dạng đích gửi không hợp lệ: ",
                "Bạn không có quyền gửi tin nhắn vào chuyến đi với ID: "
        );
    }

    // ===================== Hàm tiện ích =====================

    private void authorizeUserNotificationSubscription(StompHeaderAccessor accessor) {
        String destination = accessor.getDestination();
        if (destination == null) {
            return;
        }

        if (destination.startsWith(TOPIC_USERS_PREFIX)) {
            if (accessor.getUser() == null) {
                log.warn("SUBSCRIBE bị từ chối: user chưa authenticate, destination='{}'", destination);
                throw new IllegalArgumentException("Bạn cần đăng nhập trước khi đăng ký lắng nghe kênh thông báo cá nhân.");
            }

            Long targetUserId = extractUserNotificationId(destination);
            if (targetUserId == null) {
                log.warn("SUBSCRIBE bị từ chối: định dạng kênh thông báo cá nhân không hợp lệ '{}'", destination);
                throw new IllegalArgumentException("Định dạng kênh thông báo cá nhân không hợp lệ: " + destination);
            }

            Long currentUserId = extractUserId(accessor);
            if (!targetUserId.equals(currentUserId)) {
                log.warn("SUBSCRIBE bị từ chối: user {} cố đăng ký kênh thông báo của user {}", currentUserId, targetUserId);
                throw new IllegalArgumentException("Bạn không có quyền đăng ký kênh thông báo của người dùng khác.");
            }
            log.debug("SUBSCRIBE hợp lệ: user {} → {}", currentUserId, destination);
            return;
        }

        if (destination.startsWith(USER_DESTINATION_PREFIX) && accessor.getUser() == null) {
            log.warn("SUBSCRIBE bị từ chối: user chưa authenticate, destination='{}'", destination);
            throw new IllegalArgumentException("Bạn cần đăng nhập trước khi đăng ký lắng nghe kênh thông báo cá nhân.");
        }
    }

    private Long extractUserNotificationId(String destination) {
        try {
            String remaining = destination.substring(TOPIC_USERS_PREFIX.length());
            if (!remaining.endsWith(NOTIFICATIONS_SUFFIX)) {
                return null;
            }
            String userIdPart = remaining.substring(0, remaining.length() - NOTIFICATIONS_SUFFIX.length());
            if (userIdPart.isEmpty() || userIdPart.indexOf('/') >= 0) {
                return null;
            }
            return Long.parseLong(userIdPart);
        } catch (NumberFormatException | StringIndexOutOfBoundsException e) {
            return null;
        }
    }

    private void authorizeTripDestination(
            StompHeaderAccessor accessor,
            String prefix,
            String action,
            String unauthMessage,
            String invalidDestPrefix,
            String deniedMessagePrefix
    ) {
        String destination = accessor.getDestination();

        if (destination == null || !destination.startsWith(prefix)) {
            return;
        }

        if (accessor.getUser() == null) {
            log.warn("{} bị từ chối: user chưa authenticate, destination='{}'", action, destination);
            throw new IllegalArgumentException(unauthMessage);
        }

        Long tripId = extractTripId(destination, prefix);
        if (tripId == null) {
            log.warn("{} bị từ chối: không parse được tripId từ destination='{}'", action, destination);
            throw new IllegalArgumentException(invalidDestPrefix + destination);
        }

        Long userId = extractUserId(accessor);

        if (!tripSecurityService.isMember(tripId, userId)) {
            log.warn("{} bị từ chối: user {} không phải thành viên trip {}", action, userId, tripId);
            throw new IllegalArgumentException(deniedMessagePrefix + tripId);
        }

        log.debug("{} hợp lệ: user {} → {}", action, userId, destination);
    }

    /**
     * Trích xuất tripId từ destination dạng {@code /topic/trips/123} hoặc {@code /app/trips/123/chat}.
     */
    private Long extractTripId(String destination, String prefix) {
        try {
            String remaining = destination.substring(prefix.length());
            int slashIndex = remaining.indexOf('/');
            String tripIdStr = (slashIndex > 0) ? remaining.substring(0, slashIndex) : remaining;
            return Long.parseLong(tripIdStr);
        } catch (NumberFormatException | StringIndexOutOfBoundsException e) {
            return null;
        }
    }

    /**
     * Trích xuất userId từ Authentication principal đã gắn ở bước CONNECT.
     */
    private Long extractUserId(StompHeaderAccessor accessor) {
        UsernamePasswordAuthenticationToken auth =
                (UsernamePasswordAuthenticationToken) accessor.getUser();
        CustomUserDetails userDetails = (CustomUserDetails) auth.getPrincipal();
        return userDetails.getUserId();
    }
}

