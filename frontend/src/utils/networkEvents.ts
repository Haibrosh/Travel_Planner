'use client';

export const SERVER_WAKING_EVENT = 'travelsync:server-waking';
export const SERVER_RECOVERED_EVENT = 'travelsync:server-recovered';

export interface ServerWakingDetail {
  reason: 'timeout' | 'gateway' | 'network';
  message: string;
}

export function emitServerWaking(detail: ServerWakingDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ServerWakingDetail>(SERVER_WAKING_EVENT, { detail })
  );
}

export function emitServerRecovered(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(SERVER_RECOVERED_EVENT));
}

export function getFriendlyErrorMessage(
  error: unknown,
  fallback = 'Đã xảy ra lỗi. Vui lòng thử lại sau.'
): string {
  if (error && typeof error === 'object') {
    const errObj = error as {
      userMessage?: unknown;
      message?: unknown;
      response?: { data?: { message?: unknown } };
    };
    if (typeof errObj.userMessage === 'string' && errObj.userMessage.trim()) {
      return errObj.userMessage.trim();
    }
    const responseMsg = errObj.response?.data?.message;
    if (typeof responseMsg === 'string' && responseMsg.trim()) {
      return responseMsg.trim();
    }
    if (typeof errObj.message === 'string' && errObj.message.trim()) {
      return errObj.message.trim();
    }
  }
  return fallback;
}
