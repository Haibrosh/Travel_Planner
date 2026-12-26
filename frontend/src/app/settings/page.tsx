'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import Navbar from '@/components/layout/Navbar';
import AccountSettingsView from '@/components/settings/AccountSettingsView';
import { useAuthStore } from '@/store/useAuthStore';
import { clearClientSession } from '@/utils/sessionCleanup';

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, hydrateAuth, patchUser, logout } = useAuthStore();

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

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
            // TODO: nối API cập nhật hồ sơ khi BE có endpoint
            patchUser({ username: payload.username, email: payload.email });
          }}
          onUploadAvatar={async () => {
            // TODO: nối API upload avatar khi BE có endpoint
          }}
          onChangePassword={async () => {
            // TODO: nối API đổi mật khẩu khi BE có endpoint
          }}
          onDeleteAccount={async () => {
            // TODO: nối API xóa tài khoản khi BE có endpoint
            logout();
            clearClientSession(queryClient);
            router.replace('/login');
          }}
        />
      </main>
    </div>
  );
}
