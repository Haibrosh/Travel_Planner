package com.travel.planner.repository;

import com.travel.planner.model.TripMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface TripMessageRepository extends JpaRepository<TripMessage, Long> {

        @Query(value = "SELECT m FROM TripMessage m JOIN FETCH m.sender "
                        + "WHERE m.trip.tripId = :tripId ORDER BY m.createdAt DESC, m.messageId DESC", countQuery = "SELECT COUNT(m) FROM TripMessage m WHERE m.trip.tripId = :tripId")
        Page<TripMessage> findByTripIdWithSender(@Param("tripId") Long tripId, Pageable pageable);
}
