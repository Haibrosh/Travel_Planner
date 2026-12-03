package com.travel.planner.repository;

import com.travel.planner.model.PollOption;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface PollOptionRepository extends JpaRepository<PollOption, Long> {

    List<PollOption> findByPoll_PollIdOrderBySortOrderAscOptionIdAsc(Long pollId);

    List<PollOption> findByPoll_PollIdInOrderBySortOrderAscOptionIdAsc(Collection<Long> pollIds);

    Optional<PollOption> findByOptionIdAndPoll_PollId(Long optionId, Long pollId);
}
