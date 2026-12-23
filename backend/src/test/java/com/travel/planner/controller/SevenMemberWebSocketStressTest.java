package com.travel.planner.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.config.WebSocketConfig;
import com.travel.planner.dto.RouteCoordinateDto;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtService;
import com.travel.planner.security.TripSecurityService;
import com.travel.planner.security.WebSocketAuthInterceptor;
import com.travel.planner.service.TripEventPublisher;
import com.travel.planner.service.TripPresence;
import com.travel.planner.service.TripSyncVersionService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.TestPropertySource;
import jakarta.websocket.ContainerProvider;
import jakarta.websocket.WebSocketContainer;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest(
        classes = SevenMemberWebSocketStressTest.TestConfig.class,
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT
)
@TestPropertySource(properties = {
        "app.cors.allowed-origins=https://travel-planner-six-neon.vercel.app"
})
class SevenMemberWebSocketStressTest {

    private static final long TRIP_ID = 777L;
    private static final String VERCEL_ORIGIN = "https://travel-planner-six-neon.vercel.app";
    private static final String EVIL_ORIGIN = "https://attacker.evil.com";

    @Configuration
    @EnableAutoConfiguration(exclude = {DataSourceAutoConfiguration.class, SecurityAutoConfiguration.class})
    @Import({
            WebSocketConfig.class,
            WebSocketAuthInterceptor.class,
            TripPresence.class,
            TripEventPublisher.class,
            TripSyncVersionService.class
    })
    static class TestConfig {
        @Bean
        JwtService jwtService() {
            JwtService jwt = mock(JwtService.class);
            when(jwt.extractUsername(anyString())).thenAnswer(call -> call.getArgument(0));
            when(jwt.isTokenValid(anyString(), any())).thenReturn(true);
            return jwt;
        }

        @Bean
        UserDetailsService userDetailsService() {
            return email -> {
                long uid = Long.parseLong(email.replaceAll("[^0-9]", ""));
                return new CustomUserDetails(User.builder()
                        .userId(uid)
                        .email(email)
                        .username("Member " + uid)
                        .avatarUrl("https://example.org/u" + uid + ".png")
                        .build());
            };
        }

