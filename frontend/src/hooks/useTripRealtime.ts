'use client';

import { useEffect, useRef, useState } from 'react';
import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/store/useAuthStore';
import { TRIP_KEYS } from './useTrips';
import { BUDGET_KEYS } from './useBudget';
import { CHECKLIST_KEYS } from './useChecklist';
import { COLLAB_KEYS } from './useCollaborators';
import {
  extractRawItemsArray,
  normalizeItineraryItem,
  saveLocalItineraryItems,
  sortItineraryItems,
  type ItineraryItemResponse,
} from '@/services/itinerary.service';
import {
  normalizeExpenseBalanceDto,
  normalizeExpenseDto,
  normalizeSummaryDto,
  type BudgetSummaryDto,
  type ExpenseBalanceDto,
  type ExpenseResponseDto,
} from '@/services/budget.service';
import {
  normalizeChecklistItem,
  type ChecklistItemDto,
} from '@/services/checklist.service';
import {
  normalizeChatMessageDto,
  normalizePollDto,
  sortAndDedupeChatMessages,
  type TripMessageDto,
  type TripPollDto,
} from '@/services/collab.service';
import type { CollaboratorDto } from '@/services/collaborator.service';
import type { OnlineMember, TripResponse } from '@/types/trip';
import {
  TRIP_EVENT_TYPES,
  type RealtimeActivityNotice,
  type TripEventEnvelope,
  type TripRealtimeStatus,
} from '@/types/realtime';

export const CHAT_POLL_KEYS = {
  messages: (tripId: number | string) => ['chat-messages', String(tripId)] as const,
  polls: (tripId: number | string) => ['polls', String(tripId)] as const,
};

export interface UseTripRealtimeOptions {
  enabled?: boolean;
  onRemoteActivity?: (notice: RealtimeActivityNotice) => void;
  onTripDeleted?: (tripId: number) => void;
  onSelfRemoved?: (tripId: number) => void;
  onEvent?: (event: TripEventEnvelope) => void;
}

export interface UseTripRealtimeResult {
  status: TripRealtimeStatus;
  isConnected: boolean;
  onlineMembers: OnlineMember[];
  lastActivity: RealtimeActivityNotice | null;
  dismissActivity: () => void;
}

/**
 * Xây dựng URL HTTP/HTTPS cho SockJS handshake (/ws).
 * Tự động chuyển ws:// -> http:// và wss:// -> https:// để tương thích với cả Local lẫn Vercel/Render.
 */
