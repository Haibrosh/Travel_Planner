package com.travel.planner.repository;

import com.travel.planner.model.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Thao tác với bảng 'users' trong DB.
 */
@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    
    // Spring Data JPA tự động sinh query tìm User bằng email
    Optional<User> findByEmail(String email);

    // Kiểm tra xem email đã tồn tại hay chưa
    boolean existsByEmail(String email);

    // Đếm số lượng tài khoản đang bị khóa
    long countByIsLockedTrue();

    // Tìm kiếm người dùng để kết bạn (loại trừ chính mình và tài khoản bị khóa, có ESCAPE chống wildcard %/_)
    @Query("""
            SELECT u FROM User u
            WHERE u.userId <> :currentUserId
              AND u.isLocked = false
              AND (LOWER(u.email) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '\\'
                   OR LOWER(u.username) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '\\'
                   OR (u.displayName IS NOT NULL AND LOWER(u.displayName) LIKE LOWER(CONCAT('%', :keyword, '%')) ESCAPE '\\'))
            ORDER BY u.username ASC
            """)
    List<User> searchCandidateFriends(
            @Param("currentUserId") Long currentUserId,
            @Param("keyword") String keyword,
            Pageable pageable
    );

    // Tìm kiếm và lọc danh sách người dùng phục vụ Admin API (tránh lỗi tham số null trong PostgreSQL)
    @Query("""
            SELECT u FROM User u
            WHERE (:keyword = ''
                   OR LOWER(u.email) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(u.username) LIKE LOWER(CONCAT('%', :keyword, '%')))
              AND (:role = '' OR UPPER(u.role) = :role)
              AND (:applyLockedFilter = false OR u.isLocked = :isLocked)
            """)
    Page<User> searchUsers(
            @Param("keyword") String keyword,
            @Param("role") String role,
            @Param("applyLockedFilter") boolean applyLockedFilter,
            @Param("isLocked") boolean isLocked,
            Pageable pageable
    );
}
