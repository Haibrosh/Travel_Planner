package com.travel.planner.service;

import com.travel.planner.dto.CollaboratorResponse;
import com.travel.planner.dto.FriendRequestsOverviewResponse;
import com.travel.planner.dto.FriendUserDto;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.model.Friendship;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripMember;
import com.travel.planner.model.TripMemberId;
import com.travel.planner.model.User;
import com.travel.planner.repository.FriendshipRepository;
import com.travel.planner.repository.TripMemberRepository;
import com.travel.planner.repository.UserRepository;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Nghiệp vụ Kết bạn (tìm kiếm người dùng, gửi/chấp nhận/hủy lời mời, hủy kết bạn)
 * và Thêm nhanh bạn bè vào nhóm chuyến đi bằng 1 chạm (Phase 3B).
 */
@Service
@RequiredArgsConstructor
public class FriendService {

    public static final String RELATION_NONE = "NONE";
    public static final String RELATION_PENDING_SENT = "PENDING_SENT";
    public static final String RELATION_PENDING_RECEIVED = "PENDING_RECEIVED";
    public static final String RELATION_FRIENDS = "FRIENDS";

    private static final int MAX_SEARCH_RESULTS = 20;

    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;
    private final TripMemberRepository tripMemberRepository;
    private final TripSecurityService tripSecurityService;
    private final TripEventPublisher tripEventPublisher;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public List<FriendUserDto> listFriends(User currentUser) {
        Long myId = requireUserId(currentUser);
        List<Friendship> all = friendshipRepository.findAllInvolvingUser(myId);
        List<FriendUserDto> friends = new ArrayList<>();
        for (Friendship f : all) {
            if (Friendship.STATUS_ACCEPTED.equalsIgnoreCase(f.getStatus())) {
                User other = f.getRequester().getUserId().equals(myId) ? f.getAddressee() : f.getRequester();
                friends.add(toFriendUserDto(other, f.getFriendshipId(), RELATION_FRIENDS,
                        f.getUpdatedAt() != null ? f.getUpdatedAt() : f.getCreatedAt()));
            }
        }
        return friends;
    }

    @Transactional(readOnly = true)
    public FriendRequestsOverviewResponse getFriendRequests(User currentUser) {
        Long myId = requireUserId(currentUser);
        List<Friendship> all = friendshipRepository.findAllInvolvingUser(myId);
        List<FriendUserDto> incoming = new ArrayList<>();
        List<FriendUserDto> outgoing = new ArrayList<>();

        for (Friendship f : all) {
            if (!Friendship.STATUS_PENDING.equalsIgnoreCase(f.getStatus())) {
                continue;
            }
            LocalDateTime ts = f.getCreatedAt() != null ? f.getCreatedAt() : f.getUpdatedAt();
            if (f.getAddressee().getUserId().equals(myId)) {
                incoming.add(toFriendUserDto(f.getRequester(), f.getFriendshipId(), RELATION_PENDING_RECEIVED, ts));
            } else if (f.getRequester().getUserId().equals(myId)) {
                outgoing.add(toFriendUserDto(f.getAddressee(), f.getFriendshipId(), RELATION_PENDING_SENT, ts));
            }
        }

        return FriendRequestsOverviewResponse.builder()
                .incoming(incoming)
                .outgoing(outgoing)
                .build();
    }

