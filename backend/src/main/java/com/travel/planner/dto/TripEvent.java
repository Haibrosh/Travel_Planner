package com.travel.planner.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * DTO mô tả một sự kiện real-time được phát tới kênh WebSocket của chuyến đi.
 *
 * <p>Client nhận message này khi subscribe kênh {@code /topic/trips/{tripId}}.</p>
 *
 * <p>Các loại sự kiện chuẩn ({@code eventType}) và payload tương ứng:</p>
 * <ul>
 *   <li>{@link #PLACE_ADDED} – thêm mới điểm đến vào lịch trình ({@code ItineraryItemResponse})</li>
 *   <li>{@link #ITEM_UPDATED} – cập nhật thông tin điểm trong lịch trình ({@code ItineraryItemResponse})</li>
 *   <li>{@link #ITEM_DELETED} – xóa điểm khỏi lịch trình ({@code Long itemId})</li>
 *   <li>{@link #ITEM_MOVED} – kéo thả di chuyển / đổi thứ tự một điểm ({@code ItineraryItemResponse})</li>
 *   <li>{@link #ITINERARY_REORDERED} – sắp xếp lại hàng loạt lịch trình ({@code List<ItineraryItemResponse>})</li>
 *   <li>{@link #ITINERARY_OPTIMIZED} – tối ưu lộ trình theo ngày ({@code OptimizationResponse} / {@code RouteOptimizationResponse})</li>
 *   <li>{@link #BUDGET_UPDATED} – cập nhật ngân sách dự kiến chuyến đi ({@code BudgetSummaryResponse})</li>
 *   <li>{@link #EXPENSE_ADDED} – thêm chi phí mới ({@code ExpenseResponse})</li>
 *   <li>{@link #EXPENSE_UPDATED} – cập nhật chi phí ({@code ExpenseResponse})</li>
 *   <li>{@link #EXPENSE_DELETED} – xóa chi phí ({@code Long expenseId})</li>
 *   <li>{@link #SETTLEMENT_UPDATED} – cập nhật thanh toán công nợ ({@code ExpenseBalanceResponse})</li>
 *   <li>{@link #CHECKLIST_ADDED} – thêm mới mục hành lý ({@code ChecklistItemResponse})</li>
 *   <li>{@link #CHECKLIST_UPDATED} – cập nhật hoặc đảo trạng thái mục hành lý ({@code ChecklistItemResponse})</li>
 *   <li>{@link #CHECKLIST_DELETED} – xóa mục hành lý ({@code Long itemId})</li>
 *   <li>{@link #TRIP_UPDATED} – thông tin chuyến đi thay đổi ({@code TripResponse})</li>
 *   <li>{@link #TRIP_DELETED} – chuyến đi bị xóa ({@code Long tripId})</li>
 *   <li>{@link #MEMBER_JOINED} – thành viên mới tham gia ({@code CollaboratorResponse})</li>
 *   <li>{@link #MEMBER_LEFT} – thành viên rời / bị xóa khỏi chuyến đi ({@code Long userId})</li>
 *   <li>{@link #PRESENCE_UPDATED} – cập nhật danh sách thành viên đang online ({@code List<OnlineMember>})</li>
 *   <li>{@link #CHAT_MESSAGE_SENT} – tin nhắn mới trong chat nhóm ({@code TripMessageResponse})</li>
 *   <li>{@link #POLL_CREATED} – tạo mới cuộc bình chọn ({@code TripPollResponse})</li>
 *   <li>{@link #POLL_VOTED} – bỏ phiếu / đổi lựa chọn bình chọn ({@code TripPollResponse})</li>
 *   <li>{@link #POLL_UNVOTED} – hủy phiếu bình chọn ({@code TripPollResponse})</li>
 *   <li>{@link #POLL_CLOSED} – đóng cuộc bình chọn ({@code TripPollResponse})</li>
 *   <li>{@link #POLL_DELETED} – xóa cuộc bình chọn ({@code Long pollId})</li>
 * </ul>
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TripEvent {

    // Itinerary events
    public static final String PLACE_ADDED = "PLACE_ADDED";
    public static final String ITEM_UPDATED = "ITEM_UPDATED";
    public static final String ITEM_DELETED = "ITEM_DELETED";
    public static final String ITEM_MOVED = "ITEM_MOVED";
    public static final String ITINERARY_REORDERED = "ITINERARY_REORDERED";
    public static final String ITINERARY_OPTIMIZED = "ITINERARY_OPTIMIZED";

    // Budget & Expense events
    public static final String BUDGET_UPDATED = "BUDGET_UPDATED";
    public static final String EXPENSE_ADDED = "EXPENSE_ADDED";
    public static final String EXPENSE_UPDATED = "EXPENSE_UPDATED";
    public static final String EXPENSE_DELETED = "EXPENSE_DELETED";
    public static final String SETTLEMENT_UPDATED = "SETTLEMENT_UPDATED";

    // Checklist events
    public static final String CHECKLIST_ADDED = "CHECKLIST_ADDED";
    public static final String CHECKLIST_UPDATED = "CHECKLIST_UPDATED";
    public static final String CHECKLIST_DELETED = "CHECKLIST_DELETED";

    // Trip & Collaborator events
    public static final String TRIP_UPDATED = "TRIP_UPDATED";
    public static final String TRIP_DELETED = "TRIP_DELETED";
    public static final String MEMBER_JOINED = "MEMBER_JOINED";
    public static final String MEMBER_LEFT = "MEMBER_LEFT";
    public static final String PRESENCE_UPDATED = "PRESENCE_UPDATED";

    // Chat & Poll events
    public static final String CHAT_MESSAGE_SENT = "CHAT_MESSAGE_SENT";
    public static final String POLL_CREATED = "POLL_CREATED";
    public static final String POLL_VOTED = "POLL_VOTED";
    public static final String POLL_UNVOTED = "POLL_UNVOTED";
    public static final String POLL_CLOSED = "POLL_CLOSED";
    public static final String POLL_DELETED = "POLL_DELETED";

    /**
     * Loại sự kiện (ví dụ: PLACE_ADDED, ITEM_MOVED, BUDGET_UPDATED, ...).
     */
    private String eventType;

    /**
     * ID chuyến đi mà sự kiện thuộc về.
     */
    private Long tripId;

    /**
     * Dữ liệu payload kèm theo (ví dụ: ItineraryItemResponse, ExpenseResponse, ...).
     * Client dựa vào {@code eventType} để deserialize đúng kiểu.
     */
    private Object payload;

    /**
     * Email / tên user thực hiện hành động gây ra sự kiện.
     */
    private String triggeredBy;

    /**
     * Thời điểm phát sự kiện (ISO-8601).
     */
    @Builder.Default
    private Instant timestamp = Instant.now();

    /**
     * Version đồng bộ tăng đơn điệu (monotonic) theo từng chuyến đi phục vụ Last-Write-Wins (LWW).
     */
    private Long version;
}

