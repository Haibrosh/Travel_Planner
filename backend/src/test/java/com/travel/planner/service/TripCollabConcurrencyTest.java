package com.travel.planner.service;

import com.travel.planner.controller.TripChatController;
import com.travel.planner.dto.*;
import com.travel.planner.model.*;
import com.travel.planner.repository.PollOptionRepository;
import com.travel.planner.repository.TripMessageRepository;
import com.travel.planner.repository.TripPollRepository;
import com.travel.planner.repository.TripVoteRepository;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/**
 * Kiểm thử đồng thời (concurrency) cho hệ thống Chat và Vote khi có >= 3 người dùng
 * thao tác song song trên cùng một chuyến đi.
 */
class TripCollabConcurrencyTest {

    private static final long TRIP_ID = 100L;
    private static final long POLL_ID = 200L;

    private List<User> members;
    private Trip trip;
    private TripPoll poll;
    private List<PollOption> options;

    private ConcurrentLinkedQueue<TripMessage> messageStore;
    private Map<String, TripVote> voteStore;
    private ReentrantLock pollRowLock;
    private List<TripEvent> broadcastEvents;

    private TripChatService tripChatService;
    private TripChatController tripChatController;
    private TripPollService tripPollService;

    @BeforeEach
    void setUp() {
        members = new ArrayList<>();
        for (long i = 1; i <= 5; i++) {
            members.add(User.builder()
                    .userId(i)
                    .email("user" + i + "@travel.com")
                    .username("User " + i)
                    .password("hashed")
                    .build());
        }

        trip = Trip.builder()
                .tripId(TRIP_ID)
                .owner(members.get(0))
                .name("Chuyến đi Đà Nẵng")
                .build();

        poll = TripPoll.builder()
                .pollId(POLL_ID)
                .trip(trip)
                .createdBy(members.get(0))
                .question("Chọn khách sạn nào?")
                .status(TripPollService.STATUS_OPEN)
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();

        options = List.of(
                PollOption.builder().optionId(1001L).poll(poll).optionText("Seafront").sortOrder(0).build(),
                PollOption.builder().optionId(1002L).poll(poll).optionText("Riverside").sortOrder(1).build(),
                PollOption.builder().optionId(1003L).poll(poll).optionText("Boutique").sortOrder(2).build()
        );
        poll.setOptions(options);

        messageStore = new ConcurrentLinkedQueue<>();
        voteStore = new ConcurrentHashMap<>();
        pollRowLock = new ReentrantLock();
        broadcastEvents = Collections.synchronizedList(new ArrayList<>());

        TripSecurityService tripSecurityService = mock(TripSecurityService.class);
        when(tripSecurityService.getTripIfMember(eq(TRIP_ID), any(User.class))).thenReturn(trip);

        SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
        doAnswer(invocation -> {
            TripEvent event = invocation.getArgument(1);
            broadcastEvents.add(event);
            return null;
        }).when(messagingTemplate).convertAndSend(anyString(), any(Object.class));

        TripEventPublisher tripEventPublisher = new TripEventPublisher(messagingTemplate);

        EntityManager entityManager = mock(EntityManager.class);
        doAnswer(invocation -> {
            Object entity = invocation.getArgument(0);
            if (entity instanceof TripMessage msg && msg.getCreatedAt() == null) {
                msg.setCreatedAt(LocalDateTime.now());
            } else if (entity instanceof TripPoll p) {
                if (p.getCreatedAt() == null) {
                    p.setCreatedAt(LocalDateTime.now());
                }
                p.setUpdatedAt(LocalDateTime.now());
            }
            return null;
        }).when(entityManager).refresh(any());

        // In-memory thread-safe repositories
        AtomicLong msgIdSeq = new AtomicLong(1);
        TripMessageRepository tripMessageRepository = mock(TripMessageRepository.class);
        when(tripMessageRepository.saveAndFlush(any(TripMessage.class))).thenAnswer(invocation -> {
            TripMessage msg = invocation.getArgument(0);
            if (msg.getMessageId() == null) {
                msg.setMessageId(msgIdSeq.getAndIncrement());
            }
            messageStore.add(msg);
            return msg;
        });

        TripPollRepository tripPollRepository = mock(TripPollRepository.class);
        when(tripPollRepository.findByPollIdAndTripIdForUpdate(POLL_ID, TRIP_ID))
                .thenAnswer(invocation -> {
                    pollRowLock.lock();
                    return Optional.of(poll);
                });
        when(tripPollRepository.findByTripIdWithCreator(TRIP_ID)).thenReturn(List.of(poll));

        PollOptionRepository pollOptionRepository = mock(PollOptionRepository.class);
        when(pollOptionRepository.findByOptionIdAndPoll_PollId(anyLong(), eq(POLL_ID)))
                .thenAnswer(invocation -> {
                    Long optId = invocation.getArgument(0);
                    return options.stream().filter(o -> o.getOptionId().equals(optId)).findFirst();
                });
        when(pollOptionRepository.findByPoll_PollIdOrderBySortOrderAscOptionIdAsc(POLL_ID))
                .thenReturn(options);
        when(pollOptionRepository.findByPoll_PollIdInOrderBySortOrderAscOptionIdAsc(anyCollection()))
                .thenReturn(options);

        AtomicLong voteIdSeq = new AtomicLong(1);
        TripVoteRepository tripVoteRepository = mock(TripVoteRepository.class);
        when(tripVoteRepository.findByPoll_PollIdAndUser_UserId(eq(POLL_ID), anyLong()))
                .thenAnswer(invocation -> {
                    Long userId = invocation.getArgument(1);
                    return Optional.ofNullable(voteStore.get(POLL_ID + ":" + userId));
                });
        when(tripVoteRepository.saveAndFlush(any(TripVote.class))).thenAnswer(invocation -> {
            TripVote incoming = invocation.getArgument(0);
            String key = incoming.getPoll().getPollId() + ":" + incoming.getUser().getUserId();
            if (incoming.getVoteId() == null) {
                if (voteStore.containsKey(key)) {
                    throw new IllegalStateException("Vi phạm khóa duy nhất uq_trip_votes_poll_user cho " + key);
                }
                incoming.setVoteId(voteIdSeq.getAndIncrement());
            }
            TripVote stored = TripVote.builder()
                    .voteId(incoming.getVoteId())
                    .poll(incoming.getPoll())
                    .option(incoming.getOption())
                    .user(incoming.getUser())
                    .createdAt(LocalDateTime.now())
                    .build();
            voteStore.put(key, stored);
            return stored;
        });
        doAnswer(invocation -> {
            TripVote toDelete = invocation.getArgument(0);
            String key = toDelete.getPoll().getPollId() + ":" + toDelete.getUser().getUserId();
            voteStore.remove(key);
            return null;
        }).when(tripVoteRepository).delete(any(TripVote.class));
        when(tripVoteRepository.findByPoll_PollId(POLL_ID))
                .thenAnswer(invocation -> new ArrayList<>(voteStore.values()));
        when(tripVoteRepository.findByPoll_PollIdIn(anyCollection()))
                .thenAnswer(invocation -> new ArrayList<>(voteStore.values()));

        ImageStorageService imageStorageService = mock(ImageStorageService.class);
        NotificationService notificationService = mock(NotificationService.class);

        tripChatService = new TripChatService(
                tripMessageRepository,
                tripSecurityService,
                tripEventPublisher,
                imageStorageService,
                notificationService,
                entityManager);
        tripChatController = new TripChatController(tripChatService);

        tripPollService = new TripPollService(
                tripPollRepository,
                pollOptionRepository,
                tripVoteRepository,
                tripSecurityService,
                tripEventPublisher,
                notificationService,
                entityManager);
    }

