package com.travel.planner.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.config.GlobalExceptionHandler;
import com.travel.planner.dto.ErrorResponse;
import com.travel.planner.dto.TripRequest;
import com.travel.planner.dto.TripResponse;
import com.travel.planner.dto.UserProfileResponse;
import com.travel.planner.model.Destination;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripDestination;
import com.travel.planner.model.TripDestinationId;
import com.travel.planner.model.User;
import com.travel.planner.repository.DestinationRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.security.TripSecurityService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.lang.reflect.Proxy;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

class Phase3FeaturesTest {

    @Test
    void multiProvinceTripResponseFormatsOrderedDestinationsAndBackwardCompatibleFields() {
        User owner = User.builder()
                .userId(7L)
                .username("haibrosh")
                .email("hai@gmail.com")
                .password("hashed")
                .build();

        Destination daNang = Destination.builder()
                .provinceCode("48")
                .slug("da-nang")
                .name("Đà Nẵng")
                .build();
        Destination hue = Destination.builder()
                .provinceCode("46")
                .slug("hue")
                .name("Huế")
                .build();
        Destination quangNam = Destination.builder()
                .provinceCode("49")
                .slug("quang-nam")
                .name("Quảng Nam")
                .build();
        Destination quangBinh = Destination.builder()
                .provinceCode("44")
                .slug("quang-binh")
                .name("Quảng Bình")
                .build();

        Trip trip = Trip.builder()
                .tripId(101L)
                .owner(owner)
                .destination(daNang)
                .name("Hành trình miền Trung")
                .startDate(LocalDate.of(2026, 12, 26))
                .endDate(LocalDate.of(2026, 12, 30))
                .status("PLANNING")
                .build();

        TripResponse threeProvinces = TripResponse.fromEntityWithDestinations(
                trip,
                List.of(daNang, hue, quangNam)
        );
        assertThat(threeProvinces.getProvinceCode()).isEqualTo("48");
        assertThat(threeProvinces.getProvinceCodes()).containsExactly("48", "46", "49");
        assertThat(threeProvinces.getDestinationName()).isEqualTo("Đà Nẵng · Huế · Quảng Nam");
        assertThat(threeProvinces.getDestinations()).hasSize(3);

        TripResponse fourProvinces = TripResponse.fromEntityWithDestinations(
                trip,
                List.of(daNang, hue, quangNam, quangBinh)
        );
        assertThat(fourProvinces.getDestinationName()).isEqualTo("Đà Nẵng · Huế +2");
    }

    @Test
    void tripRequestAcceptsEitherSingleProvinceOrMultiProvinceList() {
        TripRequest empty = new TripRequest();
        assertThat(empty.isDestinationProvided()).isFalse();

        TripRequest onlyList = new TripRequest();
        onlyList.setProvinceCodes(List.of("48", "46"));
        assertThat(onlyList.isDestinationProvided()).isTrue();

        TripRequest onlySingle = new TripRequest();
        onlySingle.setProvinceCode("68");
        assertThat(onlySingle.isDestinationProvided()).isTrue();
    }

    @Test
    void userServiceParsesProfileAndNotificationPrefsSafely() {
        UserService userService = new UserService(
                null,
                null,
                null,
                null,
                null,
                new BCryptPasswordEncoder(),
                null,
                null,
                new ObjectMapper()
        );

        User user = User.builder()
                .userId(12L)
                .username("hai_travel")
                .displayName("Nguyễn Hoàn Hải")
                .email("hai@gmail.com")
                .avatarUrl("https://example.com/avatar.png")
                .role("USER")
                .notificationPrefs("{\"chatMessages\":true,\"budgetUpdates\":false,\"tripActivity\":true}")
                .build();

        UserProfileResponse profile = userService.toProfileResponse(user, "jwt-refreshed");
        assertThat(profile.getDisplayName()).isEqualTo("Nguyễn Hoàn Hải");
        assertThat(profile.getAvatarUrl()).isEqualTo("https://example.com/avatar.png");
        assertThat(profile.getNewToken()).isEqualTo("jwt-refreshed");
        assertThat(profile.getNotificationPrefs().isChatMessages()).isTrue();
        assertThat(profile.getNotificationPrefs().isBudgetUpdates()).isFalse();
        assertThat(profile.getNotificationPrefs().isTripActivity()).isTrue();
    }

