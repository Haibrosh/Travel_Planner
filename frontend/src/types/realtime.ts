/**
 * Định nghĩa các hằng số và kiểu dữ liệu sự kiện WebSocket STOMP
 * khớp 100% với com.travel.planner.dto.TripEvent trên Backend.
 */

export const TRIP_EVENT_TYPES = {
  // Nhóm Lịch trình (Itinerary)
  PLACE_ADDED: 'PLACE_ADDED',
  ITEM_UPDATED: 'ITEM_UPDATED',
  ITEM_DELETED: 'ITEM_DELETED',
  ITEM_MOVED: 'ITEM_MOVED',
  ITINERARY_REORDERED: 'ITINERARY_REORDERED',
  ITINERARY_OPTIMIZED: 'ITINERARY_OPTIMIZED',

  // Nhóm Chi phí & Ngân sách (Budget & Expense)
  BUDGET_UPDATED: 'BUDGET_UPDATED',
  EXPENSE_ADDED: 'EXPENSE_ADDED',
  EXPENSE_UPDATED: 'EXPENSE_UPDATED',
  EXPENSE_DELETED: 'EXPENSE_DELETED',
  SETTLEMENT_UPDATED: 'SETTLEMENT_UPDATED',

  // Nhóm Hành lý (Checklist)
  CHECKLIST_ADDED: 'CHECKLIST_ADDED',
  CHECKLIST_UPDATED: 'CHECKLIST_UPDATED',
  CHECKLIST_DELETED: 'CHECKLIST_DELETED',

  // Nhóm Chuyến đi & Thành viên (Trip & Collaborators)
  TRIP_UPDATED: 'TRIP_UPDATED',
  TRIP_DELETED: 'TRIP_DELETED',
  MEMBER_JOINED: 'MEMBER_JOINED',
  MEMBER_LEFT: 'MEMBER_LEFT',
  PRESENCE_UPDATED: 'PRESENCE_UPDATED',

  // Nhóm Trò chuyện & Bình chọn (Chat & Polls - PR #54)
  CHAT_MESSAGE_SENT: 'CHAT_MESSAGE_SENT',
  POLL_CREATED: 'POLL_CREATED',
  POLL_VOTED: 'POLL_VOTED',
  POLL_UNVOTED: 'POLL_UNVOTED',
  POLL_CLOSED: 'POLL_CLOSED',
  POLL_DELETED: 'POLL_DELETED',
} as const;

export type TripEventType =
  (typeof TRIP_EVENT_TYPES)[keyof typeof TRIP_EVENT_TYPES];

export interface TripEventEnvelope<TPayload = unknown> {
  eventType: TripEventType | string;
  tripId: number;
  payload: TPayload;
  triggeredBy?: string | null;
  timestamp?: string;
}

export type TripRealtimeStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface RealtimeActivityNotice {
  id: string;
  eventType: string;
  actor: string;
  message: string;
  timestamp: string;
}
