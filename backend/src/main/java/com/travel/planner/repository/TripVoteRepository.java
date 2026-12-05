package com.travel.planner.repository;

import com.travel.planner.model.TripVote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface TripVoteRepository extends JpaRepository<TripVote, Long> {

    Optional<TripVote> findByPoll_PollIdAndUser_UserId(Long pollId, Long userId);

    List<TripVote> findByPoll_PollId(Long pollId);

    List<TripVote> findByPoll_PollIdIn(Collection<Long> pollIds);
}
