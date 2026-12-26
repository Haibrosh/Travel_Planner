'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { clearClientSession } from '@/utils/sessionCleanup';
import BrandLogo from '@/components/layout/BrandLogo';
import UserAvatar from '@/components/ui/UserAvatar';
import { userService } from '@/services/user.service';
import {
  Bell,
  CheckCheck,
  Compass,
  LogOut,
  MessageSquare,
  Plus,
  Sparkles,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useTripUiStore, type TripTab } from '@/store/useTripUiStore';
import { useCollabUiStore, type CollabSectionTab } from '@/store/useCollabUiStore';
import { useFriendRequestsQuery } from '@/hooks/useFriends';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationRealtime,
  useNotificationsQuery,
} from '@/hooks/useNotifications';

export type NavTabType = 'trips' | 'explore';

export interface NavbarNotificationItem {
  id: string | number;
  title: string;
  description: string;
  timeLabel: string;
  unread?: boolean;
  href?: string;
  type?: 'chat' | 'budget' | 'trip';
  actorAvatarUrl?: string | null;
  actorName?: string | null;
  targetTab?: TripTab;
  targetCollabSection?: CollabSectionTab;
}

export interface NavbarProps {
  activeTab?: NavTabType;
  onTabChange?: (tab: NavTabType) => void;
  onNotificationClick?: () => void;
  onUserClick?: () => void;
  onLogoClick?: () => void;
  onOpenCreateTrip?: () => void;
  notifications?: NavbarNotificationItem[];
  unreadCount?: number;
  forceAuthenticated?: boolean;
}

const DEFAULT_PREVIEW_NOTIFICATIONS: NavbarNotificationItem[] = [
  {
    id: 'n-1',
    title: 'Tin nhắn mới trong nhóm Đà Lạt',
    description: '@minhanh vừa gửi ảnh homestay & lịch trình ngày 2.',
    timeLabel: '5 phút trước',
    unread: true,
    href: '/my-trips',
    type: 'chat',
    targetCollabSection: 'chat',
  },
  {
    id: 'n-2',
    title: 'Cập nhật chia tiền chuyến đi',
    description: '@quocdat vừa thêm khoản chi "Ăn tối hải sản" 900.000đ.',
    timeLabel: '32 phút trước',
    unread: true,
    href: '/my-trips',
    type: 'budget',
  },
  {
    id: 'n-3',
    title: 'Bình chọn mới đã được mở',
    description: 'Chốt giờ xuất phát sáng mai lúc 06:30 hay 07:00?',
    timeLabel: '2 giờ trước',
    unread: false,
    href: '/my-trips',
    type: 'trip',
  },
];

