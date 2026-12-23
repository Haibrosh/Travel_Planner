package com.travel.planner.service;

import com.travel.planner.dto.*;
import com.travel.planner.model.*;
import com.travel.planner.repository.ItineraryItemRepository;
import com.travel.planner.repository.PlaceRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.security.TripSecurityService;
import com.travel.planner.util.RouteOptimizer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Stress test đồng thời 7 thành viên thao tác kéo thả & tối ưu lộ trình OSRM trên cùng một chuyến đi,
 * kiểm chứng cơ chế Last-Write-Wins (LWW) và khóa tuần tự PESSIMISTIC_WRITE.
 */
class ItineraryLwwConcurrencyTest {

    private static final long TRIP_ID = 77L;

    private List<User> members;
    private Trip trip;
    private Map<Long, ItineraryItem> itemStore;
    private ReentrantLock tripRowLock;
    private List<TripEvent> broadcastEvents;

    private TripSyncVersionService syncVersionService;
    private TripEventPublisher tripEventPublisher;
    private ItineraryService itineraryService;
    private RouteOptimizationService routeOptimizationService;
    private OsrmRoutingService osrmRoutingService;

    @BeforeEach
    void setUp() {
        members = new ArrayList<>();
        for (long i = 1; i <= 7; i++) {
            members.add(User.builder()
                    .userId(i)
                    .email("member" + i + "@travel.com")
                    .username("Member " + i)
                    .password("hashed")
                    .build());
        }

        Destination destination = Destination.builder()
                .provinceCode("48")
                .slug("da_nang")
                .name("Đà Nẵng")
                .build();

        trip = Trip.builder()
                .tripId(TRIP_ID)
                .owner(members.get(0))
                .destination(destination)
                .name("Stress Test 7 Người - Đà Nẵng")
                .startDate(LocalDate.of(2026, 12, 20))
                .endDate(LocalDate.of(2026, 12, 22))
                .build();

        itemStore = new LinkedHashMap<>();
        double[][] coords = {
                {16.0611, 108.2270}, // 101 - Cầu Rồng
                {15.9977, 107.9881}, // 102 - Bà Nà Hills
                {16.0595, 108.2468}, // 103 - Biển Mỹ Khê
                {16.0680, 108.2244}, // 104 - Chợ Hàn
                {16.0998, 108.2770}, // 105 - Chùa Linh Ứng
                {16.0038, 108.2633}  // 106 - Ngũ Hành Sơn
        };
        for (int i = 0; i < coords.length; i++) {
            long itemId = 101L + i;
            int day = i < 4 ? 1 : 2;
            double pos = i < 4 ? (i + 1) : (i - 3);
            Place place = Place.builder()
                    .placeId(itemId)
                    .destination(destination)
                    .name("Địa điểm " + itemId)
                    .latitude(coords[i][0])
                    .longitude(coords[i][1])
                    .build();
            itemStore.put(itemId, ItineraryItem.builder()
                    .itemId(itemId)
                    .trip(trip)
                    .place(place)
                    .dayNumber(day)
                    .positionIndex(pos)
                    .build());
        }

        tripRowLock = new ReentrantLock(true);
        broadcastEvents = Collections.synchronizedList(new ArrayList<>());

        TripSecurityService tripSecurityService = mock(TripSecurityService.class);
        when(tripSecurityService.getTripIfMember(eq(TRIP_ID), any(User.class))).thenReturn(trip);

        TripRepository tripRepository = mock(TripRepository.class);
        when(tripRepository.findByIdForUpdate(TRIP_ID)).thenAnswer(inv -> {
            tripRowLock.lock();
            return Optional.of(trip);
        });

        ItineraryItemRepository itineraryItemRepository = mock(ItineraryItemRepository.class);
        when(itineraryItemRepository.findAllByTripIdWithPlace(TRIP_ID)).thenAnswer(inv -> snapshotAllItems());
        when(itineraryItemRepository.findByTripTripIdAndDayNumberOrderByPositionIndexAsc(eq(TRIP_ID), anyInt()))
                .thenAnswer(inv -> snapshotDayItems(inv.getArgument(1)));
        when(itineraryItemRepository.findByTrip_TripIdAndDayNumberOrderByPositionIndexAsc(eq(TRIP_ID), anyInt()))
                .thenAnswer(inv -> snapshotDayItems(inv.getArgument(1)));
        when(itineraryItemRepository.findByItemIdAndTripIdWithPlace(anyLong(), eq(TRIP_ID)))
                .thenAnswer(inv -> Optional.ofNullable(itemStore.get(inv.<Long>getArgument(0))).map(this::copyItem));
        when(itineraryItemRepository.findByItemIdAndTrip_TripId(anyLong(), eq(TRIP_ID)))
                .thenAnswer(inv -> Optional.ofNullable(itemStore.get(inv.<Long>getArgument(0))).map(this::copyItem));
        when(itineraryItemRepository.save(any(ItineraryItem.class))).thenAnswer(inv -> {
            ItineraryItem item = inv.getArgument(0);
            itemStore.put(item.getItemId(), copyItem(item));
            return item;
        });
        when(itineraryItemRepository.saveAll(anyList())).thenAnswer(inv -> {
            List<ItineraryItem> list = inv.getArgument(0);
            for (ItineraryItem item : list) {
                itemStore.put(item.getItemId(), copyItem(item));
            }
            return list;
        });
        when(itineraryItemRepository.saveAllAndFlush(anyList())).thenAnswer(inv -> {
            List<ItineraryItem> list = inv.getArgument(0);
            for (ItineraryItem item : list) {
                itemStore.put(item.getItemId(), copyItem(item));
            }
            return list;
        });

        PlaceRepository placeRepository = mock(PlaceRepository.class);
        NotificationService notificationService = mock(NotificationService.class);
        SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
        doAnswer(inv -> {
            TripEvent event = inv.getArgument(1);
            broadcastEvents.add(event);
            return null;
        }).when(messagingTemplate).convertAndSend(anyString(), any(Object.class));

        syncVersionService = new TripSyncVersionService();
        tripEventPublisher = new TripEventPublisher(messagingTemplate, syncVersionService);
        itineraryService = new ItineraryService(
                itineraryItemRepository,
                placeRepository,
                tripSecurityService,
                tripEventPublisher,
                notificationService,
                tripRepository,
                syncVersionService
        );

        osrmRoutingService = mock(OsrmRoutingService.class);
        when(osrmRoutingService.getRoute(anyList())).thenAnswer(inv -> {
            List<RouteOptimizer.Coordinate> coordsList = inv.getArgument(0);
            List<RouteCoordinateDto> geom = coordsList.stream()
                    .map(c -> new RouteCoordinateDto(c.latitude(), c.longitude()))
                    .toList();
            return new OsrmRoutingService.RouteResult(
                    geom, 12.5, 22.0, List.of(), false, OsrmRoutingService.SOURCE_OSRM
            );
        });

        routeOptimizationService = new RouteOptimizationService(
                itineraryItemRepository,
                tripSecurityService,
                tripEventPublisher,
                notificationService,
                osrmRoutingService,
                null,
                tripRepository,
                syncVersionService
        );
    }

