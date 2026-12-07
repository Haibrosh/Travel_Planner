package com.travel.planner.security;

import com.travel.planner.model.User;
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

