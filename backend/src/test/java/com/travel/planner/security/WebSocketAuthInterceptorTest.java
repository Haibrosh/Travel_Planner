package com.travel.planner.security;

import com.travel.planner.model.User;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.security.SignatureException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetailsService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WebSocketAuthInterceptorTest {

    @Mock
    private JwtService jwtService;

    @Mock
    private UserDetailsService userDetailsService;

    @Mock
    private TripSecurityService tripSecurityService;

    @Mock
    private MessageChannel messageChannel;

    @InjectMocks
    private WebSocketAuthInterceptor interceptor;

    private CustomUserDetails activeUserDetails;
    private CustomUserDetails lockedUserDetails;
    private UsernamePasswordAuthenticationToken authPrincipal;

    @BeforeEach
    void setUp() {
        User activeUser = User.builder()
                .userId(1L)
                .email("member@travel.com")
                .username("Member")
                .password("hashed")
                .isLocked(false)
                .build();
        activeUserDetails = new CustomUserDetails(activeUser);

        User lockedUser = User.builder()
                .userId(2L)
                .email("locked@travel.com")
                .username("Locked")
                .password("hashed")
                .isLocked(true)
                .build();
        lockedUserDetails = new CustomUserDetails(lockedUser);

        authPrincipal = new UsernamePasswordAuthenticationToken(
                activeUserDetails, null, activeUserDetails.getAuthorities());
    }

    @Test
    @DisplayName("CONNECT với JWT hợp lệ gắn Principal thành công")
    void connect_validJwt_setsPrincipal() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.addNativeHeader("Authorization", "Bearer valid-token");
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        when(jwtService.extractUsername("valid-token")).thenReturn("member@travel.com");
        when(userDetailsService.loadUserByUsername("member@travel.com")).thenReturn(activeUserDetails);
        when(jwtService.isTokenValid("valid-token", activeUserDetails)).thenReturn(true);

        interceptor.preSend(msg, messageChannel);

        assertThat(accessor.getUser()).isNotNull();
        assertThat(accessor.getUser().getName()).isEqualTo("member@travel.com");
    }

    @Test
    @DisplayName("CONNECT thiếu JWT hoặc tài khoản bị khóa bị từ chối")
    void connect_missingJwtOrLockedUser_throws() {
        StompHeaderAccessor noAuthAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        Message<byte[]> noAuthMsg = MessageBuilder.createMessage(new byte[0], noAuthAccessor.getMessageHeaders());

        assertThatThrownBy(() -> interceptor.preSend(noAuthMsg, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Thiếu JWT token");

        StompHeaderAccessor lockedAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        lockedAccessor.addNativeHeader("Authorization", "Bearer locked-token");
        Message<byte[]> lockedMsg = MessageBuilder.createMessage(new byte[0], lockedAccessor.getMessageHeaders());

        when(jwtService.extractUsername("locked-token")).thenReturn("locked@travel.com");
        when(userDetailsService.loadUserByUsername("locked@travel.com")).thenReturn(lockedUserDetails);
        when(jwtService.isTokenValid("locked-token", lockedUserDetails)).thenReturn(true);

        assertThatThrownBy(() -> interceptor.preSend(lockedMsg, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("khóa");
    }

    @Test
    @DisplayName("CONNECT với JWT hết hạn / sai chữ ký bị từ chối và không lộ thông báo nội bộ")
    void connect_expiredOrInvalidJwt_throwsSanitizedMessage() {
        StompHeaderAccessor expiredAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        expiredAccessor.addNativeHeader("Authorization", "Bearer expired-token");
        Message<byte[]> expiredMsg = MessageBuilder.createMessage(new byte[0], expiredAccessor.getMessageHeaders());

        when(jwtService.extractUsername("expired-token"))
                .thenThrow(new ExpiredJwtException(null, null, "sensitive internal key info"));

        assertThatThrownBy(() -> interceptor.preSend(expiredMsg, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("JWT token không hợp lệ hoặc đã hết hạn.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("sensitive internal key info"));

        StompHeaderAccessor badSigAccessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        badSigAccessor.addNativeHeader("Authorization", "Bearer bad-sig-token");
        Message<byte[]> badSigMsg = MessageBuilder.createMessage(new byte[0], badSigAccessor.getMessageHeaders());

        when(jwtService.extractUsername("bad-sig-token"))
                .thenThrow(new SignatureException("JWT signature does not match locally computed signature"));

        assertThatThrownBy(() -> interceptor.preSend(badSigMsg, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("JWT token không hợp lệ hoặc đã hết hạn.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("signature does not match"));
    }

    @Test
    @DisplayName("SUBSCRIBE tới /topic/trips/{tripId}: thành viên hợp lệ thành công, ngoài nhóm/chưa login bị từ chối")
    void subscribe_tripChannelAuthorization() {
        when(tripSecurityService.isMember(10L, 1L)).thenReturn(true);
        Message<byte[]> validSub = buildFrame(StompCommand.SUBSCRIBE, "/topic/trips/10", authPrincipal);
        assertThat(interceptor.preSend(validSub, messageChannel)).isSameAs(validSub);

        when(tripSecurityService.isMember(99L, 1L)).thenReturn(false);
        Message<byte[]> nonMemberSub = buildFrame(StompCommand.SUBSCRIBE, "/topic/trips/99", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(nonMemberSub, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("không có quyền");

        Message<byte[]> unauthSub = buildFrame(StompCommand.SUBSCRIBE, "/topic/trips/10", null);
        assertThatThrownBy(() -> interceptor.preSend(unauthSub, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("đăng nhập");

        Message<byte[]> publicSub = buildFrame(StompCommand.SUBSCRIBE, "/topic/public", null);
        assertThat(interceptor.preSend(publicSub, messageChannel)).isSameAs(publicSub);
    }

    @Test
    @DisplayName("SEND tới /app/trips/{tripId}/chat: thành viên hợp lệ cho qua, ngoài nhóm/sai format/chưa login bị từ chối")
    void send_tripDestinationAuthorization() {
        when(tripSecurityService.isMember(10L, 1L)).thenReturn(true);
        Message<byte[]> validSend = buildFrame(StompCommand.SEND, "/app/trips/10/chat", authPrincipal);
        assertThat(interceptor.preSend(validSend, messageChannel)).isSameAs(validSend);

        when(tripSecurityService.isMember(99L, 1L)).thenReturn(false);
        Message<byte[]> nonMemberSend = buildFrame(StompCommand.SEND, "/app/trips/99/chat", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(nonMemberSend, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("không có quyền");

        Message<byte[]> unauthSend = buildFrame(StompCommand.SEND, "/app/trips/10/chat", null);
        assertThatThrownBy(() -> interceptor.preSend(unauthSend, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("đăng nhập");

        Message<byte[]> invalidFormatSend = buildFrame(StompCommand.SEND, "/app/trips/abc/chat", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(invalidFormatSend, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Định dạng đích gửi không hợp lệ");

        Message<byte[]> demoSend = buildFrame(StompCommand.SEND, "/app/chat.sendMessage", authPrincipal);
        assertThat(interceptor.preSend(demoSend, messageChannel)).isSameAs(demoSend);

        Message<byte[]> clientToTripTopic = buildFrame(StompCommand.SEND, "/topic/trips/10", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(clientToTripTopic, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("máy chủ");

        Message<byte[]> clientToUserTopic = buildFrame(StompCommand.SEND, "/topic/users/1/notifications", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(clientToUserTopic, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("máy chủ");

        Message<byte[]> clientToUserDestination = buildFrame(StompCommand.SEND, "/user/1/queue/notifications", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(clientToUserDestination, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("máy chủ");

        Message<byte[]> clientToQueueDestination = buildFrame(StompCommand.SEND, "/queue/notifications", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(clientToQueueDestination, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("máy chủ");
    }

    @Test
    @DisplayName("SUBSCRIBE tới kênh cá nhân /topic/users/{userId}/notifications và /user/queue/notifications")
    void subscribe_userNotificationChannelAuthorization() {
        Message<byte[]> ownTopic = buildFrame(StompCommand.SUBSCRIBE, "/topic/users/1/notifications", authPrincipal);
        assertThat(interceptor.preSend(ownTopic, messageChannel)).isSameAs(ownTopic);

        Message<byte[]> userQueue = buildFrame(StompCommand.SUBSCRIBE, "/user/queue/notifications", authPrincipal);
        assertThat(interceptor.preSend(userQueue, messageChannel)).isSameAs(userQueue);

        Message<byte[]> otherUserTopic = buildFrame(StompCommand.SUBSCRIBE, "/topic/users/2/notifications", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(otherUserTopic, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("người dùng khác");

        Message<byte[]> unauthUserTopic = buildFrame(StompCommand.SUBSCRIBE, "/topic/users/1/notifications", null);
        assertThatThrownBy(() -> interceptor.preSend(unauthUserTopic, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("đăng nhập");

        Message<byte[]> unauthUserQueue = buildFrame(StompCommand.SUBSCRIBE, "/user/queue/notifications", null);
        assertThatThrownBy(() -> interceptor.preSend(unauthUserQueue, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("đăng nhập");

        Message<byte[]> malformedTopic = buildFrame(StompCommand.SUBSCRIBE, "/topic/users/abc/notifications", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(malformedTopic, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("không hợp lệ");

        Message<byte[]> wrongSuffix = buildFrame(StompCommand.SUBSCRIBE, "/topic/users/1/other", authPrincipal);
        assertThatThrownBy(() -> interceptor.preSend(wrongSuffix, messageChannel))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("không hợp lệ");
    }

    private Message<byte[]> buildFrame(
            StompCommand command,
            String destination,
            UsernamePasswordAuthenticationToken principal
    ) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        accessor.setDestination(destination);
        if (principal != null) {
            accessor.setUser(principal);
        }
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }
}

