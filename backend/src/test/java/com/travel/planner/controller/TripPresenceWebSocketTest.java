package com.travel.planner.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.config.WebSocketConfig;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtService;
import com.travel.planner.security.TripSecurityService;
import com.travel.planner.security.WebSocketAuthInterceptor;
import com.travel.planner.service.TripEventPublisher;
import com.travel.planner.service.TripPresence;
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
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest(classes = TripPresenceWebSocketTest.TestConfig.class,
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TripPresenceWebSocketTest {

    @Configuration
    @EnableAutoConfiguration(exclude = {DataSourceAutoConfiguration.class, SecurityAutoConfiguration.class})
    @Import({WebSocketConfig.class, WebSocketAuthInterceptor.class, TripPresence.class, TripEventPublisher.class})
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
            return email -> new CustomUserDetails(User.builder()
                    .userId(email.startsWith("an") ? 1L : 2L)
                    .email(email)
                    .username(email.split("@")[0])
                    .avatarUrl("https://example.org/avatar.jpg")
                    .build());
        }

        @Bean
        TripSecurityService tripSecurityService() {
            TripSecurityService security = mock(TripSecurityService.class);
            when(security.isMember(42L, 1L)).thenReturn(true);
            when(security.isMember(42L, 2L)).thenReturn(true);
            return security;
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void presenceSnapshotsFollowTripSubscriptionsAndDeduplicateTabs() throws Exception {
        var client = new WebSocketStompClient(new StandardWebSocketClient());
        var converter = new MappingJackson2MessageConverter();
        converter.setObjectMapper(objectMapper);
        client.setMessageConverter(converter);

        try {
            var events = new LinkedBlockingQueue<TripEvent>();
            StompSession observer = connect(client, "an@example.org");
            subscribe(observer, events);
            assertSnapshot(events, 1);

            StompSession second = connect(client, "binh@example.org");
            StompSession.Subscription secondSubscription = subscribe(second, new LinkedBlockingQueue<>());
            assertSnapshot(events, 1, 2);

            StompSession anotherTab = connect(client, "binh@example.org");
            subscribe(anotherTab, new LinkedBlockingQueue<>());
            assertSnapshot(events, 1, 2);

            secondSubscription.unsubscribe();
            assertSnapshot(events, 1, 2);

            anotherTab.disconnect();
            assertSnapshot(events, 1);
            second.disconnect();
            observer.disconnect();
        } finally {
            client.stop();
        }
    }

    private StompSession connect(WebSocketStompClient client, String login) throws Exception {
        StompHeaders headers = new StompHeaders();
        headers.add("Authorization", "Bearer " + login);
        return client.connectAsync("ws://localhost:" + port + "/ws/websocket",
                new WebSocketHttpHeaders(), headers, new StompSessionHandlerAdapter() { })
                .get(5, TimeUnit.SECONDS);
    }

    private StompSession.Subscription subscribe(StompSession session, BlockingQueue<TripEvent> events) {
        return session.subscribe("/topic/trips/42", new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return TripEvent.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                events.add((TripEvent) payload);
            }
        });
    }

    private void assertSnapshot(BlockingQueue<TripEvent> events, Integer... expectedIds) throws Exception {
        TripEvent event = events.poll(5, TimeUnit.SECONDS);
        assertNotNull(event, "Missing WebSocket presence snapshot");
        assertEquals(TripEvent.PRESENCE_UPDATED, event.getEventType());
        assertEquals(42L, event.getTripId());
        List<?> members = assertInstanceOf(List.class, event.getPayload());
        assertEquals(List.of(expectedIds), members.stream()
                .map(member -> ((Map<?, ?>) member).get("userId")).toList());
        assertEquals("https://example.org/avatar.jpg", ((Map<?, ?>) members.get(0)).get("avatarUrl"));
    }
}
