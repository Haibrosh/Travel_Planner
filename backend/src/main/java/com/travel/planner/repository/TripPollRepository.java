package com.travel.planner.repository;

import com.travel.planner.model.TripPoll;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface TripPollRepository extends JpaRepository<TripPoll, Long> {

        @Query("SELECT p FROM TripPoll p JOIN FETCH p.createdBy "
                        + "WHERE p.trip.tripId = :tripId ORDER BY p.createdAt DESC, p.pollId DESC")
        List<TripPoll> findByTripIdWithCreator(@Param("tripId") Long tripId);

        @Query("SELECT p FROM TripPoll p JOIN FETCH p.createdBy "
                        + "WHERE p.pollId = :pollId AND p.trip.tripId = :tripId")
        Optional<TripPoll> findByPollIdAndTripIdWithCreator(
                        @Param("pollId") Long pollId,
                        @Param("tripId") Long tripId);

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("SELECT p FROM TripPoll p WHERE p.pollId = :pollId AND p.trip.tripId = :tripId")
        Optional<TripPoll> findByPollIdAndTripIdForUpdate(
                        @Param("pollId") Long pollId,
                        @Param("tripId") Long tripId);
}