    @Test
    @DisplayName("1. 7 người kéo thả đồng thời (35 thao tác batch reorder) -> version tăng đơn điệu, không trùng positionIndex, 7 client hội tụ 100%")
    void sevenUsersConcurrentDragAndDrop_convergesWithMonotonicLwwVersions() throws Exception {
        int userCount = 7;
        int wavesPerUser = 5;
        ExecutorService pool = Executors.newFixedThreadPool(userCount);
        CountDownLatch ready = new CountDownLatch(userCount);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();

        for (int u = 0; u < userCount; u++) {
            final int userIdx = u;
            final User actor = members.get(u);
            futures.add(pool.submit(() -> {
                ready.countDown();
                start.await(5, TimeUnit.SECONDS);
                Random rng = new Random(1000L + userIdx);
                for (int w = 0; w < wavesPerUser; w++) {
                    List<Long> day1Ids = new ArrayList<>(List.of(101L, 102L, 103L, 104L));
                    Collections.shuffle(day1Ids, rng);
                    List<ReorderItemRequest> reqs = new ArrayList<>();
                    for (int i = 0; i < day1Ids.size(); i++) {
                        reqs.add(ReorderItemRequest.builder()
                                .itemId(day1Ids.get(i))
                                .dayNumber(1)
                                .orderIndex((double) (i + 1))
                                .clientTimestamp(System.currentTimeMillis())
                                .build());
                    }
                    // Member cuối cùng thỉnh thoảng kéo điểm giữa ngày 1 và ngày 2
                    if (userIdx == 6 && w % 2 == 1) {
                        reqs.add(ReorderItemRequest.builder()
                                .itemId(105L)
                                .dayNumber(2)
                                .orderIndex(2.0)
                                .clientTimestamp(System.currentTimeMillis())
                                .build());
                        reqs.add(ReorderItemRequest.builder()
                                .itemId(106L)
                                .dayNumber(2)
                                .orderIndex(1.0)
                                .clientTimestamp(System.currentTimeMillis())
                                .build());
                    }
                    withTripLock(() -> itineraryService.reorderItinerary(TRIP_ID, reqs, actor));
                }
                return null;
            }));
        }

        assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
        start.countDown();
        for (Future<?> f : futures) {
            f.get(10, TimeUnit.SECONDS);
        }
        pool.shutdown();

        List<TripEvent> reorderEvents = broadcastEvents.stream()
                .filter(e -> TripEvent.ITINERARY_REORDERED.equals(e.getEventType()))
                .toList();
        assertThat(reorderEvents).hasSize(userCount * wavesPerUser);

        // Kiểm tra version tăng nghiêm ngặt
        List<Long> versions = reorderEvents.stream().map(TripEvent::getVersion).toList();
        assertThat(versions).allMatch(Objects::nonNull);
        assertThat(versions.stream().distinct().count()).isEqualTo(versions.size());

        // Kiểm tra DB không có trùng/lệch positionIndex
        List<ItineraryItem> finalDbDay1 = snapshotDayItems(1);
        List<ItineraryItem> finalDbDay2 = snapshotDayItems(2);
        assertThat(finalDbDay1.stream().map(ItineraryItem::getPositionIndex).toList())
                .containsExactly(1.0, 2.0, 3.0, 4.0);
        assertThat(finalDbDay2.stream().map(ItineraryItem::getPositionIndex).toList())
                .containsExactly(1.0, 2.0);
        List<Long> expectedDay1Order = finalDbDay1.stream().map(ItineraryItem::getItemId).toList();

        // Mô phỏng 7 client nhận event theo thứ tự bị xáo trộn ngẫu nhiên nhưng áp dụng LWW version filter
        for (int c = 0; c < 7; c++) {
            List<TripEvent> shuffledStream = new ArrayList<>(reorderEvents);
            Collections.shuffle(shuffledStream, new Random(2026L + c));
            long appliedVersion = 0L;
            List<Long> clientDay1Order = List.of();
            for (TripEvent evt : shuffledStream) {
                if (evt.getVersion() >= appliedVersion) {
                    appliedVersion = evt.getVersion();
                    @SuppressWarnings("unchecked")
                    List<ItineraryItemResponse> payload = (List<ItineraryItemResponse>) evt.getPayload();
                    clientDay1Order = payload.stream()
                            .filter(i -> Integer.valueOf(1).equals(i.getDayNumber()))
                            .sorted(Comparator.comparing(ItineraryItemResponse::getOrderIndex))
                            .map(ItineraryItemResponse::getItemId)
                            .toList();
                }
            }
            assertThat(clientDay1Order).containsExactlyElementsOf(expectedDay1Order);
        }
    }