export function resolveSockJsUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL?.trim();
  if (explicit) {
    return explicit
      .replace(/^ws:\/\//i, 'http://')
      .replace(/^wss:\/\//i, 'https://');
  }
  const apiBase = (
    process.env.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:8080'
  ).replace(/\/+$/, '');
  return `${apiBase}/ws`;
}

function formatActorName(triggeredBy?: string | null): string {
  if (!triggeredBy) return 'Thành viên';
  const trimmed = triggeredBy.trim();
  if (!trimmed) return 'Thành viên';
  const atIndex = trimmed.indexOf('@');
  return atIndex > 0 ? `@${trimmed.slice(0, atIndex)}` : `@${trimmed}`;
}

function buildActivityMessage(
  eventType: string,
  actorLabel: string
): string | null {
  switch (eventType) {
    case TRIP_EVENT_TYPES.PLACE_ADDED:
      return `${actorLabel} vừa thêm địa điểm mới vào lịch trình`;
    case TRIP_EVENT_TYPES.ITEM_UPDATED:
      return `${actorLabel} vừa cập nhật chi tiết địa điểm trong lịch trình`;
    case TRIP_EVENT_TYPES.ITEM_MOVED:
    case TRIP_EVENT_TYPES.ITINERARY_REORDERED:
      return `${actorLabel} vừa sắp xếp lại thứ tự lịch trình`;
    case TRIP_EVENT_TYPES.ITINERARY_OPTIMIZED:
      return `${actorLabel} vừa tối ưu hóa lộ trình di chuyển`;
    case TRIP_EVENT_TYPES.ITEM_DELETED:
      return `${actorLabel} vừa xóa một địa điểm khỏi lịch trình`;
    case TRIP_EVENT_TYPES.BUDGET_UPDATED:
      return `${actorLabel} vừa cập nhật tổng ngân sách dự kiến`;
    case TRIP_EVENT_TYPES.EXPENSE_ADDED:
      return `${actorLabel} vừa thêm một khoản chi phí mới`;
    case TRIP_EVENT_TYPES.EXPENSE_UPDATED:
      return `${actorLabel} vừa chỉnh sửa một khoản chi phí`;
    case TRIP_EVENT_TYPES.EXPENSE_DELETED:
      return `${actorLabel} vừa xóa một khoản chi phí`;
    case TRIP_EVENT_TYPES.SETTLEMENT_UPDATED:
      return `${actorLabel} vừa cập nhật thanh toán công nợ nhóm`;
    case TRIP_EVENT_TYPES.CHECKLIST_ADDED:
      return `${actorLabel} vừa thêm vật dụng vào danh sách hành lý`;
    case TRIP_EVENT_TYPES.CHECKLIST_UPDATED:
      return `${actorLabel} vừa cập nhật trạng thái hành lý`;
    case TRIP_EVENT_TYPES.CHECKLIST_DELETED:
      return `${actorLabel} vừa xóa một mục hành lý`;
    case TRIP_EVENT_TYPES.TRIP_UPDATED:
      return `${actorLabel} vừa cập nhật thông tin chuyến đi`;
    case TRIP_EVENT_TYPES.MEMBER_JOINED:
      return `Thành viên mới vừa tham gia chuyến đi`;
    case TRIP_EVENT_TYPES.MEMBER_LEFT:
      return `Danh sách thành viên chuyến đi vừa thay đổi`;
    case TRIP_EVENT_TYPES.CHAT_MESSAGE_SENT:
      return `${actorLabel} vừa gửi tin nhắn mới trong nhóm`;
    case TRIP_EVENT_TYPES.POLL_CREATED:
      return `${actorLabel} vừa tạo một cuộc bình chọn mới`;
    case TRIP_EVENT_TYPES.POLL_VOTED:
    case TRIP_EVENT_TYPES.POLL_UNVOTED:
      return `${actorLabel} vừa cập nhật phiếu bình chọn`;
    case TRIP_EVENT_TYPES.POLL_CLOSED:
      return `${actorLabel} vừa đóng một cuộc bình chọn`;
    case TRIP_EVENT_TYPES.POLL_DELETED:
      return `${actorLabel} vừa xóa một cuộc bình chọn`;
    default:
      return null;
  }
}

function extractNumericId(payload: unknown, fieldName: string): number | null {
  if (typeof payload === 'number' && !Number.isNaN(payload)) {
    return payload;
  }
  if (typeof payload === 'string' && payload.trim() !== '') {
    const parsed = Number(payload);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const candidate = record[fieldName] ?? record.id;
    if (candidate !== undefined && candidate !== null) {
      const parsed = Number(candidate);
      return Number.isNaN(parsed) ? null : parsed;
    }
  }
  return null;
}

async function applyTripEventToQueryCache(
  queryClient: QueryClient,
  tripId: number | string,
  event: TripEventEnvelope,
  currentUserId?: number | null
): Promise<void> {
  const key = String(tripId);
  const numericTripId = Number(tripId);
  const itineraryKey = ['itinerary', key] as const;
  const rawPayload = event.payload;

  switch (event.eventType) {
    // ===================== 1. NHÓM LỊCH TRÌNH =====================
    case TRIP_EVENT_TYPES.PLACE_ADDED:
    case TRIP_EVENT_TYPES.ITEM_UPDATED:
    case TRIP_EVENT_TYPES.ITEM_MOVED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const normalized = await normalizeItineraryItem(
          rawPayload as Record<string, unknown>,
          numericTripId,
          0
        );
        queryClient.setQueryData<ItineraryItemResponse[]>(
          itineraryKey,
          (prev) => {
            const current = prev ?? [];
            const exists = current.some(
              (item) => Number(item.itemId) === Number(normalized.itemId)
            );
            const merged = exists
              ? current.map((item) =>
                  Number(item.itemId) === Number(normalized.itemId)
                    ? {
                        ...item,
                        ...normalized,
                        place: normalized.place?.name
                          ? normalized.place
                          : item.place,
                      }
                    : item
                )
              : [...current, normalized];
            const sorted = sortItineraryItems(merged);
            saveLocalItineraryItems(tripId, sorted);
            return sorted;
          }
        );
      }
      // Làm mới nền khi ITEM_MOVED có thể làm thay đổi positionIndex các điểm lân cận
      void queryClient.invalidateQueries({ queryKey: itineraryKey });
      break;
    }

    case TRIP_EVENT_TYPES.ITEM_DELETED: {
      const deletedId = extractNumericId(rawPayload, 'itemId');
      if (deletedId !== null) {
        queryClient.setQueryData<ItineraryItemResponse[]>(
          itineraryKey,
          (prev) => {
            if (!prev) return prev;
            const next = prev.filter(
              (item) => Number(item.itemId) !== deletedId
            );
            saveLocalItineraryItems(tripId, next);
            return next;
          }
        );
      }
      void queryClient.invalidateQueries({ queryKey: itineraryKey });
      break;
    }

    case TRIP_EVENT_TYPES.ITINERARY_REORDERED: {
      const rawItems = extractRawItemsArray(rawPayload);
      if (rawItems.length > 0) {
        const normalized = await Promise.all(
          rawItems.map((row, idx) =>
            normalizeItineraryItem(row, numericTripId, idx)
          )
        );
        const sorted = sortItineraryItems(normalized);
        queryClient.setQueryData<ItineraryItemResponse[]>(itineraryKey, sorted);
        saveLocalItineraryItems(tripId, sorted);
      } else {
        void queryClient.invalidateQueries({ queryKey: itineraryKey });
      }
      break;
    }

    case TRIP_EVENT_TYPES.ITINERARY_OPTIMIZED: {
      const rawItems = extractRawItemsArray(rawPayload);
      if (rawItems.length > 0) {
        const normalized = await Promise.all(
          rawItems.map((row, idx) =>
            normalizeItineraryItem(row, numericTripId, idx)
          )
        );
        const targetDay = normalized[0]?.dayNumber ?? null;
        if (targetDay !== null) {
          const orderedDayItems = normalized.map((item, idx) => ({
            ...item,
            dayNumber: targetDay,
            orderIndex: idx + 1,
            positionIndex: idx + 1,
          }));
          queryClient.setQueryData<ItineraryItemResponse[]>(
            itineraryKey,
            (prev) => {
              const others = (prev ?? []).filter(
                (item) => item.dayNumber !== targetDay
              );
              const merged = sortItineraryItems([...others, ...orderedDayItems]);
              saveLocalItineraryItems(tripId, merged);
              return merged;
            }
          );
        }
      }
      void queryClient.invalidateQueries({ queryKey: itineraryKey });
      break;
    }

    // ===================== 2. NHÓM CHI PHÍ & NGÂN SÁCH =====================
    case TRIP_EVENT_TYPES.BUDGET_UPDATED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const summary = normalizeSummaryDto(
          rawPayload as Record<string, unknown>
        );
        queryClient.setQueryData<BudgetSummaryDto>(
          BUDGET_KEYS.summary(tripId),
          summary
        );
        queryClient.setQueryData<TripResponse>(
          TRIP_KEYS.detail(tripId),
          (prev) =>
            prev ? { ...prev, budget: summary.totalBudget } : prev
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.summary(tripId),
        });
      }
      break;
    }

    case TRIP_EVENT_TYPES.EXPENSE_ADDED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const created = normalizeExpenseDto(
          rawPayload as Record<string, unknown>
        );
        queryClient.setQueryData<ExpenseResponseDto[]>(
          BUDGET_KEYS.expenses(tripId),
          (prev) => {
            const current = prev ?? [];
            const exists = current.some(
              (item) => Number(item.expenseId) === Number(created.expenseId)
            );
            return exists
              ? current.map((item) =>
                  Number(item.expenseId) === Number(created.expenseId)
                    ? created
                    : item
                )
              : [created, ...current];
          }
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.expenses(tripId),
        });
      }
      void queryClient.invalidateQueries({
        queryKey: BUDGET_KEYS.summary(tripId),
      });
      void queryClient.invalidateQueries({
        queryKey: BUDGET_KEYS.balances(tripId),
      });
      break;
    }

    case TRIP_EVENT_TYPES.EXPENSE_UPDATED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const updated = normalizeExpenseDto(
          rawPayload as Record<string, unknown>
        );
        queryClient.setQueryData<ExpenseResponseDto[]>(
          BUDGET_KEYS.expenses(tripId),
          (prev) =>
            prev
              ? prev.map((item) =>
                  Number(item.expenseId) === Number(updated.expenseId)
                    ? updated
                    : item
                )
              : [updated]
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.expenses(tripId),
        });
      }
      void queryClient.invalidateQueries({
        queryKey: BUDGET_KEYS.summary(tripId),
      });
      void queryClient.invalidateQueries({
        queryKey: BUDGET_KEYS.balances(tripId),
      });
      break;
    }

    case TRIP_EVENT_TYPES.EXPENSE_DELETED: {
      const deletedExpenseId = extractNumericId(rawPayload, 'expenseId');
      if (deletedExpenseId !== null) {
        queryClient.setQueryData<ExpenseResponseDto[]>(
          BUDGET_KEYS.expenses(tripId),
          (prev) =>
            prev
              ? prev.filter(
                  (item) => Number(item.expenseId) !== deletedExpenseId
                )
              : prev
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.expenses(tripId),
        });
      }
      void queryClient.invalidateQueries({
        queryKey: BUDGET_KEYS.summary(tripId),
      });
      void queryClient.invalidateQueries({
        queryKey: BUDGET_KEYS.balances(tripId),
      });
      break;
    }

    case TRIP_EVENT_TYPES.SETTLEMENT_UPDATED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const balances = normalizeExpenseBalanceDto(
          rawPayload as Record<string, unknown>
        );
        queryClient.setQueryData<ExpenseBalanceDto>(
          BUDGET_KEYS.balances(tripId),
          balances
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.balances(tripId),
        });
      }
      void queryClient.invalidateQueries({
        queryKey: BUDGET_KEYS.settlements(tripId),
      });
      break;
    }

    // ===================== 3. NHÓM HÀNH LÝ (CHECKLIST) =====================
    case TRIP_EVENT_TYPES.CHECKLIST_ADDED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const created = normalizeChecklistItem(
          rawPayload as Record<string, unknown>
        );
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(tripId),
          (prev) => {
            const current = prev ?? [];
            const exists = current.some(
              (item) => Number(item.itemId) === Number(created.itemId)
            );
            return exists
              ? current.map((item) =>
                  Number(item.itemId) === Number(created.itemId) ? created : item
                )
              : [...current, created];
          }
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: CHECKLIST_KEYS.list(tripId),
        });
      }
      break;
    }

    case TRIP_EVENT_TYPES.CHECKLIST_UPDATED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const updated = normalizeChecklistItem(
          rawPayload as Record<string, unknown>
        );
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(tripId),
          (prev) =>
            prev
              ? prev.map((item) =>
                  Number(item.itemId) === Number(updated.itemId) ? updated : item
                )
              : [updated]
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: CHECKLIST_KEYS.list(tripId),
        });
      }
      break;
    }

    case TRIP_EVENT_TYPES.CHECKLIST_DELETED: {
      const deletedItemId = extractNumericId(rawPayload, 'itemId');
      if (deletedItemId !== null) {
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(tripId),
          (prev) =>
            prev
              ? prev.filter((item) => Number(item.itemId) !== deletedItemId)
              : prev
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: CHECKLIST_KEYS.list(tripId),
        });
      }
      break;
    }

    // ===================== 4. NHÓM CHUYẾN ĐI & THÀNH VIÊN =====================
    case TRIP_EVENT_TYPES.TRIP_UPDATED: {
      if (rawPayload && typeof rawPayload === 'object') {
        queryClient.setQueryData<TripResponse>(
          TRIP_KEYS.detail(tripId),
          rawPayload as TripResponse
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: TRIP_KEYS.detail(tripId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: TRIP_KEYS.lists() });
      void queryClient.invalidateQueries({ queryKey: itineraryKey });
      break;
    }

    case TRIP_EVENT_TYPES.TRIP_DELETED: {
      queryClient.removeQueries({ queryKey: TRIP_KEYS.detail(tripId) });
      void queryClient.invalidateQueries({ queryKey: TRIP_KEYS.lists() });
      break;
    }

    case TRIP_EVENT_TYPES.MEMBER_JOINED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const raw = rawPayload as Record<string, unknown>;
        const joined: CollaboratorDto = {
          tripId: Number(raw.tripId ?? numericTripId),
          userId: Number(raw.userId ?? 0),
          username: String(raw.username ?? 'Thành viên'),
          email: String(raw.email ?? ''),
          avatarUrl: raw.avatarUrl ? String(raw.avatarUrl) : null,
          role: String(raw.role ?? 'COLLABORATOR'),
          status: String(raw.status ?? 'ACTIVE'),
          isOwner: Boolean(raw.isOwner),
          joinedAt: raw.joinedAt ? String(raw.joinedAt) : undefined,
        };
        if (joined.userId > 0) {
          queryClient.setQueryData<CollaboratorDto[]>(
            COLLAB_KEYS.list(tripId),
            (prev) => {
              const current = prev ?? [];
              const exists = current.some(
                (m) => Number(m.userId) === joined.userId
              );
              return exists
                ? current.map((m) =>
                    Number(m.userId) === joined.userId ? joined : m
                  )
                : [...current, joined];
            }
          );
        }
      }
      void queryClient.invalidateQueries({
        queryKey: COLLAB_KEYS.list(tripId),
      });
      break;
    }

    case TRIP_EVENT_TYPES.MEMBER_LEFT: {
      const removedUserId = extractNumericId(rawPayload, 'userId');
      if (removedUserId !== null) {
        queryClient.setQueryData<CollaboratorDto[]>(
          COLLAB_KEYS.list(tripId),
          (prev) =>
            prev
              ? prev.filter((m) => Number(m.userId) !== removedUserId)
              : prev
        );
      }
      void queryClient.invalidateQueries({
        queryKey: COLLAB_KEYS.list(tripId),
      });
      break;
    }

    // ===================== 5. NHÓM CHAT & POLL (PR #54) =====================
    case TRIP_EVENT_TYPES.CHAT_MESSAGE_SENT: {
      if (rawPayload && typeof rawPayload === 'object') {
        const incoming = normalizeChatMessageDto(
          rawPayload as Record<string, unknown>,
          numericTripId
        );
        queryClient.setQueryData<TripMessageDto[]>(
          CHAT_POLL_KEYS.messages(tripId),
          (prev) => sortAndDedupeChatMessages([...(prev ?? []), incoming])
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: CHAT_POLL_KEYS.messages(tripId),
        });
      }
      break;
    }

    case TRIP_EVENT_TYPES.POLL_CREATED:
    case TRIP_EVENT_TYPES.POLL_VOTED:
    case TRIP_EVENT_TYPES.POLL_UNVOTED:
    case TRIP_EVENT_TYPES.POLL_CLOSED: {
      if (rawPayload && typeof rawPayload === 'object') {
        const incomingPoll = normalizePollDto(
          rawPayload as Record<string, unknown>,
          currentUserId,
          numericTripId
        );
        queryClient.setQueryData<TripPollDto[]>(
          CHAT_POLL_KEYS.polls(tripId),
          (prev) => {
            if (!prev) return [incomingPoll];
            const exists = prev.some(
              (p) => Number(p.pollId) === Number(incomingPoll.pollId)
            );
            return exists
              ? prev.map((p) =>
                  Number(p.pollId) === Number(incomingPoll.pollId)
                    ? incomingPoll
                    : p
                )
              : [incomingPoll, ...prev];
          }
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: CHAT_POLL_KEYS.polls(tripId),
        });
      }
      break;
    }

    case TRIP_EVENT_TYPES.POLL_DELETED: {
      const deletedPollId = extractNumericId(rawPayload, 'pollId');
      if (deletedPollId !== null) {
        queryClient.setQueryData<TripPollDto[]>(
          CHAT_POLL_KEYS.polls(tripId),
          (prev) =>
            prev
              ? prev.filter((p) => Number(p.pollId) !== deletedPollId)
              : prev
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: CHAT_POLL_KEYS.polls(tripId),
        });
      }
      break;
    }

    default:
      break;
  }
}