const emptySubscribe = () => () => {};

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  onNotificationClick,
  onUserClick,
  onLogoClick,
  onOpenCreateTrip,
  notifications,
  unreadCount,
  forceAuthenticated = false,
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, logout, hydrateAuth } = useAuthStore();
  const setActiveWorkspaceTab = useTripUiStore((s) => s.setActiveTab);
  const setActiveCollabSection = useCollabUiStore((s) => s.setActiveSection);

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [readPreviewIds, setReadPreviewIds] = useState<Record<string, boolean>>(
    {}
  );
  const notifContainerRef = useRef<HTMLDivElement | null>(null);

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isRealNotifMode =
    notifications === undefined && isHydrated && isAuthenticated;

  const realNotifsQuery = useNotificationsQuery({
    enabled: isRealNotifMode,
  });
  const friendRequestsQuery = useFriendRequestsQuery(
    isHydrated && isAuthenticated
  );
  const incomingFriendRequestsCount =
    friendRequestsQuery.data?.incoming.length ?? 0;
  useNotificationRealtime(isRealNotifMode);
  const markNotifReadMutation = useMarkNotificationReadMutation();
  const markAllNotifsReadMutation = useMarkAllNotificationsReadMutation();

  const profileHydratedRef = useRef(false);

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

  useEffect(() => {
    if (!isHydrated || !isAuthenticated || profileHydratedRef.current) return;
    if (user?.avatarUrl === undefined || user?.displayName === undefined) {
      profileHydratedRef.current = true;
      userService.getMe().catch(() => {});
    }
  }, [isHydrated, isAuthenticated, user?.avatarUrl, user?.displayName]);

  useEffect(() => {
    if (!isNotifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setIsNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isNotifOpen]);

  const mappedRealNotifs: NavbarNotificationItem[] = useMemo(() => {
    if (!isRealNotifMode) return [];
    const items = realNotifsQuery.data?.items ?? [];
    return items.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.message,
      timeLabel: item.timeLabel,
      unread: !item.isRead,
      href:
        item.tripId !== null ? `/trips/${item.tripId}` : '/my-trips',
      type: item.uiCategory,
      actorAvatarUrl: item.actorAvatarUrl,
      actorName: item.actorName,
      targetTab: item.targetTab,
      targetCollabSection: item.targetCollabSection,
    }));
  }, [isRealNotifMode, realNotifsQuery.data?.items]);

  const activeNotifs: NavbarNotificationItem[] = useMemo(() => {
    if (notifications !== undefined) {
      return notifications.map((n) =>
        readPreviewIds[String(n.id)] ? { ...n, unread: false } : n
      );
    }
    if (isRealNotifMode) {
      return mappedRealNotifs;
    }
    if (forceAuthenticated) {
      return DEFAULT_PREVIEW_NOTIFICATIONS.map((n) =>
        readPreviewIds[String(n.id)] ? { ...n, unread: false } : n
      );
    }
    return [];
  }, [
    notifications,
    readPreviewIds,
    isRealNotifMode,
    mappedRealNotifs,
    forceAuthenticated,
  ]);

  const computedUnread =
    unreadCount !== undefined
      ? unreadCount
      : isRealNotifMode
        ? (realNotifsQuery.data?.totalUnread ?? 0)
        : activeNotifs.filter((item) => item.unread).length;

  const resolvedActiveTab: NavTabType | undefined =
    activeTab ??
    (pathname?.startsWith('/my-trips') || pathname?.startsWith('/trips')
      ? 'trips'
      : pathname?.startsWith('/explore')
        ? 'explore'
        : undefined);

  const userName = user?.displayName || user?.username || 'trivien';
  const userAvatarUrl = user?.avatarUrl || null;

  const handleSelectTab = (tab: NavTabType) => {
    if (onTabChange) {
      onTabChange(tab);
      if (tab === 'trips' && !pathname?.startsWith('/my-trips')) {
        router.push('/my-trips');
      } else if (tab === 'explore' && !pathname?.startsWith('/explore')) {
        router.push('/explore');
      }
      return;
    }
    router.push(tab === 'trips' ? '/my-trips' : '/explore');
  };

  const handleLogoClick = () => {
    if (onLogoClick) {
      onLogoClick();
    } else {
      router.push('/');
    }
  };

  const handleLogout = () => {
    setIsNotifOpen(false);
    logout();
    clearClientSession(queryClient);
    router.replace('/login');
  };

  const handleToggleNotifDropdown = () => {
    setIsNotifOpen((prev) => !prev);
    onNotificationClick?.();
  };

  const handleMarkAllRead = () => {
    if (isRealNotifMode) {
      markAllNotifsReadMutation.mutate();
      return;
    }
    const nextMap: Record<string, boolean> = { ...readPreviewIds };
    activeNotifs.forEach((n) => {
      nextMap[String(n.id)] = true;
    });
    setReadPreviewIds(nextMap);
  };

  const handleClickNotifItem = (item: NavbarNotificationItem) => {
    if (isRealNotifMode) {
      if (item.unread) {
        markNotifReadMutation.mutate(item.id);
      }
    } else {
      setReadPreviewIds((prev) => ({ ...prev, [String(item.id)]: true }));
    }

    if (item.targetTab) {
      setActiveWorkspaceTab(item.targetTab);
    }

    if (item.targetTab === 'collab' || item.type === 'chat') {
      setActiveCollabSection(
        item.targetCollabSection ?? (item.type === 'chat' ? 'chat' : 'members')
      );
    }

    setIsNotifOpen(false);
    if (item.href) {
      router.push(item.href);
    }
  };

  const renderNotifIcon = (type?: NavbarNotificationItem['type']) => {
    if (type === 'chat') {
      return <MessageSquare className="w-3.5 h-3.5 text-[#C84662]" />;
    }
    if (type === 'budget') {
      return <Wallet className="w-3.5 h-3.5 text-amber-600" />;
    }
    return <Sparkles className="w-3.5 h-3.5 text-[#C84662]" />;
  };

  return (
    <header
      data-ui="app-navbar"
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, sans-serif" }}
      className="w-full bg-white/95 backdrop-blur-xs sticky top-0 z-50 select-none"
    >
      <div className="relative w-full max-w-[1440px] h-[76px] mx-auto px-4 sm:px-8 lg:px-12 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-3">
        {/* Cụm 1: Logo & Tên Travel Planner */}
        <button
          type="button"
          onClick={handleLogoClick}
          className="flex items-center justify-self-start cursor-pointer z-10 text-left group"
        >
          <BrandLogo size="md" />
        </button>

        {/* Cụm 2: Navigation Switcher (Desktop - căn chính giữa bằng CSS Grid 1fr auto 1fr, không lệch và không đè nút bên phải) */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex justify-self-center shrink-0 items-center w-[260px] lg:w-[300px] h-[46px] p-1.5 bg-[#F4EFF1] rounded-[14px]"
        >
          <button
            type="button"
            onClick={() => handleSelectTab('trips')}
            style={
              resolvedActiveTab === 'trips'
                ? { boxShadow: '0px 4px 10px rgba(15, 23, 42, 0.08)' }
                : undefined
            }
            className={`flex-1 h-[36px] rounded-[11px] flex items-center justify-center gap-2 text-[14px] tracking-normal transition-all cursor-pointer ${
              resolvedActiveTab === 'trips'
                ? 'bg-white text-[#1F1A24] font-bold'
                : 'text-[#5A5263] font-semibold hover:text-[#1F1A24]'
            }`}
          >
            <Ticket className="w-4 h-4 stroke-[2.2]" />
            <span>Chuyến đi</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('explore')}
            style={
              resolvedActiveTab === 'explore'
                ? { boxShadow: '0px 4px 10px rgba(15, 23, 42, 0.08)' }
                : undefined
            }
            className={`flex-1 h-[36px] rounded-[11px] flex items-center justify-center gap-2 text-[14px] tracking-normal transition-all cursor-pointer ${
              resolvedActiveTab === 'explore'
                ? 'bg-white text-[#1F1A24] font-bold'
                : 'text-[#5A5263] font-semibold hover:text-[#1F1A24]'
            }`}
          >
            <Compass className="w-4 h-4 stroke-[2.2]" />
            <span>Khám phá</span>
          </button>
        </nav>

        {/* Cụm 3: Hành động + Chuông thông báo + Profile / Auth */}
        <div className="flex items-center justify-self-end gap-2 sm:gap-3.5 z-10">
          {onOpenCreateTrip && (
            <button
              type="button"
              onClick={onOpenCreateTrip}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] text-[13px] font-bold text-white transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Tạo chuyến đi</span>
            </button>
          )}

          {isHydrated && (isAuthenticated || forceAuthenticated) ? (
            <>
              {/* Nút Bạn bè + Badge lời mời kết bạn */}
              <Link
                href="/friends"
                title="Bạn bè đồng hành"
                aria-label="Bạn bè đồng hành"
                className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors ${
                  pathname?.startsWith('/friends')
                    ? 'bg-[#FDF2F4] text-[#C84662]'
                    : 'text-[#5A5263] hover:text-[#1F1A24] hover:bg-slate-100'
                }`}
              >
                <Users className="w-[19px] h-[19px] stroke-[2.1]" />
                {incomingFriendRequestsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C84662] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums ring-2 ring-white">
                    {incomingFriendRequestsCount > 99
                      ? '99+'
                      : incomingFriendRequestsCount}
                  </span>
                )}
              </Link>

              {/* Chuông thông báo + Dropdown */}
              <div ref={notifContainerRef} className="relative">
                <button
                  type="button"
                  onClick={handleToggleNotifDropdown}
                  className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isNotifOpen
                      ? 'bg-[#FDF2F4] text-[#C84662]'
                      : 'text-[#5A5263] hover:text-[#1F1A24] hover:bg-slate-100'
                  }`}
                  title="Thông báo"
                  aria-label="Thông báo"
                  aria-expanded={isNotifOpen}
                >
                  <Bell className="w-[20px] h-[20px] stroke-[2.1]" />
                  {computedUnread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums ring-2 ring-white">
                      {computedUnread > 99 ? '99+' : computedUnread}
                    </span>
                  )}
                </button>

                {isNotifOpen && (
                  <div className="fixed left-3 right-3 top-[76px] w-auto sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-2xl border border-[#EFE7E9] bg-white shadow-xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between gap-2 border-b border-[#EFE7E9]/70 px-4 py-3 bg-slate-50/60">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-[#1F1A24]">
                          Thông báo
                        </span>
                        {computedUnread > 0 && (
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600 tabular-nums">
                            {computedUnread} chưa đọc
                          </span>
                        )}
                      </div>

                      {computedUnread > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C84662] hover:text-[#AD354F] cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>Đọc tất cả</span>
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-[#EFE7E9]/70">
                      {activeNotifs.length === 0 ? (
                        <div className="py-8 px-4 text-center">
                          <p className="text-xs font-bold text-[#5A5263]">
                            Chưa có thông báo mới
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Hoạt động từ chat nhóm, chia tiền và lịch trình sẽ xuất hiện tại đây.
                          </p>
                        </div>
                      ) : (
                        activeNotifs.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleClickNotifItem(item)}
                            className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                              item.unread
                                ? 'bg-[#FDF2F4]/40 hover:bg-[#FDF2F4]/80'
                                : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="relative mt-0.5 shrink-0">
                              {item.actorAvatarUrl ? (
                                <>
                                  <UserAvatar
                                    name={item.actorName || item.title}
                                    avatarUrl={item.actorAvatarUrl}
                                    sizeClassName="h-8 w-8 text-xs"
                                    className="border border-[#EFE7E9]"
                                  />
                                  <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-[#EFE7E9]">
                                    {renderNotifIcon(item.type)}
                                  </span>
                                </>
                              ) : (
                                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100">
                                  {renderNotifIcon(item.type)}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-extrabold text-[#1F1A24] leading-snug">
                                  {item.title}
                                </p>
                                {item.unread && (
                                  <span className="mt-1 h-2 w-2 rounded-full bg-[#C84662] shrink-0" />
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#5A5263] line-clamp-2 leading-relaxed">
                                {item.description}
                              </p>
                              <p className="mt-1 text-[10px] font-semibold text-slate-400">
                                {item.timeLabel}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  onUserClick ? onUserClick() : router.push('/settings')
                }
                className="flex items-center gap-2.5 cursor-pointer rounded-full pr-1 hover:opacity-90 transition-opacity"
                title="Cài đặt tài khoản"
              >
                <UserAvatar
                  name={userName}
                  avatarUrl={userAvatarUrl}
                  sizeClassName="w-[38px] h-[38px] text-[14px]"
                  fallbackClassName="bg-[#C84662] text-white font-extrabold"
                  className="border-2 border-white shadow-xs"
                  singleCharInitial
                />
                <span className="text-[14px] font-bold text-[#1F1A24] hidden sm:inline-block max-w-[140px] truncate">
                  {userName}
                </span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-white px-2.5 py-2 text-xs font-semibold text-[#5A5263] hover:bg-slate-50 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer"
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Đăng xuất</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex h-9 items-center justify-center rounded-xl bg-[#F4EFF1] hover:bg-[#EAE2E5] px-3.5 text-[13px] font-bold text-[#1F1A24] transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex h-9 items-center justify-center rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-3.5 text-[13px] font-bold text-white transition-colors"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Thanh chuyển nhanh trên Mobile (< md) */}
      <div className="flex md:hidden bg-[#F7F5F3] px-4 py-1.5 gap-2">
        <button
          type="button"
          onClick={() => handleSelectTab('trips')}
          className={`flex-1 h-9 rounded-lg flex items-center justify-center gap-1.5 text-[13px] font-bold transition-colors cursor-pointer ${
            resolvedActiveTab === 'trips'
              ? 'bg-white text-[#1F1A24]'
              : 'text-[#5A5263]'
          }`}
        >
          <Ticket className="w-3.5 h-3.5" />
          <span>Chuyến đi</span>
        </button>
        <button
          type="button"
          onClick={() => handleSelectTab('explore')}
          className={`flex-1 h-9 rounded-lg flex items-center justify-center gap-1.5 text-[13px] font-bold transition-colors cursor-pointer ${
            resolvedActiveTab === 'explore'
              ? 'bg-white text-[#1F1A24]'
              : 'text-[#5A5263]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Khám phá</span>
        </button>
      </div>
    </header>
  );
};

export default Navbar;