    @Test
    void updateTripWithUnchangedProvinceReusesExistingDestinationWithoutQueryingRepo() {
        User owner = User.builder()
                .userId(1L)
                .username("owner")
                .email("owner@travel.com")
                .password("hashed")
                .build();
        Destination daNang = Destination.builder()
                .provinceCode("48")
                .slug("da-nang")
                .name("Đà Nẵng")
                .build();
        Trip trip = Trip.builder()
                .tripId(10L)
                .owner(owner)
                .destination(daNang)
                .name("Old Trip")
                .startDate(LocalDate.of(2026, 12, 1))
                .endDate(LocalDate.of(2026, 12, 3))
                .status("PLANNING")
                .build();

        AtomicInteger destLookups = new AtomicInteger(0);
        DestinationRepository destRepo = (DestinationRepository) Proxy.newProxyInstance(
                DestinationRepository.class.getClassLoader(),
                new Class<?>[]{DestinationRepository.class},
                (proxy, method, args) -> {
                    if ("findById".equals(method.getName())) {
                        destLookups.incrementAndGet();
                        return Optional.empty();
                    }
                    return null;
                }
        );
        TripRepository tripRepo = (TripRepository) Proxy.newProxyInstance(
                TripRepository.class.getClassLoader(),
                new Class<?>[]{TripRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "saveAndFlush" -> args[0];
                    case "findByIdWithDetails" -> Optional.of(trip);
                    default -> null;
                }
        );
        TripSecurityService securityService = new TripSecurityService(null, null) {
            @Override
            public Trip getTripIfOwner(Long tripId, User currentUser) {
                return trip;
            }
        };
        TripEventPublisher eventPublisher = new TripEventPublisher(null) {
            @Override
            public void publish(Long tripId, String eventType, Object payload, String triggeredBy) {
                // no-op
            }
        };
        NotificationService notificationService = new NotificationService(null, null, null, null) {
            @Override
            public void notifyTripMembers(Trip t, User actor, String type, String message) {
                // no-op
            }
        };

        TripService tripService = new TripService(
                tripRepo, destRepo, null, null, null, null,
                securityService, eventPublisher, notificationService, null
        );

        TripRequest req = new TripRequest();
        req.setProvinceCode("48");
        req.setName("Updated Trip");
        req.setStartDate(LocalDate.of(2026, 12, 1));
        req.setEndDate(LocalDate.of(2026, 12, 3));

        TripResponse res = tripService.updateTrip(10L, req, owner);

        assertThat(destLookups.get()).isZero();
        assertThat(res.getProvinceCode()).isEqualTo("48");
        assertThat(res.getDestinationName()).isEqualTo("Đà Nẵng");
        assertThat(res.getName()).isEqualTo("Updated Trip");
    }

    @Test
    void notificationServiceFiltersRecipientsByNotificationPrefs() {
        User mutedChat = User.builder()
                .userId(1L)
                .notificationPrefs("{\"chatMessages\":false,\"budgetUpdates\":true,\"tripActivity\":false}")
                .build();
        User defaultUser = User.builder().userId(2L).notificationPrefs(null).build();

        assertThat(NotificationService.shouldNotifyRecipient(mutedChat, NotificationService.TYPE_CHAT_MESSAGE)).isFalse();
        assertThat(NotificationService.shouldNotifyRecipient(mutedChat, NotificationService.TYPE_POLL_CREATED)).isFalse();
        assertThat(NotificationService.shouldNotifyRecipient(mutedChat, NotificationService.TYPE_EXPENSE_ADDED)).isTrue();
        assertThat(NotificationService.shouldNotifyRecipient(mutedChat, NotificationService.TYPE_ITINERARY_ADDED)).isFalse();
        assertThat(NotificationService.shouldNotifyRecipient(defaultUser, NotificationService.TYPE_CHAT_MESSAGE)).isTrue();
    }

    @Test
    void friendLikeEscapeAndResponseStatusExceptionHandlerAndPersistableWork() {
        assertThat(FriendService.escapeLikePattern("100%_test\\a")).isEqualTo("100\\%\\_test\\\\a");

        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        ResponseEntity<ErrorResponse> resp = handler.handleResponseStatusException(
                new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tọa độ không hợp lệ.")
        );
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(resp.getBody()).isNotNull();
        assertThat(resp.getBody().getMessage()).isEqualTo("Tọa độ không hợp lệ.");

        TripDestination td = TripDestination.builder()
                .id(new TripDestinationId(1L, "48"))
                .positionIndex(0)
                .build();
        assertThat(td.isNew()).isTrue();
    }
}