        @Bean
        TripSecurityService tripSecurityService() {
            TripSecurityService security = mock(TripSecurityService.class);
            for (long uid = 1; uid <= 7; uid++) {
                when(security.isMember(TRIP_ID, uid)).thenReturn(true);
            }
            return security;
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TripEventPublisher tripEventPublisher;

    @Autowired
    private TripSyncVersionService tripSyncVersionService;

    @Test
    @DisplayName("1. WebSocket Origin guard: chấp nhận Vercel Origin, chặn Origin lạ")
    void originGuard_acceptsVercelAndRejectsUnauthorizedOrigin() throws Exception {
        WebSocketStompClient client = createStompClient();
        try {
            // Origin lạ phải bị từ chối ngay ở handshake
            assertThatThrownBy(() -> connect(client, "user1@travel.com", EVIL_ORIGIN))
                    .isInstanceOf(ExecutionException.class);

            // Origin Vercel hợp lệ kết nối thành công
            StompSession validSession = connect(client, "user1@travel.com", VERCEL_ORIGIN);
            assertThat(validSession.isConnected()).isTrue();
            validSession.disconnect();
        } finally {
            client.stop();
        }
    }

    @Test
    @DisplayName("2. 7 thành viên kết nối đồng thời + burst 46 sự kiện (kèm OSRM GeoJSON > 90KB) -> 0 rớt kết nối, hội tụ LWW 100%")
    void sevenConcurrentMembers_receiveAllBurstEventsWithoutDrops() throws Exception {
        WebSocketStompClient client = createStompClient();
        List<StompSession> sessions = new ArrayList<>();
        List<ConcurrentLinkedQueue<TripEvent>> inboxes = new ArrayList<>();

        try {
            for (int i = 1; i <= 7; i++) {
                StompSession session = connect(client, "user" + i + "@travel.com", VERCEL_ORIGIN);
                sessions.add(session);
                ConcurrentLinkedQueue<TripEvent> inbox = new ConcurrentLinkedQueue<>();
                inboxes.add(inbox);
                session.subscribe("/topic/trips/" + TRIP_ID, new StompFrameHandler() {
                    @Override
                    public Type getPayloadType(StompHeaders headers) {
                        return TripEvent.class;
                    }

                    @Override
                    public void handleFrame(StompHeaders headers, Object payload) {
                        inbox.add((TripEvent) payload);
                    }
                });
            }

            // Chờ PRESENCE_UPDATED đủ 7 thành viên
            waitUntil(() -> inboxes.stream().allMatch(q ->
                    q.stream().anyMatch(e ->
                            TripEvent.PRESENCE_UPDATED.equals(e.getEventType())
                                    && e.getPayload() instanceof List<?> members
                                    && members.size() == 7)), 10_000);

            // Dọn các sự kiện PRESENCE trước khi bắn burst
            inboxes.forEach(Queue::clear);

            // Xây dựng payload OSRM GeoJSON lớn (> 90 KB)
            List<RouteCoordinateDto> largeGeometry = new ArrayList<>(2200);
            for (int k = 0; k < 2200; k++) {
                largeGeometry.add(new RouteCoordinateDto(16.0 + k * 0.0001, 108.2 + k * 0.0001));
            }
            Map<String, Object> largeOsrmPayload = Map.of(
                    "routingSource", "OSRM",
                    "realDistanceKm", 42.7,
                    "roadGeometry", largeGeometry
            );

            // 7 thread bắn đồng thời:
            // - 14 ITINERARY_REORDERED
            // - 2 ITINERARY_OPTIMIZED (large > 90 KB)
            // - 14 CHAT_MESSAGE_SENT (TEXT + IMAGE)
            // - 7 POLL_VOTED
            // - 7 EXPENSE_ADDED
            // - 2 SETTLEMENT_UPDATED
            // Tổng = 46 events
            int expectedTotal = 46;
            ExecutorService pool = Executors.newFixedThreadPool(7);
            CountDownLatch start = new CountDownLatch(1);
            List<Future<?>> futures = new ArrayList<>();
            AtomicReference<Long> maxPublishedVersion = new AtomicReference<>(0L);

            for (int u = 1; u <= 7; u++) {
                final int userId = u;
                final String actor = "user" + u + "@travel.com";
                futures.add(pool.submit(() -> {
                    start.await(5, TimeUnit.SECONDS);
                    // 2 drag-and-drop reorders per user (14 total)
                    for (int r = 0; r < 2; r++) {
                        long v = tripSyncVersionService.nextItineraryVersion(TRIP_ID);
                        maxPublishedVersion.accumulateAndGet(v, Math::max);
                        tripEventPublisher.publish(TRIP_ID, TripEvent.ITINERARY_REORDERED,
                                List.of(Map.of("itemId", userId, "orderIndex", r + 1)), actor, v);
                    }
                    // 2 large OSRM payloads (users 1, 4)
                    if (userId == 1 || userId == 4) {
                        long v = tripSyncVersionService.nextItineraryVersion(TRIP_ID);
                        maxPublishedVersion.accumulateAndGet(v, Math::max);
                        tripEventPublisher.publish(TRIP_ID, TripEvent.ITINERARY_OPTIMIZED, largeOsrmPayload, actor, v);
                    }
                    // 2 chat messages per user: 1 TEXT + 1 IMAGE (14 total)
                    tripEventPublisher.publish(TRIP_ID, TripEvent.CHAT_MESSAGE_SENT,
                            Map.of("messageType", "TEXT", "content", "Hello from " + userId), actor);
                    tripEventPublisher.publish(TRIP_ID, TripEvent.CHAT_MESSAGE_SENT,
                            Map.of("messageType", "IMAGE", "content", "https://res.cloudinary.com/demo/u" + userId + ".png"), actor);
                    // 1 poll vote per user (7 total)
                    tripEventPublisher.publish(TRIP_ID, TripEvent.POLL_VOTED,
                            Map.of("pollId", 1, "voterId", userId), actor);
                    // 1 expense per user (7 total)
                    tripEventPublisher.publish(TRIP_ID, TripEvent.EXPENSE_ADDED,
                            Map.of("expenseId", userId, "amount", 100000), actor);
                    // 2 settlements (users 2, 7)
                    if (userId == 2 || userId == 7) {
                        tripEventPublisher.publish(TRIP_ID, TripEvent.SETTLEMENT_UPDATED,
                                Map.of("tripId", TRIP_ID, "settledBy", userId), actor);
                    }
                    return null;
                }));
            }

            start.countDown();
            for (Future<?> f : futures) {
                f.get(10, TimeUnit.SECONDS);
            }
            pool.shutdown();

            // Chờ cả 7 client nhận đủ 46 sự kiện non-presence
            try {
                waitUntil(() -> inboxes.stream().allMatch(q ->
                        q.stream().filter(e -> !TripEvent.PRESENCE_UPDATED.equals(e.getEventType())).count() >= expectedTotal),
                        10_000);
            } catch (AssertionError err) {
                String summary = inboxes.stream()
                        .map(q -> q.stream().filter(e -> !TripEvent.PRESENCE_UPDATED.equals(e.getEventType())).count() + "")
                        .toList().toString();
                String connState = sessions.stream().map(s -> String.valueOf(s.isConnected())).toList().toString();
                throw new AssertionError(err.getMessage() + " | counts=" + summary + " | connected=" + connState, err);
            }

            // Xác nhận 0 rớt kết nối
            assertThat(sessions).allMatch(StompSession::isConnected);

            // Xác nhận cả 7 client đều có version hợp lệ & cùng hội tụ về đúng 1 winning itinerary version
            Set<Long> winningItineraryVersions = new HashSet<>();
            for (ConcurrentLinkedQueue<TripEvent> inbox : inboxes) {
                List<TripEvent> nonPresence = inbox.stream()
                        .filter(e -> !TripEvent.PRESENCE_UPDATED.equals(e.getEventType()))
                        .toList();
                assertThat(nonPresence).hasSize(expectedTotal);
                assertThat(nonPresence).allMatch(e -> e.getVersion() != null && e.getVersion() > 0);

                long maxItineraryVersion = nonPresence.stream()
                        .filter(e -> TripEvent.ITINERARY_REORDERED.equals(e.getEventType())
                                || TripEvent.ITINERARY_OPTIMIZED.equals(e.getEventType()))
                        .mapToLong(TripEvent::getVersion)
                        .max()
                        .orElse(0L);
                winningItineraryVersions.add(maxItineraryVersion);
            }
            assertThat(winningItineraryVersions).hasSize(1);
            assertThat(winningItineraryVersions.iterator().next()).isEqualTo(maxPublishedVersion.get());
        } finally {
            for (StompSession s : sessions) {
                try {
                    if (s.isConnected()) s.disconnect();
                } catch (Exception ignored) {
                }
            }
            client.stop();
        }
    }

    private WebSocketStompClient createStompClient() {
        WebSocketContainer container = ContainerProvider.getWebSocketContainer();
        container.setDefaultMaxTextMessageBufferSize(512 * 1024);
        container.setDefaultMaxBinaryMessageBufferSize(512 * 1024);
        WebSocketStompClient client = new WebSocketStompClient(new StandardWebSocketClient(container));
        MappingJackson2MessageConverter converter = new MappingJackson2MessageConverter();
        converter.setObjectMapper(objectMapper);
        client.setMessageConverter(converter);
        client.setInboundMessageSizeLimit(512 * 1024);
        return client;
    }

    private StompSession connect(WebSocketStompClient client, String login, String origin) throws Exception {
        WebSocketHttpHeaders wsHeaders = new WebSocketHttpHeaders();
        wsHeaders.add("Origin", origin);
        StompHeaders stompHeaders = new StompHeaders();
        stompHeaders.add("Authorization", "Bearer " + login);
        return client.connectAsync(
                "ws://localhost:" + port + "/ws/websocket",
                wsHeaders,
                stompHeaders,
                new StompSessionHandlerAdapter() {
                    @Override
                    public void handleTransportError(StompSession session, Throwable exception) {
                        System.err.println("STOMP transport error for " + login + ": " + exception);
                    }
                }
        ).get(5, TimeUnit.SECONDS);
    }

    private void waitUntil(Callable<Boolean> condition, long timeoutMs) throws Exception {
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            if (Boolean.TRUE.equals(condition.call())) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Quá thời gian chờ (" + timeoutMs + "ms) điều kiện đồng bộ WebSocket 7 thành viên.");
    }
}
