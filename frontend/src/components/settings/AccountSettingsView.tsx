'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Camera,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  Trash2,
  User,
} from 'lucide-react';
import DeleteConfirmModal from '@/components/modals/DeleteConfirmModal';
import type { UserInfo } from '@/types/auth';

export type SettingsSectionKey =
  | 'account'
  | 'security'
  | 'notifications'
  | 'danger';

export interface ProfileUpdatePayload {
  displayName: string;
  username: string;
  email: string;
  avatarUrl?: string | null;
  clearAvatar?: boolean;
}

export interface PasswordChangePayload {
  currentPassword: string;
  newPassword: string;
}

export interface NotificationPrefsPayload {
  chatMessages: boolean;
  budgetUpdates: boolean;
  tripActivity: boolean;
}

export interface AccountSettingsViewProps {
  user: UserInfo | null;
  initialSection?: SettingsSectionKey;
  /** Slot nối API cập nhật hồ sơ (PUT/PATCH /api/v1/users/me) */
  onSaveProfile?: (payload: ProfileUpdatePayload) => Promise<void> | void;
  /** Slot nối API upload avatar (POST /api/v1/users/me/avatar) */
  onUploadAvatar?: (file: File) => Promise<string | void> | void;
  /** Slot nối API đổi mật khẩu (PUT/POST /api/v1/users/me/password) */
  onChangePassword?: (payload: PasswordChangePayload) => Promise<void> | void;
  /** Slot nối API lưu tùy chọn thông báo (nếu BE bổ sung sau) */
  onSaveNotificationPrefs?: (
    payload: NotificationPrefsPayload
  ) => Promise<void> | void;
  /** Slot nối API xóa tài khoản (DELETE /api/v1/users/me) */
  onDeleteAccount?: () => Promise<void> | void;
}

