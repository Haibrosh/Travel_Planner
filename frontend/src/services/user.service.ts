import axiosClient from './axiosClient';
import { useAuthStore } from '@/store/useAuthStore';
import type { NotificationPreferences, UserInfo } from '@/types/auth';

export interface UserProfileResponse {
  userId: number;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  role?: string;
  notificationPrefs?: NotificationPreferences;
  newToken?: string | null;
}

export interface UpdateProfilePayload {
  displayName: string;
  username: string;
  email: string;
  avatarUrl?: string | null;
  clearAvatar?: boolean;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

function syncStoreFromProfile(profile: UserProfileResponse): void {
  const store = useAuthStore.getState();
  const nextUser: UserInfo = {
    id: profile.userId,
    username: profile.username,
    displayName: profile.displayName || profile.username,
    email: profile.email,
    avatarUrl: profile.avatarUrl ?? null,
    role: profile.role ?? store.user?.role,
    notificationPrefs: profile.notificationPrefs ?? store.user?.notificationPrefs,
  };

  if (profile.newToken && profile.newToken.trim()) {
    store.setAuth(nextUser, profile.newToken.trim());
    return;
  }

  if (store.user) {
    store.patchUser(nextUser);
    return;
  }

  if (store.token) {
    store.setAuth(nextUser, store.token);
  }
}

const AVATAR_MAX_DIMENSION = 256;
const AVATAR_JPEG_QUALITY = 0.85;

/**
 * Cắt vuông chính giữa và nén ảnh đại diện về 256×256 JPEG (~15-30KB) trước khi tải lên
 * để tối ưu tốc độ, giảm dung lượng lưu trữ và giữ payload WebSocket luôn siêu nhẹ.
 */
async function compressAvatarForUpload(file: File): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return file;
  }
  if (file.type === 'image/gif' && file.size <= 80 * 1024) {
    return file;
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được ảnh đại diện'));
      el.src = objectUrl!;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return file;

    const cropSize = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - cropSize) / 2);
    const sy = Math.floor((srcH - cropSize) / 2);
    const outSize = Math.min(AVATAR_MAX_DIMENSION, cropSize);

    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outSize, outSize);
    ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, outSize, outSize);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', AVATAR_JPEG_QUALITY)
    );
    if (!blob || blob.size === 0) return file;
    if (blob.size >= file.size && file.size <= 120 * 1024) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export const userService = {
  getMe: async (): Promise<UserProfileResponse> => {
    const response = await axiosClient.get<UserProfileResponse>('/api/v1/users/me');
    const profile = response as unknown as UserProfileResponse;
    syncStoreFromProfile(profile);
    return profile;
  },

  updateProfile: async (payload: UpdateProfilePayload): Promise<UserProfileResponse> => {
    const response = await axiosClient.put<UserProfileResponse>('/api/v1/users/me', payload);
    const profile = response as unknown as UserProfileResponse;
    syncStoreFromProfile(profile);
    return profile;
  },

  uploadAvatar: async (file: File): Promise<UserProfileResponse> => {
    const optimizedFile = await compressAvatarForUpload(file);
    const formData = new FormData();
    formData.append('file', optimizedFile);
    const response = await axiosClient.post<UserProfileResponse>('/api/v1/users/me/avatar', formData);
    const profile = response as unknown as UserProfileResponse;
    syncStoreFromProfile(profile);
    return profile;
  },

  changePassword: async (payload: ChangePasswordPayload): Promise<{ message: string }> => {
    const response = await axiosClient.put<{ message: string }>('/api/v1/users/me/password', payload);
    return response as unknown as { message: string };
  },

  updateNotificationPrefs: async (prefs: NotificationPreferences): Promise<UserProfileResponse> => {
    const response = await axiosClient.put<UserProfileResponse>(
      '/api/v1/users/me/notification-preferences',
      prefs
    );
    const profile = response as unknown as UserProfileResponse;
    syncStoreFromProfile(profile);
    return profile;
  },

  deleteAccount: async (): Promise<{ message: string }> => {
    const response = await axiosClient.delete<{ message: string }>('/api/v1/users/me');
    return response as unknown as { message: string };
  },
};