/**
 * Custom hook quản lý kết nối WebSocket STOMP qua SockJS cho một chuyến đi cụ thể (/topic/trips/{tripId}).
 * Tự động mở kết nối khi người dùng vào trang /trips/[id], đồng bộ tức thì React Query cache (< 1s),
 * và tự động hủy đăng ký / ngắt kết nối khi rời trang.
 */
export function useTripRealtime(
  tripId: number | string | null | undefined,
  options: UseTripRealtimeOptions = {}
): UseTripRealtimeResult {
  const { enabled = true } = options;
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);

  const [status, setStatus] = useState<TripRealtimeStatus>('idle');
  const [presence, setPresence] = useState<{ tripId: string; members: OnlineMember[] } | null>(null);
  const [lastActivity, setLastActivity] =
    useState<RealtimeActivityNotice | null>(null);

  const optionsRef = useRef(options);
  const currentUserRef = useRef(currentUser);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const dismissActivity = () => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setLastActivity(null);
  };

  useEffect(() => {
    if (!enabled || !tripId || typeof window === 'undefined') {
      return;
    }

    const token = authService.getToken();
    if (!token) {
      return;
    }

    let isDisposed = false;
    let subscription: StompSubscription | null = null;
    let connectedOnce = false;
    let cacheUpdates = Promise.resolve();
    const sockJsUrl = resolveSockJsUrl();
    const destination = `/topic/trips/${tripId}`;
    const refreshAllTripData = async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['itinerary', String(tripId)] }),
        queryClient.invalidateQueries({ queryKey: TRIP_KEYS.detail(tripId) }),
        queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.summary(tripId) }),
        queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.expenses(tripId) }),
        queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.balances(tripId) }),
        queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.settlements(tripId) }),
        queryClient.invalidateQueries({ queryKey: CHECKLIST_KEYS.list(tripId) }),
        queryClient.invalidateQueries({ queryKey: COLLAB_KEYS.list(tripId) }),
        queryClient.invalidateQueries({ queryKey: CHAT_POLL_KEYS.messages(tripId) }),
        queryClient.invalidateQueries({ queryKey: CHAT_POLL_KEYS.polls(tripId) }),
      ]);
    };

    // Keep asynchronous place lookups and reconnect refreshes in STOMP order.
    const enqueueCacheUpdate = (update: () => Promise<void>) => {
      cacheUpdates = cacheUpdates.then(async () => {
        if (!isDisposed) await update();
      }).catch(() => {
        if (!isDisposed) void refreshAllTripData();
      });
    };

    const client = new Client({
      webSocketFactory: () => new SockJS(sockJsUrl),
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      beforeConnect: () => {
        if (isDisposed) return;
        const latestToken = authService.getToken();
        if (latestToken) {
          client.connectHeaders = {
            Authorization: `Bearer ${latestToken}`,
          };
        }
        setStatus((prev) =>
          prev === 'connected' || prev === 'reconnecting'
            ? 'reconnecting'
            : 'connecting'
        );
      },
      onConnect: () => {
        if (isDisposed) return;
        setStatus('connected');
        if (connectedOnce) enqueueCacheUpdate(refreshAllTripData);
        connectedOnce = true;

        subscription?.unsubscribe();
        subscription = client.subscribe(destination, (frame: IMessage) => {
          if (isDisposed || !frame.body) return;

          try {
            const parsed = JSON.parse(frame.body) as TripEventEnvelope;
            if (!parsed || !parsed.eventType || String(parsed.tripId) !== String(tripId)) return;
            if (parsed.eventType === TRIP_EVENT_TYPES.PRESENCE_UPDATED) {
              if (Array.isArray(parsed.payload)) {
                setPresence({ tripId: String(tripId), members: parsed.payload });
              }
              return;
            }

            const user = currentUserRef.current;
            const actorRaw = (parsed.triggeredBy ?? '').trim().toLowerCase();
            const isSelf = Boolean(
              actorRaw &&
                user &&
                (actorRaw === user.email?.trim().toLowerCase() ||
                  actorRaw === user.username?.trim().toLowerCase())
            );

            const cachedCollabsForSelf = queryClient.getQueryData<CollaboratorDto[]>(
              COLLAB_KEYS.list(tripId)
            );
            const matchedSelfCollab = cachedCollabsForSelf?.find(
              (c) =>
                user &&
                (c.email === user.email || c.username === user.username)
            );
            const resolvedSelfUserId =
              matchedSelfCollab?.userId ??
              (user?.id !== undefined ? Number(user.id) : null);

            // Kiểm tra nếu chính người dùng hiện tại bị xóa khỏi chuyến đi trước khi cache bị xóa
            if (parsed.eventType === TRIP_EVENT_TYPES.MEMBER_LEFT) {
              const removedUserId = extractNumericId(parsed.payload, 'userId');
              if (
                removedUserId !== null &&
                matchedSelfCollab &&
                Number(matchedSelfCollab.userId) === removedUserId
              ) {
                optionsRef.current.onSelfRemoved?.(Number(tripId));
              }
            }

            if (parsed.eventType === TRIP_EVENT_TYPES.TRIP_DELETED && !isSelf) {
              optionsRef.current.onTripDeleted?.(Number(tripId));
            }

            // Cập nhật tức thì React Query cache (< 1s) theo đúng thứ tự STOMP
            enqueueCacheUpdate(() =>
              applyTripEventToQueryCache(
                queryClient,
                tripId,
                parsed,
                resolvedSelfUserId
              )
            );

            // Gọi callback mở rộng (phục vụ Chat / Poll ở Sprint 10)
            optionsRef.current.onEvent?.(parsed);

            // Hiển thị thông báo hoạt động gọn khi thành viên khác vừa thao tác
            if (!isSelf) {
              const actorLabel = formatActorName(parsed.triggeredBy);
              const text = buildActivityMessage(parsed.eventType, actorLabel);
              if (text) {
                const notice: RealtimeActivityNotice = {
                  id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                  eventType: parsed.eventType,
                  actor: actorLabel,
                  message: text,
                  timestamp: parsed.timestamp ?? new Date().toISOString(),
                };
                setLastActivity(notice);
                optionsRef.current.onRemoteActivity?.(notice);

                if (dismissTimerRef.current) {
                  clearTimeout(dismissTimerRef.current);
                }
                dismissTimerRef.current = setTimeout(() => {
                  setLastActivity(null);
                }, 4000);
              }
            }
          } catch {
            // Bỏ qua frame không đúng định dạng JSON
          }
        });
      },
      onStompError: () => {
        if (isDisposed) return;
        setPresence(null);
        setStatus('error');
      },
      onWebSocketClose: () => {
        if (isDisposed) return;
        subscription = null;
        setPresence(null);
        setStatus((prev) => (prev === 'error' ? 'error' : 'reconnecting'));
      },
    });

    client.activate();

    let isForcingReconnect = false;
    const triggerImmediateReconnect = () => {
      if (isDisposed || isForcingReconnect) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (client.connected) return;
      const latestToken = authService.getToken();
      if (!latestToken) return;

      isForcingReconnect = true;
      setStatus('reconnecting');
      void client
        .deactivate()
        .catch(() => {})
        .finally(() => {
          isForcingReconnect = false;
          if (!isDisposed) {
            client.activate();
          }
        });
    };

    const handleOffline = () => {
      if (isDisposed) return;
      setPresence(null);
      setStatus('reconnecting');
    };

    const handleOnline = () => {
      triggerImmediateReconnect();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerImmediateReconnect();
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isDisposed = true;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      try {
        subscription?.unsubscribe();
      } catch {
        // Bỏ qua nếu kết nối đã đóng trước đó
      }
      void client.deactivate();
    };
  }, [enabled, tripId, queryClient]);

  const effectiveStatus: TripRealtimeStatus =
    enabled && Boolean(tripId) ? status : 'idle';

  return {
    status: effectiveStatus,
    isConnected: effectiveStatus === 'connected',
    onlineMembers: effectiveStatus === 'connected' && presence && presence.tripId === String(tripId)
      ? presence.members
      : [],
    lastActivity,
    dismissActivity,
  };
}