const NAV_ITEMS: {
  key: SettingsSectionKey;
  label: string;
  icon: React.ReactNode;
}[] = [
  { key: 'account', label: 'Tài khoản', icon: <User className="w-4 h-4" /> },
  {
    key: 'security',
    label: 'Bảo mật',
    icon: <KeyRound className="w-4 h-4" />,
  },
  {
    key: 'notifications',
    label: 'Thông báo',
    icon: <Bell className="w-4 h-4" />,
  },
  {
    key: 'danger',
    label: 'Xóa tài khoản',
    icon: <ShieldAlert className="w-4 h-4" />,
  },
];

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeErr = err as {
      userMessage?: string;
      response?: { data?: { message?: string; errors?: Record<string, string> } };
      message?: string;
    };
    if (maybeErr.userMessage) return maybeErr.userMessage;
    const serverMsg = maybeErr.response?.data?.message;
    if (serverMsg && typeof serverMsg === 'string') return serverMsg;
    const fieldErrors = maybeErr.response?.data?.errors;
    if (fieldErrors && typeof fieldErrors === 'object') {
      const firstErr = Object.values(fieldErrors)[0];
      if (firstErr) return firstErr;
    }
  }
  return fallback;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({
  user,
  initialSection = 'account',
  onSaveProfile,
  onUploadAvatar,
  onChangePassword,
  onSaveNotificationPrefs,
  onDeleteAccount,
}) => {
  const [activeSection, setActiveSection] =
    useState<SettingsSectionKey>(initialSection);

  const [displayName, setDisplayName] = useState(
    user?.displayName || user?.username || ''
  );
  const [username, setUsername] = useState(user?.username ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    user?.avatarUrl ?? null
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefsPayload>(
    user?.notificationPrefs ?? {
      chatMessages: true,
      budgetUpdates: true,
      tripActivity: true,
    }
  );

  const prefsKey = user?.notificationPrefs
    ? `${user.notificationPrefs.chatMessages}-${user.notificationPrefs.budgetUpdates}-${user.notificationPrefs.tripActivity}`
    : 'default';
  const currentUserKey = `${user?.username ?? ''}|${user?.displayName ?? ''}|${user?.email ?? ''}|${user?.avatarUrl ?? ''}|${prefsKey}`;
  const [prevUserKey, setPrevUserKey] = useState(currentUserKey);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarObjectUrlRef = useRef<string | null>(null);

  const revokeLocalAvatarUrl = () => {
    if (avatarObjectUrlRef.current) {
      URL.revokeObjectURL(avatarObjectUrlRef.current);
      avatarObjectUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeLocalAvatarUrl();
    };
  }, []);

  if (currentUserKey !== prevUserKey) {
    setPrevUserKey(currentUserKey);
    setDisplayName(user?.displayName || user?.username || '');
    setUsername(user?.username ?? '');
    setEmail(user?.email ?? '');
    setAvatarPreview(user?.avatarUrl ?? null);
    if (user?.notificationPrefs) {
      setNotifPrefs(user.notificationPrefs);
    }
  }

  const initialLetter = (displayName || username || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    revokeLocalAvatarUrl();
    const localUrl = URL.createObjectURL(file);
    avatarObjectUrlRef.current = localUrl;
    setAvatarPreview(localUrl);

    if (onUploadAvatar) {
      try {
        setIsSaving(true);
        const uploadedUrl = await onUploadAvatar(file);
        if (typeof uploadedUrl === 'string' && uploadedUrl.trim()) {
          revokeLocalAvatarUrl();
          setAvatarPreview(uploadedUrl.trim());
        }
        setFeedback({ type: 'success', text: 'Đã cập nhật ảnh đại diện.' });
      } catch (err) {
        revokeLocalAvatarUrl();
        setAvatarPreview(user?.avatarUrl ?? null);
        setFeedback({
          type: 'error',
          text: extractApiErrorMessage(
            err,
            'Không thể tải ảnh đại diện lên máy chủ.'
          ),
        });
      } finally {
        setIsSaving(false);
      }
    }
    e.target.value = '';
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!username.trim() || !email.trim()) {
      setFeedback({
        type: 'error',
        text: 'Vui lòng nhập đầy đủ tên người dùng và email.',
      });
      return;
    }

    try {
      setIsSaving(true);
      if (onSaveProfile) {
        await onSaveProfile({
          displayName: displayName.trim() || username.trim(),
          username: username.trim(),
          email: email.trim(),
          avatarUrl: avatarPreview,
          clearAvatar: avatarPreview === null && Boolean(user?.avatarUrl),
        });
      }
      setFeedback({
        type: 'success',
        text: 'Đã lưu thông tin tài khoản.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(
          err,
          'Không thể lưu thông tin tài khoản.'
        ),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!currentPassword || newPassword.length < 6) {
      setFeedback({
        type: 'error',
        text: 'Mật khẩu mới cần tối thiểu 6 ký tự.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'error',
        text: 'Mật khẩu xác nhận không khớp.',
      });
      return;
    }

    try {
      setIsSaving(true);
      if (onChangePassword) {
        await onChangePassword({ currentPassword, newPassword });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'success', text: 'Đã đổi mật khẩu thành công.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(
          err,
          'Không thể đổi mật khẩu. Kiểm tra lại mật khẩu hiện tại.'
        ),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleNotifSave = async () => {
    setFeedback(null);
    try {
      setIsSaving(true);
      if (onSaveNotificationPrefs) {
        await onSaveNotificationPrefs(notifPrefs);
      }
      setFeedback({
        type: 'success',
        text: 'Đã lưu tùy chọn thông báo cho tài khoản.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(
          err,
          'Không thể lưu tùy chọn thông báo.'
        ),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setFeedback(null);
    try {
      setIsDeleting(true);
      if (onDeleteAccount) {
        await onDeleteAccount();
      }
    } catch (err) {
      setIsDeleteModalOpen(false);
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(
          err,
          'Không thể xóa tài khoản lúc này. Vui lòng thử lại.'
        ),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="mx-auto w-full max-w-5xl px-4 sm:px-8 py-8 sm:py-12"
    >
      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1F1A24] mb-6 sm:mb-8">
        Cài đặt
      </h1>

      <div className="flex flex-col md:flex-row gap-8 md:gap-12 items-start">
        {/* Sidebar kiểu Wanderlog */}
        <aside className="w-full md:w-52 shrink-0 flex md:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.key;
            const isDanger = item.key === 'danger';
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveSection(item.key);
                  setFeedback(null);
                }}
                className={`shrink-0 flex items-center gap-2.5 px-3 py-2.5 text-sm font-bold rounded-xl md:rounded-none md:border-l-2 transition-colors cursor-pointer text-left ${
                  isActive
                    ? isDanger
                      ? 'text-rose-600 bg-rose-50/70 md:bg-transparent md:border-rose-600'
                      : 'text-[#C84662] bg-[#FDF2F4] md:bg-transparent md:border-[#C84662]'
                    : isDanger
                      ? 'text-rose-600/80 hover:text-rose-700 hover:bg-rose-50/50 md:border-transparent'
                      : 'text-[#1F1A24]/80 hover:text-[#1F1A24] hover:bg-white/70 md:border-transparent'
                }`}
              >
                {item.icon}
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Nội dung chính */}
        <section className="flex-1 w-full min-w-0 space-y-5">
          {feedback && (
            <div
              className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {activeSection === 'account' && (
            <form
              onSubmit={handleProfileSubmit}
              className="rounded-3xl border border-[#EFE7E9] bg-white p-5 sm:p-8 space-y-6 pastel-shadow"
            >
              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Ảnh đại diện"
                      className="w-20 h-20 rounded-full object-cover border-2 border-[#EFE7E9]"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-[#C84662] text-white text-2xl font-extrabold flex items-center justify-center">
                      {initialLetter}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Đổi ảnh đại diện"
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#1F1A24] text-white flex items-center justify-center shadow-md hover:bg-[#C84662] transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                </div>

                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-[#1F1A24]">
                    Thông tin tài khoản
                  </h2>
                  <p className="text-xs text-[#5A5263] mt-0.5">
                    Ảnh đại diện, tên hiển thị và email dùng cho lịch trình nhóm.
                  </p>
                  {avatarPreview && (
                    <button
                      type="button"
                      onClick={() => setAvatarPreview(null)}
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Gỡ ảnh đã chọn
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4 max-w-xl">
                <label className="block rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9]/60 px-4 py-3 focus-within:border-[#C84662] focus-within:bg-white transition-colors">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5A5263]">
                    Họ và tên
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Tên hiển thị"
                    className="mt-1 w-full bg-transparent text-sm font-semibold text-[#1F1A24] focus:outline-none"
                  />
                </label>

                <label className="block rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9]/60 px-4 py-3 focus-within:border-[#C84662] focus-within:bg-white transition-colors">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5A5263]">
                    Tên đăng nhập
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ten_dang_nhap"
                    className="mt-1 w-full bg-transparent text-sm font-semibold text-[#1F1A24] focus:outline-none"
                  />
                </label>

                <label className="block rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9]/60 px-4 py-3 focus-within:border-[#C84662] focus-within:bg-white transition-colors">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5A5263]">
                    <Mail className="w-3.5 h-3.5" />
                    Email
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="mt-1 w-full bg-transparent text-sm font-semibold text-[#1F1A24] focus:outline-none"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="rounded-full bg-[#C84662] hover:bg-[#AD354F] disabled:opacity-60 px-7 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </form>
          )}

          {activeSection === 'security' && (
            <form
              onSubmit={handlePasswordSubmit}
              className="rounded-3xl border border-[#EFE7E9] bg-white p-5 sm:p-8 space-y-5 pastel-shadow"
            >
              <div>
                <h2 className="text-base font-extrabold text-[#1F1A24] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#C84662]" />
                  Đổi mật khẩu
                </h2>
                <p className="text-xs text-[#5A5263] mt-0.5">
                  Sử dụng mật khẩu tối thiểu 6 ký tự để bảo vệ tài khoản của bạn.
                </p>
              </div>

              <div className="space-y-3.5 max-w-xl">
                <label className="block rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9]/60 px-4 py-3">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5A5263]">
                    Mật khẩu hiện tại
                  </span>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1 w-full bg-transparent text-sm font-semibold text-[#1F1A24] focus:outline-none"
                  />
                </label>

                <label className="block rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9]/60 px-4 py-3">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5A5263]">
                    Mật khẩu mới
                  </span>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 w-full bg-transparent text-sm font-semibold text-[#1F1A24] focus:outline-none"
                  />
                </label>

                <label className="block rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9]/60 px-4 py-3">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5A5263]">
                    Xác nhận mật khẩu mới
                  </span>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full bg-transparent text-sm font-semibold text-[#1F1A24] focus:outline-none"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="rounded-full bg-[#C84662] hover:bg-[#AD354F] disabled:opacity-60 px-7 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                {isSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </button>
            </form>
          )}

          {activeSection === 'notifications' && (
            <div className="rounded-3xl border border-[#EFE7E9] bg-white p-5 sm:p-8 space-y-5 pastel-shadow">
              <div>
                <h2 className="text-base font-extrabold text-[#1F1A24]">
                  Tùy chọn thông báo
                </h2>
                <p className="text-xs text-[#5A5263] mt-0.5">
                  Đồng bộ theo các nhóm thông báo hiện có của chuyến đi.
                </p>
              </div>

              <div className="divide-y divide-[#EFE7E9] rounded-2xl border border-[#EFE7E9]">
                {[
                  {
                    key: 'chatMessages' as const,
                    title: 'Tin nhắn & bình chọn nhóm',
                    desc: 'Thông báo khi có tin nhắn mới hoặc bình chọn được mở.',
                  },
                  {
                    key: 'budgetUpdates' as const,
                    title: 'Chi phí & thanh toán công nợ',
                    desc: 'Thông báo khi thêm/sửa khoản chi hoặc xác nhận trả nợ.',
                  },
                  {
                    key: 'tripActivity' as const,
                    title: 'Lịch trình & thành viên',
                    desc: 'Thông báo thay đổi điểm đến, ngày đi hoặc thành viên mới.',
                  },
                ].map((row) => (
                  <label
                    key={row.key}
                    className="flex items-center justify-between gap-4 px-4 py-3.5 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#1F1A24]">
                        {row.title}
                      </p>
                      <p className="text-xs text-[#5A5263]">{row.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifPrefs[row.key]}
                      onChange={(e) =>
                        setNotifPrefs((prev) => ({
                          ...prev,
                          [row.key]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[#C84662] cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              <button
                type="button"
                disabled={isSaving}
                onClick={handleNotifSave}
                className="rounded-full bg-[#C84662] hover:bg-[#AD354F] disabled:opacity-60 px-7 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                Lưu tùy chọn
              </button>
            </div>
          )}

          {activeSection === 'danger' && (
            <div className="rounded-3xl border border-rose-200 bg-white p-5 sm:p-8 space-y-4">
              <h2 className="text-base font-extrabold text-rose-700">
                Xóa tài khoản
              </h2>
              <p className="text-sm text-[#5A5263]">
                Xóa vĩnh viễn tài khoản và các dữ liệu liên quan. Hành động này
                không thể hoàn tác.
              </p>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 px-5 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Xóa tài khoản
              </button>
            </div>
          )}
        </section>
      </div>

      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDeleteAccount}
        title="XÁC NHẬN XÓA TÀI KHOẢN"
        description={`Bạn có chắc muốn xóa tài khoản @${username || 'user'}?`}
        warningText="Toàn bộ phiên đăng nhập sẽ kết thúc và không thể khôi phục."
        confirmLabel="Xóa tài khoản"
        isLoading={isDeleting}
      />
    </div>
  );
};

export default AccountSettingsView;
