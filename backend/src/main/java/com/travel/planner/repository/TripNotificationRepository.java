package com.travel.planner.repository;

import com.travel.planner.model.TripNotification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Repository thao tác với bảng 'app.trip_notifications'.
 */
@Repository
public interface TripNotificationRepository extends JpaRepository<TripNotification, Long> {

    @Query("""
            SELECT n FROM TripNotification n
            JOIN FETCH n.trip
            JOIN FETCH n.recipient
            LEFT JOIN FETCH n.actor
            WHERE n.recipient.userId = :recipientId
            ORDER BY n.createdAt DESC, n.id DESC
            """)
    List<TripNotification> findByRecipientWithDetails(
            @Param("recipientId") Long recipientId,
            Pageable pageable
    );

    @Query("""
            SELECT n FROM TripNotification n
            JOIN FETCH n.trip
            JOIN FETCH n.recipient
            LEFT JOIN FETCH n.actor
            WHERE n.recipient.userId = :recipientId
              AND n.isRead = false
            ORDER BY n.createdAt DESC, n.id DESC
            """)
    List<TripNotification> findUnreadByRecipientWithDetails(
            @Param("recipientId") Long recipientId,
            Pageable pageable
    );

    @Query("""
            SELECT n FROM TripNotification n
            JOIN FETCH n.trip
            JOIN FETCH n.recipient
            LEFT JOIN FETCH n.actor
            WHERE n.recipient.userId = :recipientId
              AND n.trip.tripId = :tripId
            ORDER BY n.createdAt DESC, n.id DESC
            """)
    List<TripNotification> findByRecipientAndTripWithDetails(
            @Param("recipientId") Long recipientId,
            @Param("tripId") Long tripId,
            Pageable pageable
    );

    @Query("""
            SELECT n FROM TripNotification n
            JOIN FETCH n.trip
            JOIN FETCH n.recipient
            LEFT JOIN FETCH n.actor
            WHERE n.recipient.userId = :recipientId
              AND n.trip.tripId = :tripId
              AND n.isRead = false
            ORDER BY n.createdAt DESC, n.id DESC
            """)
    List<TripNotification> findUnreadByRecipientAndTripWithDetails(
            @Param("recipientId") Long recipientId,
            @Param("tripId") Long tripId,
            Pageable pageable
    );

    @Query("""
            SELECT n FROM TripNotification n
            JOIN FETCH n.trip
            JOIN FETCH n.recipient
            LEFT JOIN FETCH n.actor
            WHERE n.id = :id
            """)
    Optional<TripNotification> findByIdWithDetails(@Param("id") Long id);

    @Query("""
            SELECT n.trip.tripId AS tripId, COUNT(n) AS unreadCount
            FROM TripNotification n
            WHERE n.recipient.userId = :recipientId
              AND n.isRead = false
            GROUP BY n.trip.tripId
            """)
    List<TripUnreadCountProjection> countUnreadByTripForRecipient(@Param("recipientId") Long recipientId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE TripNotification n
            SET n.isRead = true
            WHERE n.recipient.userId = :recipientId
              AND n.trip.tripId = :tripId
              AND n.isRead = false
            """)
    int markAllAsReadByRecipientAndTrip(
            @Param("recipientId") Long recipientId,
            @Param("tripId") Long tripId
    );

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE TripNotification n
            SET n.isRead = true
            WHERE n.recipient.userId = :recipientId
              AND n.isRead = false
            """)
    int markAllAsReadByRecipient(@Param("recipientId") Long recipientId);
}
