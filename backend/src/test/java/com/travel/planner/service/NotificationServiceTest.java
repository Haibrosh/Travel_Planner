package com.travel.planner.service;

import com.travel.planner.dto.*;
import com.travel.planner.model.*;
import com.travel.planner.repository.*;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private TripNotificationRepository tripNotificationRepository;

    @Mock
    private TripMemberRepository tripMemberRepository;

    @Mock
    private TripSecurityService tripSecurityService;

    @Mock
    private TripEventPublisher tripEventPublisher;

    @InjectMocks
    private NotificationService notificationService;

    private User owner;
    private User collaborator;
    private User secondCollaborator;
    private User outsider;
    private Trip trip10;
    private Trip trip20;

    @BeforeEach
    void setUp() {
        owner = User.builder().userId(1L).username("Owner").email("owner@travel.com").build();
        collaborator = User.builder().userId(2L).username("Collab").email("collab@travel.com").build();
        secondCollaborator = User.builder().userId(3L).username("Collab2").email("collab2@travel.com").build();
        outsider = User.builder().userId(4L).username("Outsider").email("outsider@travel.com").build();

        Destination dest = Destination.builder().provinceCode("48").slug("da_nang").name("Đà Nẵng").build();
        trip10 = Trip.builder()
                .tripId(10L)
                .owner(owner)
                .destination(dest)
                .name("Chuyến đi Đà Nẵng")
                .startDate(LocalDate.of(2026, 12, 10))
                .endDate(LocalDate.of(2026, 12, 13))
                .build();
        trip20 = Trip.builder()
                .tripId(20L)
                .owner(owner)
                .destination(dest)
                .name("Chuyến đi Hội An")
                .startDate(LocalDate.of(2026, 12, 15))
                .endDate(LocalDate.of(2026, 12, 17))
                .build();
    }

    @Test
    @DisplayName("1. notifyTripMembers gửi tới OWNER + COLLABORATOR ACTIVE, loại trừ actor và chống trùng lặp")
    void notifyTripMembers_fansOutExcludingActorAndDeduplicatesOwner() {
        TripMember ownerMember = TripMember.builder()
                .id(new TripMemberId(10L, 1L)).trip(trip10).user(owner).role("OWNER").status("ACTIVE").build();
        TripMember collabMember = TripMember.builder()
                .id(new TripMemberId(10L, 2L)).trip(trip10).user(collaborator).role("COLLABORATOR").status("ACTIVE").build();
        TripMember collab2Member = TripMember.builder()
                .id(new TripMemberId(10L, 3L)).trip(trip10).user(secondCollaborator).role("COLLABORATOR").status("ACTIVE").build();

        when(tripMemberRepository.findByTripIdAndStatusWithUser(10L, TripSecurityService.STATUS_ACTIVE))
                .thenReturn(List.of(ownerMember, collabMember, collab2Member));

        notificationService.notifyTripMembers(
                trip10,
                collaborator,
                NotificationService.TYPE_ITINERARY_ADDED,
                "Collab đã thêm Cầu Rồng"
        );

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<TripNotification>> captor = ArgumentCaptor.forClass(List.class);
        verify(tripNotificationRepository, times(1)).saveAll(captor.capture());

        List<TripNotification> saved = captor.getValue();
        assertThat(saved).hasSize(2);
        assertThat(saved).extracting(n -> n.getRecipient().getUserId()).containsExactlyInAnyOrder(1L, 3L);
        assertThat(saved).allMatch(n -> Boolean.FALSE.equals(n.getIsRead()));
        assertThat(saved).allMatch(n -> NotificationService.TYPE_ITINERARY_ADDED.equals(n.getType()));

        ArgumentCaptor<NotificationResponse> pushedCaptor = ArgumentCaptor.forClass(NotificationResponse.class);
        verify(tripEventPublisher, times(1)).publishUserNotification(eq(1L), pushedCaptor.capture());
        verify(tripEventPublisher, times(1)).publishUserNotification(eq(3L), pushedCaptor.capture());
        verify(tripEventPublisher, never()).publishUserNotification(eq(2L), any());
        assertThat(pushedCaptor.getAllValues()).allMatch(r -> r.getCreatedAt() != null);
    }

    @Test
    @DisplayName("2. notifyTripMembers bỏ qua nếu chuyến đi chỉ có mình actor hoặc dữ liệu đầu vào thiếu")
    void notifyTripMembers_soloTripOrInvalidArgs_skipsPersistence() {
        when(tripMemberRepository.findByTripIdAndStatusWithUser(10L, TripSecurityService.STATUS_ACTIVE))
                .thenReturn(List.of());

        notificationService.notifyTripMembers(trip10, owner, NotificationService.TYPE_TRIP_UPDATED, "Cập nhật");
        notificationService.notifyTripMembers(null, owner, NotificationService.TYPE_TRIP_UPDATED, "Cập nhật");
        notificationService.notifyTripMembers(trip10, owner, "  ", "Cập nhật");
        notificationService.notifyTripMembers(trip10, owner, NotificationService.TYPE_TRIP_UPDATED, " ");

        verify(tripNotificationRepository, never()).saveAll(any());
        verifyNoInteractions(tripEventPublisher);
    }

    @Test
    @DisplayName("3. getNotifications trả về items, totalUnread và unreadByTripId chính xác theo từng tripId")
    void getNotifications_returnsUnreadByTripIdAndItems() {
        TripNotification n1 = TripNotification.builder()
                .id(101L).trip(trip10).recipient(collaborator).actor(owner)
                .type(NotificationService.TYPE_TRIP_UPDATED).message("Owner cập nhật chuyến đi")
                .isRead(false).createdAt(LocalDateTime.now()).build();
        TripNotification n2 = TripNotification.builder()
                .id(102L).trip(trip20).recipient(collaborator).actor(owner)
                .type(NotificationService.TYPE_CHAT_MESSAGE).message("Owner nhắn tin mới")
                .isRead(false).createdAt(LocalDateTime.now()).build();

        when(tripNotificationRepository.findByRecipientWithDetails(2L, PageRequest.of(0, 50)))
                .thenReturn(List.of(n1, n2));

        TripUnreadCountProjection p10 = mock(TripUnreadCountProjection.class);
        when(p10.getTripId()).thenReturn(10L);
        when(p10.getUnreadCount()).thenReturn(3L);
        TripUnreadCountProjection p20 = mock(TripUnreadCountProjection.class);
        when(p20.getTripId()).thenReturn(20L);
        when(p20.getUnreadCount()).thenReturn(1L);

        when(tripNotificationRepository.countUnreadByTripForRecipient(2L)).thenReturn(List.of(p10, p20));

        NotificationListResponse result = notificationService.getNotifications(collaborator, null, false, null);

        assertThat(result.getItems()).hasSize(2);
        assertThat(result.getTotalUnread()).isEqualTo(4L);
        assertThat(result.getUnreadByTripId()).containsEntry(10L, 3L).containsEntry(20L, 1L);
    }

    @Test
    @DisplayName("4. getNotifications lọc theo tripId kiểm tra quyền thành viên và chặn người ngoài (403)")
    void getNotifications_withTripIdFilter_checksMembershipAndUnreadOnly() {
        when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip10);
        when(tripNotificationRepository.findUnreadByRecipientAndTripWithDetails(2L, 10L, PageRequest.of(0, 200)))
                .thenReturn(List.of());
        when(tripNotificationRepository.countUnreadByTripForRecipient(2L)).thenReturn(List.of());

        NotificationListResponse res = notificationService.getNotifications(collaborator, 10L, true, 999);
        assertThat(res.getItems()).isEmpty();
        assertThat(res.getTotalUnread()).isZero();
        verify(tripSecurityService).getTripIfMember(10L, collaborator);

        when(tripSecurityService.getTripIfMember(10L, outsider))
                .thenThrow(new AccessDeniedException("Bạn không có quyền xem hoặc thao tác trên chuyến đi này."));
        assertThatThrownBy(() -> notificationService.getNotifications(outsider, 10L, false, 10))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("5. markAsRead đánh dấu đã đọc thành công và chặn user khác đọc thông báo của người khác (403 / 404)")
    void markAsRead_successAndCrossUserBlockedAndNotFound() {
        TripNotification notif = TripNotification.builder()
                .id(55L).trip(trip10).recipient(collaborator).actor(owner)
                .type(NotificationService.TYPE_EXPENSE_ADDED).message("Thêm chi phí")
                .isRead(false).createdAt(LocalDateTime.now()).build();

        when(tripNotificationRepository.findByIdWithDetails(55L)).thenReturn(Optional.of(notif));
        when(tripNotificationRepository.save(notif)).thenReturn(notif);

        NotificationResponse read = notificationService.markAsRead(55L, collaborator);
        assertThat(read.getIsRead()).isTrue();
        verify(tripNotificationRepository).save(notif);
        verify(tripEventPublisher, times(1)).publishUserNotification(eq(2L), any(NotificationResponse.class));

        // Idempotent khi gọi lại lần 2 đã đọc sẵn -> không phát lại
        notificationService.markAsRead(55L, collaborator);
        verify(tripNotificationRepository, times(1)).save(notif);
        verify(tripEventPublisher, times(1)).publishUserNotification(eq(2L), any(NotificationResponse.class));

        // User khác (outsider) cố đánh dấu thông báo của collaborator -> 403
        assertThatThrownBy(() -> notificationService.markAsRead(55L, outsider))
                .isInstanceOf(AccessDeniedException.class);

        // Không tồn tại -> 404
        when(tripNotificationRepository.findByIdWithDetails(999L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> notificationService.markAsRead(999L, collaborator))
                .isInstanceOf(EntityNotFoundException.class);
    }

    @Test
    @DisplayName("6. markAllAsReadForTrip và markAllAsRead kiểm tra quyền thành viên và trả đúng số dòng đã cập nhật")
    void markAllAsRead_successAndCrossUserBlocked() {
        when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip10);
        when(tripNotificationRepository.markAllAsReadByRecipientAndTrip(2L, 10L)).thenReturn(3);
        when(tripNotificationRepository.markAllAsReadByRecipient(2L)).thenReturn(5);

        assertThat(notificationService.markAllAsReadForTrip(10L, collaborator)).isEqualTo(3);
        assertThat(notificationService.markAllAsRead(collaborator)).isEqualTo(5);
        verify(tripEventPublisher, times(2)).publishUserNotification(eq(2L), any(Map.class));

        when(tripNotificationRepository.markAllAsReadByRecipient(2L)).thenReturn(0);
        assertThat(notificationService.markAllAsRead(collaborator)).isZero();
        verify(tripEventPublisher, times(2)).publishUserNotification(eq(2L), any(Map.class));

        when(tripSecurityService.getTripIfMember(10L, outsider))
                .thenThrow(new AccessDeniedException("Không có quyền"));
        assertThatThrownBy(() -> notificationService.markAllAsReadForTrip(10L, outsider))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("7. Tích hợp luồng Trip + Itinerary + Expense + Chat tự sinh thông báo và cập nhật unreadByTripId chính xác")
    void endToEndFlow_updatesAcrossTripItineraryExpenseChat_updatesUnreadCountsPerTrip() {
        List<TripNotification> store = Collections.synchronizedList(new ArrayList<>());
        AtomicLong idSeq = new AtomicLong(1);

        TripNotificationRepository liveRepo = mock(TripNotificationRepository.class);
        TripMemberRepository liveMemberRepo = mock(TripMemberRepository.class);
        TripSecurityService liveSecurity = mock(TripSecurityService.class);
        TripEventPublisher eventPublisher = mock(TripEventPublisher.class);
        EntityManager entityManager = mock(EntityManager.class);

        TripMember mOwner10 = TripMember.builder().id(new TripMemberId(10L, 1L)).trip(trip10).user(owner).role("OWNER").status("ACTIVE").build();
        TripMember mCollab10 = TripMember.builder().id(new TripMemberId(10L, 2L)).trip(trip10).user(collaborator).role("COLLABORATOR").status("ACTIVE").build();
        TripMember mOwner20 = TripMember.builder().id(new TripMemberId(20L, 1L)).trip(trip20).user(owner).role("OWNER").status("ACTIVE").build();
        TripMember mCollab20 = TripMember.builder().id(new TripMemberId(20L, 2L)).trip(trip20).user(collaborator).role("COLLABORATOR").status("ACTIVE").build();

        when(liveMemberRepo.findByTripIdAndStatusWithUser(10L, TripSecurityService.STATUS_ACTIVE))
                .thenReturn(List.of(mOwner10, mCollab10));
        when(liveMemberRepo.findByTripIdAndStatusWithUser(20L, TripSecurityService.STATUS_ACTIVE))
                .thenReturn(List.of(mOwner20, mCollab20));

        when(liveRepo.saveAll(anyIterable())).thenAnswer(inv -> {
            Iterable<TripNotification> items = inv.getArgument(0);
            List<TripNotification> saved = new ArrayList<>();
            for (TripNotification n : items) {
                if (n.getId() == null) {
                    n.setId(idSeq.getAndIncrement());
                }
                if (n.getCreatedAt() == null) {
                    n.setCreatedAt(LocalDateTime.now());
                }
                store.add(n);
                saved.add(n);
            }
            return saved;
        });
        when(liveRepo.save(any(TripNotification.class))).thenAnswer(inv -> inv.getArgument(0));
        when(liveRepo.findByRecipientWithDetails(anyLong(), any(Pageable.class))).thenAnswer(inv -> {
            Long uid = inv.getArgument(0);
            return store.stream()
                    .filter(n -> n.getRecipient().getUserId().equals(uid))
                    .sorted(Comparator.comparing(TripNotification::getId).reversed())
                    .toList();
        });
        when(liveRepo.findByIdWithDetails(anyLong())).thenAnswer(inv -> {
            Long nid = inv.getArgument(0);
            return store.stream().filter(n -> n.getId().equals(nid)).findFirst();
        });
        when(liveRepo.countUnreadByTripForRecipient(anyLong())).thenAnswer(inv -> {
            Long uid = inv.getArgument(0);
            Map<Long, Long> counts = new LinkedHashMap<>();
            for (TripNotification n : store) {
                if (n.getRecipient().getUserId().equals(uid) && !Boolean.TRUE.equals(n.getIsRead())) {
                    counts.merge(n.getTrip().getTripId(), 1L, Long::sum);
                }
            }
            return counts.entrySet().stream()
                    .map(e -> new TripUnreadCountProjection() {
                        @Override public Long getTripId() { return e.getKey(); }
                        @Override public Long getUnreadCount() { return e.getValue(); }
                    })
                    .toList();
        });
        when(liveRepo.markAllAsReadByRecipientAndTrip(anyLong(), anyLong())).thenAnswer(inv -> {
            Long uid = inv.getArgument(0);
            Long tid = inv.getArgument(1);
            int updated = 0;
            for (TripNotification n : store) {
                if (n.getRecipient().getUserId().equals(uid)
                        && n.getTrip().getTripId().equals(tid)
                        && !Boolean.TRUE.equals(n.getIsRead())) {
                    n.setIsRead(true);
                    updated++;
                }
            }
            return updated;
        });

        NotificationService liveNotifService = new NotificationService(
                liveRepo, liveMemberRepo, liveSecurity, eventPublisher);

        // Wire TripService, ItineraryService, ExpenseService, TripChatService với liveNotifService
        TripRepository tripRepo = mock(TripRepository.class);
        DestinationRepository destRepo = mock(DestinationRepository.class);
        ItineraryItemRepository itemRepo = mock(ItineraryItemRepository.class);
        ExpenseRepository expRepo = mock(ExpenseRepository.class);
        ExpenseSplitRepository splitRepo = mock(ExpenseSplitRepository.class);
        SettlementRepository settlementRepo = mock(SettlementRepository.class);
        PlaceRepository placeRepo = mock(PlaceRepository.class);
        TripMessageRepository msgRepo = mock(TripMessageRepository.class);
        ImageStorageService imgService = mock(ImageStorageService.class);

        TripService tripService = new TripService(
                tripRepo, destRepo, itemRepo, expRepo, splitRepo, settlementRepo, liveSecurity, eventPublisher, liveNotifService, entityManager);
        ItineraryService itineraryService = new ItineraryService(
                itemRepo, placeRepo, liveSecurity, eventPublisher, liveNotifService);
        ExpenseService expenseService = new ExpenseService(
                expRepo, splitRepo, settlementRepo, liveMemberRepo, tripRepo, liveSecurity, eventPublisher, liveNotifService, entityManager);
        TripChatService chatService = new TripChatService(
                msgRepo, liveSecurity, eventPublisher, imgService, liveNotifService, entityManager);

        // Stub TripService.updateTrip
        when(liveSecurity.getTripIfOwner(10L, owner)).thenReturn(trip10);
        when(tripRepo.saveAndFlush(trip10)).thenReturn(trip10);
        when(tripRepo.findByIdWithDetails(10L)).thenReturn(Optional.of(trip10));
        TripRequest tripReq = new TripRequest();
        tripReq.setProvinceCode("48");
        tripReq.setName("Chuyến đi Đà Nẵng (Đã cập nhật)");
        tripReq.setStartDate(trip10.getStartDate());
        tripReq.setEndDate(trip10.getEndDate());
        tripService.updateTrip(10L, tripReq, owner);

        // Stub ItineraryService.addItineraryItem (trip 10, actor = owner)
        when(liveSecurity.getTripIfMember(10L, owner)).thenReturn(trip10);
        Place place = Place.builder().placeId(500L).name("Cầu Rồng").category("attraction").latitude(16.06).longitude(108.22).build();
        when(placeRepo.findById(500L)).thenReturn(Optional.of(place));
        when(itemRepo.findMaxPositionIndexByTripIdAndDayNumber(10L, 1)).thenReturn(Optional.of(0.0));
        when(itemRepo.save(any(ItineraryItem.class))).thenAnswer(inv -> {
            ItineraryItem it = inv.getArgument(0);
            it.setItemId(11L);
            return it;
        });
        itineraryService.addItineraryItem(10L, CreateItineraryItemRequest.builder().placeId(500L).dayNumber(1).build(), owner);

        // Stub ExpenseService.createExpense (trip 10, actor = owner)
        when(liveMemberRepo.findByTripIdAndUserIdWithUser(10L, 1L)).thenReturn(Optional.of(mOwner10));
        when(expRepo.saveAndFlush(any(Expense.class))).thenAnswer(inv -> {
            Expense ex = inv.getArgument(0);
            ex.setExpenseId(21L);
            return ex;
        });
        when(splitRepo.saveAllAndFlush(anyList())).thenAnswer(inv -> inv.getArgument(0));
        expenseService.createExpense(10L, ExpenseRequest.builder().title("Ăn tối").amount(new BigDecimal("300000")).build(), owner);

        // Stub TripChatService.sendMessage (trip 20, actor = owner; trip 10, actor = collaborator)
        when(liveSecurity.getTripIfMember(20L, owner)).thenReturn(trip20);
        when(liveSecurity.getTripIfMember(10L, collaborator)).thenReturn(trip10);
        when(msgRepo.saveAndFlush(any(TripMessage.class))).thenAnswer(inv -> {
            TripMessage m = inv.getArgument(0);
            m.setMessageId(31L);
            return m;
        });
        chatService.sendMessage(20L, SendMessageRequest.builder().content("Hẹn 8h nhé!").build(), owner);
        chatService.sendMessage(10L, SendMessageRequest.builder().content("Mình đã đặt vé rồi").build(), collaborator);

        // Collaborator (user 2): 3 unread ở trip 10 (Trip, Itinerary, Expense) + 1 unread ở trip 20 (Chat)
        NotificationListResponse collabList = liveNotifService.getNotifications(collaborator, null, false, 50);
        assertThat(collabList.getTotalUnread()).isEqualTo(4L);
        assertThat(collabList.getUnreadByTripId()).containsEntry(10L, 3L).containsEntry(20L, 1L);

        // Owner (user 1): 1 unread ở trip 10 (tin nhắn chat của Collaborator)
        NotificationListResponse ownerList = liveNotifService.getNotifications(owner, null, false, 50);
        assertThat(ownerList.getTotalUnread()).isEqualTo(1L);
        assertThat(ownerList.getUnreadByTripId()).containsEntry(10L, 1L).doesNotContainKey(20L);

        // Đánh dấu đọc tất cả thông báo của trip 10 cho Collaborator -> trip 10 về 0 (không còn trong map), trip 20 còn 1
        when(liveSecurity.getTripIfMember(10L, collaborator)).thenReturn(trip10);
        int marked = liveNotifService.markAllAsReadForTrip(10L, collaborator);
        assertThat(marked).isEqualTo(3);

        NotificationListResponse afterRead = liveNotifService.getNotifications(collaborator, null, false, 50);
        assertThat(afterRead.getTotalUnread()).isEqualTo(1L);
        assertThat(afterRead.getUnreadByTripId()).doesNotContainKey(10L).containsEntry(20L, 1L);

        // Đánh dấu đọc từng thông báo cho Owner -> totalUnread về 0
        NotificationResponse markedSingle = liveNotifService.markAsRead(ownerList.getItems().get(0).getId(), owner);
        assertThat(markedSingle.getIsRead()).isTrue();
        NotificationListResponse ownerAfterRead = liveNotifService.getNotifications(owner, null, false, 50);
        assertThat(ownerAfterRead.getTotalUnread()).isZero();
        assertThat(ownerAfterRead.getUnreadByTripId()).isEmpty();
    }
}