    @Test
    @DisplayName("1. 5 người dùng gửi tin nhắn đồng thời qua WebSocket handler -> lưu đủ 20 tin và broadcast đầy đủ")
    void concurrentChatFromFiveUsers_preservesAllMessagesAndBroadcasts() throws Exception {
        int userCount = 5;
        int messagesPerUser = 4;
        ExecutorService pool = Executors.newFixedThreadPool(userCount);
        CountDownLatch readyLatch = new CountDownLatch(userCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();

        for (int u = 0; u < userCount; u++) {
            final User user = members.get(u);
            CustomUserDetails details = new CustomUserDetails(user);
            UsernamePasswordAuthenticationToken principal =
                    new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities());

            futures.add(pool.submit(() -> {
                readyLatch.countDown();
                startLatch.await(5, TimeUnit.SECONDS);
                for (int m = 0; m < messagesPerUser; m++) {
                    SendMessageRequest req = SendMessageRequest.builder()
                            .content("Xin chào từ " + user.getUsername() + " #" + m)
                            .messageType("TEXT")
                            .build();
                    tripChatController.sendMessageWs(TRIP_ID, req, principal);
                }
                return null;
            }));
        }

        assertThat(readyLatch.await(5, TimeUnit.SECONDS)).isTrue();
        startLatch.countDown();

        for (Future<?> future : futures) {
            future.get(10, TimeUnit.SECONDS);
        }
        pool.shutdown();

        int expectedTotal = userCount * messagesPerUser;
        assertThat(messageStore).hasSize(expectedTotal);
        assertThat(messageStore.stream().map(TripMessage::getMessageId).distinct().count())
                .isEqualTo(expectedTotal);

        List<TripEvent> chatEvents = broadcastEvents.stream()
                .filter(e -> TripEvent.CHAT_MESSAGE_SENT.equals(e.getEventType()))
                .toList();
        assertThat(chatEvents).hasSize(expectedTotal);
        assertThat(chatEvents)
                .allSatisfy(event -> {
                    assertThat(event.getTripId()).isEqualTo(TRIP_ID);
                    assertThat(event.getPayload()).isInstanceOf(TripMessageResponse.class);
                    TripMessageResponse payload = (TripMessageResponse) event.getPayload();
                    assertThat(payload.getCreatedAt()).isNotNull();
                    assertThat(payload.getSenderId()).isBetween(1L, 5L);
                });
    }