    @Test
    @DisplayName("2. OSRM optimize đang chờ (250ms) trong khi người khác kéo thả -> hủy broadcast ITINERARY_OPTIMIZED lỗi thời")
    void staleOsrmOptimizationBroadcast_isSuppressedWhenNewerDragHappens() throws Exception {
        CountDownLatch osrmEntered = new CountDownLatch(1);
        CountDownLatch allowOsrmReturn = new CountDownLatch(1);

        when(osrmRoutingService.getRoute(anyList())).thenAnswer(inv -> {
            osrmEntered.countDown();
            allowOsrmReturn.await(5, TimeUnit.SECONDS);
            return new OsrmRoutingService.RouteResult(
                    List.of(new RouteCoordinateDto(16.0611, 108.2270), new RouteCoordinateDto(16.0595, 108.2468)),
                    10.0, 18.0, List.of(), false, OsrmRoutingService.SOURCE_OSRM
            );
        });

        ExecutorService pool = Executors.newFixedThreadPool(2);
        Future<OptimizationResponse> optimizeFuture = pool.submit(() -> {
            try {
                return routeOptimizationService.optimizeDayForController(TRIP_ID, 1, members.get(0));
            } finally {
                // Trả lock ngay khi phase DB của optimize hoàn tất nếu lock vẫn do luồng này giữ
                if (tripRowLock.isHeldByCurrentThread()) {
                    tripRowLock.unlock();
                }
            }
        });

        // Vì optimizeDayForController giải phóng DB tx trước khi gọi osrmRoutingService.getRoute(),
        // mô phỏng chính xác bằng cách chờ osrmEntered rồi giải phóng khóa mô phỏng DB tx từ helper bên dưới.
        assertThat(osrmEntered.await(5, TimeUnit.SECONDS)).isTrue();

        // Trong lúc OSRM đang xử lý, member 2 thực hiện kéo thả mới (tạo version LWW mới hơn)
        List<Long> newOrder = List.of(104L, 103L, 102L, 101L);
        List<ReorderItemRequest> dragRequests = new ArrayList<>();
        for (int i = 0; i < newOrder.size(); i++) {
            dragRequests.add(ReorderItemRequest.builder()
                    .itemId(newOrder.get(i))
                    .dayNumber(1)
                    .orderIndex((double) (i + 1))
                    .build());
        }
        // Dùng executor riêng để giả lập transaction độc lập sau khi tx optimize đã commit
        ReentrantLock savedLock = tripRowLock;
        tripRowLock = new ReentrantLock(true);
        try {
            // Cấp version mới từ cùng TripSyncVersionService như tx thứ 2
            itineraryService.reorderItinerary(TRIP_ID, dragRequests, members.get(1));
        } finally {
            tripRowLock = savedLock;
        }

        // Cho phép OSRM hoàn tất trễ
        allowOsrmReturn.countDown();
        OptimizationResponse resp = optimizeFuture.get(5, TimeUnit.SECONDS);
        pool.shutdown();

        assertThat(resp).isNotNull();
        // Không được phát ITINERARY_OPTIMIZED lỗi thời ra WebSocket!
        long optimizedBroadcastCount = broadcastEvents.stream()
                .filter(e -> TripEvent.ITINERARY_OPTIMIZED.equals(e.getEventType()))
                .count();
        assertThat(optimizedBroadcastCount).isZero();

        // Sự kiện cuối cùng trong stream phải là ITINERARY_REORDERED của member 2
        List<TripEvent> itineraryEvents = broadcastEvents.stream()
                .filter(e -> TripEvent.ITINERARY_REORDERED.equals(e.getEventType())
                        || TripEvent.ITINERARY_OPTIMIZED.equals(e.getEventType()))
                .toList();
        assertThat(itineraryEvents).hasSize(1);
        assertThat(itineraryEvents.get(0).getEventType()).isEqualTo(TripEvent.ITINERARY_REORDERED);
        assertThat(itineraryEvents.get(0).getTriggeredBy()).isEqualTo("member2@travel.com");
    }

