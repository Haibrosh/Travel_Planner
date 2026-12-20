package com.travel.planner.service;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Quản lý version đồng bộ tăng đơn điệu (monotonic) theo từng chuyến đi
 * để xử lý Last-Write-Wins (LWW) giữa nhiều người dùng kéo thả / tối ưu OSRM đồng thời.
 *
 * <p>Version dùng {@code Math.max(prev + 1, nowEpochMillis)} để đảm bảo:
 * <ul>
 *   <li>Tăng nghiêm ngặt trong phạm vi cùng 1 JVM kể cả nhiều ghi trong cùng millisecond.</li>
 *   <li>Không bị quay lùi về 1 khi Render khởi động lại (nhờ mốc epoch millisecond).</li>
 * </ul>
 * </p>
 */
@Service
public class TripSyncVersionService {

    private static final ThreadLocal<Long> CURRENT_REQUEST_VERSION = new ThreadLocal<>();

    private final ConcurrentHashMap<Long, AtomicLong> tripVersions = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, AtomicLong> latestItineraryVersions = new ConcurrentHashMap<>();

    /**
     * Cấp phát version đồng bộ tiếp theo cho chuyến đi và gắn vào context request hiện tại.
     */
    public long nextVersion(Long tripId) {
        long now = Instant.now().toEpochMilli();
        if (tripId == null) {
            recordCurrentRequestVersion(now);
            return now;
        }
        AtomicLong counter = tripVersions.computeIfAbsent(tripId, id -> new AtomicLong(0L));
        long next = counter.updateAndGet(prev -> Math.max(prev + 1L, now));
        recordCurrentRequestVersion(next);
        return next;
    }

    /**
     * Cấp phát version riêng cho nhóm dữ liệu lịch trình (drag-and-drop, optimize OSRM, thêm/sửa/xóa điểm)
     * và ghi nhận làm mốc LWW mới nhất của chuyến đi.
     */
    public long nextItineraryVersion(Long tripId) {
        long version = nextVersion(tripId);
        if (tripId != null) {
            AtomicLong latest = latestItineraryVersions.computeIfAbsent(tripId, id -> new AtomicLong(0L));
            latest.accumulateAndGet(version, Math::max);
        }
        return version;
    }

    /**
     * Kiểm tra version lịch trình có còn là version mới nhất hay đã bị một thao tác khác ghi đè.
     */
    public boolean isCurrentItineraryVersion(Long tripId, long version) {
        if (tripId == null) {
            return true;
        }
        AtomicLong latest = latestItineraryVersions.get(tripId);
        return latest == null || latest.get() == version;
    }

    /**
     * Lấy version đồng bộ hiện tại của chuyến đi (null nếu chưa từng phát sinh sự kiện).
     */
    public Long getCurrentVersion(Long tripId) {
        if (tripId == null) {
            return null;
        }
        AtomicLong counter = tripVersions.get(tripId);
        if (counter == null) {
            return null;
        }
        long value = counter.get();
        return value > 0L ? value : null;
    }

    /**
     * Lưu version lớn nhất phát sinh trong phạm vi HTTP request hiện tại để trả về header X-Trip-Sync-Version.
     */
    public static void recordCurrentRequestVersion(long version) {
        Long existing = CURRENT_REQUEST_VERSION.get();
        if (existing == null || version > existing) {
            CURRENT_REQUEST_VERSION.set(version);
        }
    }

    /**
     * Đọc và xóa version của HTTP request hiện tại.
     */
    public static Long consumeCurrentRequestVersion() {
        Long value = CURRENT_REQUEST_VERSION.get();
        CURRENT_REQUEST_VERSION.remove();
        return value;
    }

    /**
     * Xóa ThreadLocal để tránh rò rỉ giữa các request khi thread được tái sử dụng.
     */
    public static void clearCurrentRequestVersion() {
        CURRENT_REQUEST_VERSION.remove();
    }
}

