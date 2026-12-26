'use client';

import { useEffect } from 'react';
import { Client, type StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  notificationService,
  recomputeUnreadBreakdowns,
  type NotificationItemDto,
  type NotificationListDto,
} from '@/services/notification.service';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/store/useAuthStore';
import { resolveSockJsUrl } from './useTripRealtime';

export const NOTIFICATION_KEYS = {
  all: ['notifications'] as const,
  list: (limit = 80) => [...NOTIFICATION_KEYS.all, 'list', limit] as const,
};

export interface UseNotificationsOptions {
  enabled?: boolean;
  limit?: number;
  refetchIntervalMs?: number;
}

/**
 * Hook lấy danh sách thông báo và số chưa đọc theo từng chuyến đi
 * Tự động làm mới nền định kỳ (15s) + khi focus lại cửa sổ trình duyệt.
 */
export function useNotificationsQuery(options: UseNotificationsOptions = {}) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const limit = options.limit ?? 80;
  const enabled = (options.enabled ?? true) && isAuthenticated;

  return useQuery<NotificationListDto, Error>({
    queryKey: NOTIFICATION_KEYS.list(limit),
    queryFn: async () => {
      const data = await notificationService.getNotifications({ limit });
      // Tự động bổ sung user.id cho các phiên đăng nhập cũ (khi AuthResponse chưa trả userId)
      // để kênh STOMP /topic/users/{userId}/notifications hoạt động tức thì < 1s
      if (data.recipientId !== null) {
        const current = useAuthStore.getState().user;
        if (current && (current.id === undefined || current.id === null)) {
          useAuthStore.getState().patchUser({ id: data.recipientId });
        }
      }
      return data;
    },
    enabled,
    staleTime: 10 * 1000,
    refetchInterval: enabled ? (options.refetchIntervalMs ?? 15_000) : false,
    refetchOnWindowFocus: true,
  });
}

/**
 * Hook lắng nghe kênh WebSocket thông báo cá nhân (/user/queue/notifications & /topic/users/{userId}/notifications)
 * để cập nhật tức thì (< 1s) chuông thông báo trên Navbar và badge trên /my-trips.
 */
export function useNotificationRealtime(enabled = true): void {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    if (!enabled || !isAuthenticated || typeof window === 'undefined') {
      return;
    }

    const token = authService.getToken();
    if (!token) return;

    let isDisposed = false;
    let connectedOnce = false;
    let subscriptions: StompSubscription[] = [];
    const sockJsUrl = resolveSockJsUrl();

    const clearSubscriptions = () => {
      for (const sub of subscriptions) {
        try {
          sub.unsubscribe();
        } catch {
          // Bỏ qua nếu kết nối đã đóng
        }
      }
      subscriptions = [];
    };

    const client = new Client({
      webSocketFactory: () => new SockJS(sockJsUrl),
      reconnectDelay: 8000,
      heartbeatIncoming: 15000,
      heartbeatOutgoing: 15000,
      beforeConnect: () => {
        if (isDisposed) return;
        const latestToken = authService.getToken();
        if (latestToken) {
          client.connectHeaders = {
            Authorization: `Bearer ${latestToken}`,
          };
        }
      },
      onConnect: () => {
        if (isDisposed) return;
        clearSubscriptions();
        if (connectedOnce) {
          void queryClient.invalidateQueries({
            queryKey: NOTIFICATION_KEYS.all,
          });
          void queryClient.invalidateQueries({
            queryKey: ['friends'],
          });
        }
        connectedOnce = true;

        const handleIncoming = () => {
          if (isDisposed) return;
          void queryClient.invalidateQueries({
            queryKey: NOTIFICATION_KEYS.all,
          });
          void queryClient.invalidateQueries({
            queryKey: ['friends'],
          });
        };

        try {
          subscriptions.push(
            client.subscribe('/user/queue/notifications', handleIncoming)
          );
          if (userId !== undefined && userId !== null) {
            subscriptions.push(
              client.subscribe(
                `/topic/users/${userId}/notifications`,
                handleIncoming
              )
            );
          }
        } catch {
          // Bỏ qua nếu server chưa mở kênh cá nhân (đã có polling 15s dự phòng)
        }
      },
      onWebSocketClose: () => {
        if (isDisposed) return;
        subscriptions = [];
      },
    });

    client.activate();

    let isForcingReconnect = false;
    const triggerImmediateReconnect = () => {
      if (isDisposed || isForcingReconnect) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (client.connected) return;
      if (!authService.getToken()) return;

      isForcingReconnect = true;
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

    const handleOnline = () => {
      triggerImmediateReconnect();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerImmediateReconnect();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isDisposed = true;
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearSubscriptions();
      void client.deactivate();
    };
  }, [enabled, isAuthenticated, userId, queryClient]);
}

