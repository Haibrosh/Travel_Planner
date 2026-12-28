package com.travel.planner.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.ChangePasswordRequest;
import com.travel.planner.dto.NotificationPreferencesDto;
import com.travel.planner.dto.UpdateProfileRequest;
import com.travel.planner.dto.UserProfileResponse;
import com.travel.planner.model.Trip;
import com.travel.planner.model.User;
import com.travel.planner.repository.ExpenseRepository;
import com.travel.planner.repository.ExpenseSplitRepository;
import com.travel.planner.repository.SettlementRepository;
import com.travel.planner.repository.TripRepository;
import com.travel.planner.repository.UserRepository;
import com.travel.planner.security.CustomUserDetails;
import com.travel.planner.security.JwtService;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * Nghiệp vụ quản lý hồ sơ cá nhân, ảnh đại diện, đổi mật khẩu, tùy chọn thông báo và xóa tài khoản (/settings).
 */
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final TripRepository tripRepository;
    private final ExpenseRepository expenseRepository;
    private final ExpenseSplitRepository expenseSplitRepository;
    private final SettlementRepository settlementRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final ImageStorageService imageStorageService;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public UserProfileResponse getMyProfile(User principalUser) {
        User user = requireFreshUser(principalUser);
        return toProfileResponse(user, null);
    }

    @Transactional
    public UserProfileResponse updateMyProfile(UpdateProfileRequest request, User principalUser) {
        User user = requireFreshUser(principalUser);

        String cleanUsername = request.getUsername().trim();
        String cleanEmail = request.getEmail().trim().toLowerCase();
        String cleanDisplayName = request.getDisplayName() != null && !request.getDisplayName().trim().isEmpty()
                ? request.getDisplayName().trim()
                : cleanUsername;

        boolean emailChanged = !cleanEmail.equalsIgnoreCase(user.getEmail());
        if (emailChanged) {
            userRepository.findByEmail(cleanEmail).ifPresent(existing -> {
                if (!existing.getUserId().equals(user.getUserId())) {
                    throw new IllegalArgumentException("Email này đã được sử dụng bởi tài khoản khác.");
                }
            });
            user.setEmail(cleanEmail);
        }

        user.setUsername(cleanUsername);
        user.setDisplayName(cleanDisplayName);

        if (Boolean.TRUE.equals(request.getClearAvatar())) {
            user.setAvatarUrl(null);
        } else if (request.getAvatarUrl() != null && !request.getAvatarUrl().isBlank()) {
            String trimmedUrl = request.getAvatarUrl().trim();
            if (!trimmedUrl.startsWith("blob:")) {
                user.setAvatarUrl(trimmedUrl);
            }
        }

        User saved = userRepository.saveAndFlush(user);
        String refreshedToken = emailChanged
                ? jwtService.generateToken(new CustomUserDetails(saved))
                : null;

        return toProfileResponse(saved, refreshedToken);
    }

    @Transactional
    public UserProfileResponse uploadMyAvatar(MultipartFile file, User principalUser) {
        User user = requireFreshUser(principalUser);
        String uploadedUrl = imageStorageService.uploadUserAvatar(user.getUserId(), file);
        user.setAvatarUrl(uploadedUrl);
        User saved = userRepository.saveAndFlush(user);
        return toProfileResponse(saved, null);
    }

    @Transactional
    public void changeMyPassword(ChangePasswordRequest request, User principalUser) {
        User user = requireFreshUser(principalUser);

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            throw new IllegalArgumentException("Mật khẩu hiện tại không chính xác.");
        }
        if (passwordEncoder.matches(request.getNewPassword(), user.getPassword())) {
            throw new IllegalArgumentException("Mật khẩu mới phải khác mật khẩu hiện tại.");
        }

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.saveAndFlush(user);
    }

    @Transactional
    public UserProfileResponse updateNotificationPreferences(
            NotificationPreferencesDto prefs,
            User principalUser
    ) {
        User user = requireFreshUser(principalUser);
        NotificationPreferencesDto safePrefs = prefs != null
                ? prefs
                : NotificationPreferencesDto.builder().build();
        try {
            user.setNotificationPrefs(objectMapper.writeValueAsString(safePrefs));
        } catch (Exception e) {
            throw new IllegalStateException("Không thể lưu tùy chọn thông báo.", e);
        }
        User saved = userRepository.saveAndFlush(user);
        return toProfileResponse(saved, null);
    }

    @Transactional
    public void deleteMyAccount(User principalUser) {
        User user = requireFreshUser(principalUser);
        Long userId = user.getUserId();

        // 1. Xóa sạch chi tiêu & các chuyến đi do user làm chủ sở hữu
        List<Trip> ownedTrips = tripRepository.findByOwner_UserIdOrderByStartDateDesc(userId);
        for (Trip trip : ownedTrips) {
            Long tripId = trip.getTripId();
            settlementRepository.deleteAllByTripId(tripId);
            expenseSplitRepository.deleteAllByTripId(tripId);
            expenseRepository.deleteAllByTripId(tripId);
            tripRepository.delete(trip);
        }
        if (!ownedTrips.isEmpty()) {
            tripRepository.flush();
        }

        // 2. Xóa các bản ghi công nợ/chi tiêu của user trong chuyến đi khác trước khi cascade xóa trip_members
        settlementRepository.deleteAllInvolvingUserId(userId);
        expenseSplitRepository.deleteAllInvolvingUserId(userId);
        expenseRepository.deleteAllPaidByUserId(userId);

        // 3. Xóa tài khoản gốc (các bảng trip_members, trip_messages, trip_votes, trip_notifications, friendships tự ON DELETE CASCADE)
        userRepository.delete(user);
        userRepository.flush();
    }

    private User requireFreshUser(User principalUser) {
        if (principalUser == null || principalUser.getUserId() == null) {
            throw new AccessDeniedException("Phiên đăng nhập không hợp lệ.");
        }
        return userRepository.findById(principalUser.getUserId())
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy tài khoản người dùng."));
    }

    public UserProfileResponse toProfileResponse(User user, String newToken) {
        NotificationPreferencesDto parsedPrefs = parseNotificationPrefs(user.getNotificationPrefs());
        String effectiveDisplay = (user.getDisplayName() != null && !user.getDisplayName().isBlank())
                ? user.getDisplayName()
                : user.getUsername();

        return UserProfileResponse.builder()
                .userId(user.getUserId())
                .username(user.getUsername())
                .displayName(effectiveDisplay)
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .role(user.getRole())
                .notificationPrefs(parsedPrefs)
                .newToken(newToken)
                .build();
    }

    private NotificationPreferencesDto parseNotificationPrefs(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return NotificationPreferencesDto.builder().build();
        }
        try {
            return objectMapper.readValue(rawJson, NotificationPreferencesDto.class);
        } catch (Exception ignored) {
            return NotificationPreferencesDto.builder().build();
        }
    }
}
