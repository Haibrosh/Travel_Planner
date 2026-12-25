'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Server, Wifi, WifiOff, X } from 'lucide-react';
import {
  SERVER_RECOVERED_EVENT,
  SERVER_WAKING_EVENT,
  type ServerWakingDetail,
} from '@/utils/networkEvents';

function subscribeOnlineStatus(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

export default function NetworkStatusBanner() {
  const queryClient = useQueryClient();
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );

  const [showRecovered, setShowRecovered] = useState(false);
  const [serverWaking, setServerWaking] = useState<ServerWakingDetail | null>(
    null
  );

  const recoveredTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      setServerWaking(null);
      setShowRecovered(true);
      void queryClient.invalidateQueries();

      if (recoveredTimerRef.current) {
        clearTimeout(recoveredTimerRef.current);
      }
      recoveredTimerRef.current = setTimeout(() => {
        setShowRecovered(false);
      }, 3500);
    };

    const handleOffline = () => {
      if (recoveredTimerRef.current) {
        clearTimeout(recoveredTimerRef.current);
        recoveredTimerRef.current = null;
      }
      setShowRecovered(false);
    };

    const handleServerWaking = (event: Event) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return;
      }
      const custom = event as CustomEvent<ServerWakingDetail>;
      const detail: ServerWakingDetail = custom.detail ?? {
        reason: 'gateway',
        message:
          'Máy chủ đang khởi động lại hoặc phản hồi chậm. Vui lòng đợi trong giây lát...',
      };
      setServerWaking(detail);

      if (wakingTimerRef.current) {
        clearTimeout(wakingTimerRef.current);
      }
      wakingTimerRef.current = setTimeout(() => {
        setServerWaking(null);
      }, 15000);
    };

    const handleServerRecovered = () => {
      if (wakingTimerRef.current) {
        clearTimeout(wakingTimerRef.current);
        wakingTimerRef.current = null;
      }
      setServerWaking(null);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(SERVER_WAKING_EVENT, handleServerWaking);
    window.addEventListener(SERVER_RECOVERED_EVENT, handleServerRecovered);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(SERVER_WAKING_EVENT, handleServerWaking);
      window.removeEventListener(SERVER_RECOVERED_EVENT, handleServerRecovered);
      if (recoveredTimerRef.current) clearTimeout(recoveredTimerRef.current);
      if (wakingTimerRef.current) clearTimeout(wakingTimerRef.current);
    };
  }, [queryClient]);

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="assertive"
        className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex justify-center px-3"
      >
        <div className="pointer-events-auto flex max-w-xl items-center gap-2.5 rounded-2xl border border-amber-300/80 bg-slate-900/95 px-4 py-2.5 text-xs sm:text-sm font-medium text-white shadow-lg backdrop-blur-md">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Bạn đang ngoại tuyến. Dữ liệu sẽ tự động đồng bộ lại ngay khi có
            kết nối Internet.
          </span>
        </div>
      </div>
    );
  }

  if (showRecovered) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex justify-center px-3"
      >
        <div className="pointer-events-auto flex max-w-xl items-center gap-2.5 rounded-2xl border border-[#F5D0D6] bg-[#C84662] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg">
          <Wifi className="h-4 w-4 shrink-0 text-[#F5D0D6]" />
          <span>Đã khôi phục kết nối mạng. Đang đồng bộ dữ liệu mới nhất...</span>
        </div>
      </div>
    );
  }

  if (serverWaking) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex justify-center px-3"
      >
        <div className="pointer-events-auto flex max-w-2xl items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/95 px-4 py-2.5 text-xs sm:text-sm font-medium text-amber-950 shadow-lg backdrop-blur-md">
          <Server className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="flex-1 leading-snug">{serverWaking.message}</span>
          <button
            type="button"
            onClick={() => {
              setServerWaking(null);
              void queryClient.invalidateQueries();
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-amber-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử lại
          </button>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setServerWaking(null)}
            className="shrink-0 rounded-lg p-1 text-amber-700 transition-colors hover:bg-amber-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return null;
}
