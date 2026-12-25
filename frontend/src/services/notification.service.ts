import axiosClient from './axiosClient';
import { parseServerTimestamp } from '@/utils/dateTime';
import type { TripTab } from '@/store/useTripUiStore';
import type { CollabSectionTab } from '@/store/useCollabUiStore';

export type NotificationUiCategory = 'chat' | 'budget' | 'trip';

export interface NotificationItemDto {
  id: number;
  tripId: number | null;
  tripName: string | null;
  recipientId: number | null;
  actorId: number | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  timeLabel: string;
  title: string;
  uiCategory: NotificationUiCategory;
  targetTab: TripTab;
  targetCollabSection?: CollabSectionTab;
}

export interface NotificationListDto {
  recipientId: number | null;
  items: NotificationItemDto[];
  totalUnread: number;
  unreadByTripId: Record<string, number>;
  unreadMessagesByTripId: Record<string, number>;
  unreadUpdatesByTripId: Record<string, number>;
}

export function resolveNotificationUiCategory(
  type?: string | null
): NotificationUiCategory {
  const upper = String(type ?? '').toUpperCase();
  if (upper.includes('CHAT')) return 'chat';
  if (
    upper.includes('BUDGET') ||
    upper.includes('EXPENSE') ||
    upper.includes('SETTLEMENT')
  ) {
    return 'budget';
  }
  return 'trip';
}

export function resolveNotificationTargetTab(type?: string | null): TripTab {
  const upper = String(type ?? '').toUpperCase();
  if (
    upper.includes('CHAT') ||
    upper.includes('POLL') ||
    upper.includes('MEMBER')
  ) {
    return 'collab';
  }
  if (
    upper.includes('BUDGET') ||
    upper.includes('EXPENSE') ||
    upper.includes('SETTLEMENT')
  ) {
    return 'budget';
  }
  if (upper.includes('CHECKLIST')) {
    return 'checklist';
  }
  return 'itinerary';
}

export function resolveNotificationCollabSection(
  type?: string | null
): CollabSectionTab | undefined {
  const upper = String(type ?? '').toUpperCase();
  if (upper.includes('CHAT')) return 'chat';
  if (upper.includes('POLL')) return 'polls';
  if (upper.includes('MEMBER')) return 'members';
  return undefined;
}

export function resolveNotificationTitle(
  type?: string | null,
  tripName?: string | null
): string {
  const upper = String(type ?? '').toUpperCase();
  const suffix = tripName?.trim() ? ` • ${tripName.trim()}` : '';

  if (upper === 'CHAT_MESSAGE') {
    return `Tin nhắn mới${suffix}`;
  }
  if (upper.includes('POLL')) {
    return `Bình chọn nhóm${suffix}`;
  }
  if (upper.includes('SETTLEMENT')) {
    return `Thanh toán công nợ${suffix}`;
  }
  if (upper.includes('EXPENSE') || upper.includes('BUDGET')) {
    return `Cập nhật chi phí${suffix}`;
  }
  if (upper.includes('ITINERARY')) {
    return `Cập nhật lịch trình${suffix}`;
  }
  if (upper === 'MEMBER_JOINED' || upper === 'MEMBER_LEFT') {
    return `Thành viên chuyến đi${suffix}`;
  }
  if (upper === 'TRIP_UPDATED') {
    return `Thông tin chuyến đi${suffix}`;
  }
  return `Hoạt động chuyến đi${suffix}`;
}

