package com.travel.planner.repository;

/**
 * Projection đếm số thông báo chưa đọc theo từng tripId cho /my-trips.
 */
public interface TripUnreadCountProjection {
    Long getTripId();
    Long getUnreadCount();
}
