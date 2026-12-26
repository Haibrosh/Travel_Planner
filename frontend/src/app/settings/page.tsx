'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import Navbar from '@/components/layout/Navbar';
import AccountSettingsView from '@/components/settings/AccountSettingsView';
import { useAuthStore } from '@/store/useAuthStore';
import { authService } from '@/services/auth.service';
import { userService } from '@/services/user.service';
import { clearClientSession } from '@/utils/sessionCleanup';

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, hydrateAuth, logout } = useAuthStore();

  useEffect(() => {
    hydrateAuth();
    const token = authService.getToken();
    if (!token) {
      router.replace('/login?redirect=/settings');
      return;
    }
    userService.getMe().catch(() => {
      // axiosClient tự xử lý 401 hoặc trạng thái mất mạng tạm thời
    });
  }, [hydrateAuth, router]);

  return (
    <div className="min-h-screen flex flex-col bg-bloom-page text-[#1F1A24]">
      <Navbar
        onUserClick={() => router.push('/settings')}
        onLogoClick={() => router.push('/')}
      />
      <main className="flex-1">
        <AccountSettingsView
          user={user}
          onSaveProfile={async (payload) => {
            await userService.updateProfile(payload);
            void queryClient.invalidateQueries({ queryKey: ['collaborators'] });
            void queryClient.invalidateQueries({ queryKey: ['collab'] });
            void queryClient.invalidateQueries({ queryKey: ['budget'] });
            void queryClient.invalidateQueries({ queryKey: ['friends'] });
            void queryClient.invalidateQueries({ queryKey: ['notifications'] });
          }}
          onUploadAvatar={async (file) => {
            const updated = await userService.uploadAvatar(file);
            void queryClient.invalidateQueries({ queryKey: ['collaborators'] });
            void queryClient.invalidateQueries({ queryKey: ['collab'] });
            void queryClient.invalidateQueries({ queryKey: ['budget'] });
            void queryClient.invalidateQueries({ queryKey: ['friends'] });
            void queryClient.invalidateQueries({ queryKey: ['notifications'] });
            return updated.avatarUrl ?? undefined;
          }}
          onChangePassword={async (payload) => {
            await userService.changePassword(payload);
          }}
          onSaveNotificationPrefs={async (prefs) => {
            await userService.updateNotificationPrefs(prefs);
          }}
          onDeleteAccount={async () => {
            await userService.deleteAccount();
            logout();
            clearClientSession(queryClient);
            router.replace('/login');
          }}
        />
      </main>
    </div>
  );
}