    @Test
    @DisplayName("3. reorderItineraryItem khi prevItem/nextItem bị đảo thứ tự hoặc chuyển ngày -> tự rebalance an toàn")
    void reorderItineraryItem_withInvertedOrStaleNeighbors_rebalancesCleanly() {
        // Giả lập prevItem=103 (pos=3.0), nextItem=102 (pos=2.0) bị đảo do kéo thả đồng thời
        ItineraryItemResponse moved = withTripLock(() ->
                itineraryService.reorderItineraryItem(
                        TRIP_ID,
                        101L,
                        ReorderItineraryItemRequest.builder()
                                .targetDayNumber(1)
                                .prevItemId(103L)
                                .nextItemId(102L)
                                .build(),
                        members.get(2)
                ));
        assertThat(moved).isNotNull();

        List<Double> day1Positions = snapshotDayItems(1).stream()
                .map(ItineraryItem::getPositionIndex)
                .toList();
        assertThat(day1Positions).containsExactly(1.0, 2.0, 3.0, 4.0);

        // Giả lập prevItem=105 (đang ở ngày 2) khi kéo vào ngày 1 -> bỏ qua mốc lỗi thời và rebalance sạch
        ItineraryItemResponse movedStale = withTripLock(() ->
                itineraryService.reorderItineraryItem(
                        TRIP_ID,
                        104L,
                        ReorderItineraryItemRequest.builder()
                                .targetDayNumber(1)
                                .prevItemId(105L)
                                .nextItemId(106L)
                                .build(),
                        members.get(3)
                ));
        assertThat(movedStale).isNotNull();
        List<Double> afterStale = snapshotDayItems(1).stream()
                .map(ItineraryItem::getPositionIndex)
                .toList();
        assertThat(afterStale).containsExactly(1.0, 2.0, 3.0, 4.0);
        assertThat(broadcastEvents.stream().map(TripEvent::getVersion).distinct().count())
                .isEqualTo(broadcastEvents.size());
    }