    @Transactional(readOnly = true)
    public List<FriendUserDto> searchUsers(String rawKeyword, User currentUser) {
        Long myId = requireUserId(currentUser);
        if (rawKeyword == null || rawKeyword.trim().isEmpty()) {
            return List.of();
        }
        String keyword = escapeLikePattern(rawKeyword.trim());

        List<User> matchedUsers = userRepository.searchCandidateFriends(
                myId,
                keyword,
                PageRequest.of(0, MAX_SEARCH_RESULTS)
        );
        if (matchedUsers.isEmpty()) {
            return List.of();
        }

        List<Friendship> myFriendships = friendshipRepository.findAllInvolvingUser(myId);
        Map<Long, Friendship> byOtherUserId = new HashMap<>();
        for (Friendship f : myFriendships) {
            Long otherId = f.getRequester().getUserId().equals(myId)
                    ? f.getAddressee().getUserId()
                    : f.getRequester().getUserId();
            byOtherUserId.put(otherId, f);
        }

        List<FriendUserDto> results = new ArrayList<>(matchedUsers.size());
        for (User candidate : matchedUsers) {
            Friendship existing = byOtherUserId.get(candidate.getUserId());
            if (existing == null) {
                results.add(toFriendUserDto(candidate, null, RELATION_NONE, null));
            } else if (Friendship.STATUS_ACCEPTED.equalsIgnoreCase(existing.getStatus())) {
                results.add(toFriendUserDto(candidate, existing.getFriendshipId(), RELATION_FRIENDS, existing.getUpdatedAt()));
            } else if (existing.getRequester().getUserId().equals(myId)) {
                results.add(toFriendUserDto(candidate, existing.getFriendshipId(), RELATION_PENDING_SENT, existing.getCreatedAt()));
            } else {
                results.add(toFriendUserDto(candidate, existing.getFriendshipId(), RELATION_PENDING_RECEIVED, existing.getCreatedAt()));
            }
        }
        return results;
    }

    @Transactional
    public FriendUserDto sendFriendRequest(Long targetUserId, User currentUser) {
        Long myId = requireUserId(currentUser);
        if (targetUserId == null) {
            throw new IllegalArgumentException("Thiếu mã người dùng muốn kết bạn.");
        }
        if (myId.equals(targetUserId)) {
            throw new IllegalArgumentException("Bạn không thể gửi lời mời kết bạn cho chính mình.");
        }

        User requester = userRepository.findById(myId)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy tài khoản hiện tại."));
        User target = userRepository.findById(targetUserId)
                .filter(u -> !Boolean.TRUE.equals(u.getIsLocked()))
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy người dùng này."));

        Friendship existing = friendshipRepository.findBetweenUsers(myId, targetUserId).orElse(null);
        if (existing != null) {
            if (Friendship.STATUS_ACCEPTED.equalsIgnoreCase(existing.getStatus())) {
                throw new IllegalArgumentException("Hai bạn đã là bạn bè.");
            }
            if (existing.getRequester().getUserId().equals(myId)) {
                throw new IllegalArgumentException("Bạn đã gửi lời mời kết bạn tới người dùng này rồi.");
            }
            // Người kia đã gửi lời mời trước đó -> tự động đồng ý kết bạn!
            existing.setStatus(Friendship.STATUS_ACCEPTED);
            existing.setUpdatedAt(LocalDateTime.now());
            Friendship accepted = friendshipRepository.saveAndFlush(existing);
            publishFriendRealtimeUpdate(targetUserId, myId, "FRIEND_REQUEST_ACCEPTED");
            return toFriendUserDto(target, accepted.getFriendshipId(), RELATION_FRIENDS, accepted.getUpdatedAt());
        }

        Friendship created = Friendship.builder()
                .requester(requester)
                .addressee(target)
                .status(Friendship.STATUS_PENDING)
                .updatedAt(LocalDateTime.now())
                .build();
        Friendship saved;
        try {
            saved = friendshipRepository.saveAndFlush(created);
        } catch (DataIntegrityViolationException ex) {
            // Xử lý race condition nếu cả 2 bên bấm kết bạn cùng thời điểm
            Friendship concurrent = friendshipRepository.findBetweenUsers(myId, targetUserId).orElse(null);
            if (concurrent != null && Friendship.STATUS_ACCEPTED.equalsIgnoreCase(concurrent.getStatus())) {
                return toFriendUserDto(target, concurrent.getFriendshipId(), RELATION_FRIENDS, concurrent.getUpdatedAt());
            }
            throw new IllegalArgumentException("Lời mời kết bạn giữa hai người đang được xử lý, vui lòng tải lại.", ex);
        }
        publishFriendRealtimeUpdate(targetUserId, myId, "FRIEND_REQUEST_RECEIVED");

        return toFriendUserDto(
                target,
                saved.getFriendshipId(),
                RELATION_PENDING_SENT,
                saved.getCreatedAt() != null ? saved.getCreatedAt() : saved.getUpdatedAt()
        );
    }