    @Test
    @DisplayName("2. 5 người dùng bình chọn và đổi phiếu đồng thời -> không trùng phiếu, tổng phiếu nhất quán")
    void concurrentVotingFromFiveUsers_maintainsSingleVotePerUserAndExactTotals() throws Exception {
        int workerCount = 6; // 5 user khác nhau + 1 thao tác đổi phiếu song song của user 1
        ExecutorService pool = Executors.newFixedThreadPool(workerCount);
        CountDownLatch readyLatch = new CountDownLatch(workerCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<TripPollResponse>> futures = new ArrayList<>();

        for (int i = 0; i < 5; i++) {
            final User user = members.get(i);
            final long optionId = options.get(i % options.size()).getOptionId();
            futures.add(pool.submit(() -> {
                readyLatch.countDown();
                startLatch.await(5, TimeUnit.SECONDS);
                return voteWithSimulatedTxLock(user, optionId);
            }));
        }

        // User 1 bấm đổi phiếu sang option 2 song song
        futures.add(pool.submit(() -> {
            readyLatch.countDown();
            startLatch.await(5, TimeUnit.SECONDS);
            return voteWithSimulatedTxLock(members.get(0), options.get(1).getOptionId());
        }));

        assertThat(readyLatch.await(5, TimeUnit.SECONDS)).isTrue();
        startLatch.countDown();

        for (Future<TripPollResponse> future : futures) {
            TripPollResponse resp = future.get(10, TimeUnit.SECONDS);
            assertThat(resp).isNotNull();
        }
        pool.shutdown();

        // Đảm bảo chỉ có đúng 5 phiếu (1 phiếu/user) trong DB
        assertThat(voteStore).hasSize(5);

        TripPollResponse latestState = tripPollService.getPolls(TRIP_ID, members.get(0)).stream()
                .findFirst()
                .orElseThrow();
        assertThat(latestState.getTotalVotes()).isEqualTo(5);

        List<TripEvent> voteEvents = broadcastEvents.stream()
                .filter(e -> TripEvent.POLL_VOTED.equals(e.getEventType()))
                .toList();
        assertThat(voteEvents).hasSize(6);

        TripPollResponse lastBroadcast = (TripPollResponse) voteEvents.get(voteEvents.size() - 1).getPayload();
        assertThat(lastBroadcast.getTotalVotes()).isEqualTo(latestState.getTotalVotes());
        long summedOptionVotes = lastBroadcast.getOptions().stream()
                .mapToLong(PollOptionResponse::getVoteCount)
                .sum();
        assertThat(summedOptionVotes).isEqualTo(5);

        List<Long> allVoterIds = lastBroadcast.getOptions().stream()
                .flatMap(opt -> opt.getVoterIds().stream())
                .toList();
        assertThat(allVoterIds).containsExactlyInAnyOrder(1L, 2L, 3L, 4L, 5L);
    }

    @Test
    @DisplayName("3. Kịch bản hỗn hợp: 4 user chat + 4 user vote/đổi vote/unvote đồng thời -> không lỗi, broadcast đầy đủ")
    void concurrentMixedChatAndVoteOperations_stayConsistent() throws Exception {
        int chatUsers = 4;
        int voteUsers = 4;
        int totalTasks = chatUsers + voteUsers;

        ExecutorService pool = Executors.newFixedThreadPool(totalTasks);
        CountDownLatch readyLatch = new CountDownLatch(totalTasks);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();

        for (int u = 0; u < chatUsers; u++) {
            final User user = members.get(u);
            futures.add(pool.submit(() -> {
                readyLatch.countDown();
                startLatch.await(5, TimeUnit.SECONDS);
                for (int k = 0; k < 3; k++) {
                    tripChatService.sendMessage(
                            TRIP_ID,
                            SendMessageRequest.builder().content("Thảo luận #" + k).build(),
                            user);
                }
                return null;
            }));
        }

        for (int u = 0; u < voteUsers; u++) {
            final User user = members.get(u);
            final int index = u;
            futures.add(pool.submit(() -> {
                readyLatch.countDown();
                startLatch.await(5, TimeUnit.SECONDS);
                voteWithSimulatedTxLock(user, options.get(0).getOptionId());
                voteWithSimulatedTxLock(user, options.get(1).getOptionId());
                if (index == voteUsers - 1) {
                    unvoteWithSimulatedTxLock(user);
                }
                return null;
            }));
        }

        assertThat(readyLatch.await(5, TimeUnit.SECONDS)).isTrue();
        startLatch.countDown();

        for (Future<?> future : futures) {
            future.get(10, TimeUnit.SECONDS);
        }
        pool.shutdown();

        assertThat(messageStore).hasSize(12);
        assertThat(voteStore).hasSize(3); // 4 user vote, 1 user cuối rút phiếu -> còn 3 phiếu

        long chatBroadcastCount = broadcastEvents.stream()
                .filter(e -> TripEvent.CHAT_MESSAGE_SENT.equals(e.getEventType()))
                .count();
        long voteBroadcastCount = broadcastEvents.stream()
                .filter(e -> TripEvent.POLL_VOTED.equals(e.getEventType()))
                .count();
        long unvoteBroadcastCount = broadcastEvents.stream()
                .filter(e -> TripEvent.POLL_UNVOTED.equals(e.getEventType()))
                .count();

        assertThat(chatBroadcastCount).isEqualTo(12);
        assertThat(voteBroadcastCount).isEqualTo(8);
        assertThat(unvoteBroadcastCount).isEqualTo(1);
    }

    private TripPollResponse voteWithSimulatedTxLock(User user, long optionId) {
        try {
            return tripPollService.vote(TRIP_ID, POLL_ID, new VotePollRequest(optionId), user);
        } finally {
            if (pollRowLock.isHeldByCurrentThread()) {
                pollRowLock.unlock();
            }
        }
    }

    private TripPollResponse unvoteWithSimulatedTxLock(User user) {
        try {
            return tripPollService.unvote(TRIP_ID, POLL_ID, user);
        } finally {
            if (pollRowLock.isHeldByCurrentThread()) {
                pollRowLock.unlock();
            }
        }
    }
}
