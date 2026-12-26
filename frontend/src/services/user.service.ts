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
    const formData = new FormData();
    formData.append('file', file);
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
