package com.travel.planner.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.TripRequest;
import com.travel.planner.dto.TripResponse;
import com.travel.planner.dto.UserProfileResponse;
import com.travel.planner.model.Destination;
import com.travel.planner.model.Trip;
import com.travel.planner.model.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.LocalDate;
import java.util.List;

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
}
