package com.travel.planner.repository;

import com.travel.planner.model.Friendship;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FriendshipRepository extends JpaRepository<Friendship, Long> {

    @Query("""
            SELECT f FROM Friendship f
            JOIN FETCH f.requester
            JOIN FETCH f.addressee
            WHERE f.friendshipId = :friendshipId
            """)
    Optional<Friendship> findByIdWithUsers(@Param("friendshipId") Long friendshipId);

    @Query("""
            SELECT f FROM Friendship f
            JOIN FETCH f.requester
            JOIN FETCH f.addressee
            WHERE (f.requester.userId = :userA AND f.addressee.userId = :userB)
               OR (f.requester.userId = :userB AND f.addressee.userId = :userA)
            """)
    Optional<Friendship> findBetweenUsers(@Param("userA") Long userA, @Param("userB") Long userB);

    @Query("""
            SELECT f FROM Friendship f
            JOIN FETCH f.requester
            JOIN FETCH f.addressee
            WHERE f.requester.userId = :userId OR f.addressee.userId = :userId
            ORDER BY f.updatedAt DESC, f.friendshipId DESC
            """)
    List<Friendship> findAllInvolvingUser(@Param("userId") Long userId);

    @Query("""
            SELECT COUNT(f) > 0 FROM Friendship f
            WHERE f.status = 'ACCEPTED'
              AND ((f.requester.userId = :userA AND f.addressee.userId = :userB)
                OR (f.requester.userId = :userB AND f.addressee.userId = :userA))
            """)
    boolean existsAcceptedBetween(@Param("userA") Long userA, @Param("userB") Long userB);
}