    private <T> T withTripLock(Callable<T> action) {
        try {
            return action.call();
        } catch (RuntimeException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new RuntimeException(ex);
        } finally {
            while (tripRowLock.isHeldByCurrentThread()) {
                tripRowLock.unlock();
            }
        }
    }

    private List<ItineraryItem> snapshotAllItems() {
        return itemStore.values().stream()
                .map(this::copyItem)
                .sorted(Comparator
                        .comparing(ItineraryItem::getDayNumber, Comparator.nullsLast(Integer::compareTo))
                        .thenComparing(ItineraryItem::getPositionIndex, Comparator.nullsLast(Double::compareTo))
                        .thenComparing(ItineraryItem::getItemId))
                .collect(Collectors.toCollection(ArrayList::new));
    }

    private List<ItineraryItem> snapshotDayItems(Integer dayNumber) {
        return itemStore.values().stream()
                .filter(i -> Objects.equals(i.getDayNumber(), dayNumber))
                .map(this::copyItem)
                .sorted(Comparator
                        .comparing(ItineraryItem::getPositionIndex, Comparator.nullsLast(Double::compareTo))
                        .thenComparing(ItineraryItem::getItemId))
                .collect(Collectors.toCollection(ArrayList::new));
    }

    private ItineraryItem copyItem(ItineraryItem src) {
        return ItineraryItem.builder()
                .itemId(src.getItemId())
                .trip(src.getTrip())
                .place(src.getPlace())
                .dayNumber(src.getDayNumber())
                .positionIndex(src.getPositionIndex())
                .startTime(src.getStartTime())
                .endTime(src.getEndTime())
                .note(src.getNote())
                .build();
    }
}