    @Transactional
    public FriendUserDto acceptFriendRequest(Long friendshipId, User currentUser) {
        Long myId = requireUserId(currentUser);
        Friendship friendship = friendshipRepository.findByIdWithUsers(friendshipId)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy lời mời kết bạn."));

        if (!friendship.getAddressee().getUserId().equals(myId)) {
            throw new AccessDeniedException("Bạn không có quyền chấp nhận lời mời kết bạn này.");
        }
        if (Friendship.STATUS_ACCEPTED.equalsIgnoreCase(friendship.getStatus())) {
            return toFriendUserDto(friendship.getRequester(), friendship.getFriendshipId(),
                    RELATION_FRIENDS, friendship.getUpdatedAt());
        }

        friendship.setStatus(Friendship.STATUS_ACCEPTED);
        friendship.setUpdatedAt(LocalDateTime.now());
        Friendship saved = friendshipRepository.saveAndFlush(friendship);

        Long requesterId = friendship.getRequester().getUserId();
        publishFriendRealtimeUpdate(requesterId, myId, "FRIEND_REQUEST_ACCEPTED");

        return toFriendUserDto(friendship.getRequester(), saved.getFriendshipId(),
                RELATION_FRIENDS, saved.getUpdatedAt());
    }

    @Transactional
    public void cancelOrDeclineRequest(Long friendshipId, User currentUser) {
        Long myId = requireUserId(currentUser);
        Friendship friendship = friendshipRepository.findByIdWithUsers(friendshipId)
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy lời mời kết bạn."));

        boolean isRequester = friendship.getRequester().getUserId().equals(myId);
        boolean isAddressee = friendship.getAddressee().getUserId().equals(myId);
        if (!isRequester && !isAddressee) {
            throw new AccessDeniedException("Bạn không có quyền thao tác trên lời mời kết bạn này.");
        }
        if (!Friendship.STATUS_PENDING.equalsIgnoreCase(friendship.getStatus())) {
            throw new IllegalArgumentException("Lời mời kết bạn này không còn ở trạng thái chờ.");
        }

        Long otherUserId = isRequester
                ? friendship.getAddressee().getUserId()
                : friendship.getRequester().getUserId();

        friendshipRepository.delete(friendship);
        friendshipRepository.flush();
        publishFriendRealtimeUpdate(otherUserId, myId, "FRIEND_REQUEST_REMOVED");
    }

    @Transactional
    public void removeFriend(Long friendUserId, User currentUser) {
        Long myId = requireUserId(currentUser);
        Friendship friendship = friendshipRepository.findBetweenUsers(myId, friendUserId)
                .filter(f -> Friendship.STATUS_ACCEPTED.equalsIgnoreCase(f.getStatus()))
                .orElseThrow(() -> new EntityNotFoundException("Hai bạn hiện không có trong danh sách bạn bè."));

        friendshipRepository.delete(friendship);
        friendshipRepository.flush();
        publishFriendRealtimeUpdate(friendUserId, myId, "FRIEND_REMOVED");
    }

