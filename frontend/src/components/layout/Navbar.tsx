'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { clearClientSession } from '@/utils/sessionCleanup';
import {
  Bell,
  CheckCheck,
  Compass,
  LogOut,
  MessageSquare,
  Plus,
  Sparkles,
  Ticket,
  Wallet,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useTripUiStore, type TripTab } from '@/store/useTripUiStore';
import { useCollabUiStore, type CollabSectionTab } from '@/store/useCollabUiStore';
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
  useNotificationRealtime(isRealNotifMode);
  const markNotifReadMutation = useMarkNotificationReadMutation();
  const markAllNotifsReadMutation = useMarkAllNotificationsReadMutation();

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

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

  const userName = user?.username || 'trivien';
  const userAvatarBg = '#C84662';
  const userInitial = userName.charAt(0).toUpperCase();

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
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, sans-serif" }}
      className="w-full bg-white border-b border-[#EFE7E9] sticky top-0 z-50 select-none"
    >
      <div className="relative w-full max-w-[1440px] h-[76px] mx-auto px-4 sm:px-8 lg:px-12 flex items-center justify-between gap-3">
        {/* Cụm 1: Logo & Tên TravelSync */}
        <button
          type="button"
          onClick={handleLogoClick}
          className="flex items-center gap-3 cursor-pointer z-10 text-left group"
        >
          <div className="w-9 h-9 rounded-[10px] bg-[#C84662] group-hover:bg-[#AD354F] transition-colors flex items-center justify-center shadow-xs shrink-0">
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="text-white"
            >
              <path
                d="M3.5 10.5L16.5 4.5L10.5 16.5L9.2 11.8L3.5 10.5Z"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="text-[20px] font-extrabold tracking-tight text-[#1F1A24]">
            TravelSync
          </span>
        </button>

        {/* Cụm 2: Navigation Switcher (Desktop - dùng flex thay cho absolute để không bao giờ bị nút Tạo chuyến đi che khuất) */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex shrink-0 items-center w-[250px] lg:w-[300px] h-[46px] p-1.5 bg-[#5A5263]/[0.06] border border-[#EFE7E9] rounded-[14px]"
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
        <div className="flex items-center gap-2 sm:gap-3.5 z-10">
          {onOpenCreateTrip && (
            <button
              type="button"
              onClick={onOpenCreateTrip}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Tạo chuyến đi</span>
            </button>
          )}

          {isHydrated && (isAuthenticated || forceAuthenticated) ? (
            <>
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
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                              {renderNotifIcon(item.type)}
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
                  onUserClick ? onUserClick() : router.push('/my-trips')
                }
                className="flex items-center gap-2.5 cursor-pointer rounded-full pr-1 hover:opacity-90 transition-opacity"
                title="Đi tới Chuyến đi của tôi"
              >
                <div
                  style={{ backgroundColor: userAvatarBg }}
                  className="w-[38px] h-[38px] rounded-full border-2 border-white flex items-center justify-center text-[14px] font-extrabold text-white shadow-xs"
                >
                  {userInitial}
                </div>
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
                className="inline-flex h-9 items-center justify-center rounded-xl border border-[#EFE7E9] bg-white px-3.5 text-xs font-bold text-[#1F1A24] hover:bg-slate-50 transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex h-9 items-center justify-center rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-3.5 text-xs font-bold text-white shadow-xs transition-colors"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Thanh chuyển nhanh trên Mobile (< md) */}
      <div className="flex md:hidden border-t border-[#EFE7E9] bg-[#FCFBF9] px-4 py-1.5 gap-2">
        <button
          type="button"
          onClick={() => handleSelectTab('trips')}
          className={`flex-1 h-9 rounded-lg flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
            resolvedActiveTab === 'trips'
              ? 'bg-white text-[#1F1A24] shadow-xs'
              : 'text-[#5A5263]'
          }`}
        >
          <Ticket className="w-3.5 h-3.5" />
          <span>Chuyến đi</span>
        </button>
        <button
          type="button"
          onClick={() => handleSelectTab('explore')}
          className={`flex-1 h-9 rounded-lg flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
            resolvedActiveTab === 'explore'
              ? 'bg-white text-[#1F1A24] shadow-xs'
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
