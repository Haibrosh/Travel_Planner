package com.travel.planner.repository;

import com.travel.planner.model.TripDestination;
import com.travel.planner.model.TripDestinationId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface TripDestinationRepository extends JpaRepository<TripDestination, TripDestinationId> {

    @Query("""
            SELECT td FROM TripDestination td
            JOIN FETCH td.destination
            WHERE td.id.tripId IN :tripIds
            ORDER BY td.id.tripId ASC, td.positionIndex ASC
            """)
    List<TripDestination> findByTripIdsWithDestination(@Param("tripIds") Collection<Long> tripIds);

    @Modifying
    @Query("DELETE FROM TripDestination td WHERE td.id.tripId = :tripId")
    void deleteAllByTripId(@Param("tripId") Long tripId);
}