interface OptimisticNotifContext {
  previousEntries: Array<[readonly unknown[], NotificationListDto | undefined]>;
}

/**
 * Đánh dấu 1 thông báo đã đọc kèm Optimistic Update
 */
export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    NotificationItemDto,
    Error,
    number | string,
    OptimisticNotifContext
  >({
    mutationFn: (id) => notificationService.markAsRead(id),
    onMutate: async (targetId) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_KEYS.all });
      const previousEntries =
        queryClient.getQueriesData<NotificationListDto>({
          queryKey: NOTIFICATION_KEYS.all,
        });

      queryClient.setQueriesData<NotificationListDto>(
        { queryKey: NOTIFICATION_KEYS.all },
        (prev) => {
          if (!prev) return prev;
          const target = prev.items.find(
            (i) => String(i.id) === String(targetId)
          );
          if (!target || target.isRead) return prev;

          const nextItems = prev.items.map((item) =>
            String(item.id) === String(targetId)
              ? { ...item, isRead: true }
              : item
          );

          const nextBaseMap = { ...prev.unreadByTripId };
          if (target.tripId !== null) {
            const key = String(target.tripId);
            const decremented = Math.max(0, (nextBaseMap[key] ?? 0) - 1);
            if (decremented > 0) {
              nextBaseMap[key] = decremented;
            } else {
              delete nextBaseMap[key];
            }
          }

          const breakdowns = recomputeUnreadBreakdowns(nextItems, nextBaseMap);
          return {
            ...prev,
            items: nextItems,
            totalUnread: Math.max(0, prev.totalUnread - 1),
            unreadByTripId: breakdowns.unreadByTripId,
            unreadMessagesByTripId: breakdowns.unreadMessagesByTripId,
            unreadUpdatesByTripId: breakdowns.unreadUpdatesByTripId,
          };
        }
      );

      return { previousEntries };
    },
    onError: (_err, _id, ctx) => {
      ctx?.previousEntries.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all });
    },
  });
}

/**
 * Đánh dấu toàn bộ thông báo của 1 chuyến đi là đã đọc kèm Optimistic Update
 */
export function useMarkTripNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    { tripId: number; markedCount: number; message: string },
    Error,
    number | string,
    OptimisticNotifContext
  >({
    mutationFn: (tripId) => notificationService.markAllAsReadForTrip(tripId),
    onMutate: async (tripId) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_KEYS.all });
      const previousEntries =
        queryClient.getQueriesData<NotificationListDto>({
          queryKey: NOTIFICATION_KEYS.all,
        });

      const tripKey = String(tripId);

      queryClient.setQueriesData<NotificationListDto>(
        { queryKey: NOTIFICATION_KEYS.all },
        (prev) => {
          if (!prev) return prev;
          const removedCount = prev.unreadByTripId[tripKey] ?? 0;
          const nextItems = prev.items.map((item) =>
            item.tripId !== null && String(item.tripId) === tripKey
              ? { ...item, isRead: true }
              : item
          );
          const nextBaseMap = { ...prev.unreadByTripId };
          delete nextBaseMap[tripKey];

          const breakdowns = recomputeUnreadBreakdowns(nextItems, nextBaseMap);
          return {
            ...prev,
            items: nextItems,
            totalUnread: Math.max(0, prev.totalUnread - removedCount),
            unreadByTripId: breakdowns.unreadByTripId,
            unreadMessagesByTripId: breakdowns.unreadMessagesByTripId,
            unreadUpdatesByTripId: breakdowns.unreadUpdatesByTripId,
          };
        }
      );

      return { previousEntries };
    },
    onError: (_err, _tripId, ctx) => {
      ctx?.previousEntries.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all });
    },
  });
}

/**
 * Đánh dấu tất cả thông báo là đã đọc kèm Optimistic Update
 */
export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    { markedCount: number; message: string },
    Error,
    void,
    OptimisticNotifContext
  >({
    mutationFn: () => notificationService.markAllAsRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_KEYS.all });
      const previousEntries =
        queryClient.getQueriesData<NotificationListDto>({
          queryKey: NOTIFICATION_KEYS.all,
        });

      queryClient.setQueriesData<NotificationListDto>(
        { queryKey: NOTIFICATION_KEYS.all },
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            items: prev.items.map((item) => ({ ...item, isRead: true })),
            totalUnread: 0,
            unreadByTripId: {},
            unreadMessagesByTripId: {},
            unreadUpdatesByTripId: {},
          };
        }
      );

      return { previousEntries };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.previousEntries.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all });
    },
  });
}
