package com.travel.planner.service;

import com.travel.planner.dto.CreatePollRequest;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.dto.TripPollResponse;
import com.travel.planner.dto.VotePollRequest;
import com.travel.planner.model.PollOption;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripPoll;
import com.travel.planner.model.TripVote;
import com.travel.planner.model.User;
import com.travel.planner.repository.PollOptionRepository;
import com.travel.planner.repository.TripPollRepository;
import com.travel.planner.repository.TripVoteRepository;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TripPollServiceTest {

        @Mock
        private TripPollRepository tripPollRepository;

        @Mock
        private PollOptionRepository pollOptionRepository;

        @Mock
        private TripVoteRepository tripVoteRepository;

        @Mock
        private TripSecurityService tripSecurityService;

        @Mock
        private TripEventPublisher tripEventPublisher;

        @Mock
        private NotificationService notificationService;

        @Mock
        private EntityManager entityManager;

        @InjectMocks
        private TripPollService tripPollService;

        private User owner;
        private User collaborator;
        private User otherMember;
        private Trip trip;

        @BeforeEach
        void setUp() {
                owner = User.builder().userId(1L).email("owner@travel.com").username("Owner").build();
                collaborator = User.builder().userId(2L).email("collab@travel.com").username("Collab").build();
                otherMember = User.builder().userId(3L).email("other@travel.com").username("Other").build();

                trip = Trip.builder()
                                .tripId(10L)
                                .owner(owner)
                                .name("Chuyến đi Nha Trang")
                                .build();
        }

        @Test
        @DisplayName("1. Tạo mới bình chọn kèm danh sách lựa chọn và broadcast POLL_CREATED")
        void createPoll_success() {
                when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip);
                when(tripPollRepository.saveAndFlush(any(TripPoll.class))).thenAnswer(invocation -> {
                        TripPoll p = invocation.getArgument(0);
                        p.setPollId(20L);
                        for (int i = 0; i < p.getOptions().size(); i++) {
                                p.getOptions().get(i).setOptionId(100L + i);
                        }
                        return p;
                });

                CreatePollRequest request = CreatePollRequest.builder()
                                .question("  Chốt khách sạn nào?  ")
                                .options(List.of("Vinpearl", "InterContinental", "Novotel"))
                                .build();

                TripPollResponse result = tripPollService.createPoll(10L, request, collaborator);

                assertThat(result.getPollId()).isEqualTo(20L);
                assertThat(result.getQuestion()).isEqualTo("Chốt khách sạn nào?");
                assertThat(result.getStatus()).isEqualTo("OPEN");
                assertThat(result.getOptions()).hasSize(3);
                assertThat(result.getTotalVotes()).isZero();

                verify(entityManager).refresh(any(TripPoll.class));
                verify(tripEventPublisher).publish(
                                eq(10L),
                                eq(TripEvent.POLL_CREATED),
                                any(TripPollResponse.class),
                                eq("collab@travel.com"));
                verify(notificationService).notifyTripMembers(
                                eq(trip),
                                eq(collaborator),
                                eq(NotificationService.TYPE_POLL_CREATED),
                                any(String.class));
        }

        @Test
        @DisplayName("2. Lấy danh sách poll kèm thống kê phần trăm và myVotedOptionId")
        void getPolls_withVotes_success() {
                when(tripSecurityService.getTripIfMember(10L, owner)).thenReturn(trip);

                TripPoll poll = TripPoll.builder()
                                .pollId(20L).trip(trip).createdBy(owner).question("Ăn gì tối nay?").status("OPEN")
                                .build();
                PollOption opt1 = PollOption.builder().optionId(101L).poll(poll).optionText("Hải sản").sortOrder(0)
                                .build();
                PollOption opt2 = PollOption.builder().optionId(102L).poll(poll).optionText("Bún chả cá").sortOrder(1)
                                .build();

                TripVote vote1 = TripVote.builder().voteId(1L).poll(poll).option(opt1).user(owner).build();
                TripVote vote2 = TripVote.builder().voteId(2L).poll(poll).option(opt2).user(collaborator).build();

                when(tripPollRepository.findByTripIdWithCreator(10L)).thenReturn(List.of(poll));
                when(pollOptionRepository.findByPoll_PollIdInOrderBySortOrderAscOptionIdAsc(List.of(20L)))
                                .thenReturn(List.of(opt1, opt2));
                when(tripVoteRepository.findByPoll_PollIdIn(List.of(20L))).thenReturn(List.of(vote1, vote2));

                List<TripPollResponse> responses = tripPollService.getPolls(10L, owner);

                assertThat(responses).hasSize(1);
                TripPollResponse pollResp = responses.get(0);
                assertThat(pollResp.getTotalVotes()).isEqualTo(2);
                assertThat(pollResp.getMyVotedOptionId()).isEqualTo(101L);
                assertThat(pollResp.getOptions().get(0).getVoteCount()).isEqualTo(1);
                assertThat(pollResp.getOptions().get(0).getPercentage()).isEqualTo(50.0);
                assertThat(pollResp.getOptions().get(0).isVotedByMe()).isTrue();
                assertThat(pollResp.getOptions().get(1).isVotedByMe()).isFalse();
        }

        @Test
        @DisplayName("3. Vote mới và đổi lựa chọn (single-choice upsert)")
        void vote_switchOption_success() {
                when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip);

                TripPoll poll = TripPoll.builder()
                                .pollId(20L).trip(trip).createdBy(owner).question("Đi đâu?").status("OPEN").build();
                PollOption opt1 = PollOption.builder().optionId(101L).poll(poll).optionText("Bãi Dài").sortOrder(0)
                                .build();
                PollOption opt2 = PollOption.builder().optionId(102L).poll(poll).optionText("VinWonders").sortOrder(1)
                                .build();
                TripVote existingVote = TripVote.builder().voteId(1L).poll(poll).option(opt1).user(collaborator)
                                .build();

                when(tripPollRepository.findByPollIdAndTripIdForUpdate(20L, 10L)).thenReturn(Optional.of(poll));
                when(pollOptionRepository.findByOptionIdAndPoll_PollId(102L, 20L)).thenReturn(Optional.of(opt2));
                when(tripVoteRepository.findByPoll_PollIdAndUser_UserId(20L, 2L)).thenReturn(Optional.of(existingVote));
                when(pollOptionRepository.findByPoll_PollIdOrderBySortOrderAscOptionIdAsc(20L))
                                .thenReturn(List.of(opt1, opt2));
                when(tripVoteRepository.findByPoll_PollId(20L)).thenReturn(List.of(existingVote));

                TripPollResponse response = tripPollService.vote(10L, 20L, new VotePollRequest(102L), collaborator);

                assertThat(existingVote.getOption().getOptionId()).isEqualTo(102L);
                assertThat(response.getMyVotedOptionId()).isEqualTo(102L);
                verify(tripVoteRepository).saveAndFlush(existingVote);
                verify(tripEventPublisher).publish(
                                eq(10L),
                                eq(TripEvent.POLL_VOTED),
                                any(TripPollResponse.class),
                                eq("collab@travel.com"));
        }

        @Test
        @DisplayName("4. Hủy / rút lại lựa chọn đã vote thành công")
        void unvote_success() {
                when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip);

                TripPoll poll = TripPoll.builder()
                                .pollId(20L).trip(trip).createdBy(owner).question("Đi đâu?").status("OPEN").build();
                PollOption opt1 = PollOption.builder().optionId(101L).poll(poll).optionText("Bãi Dài").sortOrder(0)
                                .build();
                TripVote existingVote = TripVote.builder().voteId(1L).poll(poll).option(opt1).user(collaborator)
                                .build();

                when(tripPollRepository.findByPollIdAndTripIdForUpdate(20L, 10L)).thenReturn(Optional.of(poll));
                when(tripVoteRepository.findByPoll_PollIdAndUser_UserId(20L, 2L)).thenReturn(Optional.of(existingVote));
                when(pollOptionRepository.findByPoll_PollIdOrderBySortOrderAscOptionIdAsc(20L))
                                .thenReturn(List.of(opt1));
                when(tripVoteRepository.findByPoll_PollId(20L)).thenReturn(List.of());

                TripPollResponse response = tripPollService.unvote(10L, 20L, collaborator);

                verify(tripVoteRepository).delete(existingVote);
                verify(tripVoteRepository).flush();
                assertThat(response.getTotalVotes()).isZero();
                assertThat(response.getMyVotedOptionId()).isNull();
                verify(tripEventPublisher).publish(
                                eq(10L),
                                eq(TripEvent.POLL_UNVOTED),
                                any(TripPollResponse.class),
                                eq("collab@travel.com"));
        }

        @Test
        @DisplayName("5. Hủy vote khi chưa từng vote báo lỗi EntityNotFoundException")
        void unvote_whenNotVoted_throwsNotFound() {
                when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip);
                TripPoll poll = TripPoll.builder()
                                .pollId(20L).trip(trip).createdBy(owner).question("Đi đâu?").status("OPEN").build();

                when(tripPollRepository.findByPollIdAndTripIdForUpdate(20L, 10L)).thenReturn(Optional.of(poll));
                when(tripVoteRepository.findByPoll_PollIdAndUser_UserId(20L, 2L)).thenReturn(Optional.empty());

                assertThatThrownBy(() -> tripPollService.unvote(10L, 20L, collaborator))
                                .isInstanceOf(EntityNotFoundException.class);
        }

        @Test
        @DisplayName("6. Không cho phép vote hoặc unvote khi poll đã CLOSED")
        void vote_whenClosed_throwsIllegalArgument() {
                when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip);
                TripPoll closedPoll = TripPoll.builder()
                                .pollId(20L).trip(trip).createdBy(owner).question("Đi đâu?").status("CLOSED").build();

                when(tripPollRepository.findByPollIdAndTripIdForUpdate(20L, 10L)).thenReturn(Optional.of(closedPoll));

                assertThatThrownBy(() -> tripPollService.vote(10L, 20L, new VotePollRequest(101L), collaborator))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("đã đóng");

                assertThatThrownBy(() -> tripPollService.unvote(10L, 20L, collaborator))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("đã đóng");
        }

        @Test
        @DisplayName("7. Đóng và xóa poll: chỉ người tạo hoặc OWNER chuyến đi mới có quyền")
        void closeAndDeletePoll_permissionCheck() {
                when(tripSecurityService.getTripIfMember(10L, otherMember)).thenReturn(trip);
                TripPoll poll = TripPoll.builder()
                                .pollId(20L).trip(trip).createdBy(collaborator).question("Đi đâu?").status("OPEN")
                                .build();

                when(tripPollRepository.findByPollIdAndTripIdForUpdate(20L, 10L)).thenReturn(Optional.of(poll));

                assertThatThrownBy(() -> tripPollService.closePoll(10L, 20L, otherMember))
                                .isInstanceOf(AccessDeniedException.class);

                assertThatThrownBy(() -> tripPollService.deletePoll(10L, 20L, otherMember))
                                .isInstanceOf(AccessDeniedException.class);

                // OWNER của trip được phép đóng và xóa poll do collaborator tạo
                when(tripSecurityService.getTripIfMember(10L, owner)).thenReturn(trip);
                when(tripPollRepository.saveAndFlush(poll)).thenReturn(poll);
                when(pollOptionRepository.findByPoll_PollIdOrderBySortOrderAscOptionIdAsc(20L)).thenReturn(List.of());
                when(tripVoteRepository.findByPoll_PollId(20L)).thenReturn(List.of());

                TripPollResponse closed = tripPollService.closePoll(10L, 20L, owner);
                assertThat(closed.getStatus()).isEqualTo("CLOSED");
                verify(entityManager).refresh(poll);
                verify(notificationService).notifyTripMembers(
                                eq(trip), eq(owner), eq(NotificationService.TYPE_POLL_CLOSED), any(String.class));

                tripPollService.deletePoll(10L, 20L, owner);
                verify(tripPollRepository).delete(poll);
                verify(tripEventPublisher).publish(10L, TripEvent.POLL_DELETED, 20L, "owner@travel.com");
                verify(notificationService).notifyTripMembers(
                                eq(trip), eq(owner), eq(NotificationService.TYPE_POLL_DELETED), any(String.class));
        }

        @Test
        @DisplayName("8. Tạo poll với ít hơn 2 lựa chọn hợp lệ sẽ bị từ chối")
        void createPoll_lessThanTwoValidOptions_throws() {
                when(tripSecurityService.getTripIfMember(10L, owner)).thenReturn(trip);

                CreatePollRequest request = CreatePollRequest.builder()
                                .question("Chọn 1?")
                                .options(List.of("Chỉ có 1", "   "))
                                .build();

                assertThatThrownBy(() -> tripPollService.createPoll(10L, request, owner))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("ít nhất 2 lựa chọn");
        }

        @Test
        @DisplayName("9. Vote với optionId null sẽ ném IllegalArgumentException")
        void vote_nullOptionId_throwsIllegalArgument() {
                when(tripSecurityService.getTripIfMember(10L, collaborator)).thenReturn(trip);

                assertThatThrownBy(() -> tripPollService.vote(10L, 20L, new VotePollRequest(null), collaborator))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("optionId");

                verifyNoInteractions(tripPollRepository, tripVoteRepository, tripEventPublisher);
        }
}
