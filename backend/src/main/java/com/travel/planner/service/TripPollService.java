package com.travel.planner.service;

import com.travel.planner.dto.*;
import com.travel.planner.model.*;
import com.travel.planner.repository.PollOptionRepository;
import com.travel.planner.repository.TripPollRepository;
import com.travel.planner.repository.TripVoteRepository;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TripPollService {

    public static final String STATUS_OPEN = "OPEN";
    public static final String STATUS_CLOSED = "CLOSED";

    private final TripPollRepository tripPollRepository;
    private final PollOptionRepository pollOptionRepository;
    private final TripVoteRepository tripVoteRepository;
    private final TripSecurityService tripSecurityService;
    private final TripEventPublisher tripEventPublisher;
    private final NotificationService notificationService;
    private final EntityManager entityManager;

    /**
     * Lấy danh sách các cuộc bình chọn của chuyến đi kèm thống kê
     */
    @Transactional(readOnly = true)
    public List<TripPollResponse> getPolls(Long tripId, User currentUser) {
        tripSecurityService.getTripIfMember(tripId, currentUser);

        List<TripPoll> polls = tripPollRepository.findByTripIdWithCreator(tripId);
        if (polls.isEmpty()) {
            return List.of();
        }

        List<Long> pollIds = polls.stream().map(TripPoll::getPollId).toList();
        Map<Long, List<PollOption>> optionsByPollId = pollOptionRepository
                .findByPoll_PollIdInOrderBySortOrderAscOptionIdAsc(pollIds)
                .stream()
                .collect(Collectors.groupingBy(opt -> opt.getPoll().getPollId()));

        Map<Long, List<TripVote>> votesByPollId = tripVoteRepository
                .findByPoll_PollIdIn(pollIds)
                .stream()
                .collect(Collectors.groupingBy(vote -> vote.getPoll().getPollId()));

        Long currentUserId = currentUser.getUserId();
        return polls.stream()
                .map(poll -> buildPollResponse(
                        poll,
                        optionsByPollId.getOrDefault(poll.getPollId(), List.of()),
                        votesByPollId.getOrDefault(poll.getPollId(), List.of()),
                        currentUserId))
                .toList();
    }

    /**
     * Tạo mới cuộc bình chọn
     */
    @Transactional
    public TripPollResponse createPoll(Long tripId, CreatePollRequest request, User currentUser) {
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);

        if (request == null || request.getQuestion() == null || request.getQuestion().trim().isEmpty()) {
            throw new IllegalArgumentException("Câu hỏi bình chọn không được để trống.");
        }

        List<String> cleanedOptions = request.getOptions() == null
                ? List.of()
                : request.getOptions().stream()
                        .filter(Objects::nonNull)
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .toList();

        if (cleanedOptions.size() < 2) {
            throw new IllegalArgumentException("Cuộc bình chọn phải có ít nhất 2 lựa chọn hợp lệ.");
        }

        if (request.getClosesAt() != null && !request.getClosesAt().isAfter(LocalDateTime.now())) {
            throw new IllegalArgumentException("Thời hạn đóng bình chọn phải ở tương lai.");
        }

        TripPoll poll = TripPoll.builder()
                .trip(trip)
                .createdBy(currentUser)
                .question(request.getQuestion().trim())
                .status(STATUS_OPEN)
                .closesAt(request.getClosesAt())
                .build();

        List<PollOption> options = new ArrayList<>();
        for (int i = 0; i < cleanedOptions.size(); i++) {
            options.add(PollOption.builder()
                    .poll(poll)
                    .optionText(cleanedOptions.get(i))
                    .sortOrder(i)
                    .build());
        }
        poll.setOptions(options);

        TripPoll savedPoll = tripPollRepository.saveAndFlush(poll);
        entityManager.refresh(savedPoll);
        List<PollOption> savedOptions = savedPoll.getOptions();

        TripPollResponse neutralPayload = buildPollResponse(savedPoll, savedOptions, List.of(), null);
        tripEventPublisher.publish(
                tripId,
                TripEvent.POLL_CREATED,
                neutralPayload,
                TripEventPublisher.resolveActor(currentUser));
        notificationService.notifyTripMembers(
                trip,
                currentUser,
                NotificationService.TYPE_POLL_CREATED,
                NotificationService.resolveActorName(currentUser)
                        + " đã tạo bình chọn \"" + savedPoll.getQuestion() + "\"."
        );

        return buildPollResponse(savedPoll, savedOptions, List.of(), currentUser.getUserId());
    }

    /**
     * Bỏ phiếu/ đổi lựa chọn
     */
    @Transactional
    public TripPollResponse vote(Long tripId, Long pollId, VotePollRequest request, User currentUser) {
        tripSecurityService.getTripIfMember(tripId, currentUser);

        if (request == null || request.getOptionId() == null) {
            throw new IllegalArgumentException("optionId không được để trống.");
        }

        TripPoll poll = findPollInTripForUpdate(pollId, tripId);
        ensurePollOpen(poll);

        PollOption option = pollOptionRepository.findByOptionIdAndPoll_PollId(request.getOptionId(), pollId)
                .orElseThrow(() -> new EntityNotFoundException(
                        "Không tìm thấy lựa chọn với ID " + request.getOptionId() + " trong cuộc bình chọn này."));

        TripVote vote = tripVoteRepository.findByPoll_PollIdAndUser_UserId(pollId, currentUser.getUserId())
                .orElseGet(() -> TripVote.builder()
                        .poll(poll)
                        .user(currentUser)
                        .build());

        vote.setOption(option);
        tripVoteRepository.saveAndFlush(vote);

        return publishAndBuildSinglePollResponse(tripId, poll, TripEvent.POLL_VOTED, currentUser);
    }

    /**
     * Hủy lựa chọn đã vote
     */
    @Transactional
    public TripPollResponse unvote(Long tripId, Long pollId, User currentUser) {
        tripSecurityService.getTripIfMember(tripId, currentUser);

        TripPoll poll = findPollInTripForUpdate(pollId, tripId);
        ensurePollOpen(poll);

        TripVote existingVote = tripVoteRepository
                .findByPoll_PollIdAndUser_UserId(pollId, currentUser.getUserId())
                .orElseThrow(() -> new EntityNotFoundException("Bạn chưa bình chọn cho cuộc khảo sát này."));

        tripVoteRepository.delete(existingVote);
        tripVoteRepository.flush();

        return publishAndBuildSinglePollResponse(tripId, poll, TripEvent.POLL_UNVOTED, currentUser);
    }

    /**
     * Đóng bình chọn (chỉ người tạo poll hoặc OWNER)
     */
    @Transactional
    public TripPollResponse closePoll(Long tripId, Long pollId, User currentUser) {
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);

        TripPoll poll = findPollInTripForUpdate(pollId, tripId);
        ensureCanManagePoll(poll, trip, currentUser);

        poll.setStatus(STATUS_CLOSED);
        TripPoll saved = tripPollRepository.saveAndFlush(poll);
        entityManager.refresh(saved);

        TripPollResponse response = publishAndBuildSinglePollResponse(tripId, saved, TripEvent.POLL_CLOSED, currentUser);
        notificationService.notifyTripMembers(
                trip,
                currentUser,
                NotificationService.TYPE_POLL_CLOSED,
                NotificationService.resolveActorName(currentUser)
                        + " đã đóng bình chọn \"" + saved.getQuestion() + "\"."
        );
        return response;
    }

    /**
     * Xóa bình chọn (chỉ người tạo poll hoặc OWNER)
     */
    @Transactional
    public void deletePoll(Long tripId, Long pollId, User currentUser) {
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);

        TripPoll poll = findPollInTripForUpdate(pollId, tripId);
        ensureCanManagePoll(poll, trip, currentUser);

        String question = poll.getQuestion() != null ? poll.getQuestion() : ("#" + pollId);
        tripPollRepository.delete(poll);

        tripEventPublisher.publish(
                tripId,
                TripEvent.POLL_DELETED,
                pollId,
                TripEventPublisher.resolveActor(currentUser));
        notificationService.notifyTripMembers(
                trip,
                currentUser,
                NotificationService.TYPE_POLL_DELETED,
                NotificationService.resolveActorName(currentUser)
                        + " đã xóa bình chọn \"" + question + "\"."
        );
    }

    private TripPoll findPollInTripForUpdate(Long pollId, Long tripId) {
        return tripPollRepository.findByPollIdAndTripIdForUpdate(pollId, tripId)
                .orElseThrow(() -> new EntityNotFoundException(
                        "Không tìm thấy cuộc bình chọn với ID: " + pollId));
    }

    private void ensurePollOpen(TripPoll poll) {
        if (isPollClosed(poll)) {
            throw new IllegalArgumentException("Cuộc bình chọn đã đóng, không thể thay đổi phiếu bầu.");
        }
    }

    private boolean isPollClosed(TripPoll poll) {
        if (STATUS_CLOSED.equalsIgnoreCase(poll.getStatus())) {
            return true;
        }
        return poll.getClosesAt() != null && !poll.getClosesAt().isAfter(LocalDateTime.now());
    }

    private void ensureCanManagePoll(TripPoll poll, Trip trip, User currentUser) {
        Long currentUserId = currentUser.getUserId();
        boolean isCreator = poll.getCreatedBy() != null && poll.getCreatedBy().getUserId().equals(currentUserId);
        boolean isOwner = trip.getOwner() != null && trip.getOwner().getUserId().equals(currentUserId);

        if (!isCreator && !isOwner) {
            throw new AccessDeniedException(
                    "Chỉ người tạo bình chọn hoặc chủ chuyến đi mới có quyền thực hiện thao tác này.");
        }
    }

    private TripPollResponse publishAndBuildSinglePollResponse(
            Long tripId,
            TripPoll poll,
            String eventType,
            User currentUser) {
        List<PollOption> options = pollOptionRepository
                .findByPoll_PollIdOrderBySortOrderAscOptionIdAsc(poll.getPollId());
        List<TripVote> votes = tripVoteRepository.findByPoll_PollId(poll.getPollId());

        TripPollResponse neutralPayload = buildPollResponse(poll, options, votes, null);
        tripEventPublisher.publish(
                tripId,
                eventType,
                neutralPayload,
                TripEventPublisher.resolveActor(currentUser));

        return buildPollResponse(poll, options, votes, currentUser.getUserId());
    }

    private TripPollResponse buildPollResponse(
            TripPoll poll,
            List<PollOption> options,
            List<TripVote> votes,
            Long currentUserId) {
        Map<Long, List<Long>> voterIdsByOption = new HashMap<>();
        Long myVotedOptionId = null;

        for (TripVote vote : votes) {
            Long optionId = vote.getOption().getOptionId();
            Long voterId = vote.getUser().getUserId();
            voterIdsByOption.computeIfAbsent(optionId, k -> new ArrayList<>()).add(voterId);
            if (currentUserId != null && currentUserId.equals(voterId)) {
                myVotedOptionId = optionId;
            }
        }

        long totalVotes = votes.size();
        Long finalMyVotedOptionId = myVotedOptionId;

        List<PollOptionResponse> optionResponses = options.stream()
                .map(option -> {
                    List<Long> voterIds = voterIdsByOption.getOrDefault(option.getOptionId(), List.of());
                    long count = voterIds.size();
                    double percentage = totalVotes == 0
                            ? 0.0
                            : Math.round((count * 10000.0) / totalVotes) / 100.0;
                    boolean votedByMe = finalMyVotedOptionId != null
                            && finalMyVotedOptionId.equals(option.getOptionId());

                    return PollOptionResponse.builder()
                            .optionId(option.getOptionId())
                            .optionText(option.getOptionText())
                            .sortOrder(option.getSortOrder())
                            .voteCount(count)
                            .percentage(percentage)
                            .votedByMe(votedByMe)
                            .voterIds(voterIds)
                            .build();
                })
                .toList();

        String effectiveStatus = isPollClosed(poll) ? STATUS_CLOSED : poll.getStatus();

        return TripPollResponse.builder()
                .pollId(poll.getPollId())
                .tripId(poll.getTrip().getTripId())
                .createdById(poll.getCreatedBy().getUserId())
                .createdByName(poll.getCreatedBy().getUsername())
                .question(poll.getQuestion())
                .status(effectiveStatus)
                .closesAt(poll.getClosesAt())
                .totalVotes(totalVotes)
                .myVotedOptionId(myVotedOptionId)
                .options(optionResponses)
                .createdAt(poll.getCreatedAt())
                .updatedAt(poll.getUpdatedAt())
                .build();
    }
}
