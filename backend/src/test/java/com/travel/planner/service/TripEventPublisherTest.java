package com.travel.planner.service;

import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TripEventPublisherTest {

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @InjectMocks
    private TripEventPublisher tripEventPublisher;

    @AfterEach
    void tearDown() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clear();
        }
    }

    @Test
    @DisplayName("1. Phát sự kiện ngoài transaction -> gửi ngay tới /topic/trips/{tripId} trong < 1 giây")
    void publish_outsideTransaction_sendsImmediately() {
        Map<String, Object> payload = Map.of("itemId", 42L);

        long startNanos = System.nanoTime();
        tripEventPublisher.publish(10L, TripEvent.PLACE_ADDED, payload, "user@travel.com");
        long elapsedMs = (System.nanoTime() - startNanos) / 1_000_000L;

        assertThat(elapsedMs).isLessThan(1000L);

        ArgumentCaptor<TripEvent> eventCaptor = ArgumentCaptor.forClass(TripEvent.class);
        verify(messagingTemplate).convertAndSend(eq("/topic/trips/10"), eventCaptor.capture());

        TripEvent sent = eventCaptor.getValue();
        assertThat(sent.getEventType()).isEqualTo(TripEvent.PLACE_ADDED);
        assertThat(sent.getTripId()).isEqualTo(10L);
        assertThat(sent.getPayload()).isEqualTo(payload);
        assertThat(sent.getTriggeredBy()).isEqualTo("user@travel.com");
        assertThat(sent.getTimestamp()).isNotNull();
    }

    @Test
    @DisplayName("2. Phát sự kiện tới sub-channel -> gửi tới /topic/trips/{tripId}/{subChannel}")
    void publishToSubChannel_sendsToExpectedDestination() {
        tripEventPublisher.publishToSubChannel(10L, "expenses", TripEvent.EXPENSE_ADDED, 99L, "alice@travel.com");

        ArgumentCaptor<TripEvent> eventCaptor = ArgumentCaptor.forClass(TripEvent.class);
        verify(messagingTemplate).convertAndSend(eq("/topic/trips/10/expenses"), eventCaptor.capture());

        TripEvent sent = eventCaptor.getValue();
        assertThat(sent.getEventType()).isEqualTo(TripEvent.EXPENSE_ADDED);
        assertThat(sent.getTripId()).isEqualTo(10L);
        assertThat(sent.getPayload()).isEqualTo(99L);
        assertThat(sent.getTriggeredBy()).isEqualTo("alice@travel.com");
    }

    @Test
    @DisplayName("3. Trong transaction đang hoạt động: chưa gửi trước khi commit, gửi ngay khi afterCommit()")
    void publish_insideActiveTransaction_sendsAfterCommit() {
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        tripEventPublisher.publish(10L, TripEvent.BUDGET_UPDATED, "summary", "owner@travel.com");

        verifyNoInteractions(messagingTemplate);

        List<TransactionSynchronization> synchronizations = TransactionSynchronizationManager.getSynchronizations();
        assertThat(synchronizations).hasSize(1);

        long startNanos = System.nanoTime();
        synchronizations.forEach(TransactionSynchronization::afterCommit);
        long elapsedMs = (System.nanoTime() - startNanos) / 1_000_000L;

        assertThat(elapsedMs).isLessThan(1000L);
        ArgumentCaptor<TripEvent> eventCaptor = ArgumentCaptor.forClass(TripEvent.class);
        verify(messagingTemplate).convertAndSend(eq("/topic/trips/10"), eventCaptor.capture());
        assertThat(eventCaptor.getValue().getEventType()).isEqualTo(TripEvent.BUDGET_UPDATED);
    }

    @Test
    @DisplayName("4. Trong transaction bị rollback: không phát sự kiện khi afterCompletion(STATUS_ROLLED_BACK)")
    void publish_insideRolledBackTransaction_doesNotSend() {
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        tripEventPublisher.publish(10L, TripEvent.ITEM_DELETED, 5L, "owner@travel.com");
        verifyNoInteractions(messagingTemplate);

        for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
            sync.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);
        }

        verifyNoInteractions(messagingTemplate);
    }

    @Test
    @DisplayName("5. tripId == null -> bỏ qua an toàn, không gọi SimpMessagingTemplate")
    void publish_nullTripId_skipsMessaging() {
        tripEventPublisher.publish(null, TripEvent.PLACE_ADDED, "payload", "user@travel.com");
        tripEventPublisher.publishToSubChannel(null, "itinerary", TripEvent.ITEM_MOVED, "payload", "user@travel.com");

        verifyNoInteractions(messagingTemplate);
    }

    @Test
    @DisplayName("6. Lỗi broker khi convertAndSend -> bắt ngoại lệ an toàn, không làm sập request")
    void publish_brokerThrowsException_isCaughtGracefully() {
        doThrow(new MessagingException("Broker down"))
                .when(messagingTemplate).convertAndSend(eq("/topic/trips/10"), any(TripEvent.class));

        assertThatCode(() ->
                tripEventPublisher.publish(10L, TripEvent.CHECKLIST_UPDATED, "item", "user@travel.com")
        ).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("7. resolveActor trích xuất email, fallback username khi email trống, hoặc null khi user null")
    void resolveActor_handlesEmailUsernameAndNull() {
        User withEmail = User.builder().email("hong@travel.com").username("hong").build();
        User blankEmail = User.builder().email("   ").username("tien").build();
        User nullEmail = User.builder().email(null).username("kha").build();

        assertThat(TripEventPublisher.resolveActor(withEmail)).isEqualTo("hong@travel.com");
        assertThat(TripEventPublisher.resolveActor(blankEmail)).isEqualTo("tien");
        assertThat(TripEventPublisher.resolveActor(nullEmail)).isEqualTo("kha");
        assertThat(TripEventPublisher.resolveActor(null)).isNull();
    }

    @Test
    @DisplayName("8. publishUserNotification đẩy tới /topic/users/{userId}/notifications trong < 1s và hỗ trợ afterCommit / rollback")
    void publishUserNotification_handlesImmediateAfterCommitRollbackAndErrors() {
        Map<String, Object> notif = Map.of("id", 1L, "type", "CHAT_MESSAGE");

        long startNanos = System.nanoTime();
        tripEventPublisher.publishUserNotification(7L, notif);
        long elapsedMs = (System.nanoTime() - startNanos) / 1_000_000L;
        assertThat(elapsedMs).isLessThan(1000L);
        verify(messagingTemplate).convertAndSend("/topic/users/7/notifications", notif);

        // Null inputs safely skipped
        tripEventPublisher.publishUserNotification(null, notif);
        tripEventPublisher.publishUserNotification(7L, null);
        verifyNoMoreInteractions(messagingTemplate);

        // Active transaction -> sends only on afterCommit, never on rollback
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);
        tripEventPublisher.publishUserNotification(8L, notif);
        verify(messagingTemplate, never()).convertAndSend(eq("/topic/users/8/notifications"), any(Object.class));

        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        verify(messagingTemplate).convertAndSend("/topic/users/8/notifications", notif);
        TransactionSynchronizationManager.clear();

        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);
        tripEventPublisher.publishUserNotification(9L, notif);
        TransactionSynchronizationManager.getSynchronizations()
                .forEach(s -> s.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verify(messagingTemplate, never()).convertAndSend(eq("/topic/users/9/notifications"), any(Object.class));
        TransactionSynchronizationManager.clear();

        // Broker exception caught gracefully
        doThrow(new MessagingException("Broker down"))
                .when(messagingTemplate).convertAndSend(eq("/topic/users/10/notifications"), any(Object.class));
        assertThatCode(() -> tripEventPublisher.publishUserNotification(10L, notif))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("9. Phát đầy đủ các sự kiện CHAT_MESSAGE_SENT, POLL_* và SETTLEMENT_UPDATED")
    void publish_coversChatPollAndSettlementEvents() {
        List<String> eventTypes = List.of(
                TripEvent.CHAT_MESSAGE_SENT,
                TripEvent.POLL_CREATED,
                TripEvent.POLL_VOTED,
                TripEvent.POLL_UNVOTED,
                TripEvent.POLL_CLOSED,
                TripEvent.POLL_DELETED,
                TripEvent.SETTLEMENT_UPDATED
        );

        for (String eventType : eventTypes) {
            tripEventPublisher.publish(15L, eventType, Map.of("ok", true), "actor@travel.com");
        }

        ArgumentCaptor<TripEvent> captor = ArgumentCaptor.forClass(TripEvent.class);
        verify(messagingTemplate, times(eventTypes.size())).convertAndSend(eq("/topic/trips/15"), captor.capture());
        assertThat(captor.getAllValues())
                .extracting(TripEvent::getEventType)
                .containsExactlyElementsOf(eventTypes);
    }
}

