import axios, { type AxiosError } from 'axios';
import { useAuthStore } from '@/store/useAuthStore';
import {
  emitServerRecovered,
  emitServerWaking,
} from '@/utils/networkEvents';

// Khoi tao axios instance voi base URL cua Spring Boot
const axiosClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080',
  timeout: 30_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Tu dong lay token tu localStorage va gan vao header
axiosClient.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('accessToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Bat loi toan cuc tu backend
axiosClient.interceptors.response.use(
  (response) => {
    emitServerRecovered();
    // Chi lay phan data tu response
    return response.data;
  },
  (error: AxiosError<{ message?: string }>) => {
    const requestUrl = error.config?.url || '';
    const status = error.response?.status;
    const augmentedError = error as AxiosError<{ message?: string }> & {
      userMessage?: string;
    };

    // Chi redirect ve /login khi 401 neu khong phai dang goi chinh API /auth/login
    if (status === 401 && !requestUrl.includes('/auth/login')) {
      if (typeof window !== 'undefined') {
        useAuthStore.getState().logout();
        const currentPath = `${window.location.pathname}${window.location.search}`;
        const loginUrl = new URL('/login', window.location.origin);
        if (
          currentPath.startsWith('/trips/join') ||
          currentPath.startsWith('/my-trips') ||
          currentPath.startsWith('/trips/') ||
          currentPath.startsWith('/settings') ||
          currentPath.startsWith('/friends')
        ) {
          loginUrl.searchParams.set('redirect', currentPath);
        }
        window.location.replace(loginUrl.href);
      }
    } else if (status === 502 || status === 503 || status === 504) {
      const msg =
        'Máy chủ đang khởi động lại hoặc bận tạm thời (Render cold-start). Vui lòng đợi vài giây rồi thử lại.';
      augmentedError.userMessage = msg;
      emitServerWaking({ reason: 'gateway', message: msg });
    } else if (error.code === 'ECONNABORTED') {
      const msg =
        'Yêu cầu quá thời gian chờ do máy chủ phản hồi chậm. Vui lòng thử lại sau giây lát.';
      augmentedError.userMessage = msg;
      emitServerWaking({ reason: 'timeout', message: msg });
    } else if (
      !error.response &&
      (error.code === 'ERR_NETWORK' || error.message === 'Network Error')
    ) {
      const isOffline =
        typeof navigator !== 'undefined' && navigator.onLine === false;
      const msg = isOffline
        ? 'Bạn đang ngoại tuyến. Vui lòng kiểm tra lại kết nối Internet.'
        : 'Không thể kết nối tới máy chủ (máy chủ có thể đang khởi động lại). Vui lòng thử lại sau vài giây.';
      augmentedError.userMessage = msg;
      if (!isOffline) {
        emitServerWaking({ reason: 'network', message: msg });
      }
    }

    return Promise.reject(augmentedError);
  }
);

export default axiosClient;