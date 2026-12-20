package com.travel.planner.repository;

import com.travel.planner.model.Trip;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Chức năng: Truy vấn bảng 'app.trips'.
 */
@Repository
public interface TripRepository extends JpaRepository<Trip, Long> {

    // Các trip do user làm chủ, mới nhất trước
    List<Trip> findByOwner_UserIdOrderByStartDateDesc(Long ownerId);

    // Hàm đặc biệt: Lấy danh sách trip của chủ sở hữu kèm thông tin Owner và Destination (tránh lỗi Lazy Loading & N+1 query)
    @Query("""
            SELECT t FROM Trip t
            JOIN FETCH t.owner
            JOIN FETCH t.destination
            WHERE t.owner.userId = :ownerId
            ORDER BY t.createdAt DESC
            """)
    List<Trip> findAllByOwnerIdWithDetails(@Param("ownerId") Long ownerId);

    // Hàm đặc biệt: Lấy chi tiết 1 trip theo ID kèm thông tin Owner và Destination
    @Query("""
            SELECT t FROM Trip t
            JOIN FETCH t.owner
            JOIN FETCH t.destination
            WHERE t.tripId = :tripId
            """)
    Optional<Trip> findByIdWithDetails(@Param("tripId") Long tripId);

    // Hàm đặc biệt: Kiểm tra province_code có tồn tại trong bảng analytics.destinations_v2 không
    @Query(value = "SELECT EXISTS (SELECT 1 FROM analytics.destinations_v2 WHERE province_code = :provinceCode)",
            nativeQuery = true)
    boolean existsDestinationByProvinceCode(@Param("provinceCode") String provinceCode);

    // Lấy tất cả trip user có quyền truy cập (là owner HOẶC là member đang ACTIVE trong trip_members)
    @Query("""
            SELECT DISTINCT t FROM Trip t
            LEFT JOIN TripMember m ON m.trip = t
            WHERE t.owner.userId = :userId OR (m.user.userId = :userId AND m.status = 'ACTIVE')
            ORDER BY t.startDate DESC
            """)
    List<Trip> findAllAccessibleByUser(@Param("userId") Long userId);

    // Lấy tất cả trip user có quyền truy cập (là owner HOẶC là member đang ACTIVE) kèm Owner & Destination
    @Query("""
            SELECT t FROM Trip t
            JOIN FETCH t.owner
            JOIN FETCH t.destination
            WHERE t.owner.userId = :userId
               OR EXISTS (
                   SELECT 1 FROM TripMember m
                   WHERE m.trip = t
                     AND m.user.userId = :userId
                     AND m.status = 'ACTIVE'
               )
            ORDER BY t.createdAt DESC
            """)
    List<Trip> findAllAccessibleByUserWithDetails(@Param("userId") Long userId);

    // Kiểm tra user có phải owner của trip không (dùng cho quyền xóa trip / đổi quyền)
    boolean existsByTripIdAndOwner_UserId(Long tripId, Long ownerId);

    // Khóa bản ghi chuyến đi để tuần tự hóa các thao tác kéo thả / tối ưu lịch trình đồng thời
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Trip t WHERE t.tripId = :tripId")
    Optional<Trip> findByIdForUpdate(@Param("tripId") Long tripId);
}