    /**
     * Thêm nhanh 1 người bạn (đã ACCEPTED) vào chuyến đi với quyền COLLABORATOR mà không cần gửi link mời.
     * Chỉ chủ sở hữu chuyến đi (OWNER) được phép thực hiện.
     */
    @Transactional
    public CollaboratorResponse addFriendToTrip(Long tripId, Long friendUserId, User currentUser) {
        Long ownerId = requireUserId(currentUser);
        if (friendUserId == null) {
            throw new IllegalArgumentException("Thiếu mã bạn bè cần thêm vào chuyến đi.");
        }
        if (ownerId.equals(friendUserId)) {
            throw new IllegalArgumentException("Bạn đã là chủ sở hữu của chuyến đi này.");
        }

        Trip trip = tripSecurityService.getTripIfOwner(tripId, currentUser);

        if (!friendshipRepository.existsAcceptedBetween(ownerId, friendUserId)) {
            throw new IllegalArgumentException("Chỉ có thể thêm nhanh người dùng đã kết bạn với bạn.");
        }

        User friendUser = userRepository.findById(friendUserId)
                .filter(u -> !Boolean.TRUE.equals(u.getIsLocked()))
                .orElseThrow(() -> new EntityNotFoundException("Không tìm thấy tài khoản người bạn này."));

        tripMemberRepository.insertOwnerIfMissingIgnoreConflict(trip.getTripId(), trip.getOwner().getUserId());

        TripMember existing = tripMemberRepository
                .findByTripIdAndUserIdWithUser(tripId, friendUserId)
                .orElse(null);

        TripMember savedMember;
        if (existing != null) {
            if (TripSecurityService.STATUS_ACTIVE.equalsIgnoreCase(existing.getStatus())) {
                throw new IllegalArgumentException(
                        resolveDisplayName(friendUser) + " đã có trong nhóm chuyến đi này."
                );
            }
            existing.setRole(TripSecurityService.ROLE_COLLABORATOR);
            existing.setStatus(TripSecurityService.STATUS_ACTIVE);
            existing.setJoinedAt(LocalDateTime.now());
            savedMember = tripMemberRepository.saveAndFlush(existing);
        } else {
            TripMember newMember = TripMember.builder()
                    .id(new TripMemberId(trip.getTripId(), friendUser.getUserId()))
                    .trip(trip)
                    .user(friendUser)
                    .role(TripSecurityService.ROLE_COLLABORATOR)
                    .status(TripSecurityService.STATUS_ACTIVE)
                    .joinedAt(LocalDateTime.now())
                    .build();
            savedMember = tripMemberRepository.saveAndFlush(newMember);
        }

        CollaboratorResponse response = CollaboratorResponse.fromEntity(savedMember);
        if (response.getJoinedAt() == null) {
            response.setJoinedAt(LocalDateTime.now());
        }

        tripEventPublisher.publish(
                trip.getTripId(),
                TripEvent.MEMBER_JOINED,
                response,
                TripEventPublisher.resolveActor(currentUser)
        );

        String ownerName = NotificationService.resolveActorName(currentUser);
        String friendName = NotificationService.resolveActorName(friendUser);
        String tripTitle = trip.getName() != null ? trip.getName() : ("#" + trip.getTripId());
        notificationService.notifyTripMembers(
                trip,
                currentUser,
                NotificationService.TYPE_MEMBER_JOINED,
                ownerName + " đã thêm " + friendName + " vào chuyến đi \"" + tripTitle + "\"."
        );

        return response;
    }

    private void publishFriendRealtimeUpdate(Long recipientUserId, Long actorUserId, String eventType) {
        if (recipientUserId == null || tripEventPublisher == null) {
            return;
        }
        tripEventPublisher.publishUserNotification(recipientUserId, Map.of(
                "eventType", eventType,
                "recipientId", recipientUserId,
                "actorId", actorUserId != null ? actorUserId : 0L
        ));
    }

    private Long requireUserId(User currentUser) {
        if (currentUser == null || currentUser.getUserId() == null) {
            throw new AccessDeniedException("Bạn cần đăng nhập để thực hiện thao tác này.");
        }
        return currentUser.getUserId();
    }

    private FriendUserDto toFriendUserDto(
            User user,
            Long friendshipId,
            String relationStatus,
            LocalDateTime since
    ) {
        return FriendUserDto.builder()
                .friendshipId(friendshipId)
                .userId(user.getUserId())
                .username(user.getUsername())
                .displayName(resolveDisplayName(user))
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .relationStatus(relationStatus)
                .since(since)
                .build();
    }

    static String escapeLikePattern(String raw) {
        if (raw == null) {
            return "";
        }
        return raw
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    private static String resolveDisplayName(User user) {
        if (user.getDisplayName() != null && !user.getDisplayName().isBlank()) {
            return user.getDisplayName().trim();
        }
        return user.getUsername();
    }
}
