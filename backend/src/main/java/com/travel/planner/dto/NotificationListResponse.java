package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

/**
 * DTO trả danh sách thông báo của người dùng kèm tổng số chưa đọc và số chưa đọc theo từng tripId cho /my-trips.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationListResponse {

    private Long recipientId;
    private List<NotificationResponse> items;
    private long totalUnread;
    private Map<Long, Long> unreadByTripId;
}