export function formatNotificationTimeLabel(
  isoStr?: string | null,
  nowMs: number = Date.now()
): string {
  if (!isoStr) return 'Vừa xong';
  const parsed = parseServerTimestamp(isoStr);
  if (!parsed) return isoStr;
  const ts = parsed.getTime();

  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;

  return parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function normalizeNotificationItemDto(
  raw: Record<string, unknown>,
  nowMs: number = Date.now()
): NotificationItemDto {
  const type = String(raw.type ?? 'TRIP_UPDATED');
  const tripName =
    raw.tripName !== undefined && raw.tripName !== null
      ? String(raw.tripName)
      : null;
  const createdAt = raw.createdAt
    ? String(raw.createdAt)
    : new Date(nowMs).toISOString();

  return {
    id: Number(raw.id ?? 0),
    tripId:
      raw.tripId !== undefined && raw.tripId !== null
        ? Number(raw.tripId)
        : null,
    tripName,
    recipientId:
      raw.recipientId !== undefined && raw.recipientId !== null
        ? Number(raw.recipientId)
        : null,
    actorId:
      raw.actorId !== undefined && raw.actorId !== null
        ? Number(raw.actorId)
        : null,
    actorName:
      raw.actorName !== undefined && raw.actorName !== null
        ? String(raw.actorName)
        : null,
    actorAvatarUrl:
      raw.actorAvatarUrl !== undefined && raw.actorAvatarUrl !== null
        ? String(raw.actorAvatarUrl)
        : null,
    type,
    message: String(raw.message ?? ''),
    isRead: Boolean(raw.isRead),
    createdAt,
    timeLabel: formatNotificationTimeLabel(createdAt, nowMs),
    title: resolveNotificationTitle(type, tripName),
    uiCategory: resolveNotificationUiCategory(type),
    targetTab: resolveNotificationTargetTab(type),
    targetCollabSection: resolveNotificationCollabSection(type),
  };
}

export function recomputeUnreadBreakdowns(
  items: NotificationItemDto[],
  baseUnreadByTripId?: Record<string, number>
): Pick<
  NotificationListDto,
  'totalUnread' | 'unreadByTripId' | 'unreadMessagesByTripId' | 'unreadUpdatesByTripId'
> {
  const unreadMessagesByTripId: Record<string, number> = {};
  const countedTotalByTripId: Record<string, number> = {};

  for (const item of items) {
    if (item.isRead || item.tripId === null) continue;
    const key = String(item.tripId);
    countedTotalByTripId[key] = (countedTotalByTripId[key] ?? 0) + 1;
    if (item.uiCategory === 'chat') {
      unreadMessagesByTripId[key] = (unreadMessagesByTripId[key] ?? 0) + 1;
    }
  }

  const unreadByTripId: Record<string, number> = {};
  const allTripKeys = new Set<string>([
    ...Object.keys(baseUnreadByTripId ?? {}),
    ...Object.keys(countedTotalByTripId),
  ]);

  for (const key of allTripKeys) {
    const val =
      baseUnreadByTripId !== undefined
        ? Math.max(0, Number(baseUnreadByTripId[key] ?? 0))
        : (countedTotalByTripId[key] ?? 0);
    if (val > 0) {
      unreadByTripId[key] = val;
    }
  }

  const unreadUpdatesByTripId: Record<string, number> = {};
  for (const [tripKey, totalForTrip] of Object.entries(unreadByTripId)) {
    const chatCount = Math.min(
      totalForTrip,
      unreadMessagesByTripId[tripKey] ?? 0
    );
    if (chatCount > 0) {
      unreadMessagesByTripId[tripKey] = chatCount;
    } else {
      delete unreadMessagesByTripId[tripKey];
    }
    const updateCount = Math.max(0, totalForTrip - chatCount);
    if (updateCount > 0) {
      unreadUpdatesByTripId[tripKey] = updateCount;
    }
  }

  const totalUnread = Object.values(unreadByTripId).reduce(
    (sum, n) => sum + n,
    0
  );

  return {
    totalUnread,
    unreadByTripId,
    unreadMessagesByTripId,
    unreadUpdatesByTripId,
  };
}

export function normalizeNotificationListDto(
  raw: Record<string, unknown>
): NotificationListDto {
  const nowMs = Date.now();
  const rawItems = Array.isArray(raw.items)
    ? (raw.items as Record<string, unknown>[])
    : [];
  const items = rawItems.map((row) => normalizeNotificationItemDto(row, nowMs));

  const rawMap =
    raw.unreadByTripId && typeof raw.unreadByTripId === 'object'
      ? (raw.unreadByTripId as Record<string, unknown>)
      : undefined;

  const parsedBaseMap: Record<string, number> | undefined = rawMap
    ? Object.fromEntries(
        Object.entries(rawMap).map(([k, v]) => [String(k), Number(v) || 0])
      )
    : undefined;

  const breakdowns = recomputeUnreadBreakdowns(items, parsedBaseMap);
  const explicitTotal =
    raw.totalUnread !== undefined && raw.totalUnread !== null
      ? Number(raw.totalUnread)
      : breakdowns.totalUnread;

  const explicitRecipientId =
    raw.recipientId !== undefined && raw.recipientId !== null
      ? Number(raw.recipientId)
      : null;
  const inferredRecipientId =
    explicitRecipientId !== null && !Number.isNaN(explicitRecipientId)
      ? explicitRecipientId
      : (items.find((item) => item.recipientId !== null)?.recipientId ?? null);

  return {
    recipientId: inferredRecipientId,
    items,
    totalUnread: Math.max(0, explicitTotal),
    unreadByTripId: breakdowns.unreadByTripId,
    unreadMessagesByTripId: breakdowns.unreadMessagesByTripId,
    unreadUpdatesByTripId: breakdowns.unreadUpdatesByTripId,
  };
}

export const notificationService = {
  /**
   * Lấy danh sách thông báo của người dùng hiện tại kèm unreadByTripId
   * GET /api/v1/notifications
   */
  getNotifications: async (params?: {
    tripId?: number | string;
    unreadOnly?: boolean;
    limit?: number;
  }): Promise<NotificationListDto> => {
    const response = await axiosClient.get('/api/v1/notifications', {
      params: {
        tripId: params?.tripId,
        unreadOnly: params?.unreadOnly ?? false,
        limit: params?.limit ?? 80,
      },
    });
    return normalizeNotificationListDto(
      (response as unknown as Record<string, unknown>) ?? {}
    );
  },

  /**
   * Đánh dấu một thông báo là đã đọc
   * PATCH /api/v1/notifications/{id}/read
   */
  markAsRead: async (id: number | string): Promise<NotificationItemDto> => {
    const response = await axiosClient.patch(`/api/v1/notifications/${id}/read`);
    return normalizeNotificationItemDto(
      (response as unknown as Record<string, unknown>) ?? {}
    );
  },

  /**
   * Đánh dấu tất cả thông báo của một chuyến đi là đã đọc
   * PATCH /api/v1/notifications/trips/{tripId}/read-all
   */
  markAllAsReadForTrip: async (
    tripId: number | string
  ): Promise<{ tripId: number; markedCount: number; message: string }> => {
    const response = await axiosClient.patch(
      `/api/v1/notifications/trips/${tripId}/read-all`
    );
    return (
      (response as unknown as {
        tripId: number;
        markedCount: number;
        message: string;
      }) ?? {
        tripId: Number(tripId),
        markedCount: 0,
        message: 'Đã đánh dấu đã đọc.',
      }
    );
  },

  /**
   * Đánh dấu tất cả thông báo của người dùng là đã đọc
   * PATCH /api/v1/notifications/read-all
   */
  markAllAsRead: async (): Promise<{ markedCount: number; message: string }> => {
    const response = await axiosClient.patch('/api/v1/notifications/read-all');
    return (
      (response as unknown as { markedCount: number; message: string }) ?? {
        markedCount: 0,
        message: 'Đã đánh dấu tất cả thông báo là đã đọc.',
      }
    );
  },
};
