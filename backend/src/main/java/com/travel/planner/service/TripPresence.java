package com.travel.planner.service;

import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.User;
import com.travel.planner.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.simp.SimpAttributes;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.broker.SimpleBrokerMessageHandler;
import org.springframework.messaging.support.ExecutorChannelInterceptor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class TripPresence implements ExecutorChannelInterceptor {

    private static final Pattern TRIP_TOPIC = Pattern.compile("/topic/trips/([0-9]+)");

    private final ObjectProvider<TripEventPublisher> eventPublisher;
    private final Map<Subscription, Presence> subscriptions = new HashMap<>();

    @Override
    public void afterMessageHandled(Message<?> message, MessageChannel channel,
                                    MessageHandler handler, Exception failure) {
        if (failure != null || !(handler instanceof SimpleBrokerMessageHandler)) {
            return;
        }

        var headers = message.getHeaders();
        String sessionId = SimpMessageHeaderAccessor.getSessionId(headers);
        SimpMessageType type = SimpMessageHeaderAccessor.getMessageType(headers);
        if (sessionId == null || type == null) {
            return;
        }

        // The broker has installed the subscription before the initial snapshot is sent.
        switch (type) {
            case SUBSCRIBE -> subscribe(SimpMessageHeaderAccessor.wrap(message), sessionId);
            case UNSUBSCRIBE -> unsubscribe(sessionId, SimpMessageHeaderAccessor.getSubscriptionId(headers));
            case DISCONNECT -> disconnect(sessionId);
            default -> { }
        }
    }

    private void subscribe(SimpMessageHeaderAccessor headers, String sessionId) {
        if (!(headers.getUser() instanceof Authentication authentication)
                || !(authentication.getPrincipal() instanceof CustomUserDetails details)
                || headers.getSubscriptionId() == null || headers.getDestination() == null) {
            return;
        }
        var topic = TRIP_TOPIC.matcher(headers.getDestination());
        if (!topic.matches()) {
            return;
        }
        var attributes = headers.getSessionAttributes();
        if (attributes != null && new SimpAttributes(sessionId, attributes).isSessionCompleted()) {
            return;
        }

        Long tripId = Long.valueOf(topic.group(1));
        if (!tripId.toString().equals(topic.group(1))) {
            return;
        }
        User user = details.getUser();
        Map<Long, List<OnlineMember>> snapshotsToPublish = new LinkedHashMap<>();
        synchronized (subscriptions) {
            Presence previous = subscriptions.put(
                    new Subscription(sessionId, headers.getSubscriptionId()),
                    new Presence(tripId, new OnlineMember(user.getUserId(), user.getUsername(), user.getAvatarUrl()))
            );
            if (previous != null && !previous.tripId().equals(tripId)) {
                snapshotsToPublish.put(previous.tripId(), buildSnapshot(previous.tripId()));
            }
            snapshotsToPublish.put(tripId, buildSnapshot(tripId));
        }
        publishSnapshots(snapshotsToPublish);
    }

    private void unsubscribe(String sessionId, String subscriptionId) {
        Map<Long, List<OnlineMember>> snapshotsToPublish = new LinkedHashMap<>();
        synchronized (subscriptions) {
            Presence removed = subscriptions.remove(new Subscription(sessionId, subscriptionId));
            if (removed != null) {
                snapshotsToPublish.put(removed.tripId(), buildSnapshot(removed.tripId()));
            }
        }
        publishSnapshots(snapshotsToPublish);
    }

    private void disconnect(String sessionId) {
        Map<Long, List<OnlineMember>> snapshotsToPublish = new LinkedHashMap<>();
        synchronized (subscriptions) {
            Set<Long> affectedTrips = new HashSet<>();
            subscriptions.entrySet().removeIf(entry -> {
                if (!entry.getKey().sessionId().equals(sessionId)) {
                    return false;
                }
                affectedTrips.add(entry.getValue().tripId());
                return true;
            });
            for (Long affectedTripId : affectedTrips) {
                snapshotsToPublish.put(affectedTripId, buildSnapshot(affectedTripId));
            }
        }
        publishSnapshots(snapshotsToPublish);
    }

    private List<OnlineMember> buildSnapshot(Long tripId) {
        Map<Long, OnlineMember> members = new LinkedHashMap<>();
        subscriptions.values().stream()
                .filter(presence -> presence.tripId().equals(tripId))
                .map(Presence::member)
                .sorted(Comparator.comparing(OnlineMember::userId))
                .forEach(member -> members.putIfAbsent(member.userId(), member));
        return List.copyOf(members.values());
    }

    private void publishSnapshots(Map<Long, List<OnlineMember>> snapshots) {
        if (snapshots.isEmpty()) {
            return;
        }
        TripEventPublisher publisher = eventPublisher.getObject();
        snapshots.forEach((tripId, members) ->
                publisher.publish(tripId, TripEvent.PRESENCE_UPDATED, members, null));
    }

    private record Subscription(String sessionId, String subscriptionId) { }
    private record Presence(Long tripId, OnlineMember member) { }
    public record OnlineMember(Long userId, String username, String avatarUrl) { }
}
