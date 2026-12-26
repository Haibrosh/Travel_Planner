'use client';

import { use, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarRange,
  CheckSquare,
  FileDown,
  MapPin,
  Radio,
  Share2,
  Sparkles,
  Users,
  Wallet,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useTrip } from '@/hooks/useTrips';
import { useTripRealtime } from '@/hooks/useTripRealtime';
import { useCollaboratorsQuery } from '@/hooks/useCollaborators';
import { useMarkTripNotificationsReadMutation } from '@/hooks/useNotifications';
import { notificationService } from '@/services/notification.service';
import { useTripUiStore, type TripTab } from '@/store/useTripUiStore';
import { useCollabUiStore } from '@/store/useCollabUiStore';
import { useAuthStore } from '@/store/useAuthStore';
import { userService } from '@/services/user.service';
import UserAvatar from '@/components/ui/UserAvatar';
import ItineraryTab from '@/components/trips/workspace/ItineraryTab';
import BudgetTab from '@/components/trips/workspace/BudgetTab';
import ChecklistTab from '@/components/trips/workspace/ChecklistTab';
import CollabTab from '@/components/trips/workspace/CollabTab';
import TripPdfExportModal from '@/components/trip-workspace/TripPdfExportModal';
import TripWrappedModal from '@/components/trip-workspace/TripWrappedModal';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function TripWorkspacePage({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const { data: trip, isLoading, isError, error } = useTrip(id);
  const activeTab = useTripUiStore((s) => s.activeTab);
  const setActiveTab = useTripUiStore((s) => s.setActiveTab);
  const setSelectedTripId = useTripUiStore((s) => s.setSelectedTripId);
  const openInviteModal = useCollabUiStore((s) => s.openInviteModal);
  const { user: currentUser, isAuthenticated, hydrateAuth } = useAuthStore();
  const [isPdfExportOpen, setIsPdfExportOpen] = useState(false);
  const [isWrappedOpen, setIsWrappedOpen] = useState(false);
  const markTripReadMutation = useMarkTripNotificationsReadMutation();
  const autoMarkedReadTripRef = useRef<string | number | null>(null);
  const hydratedProfileRef = useRef(false);

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

  useEffect(() => {
    if (!isAuthenticated || hydratedProfileRef.current) return;
    if (currentUser?.avatarUrl === undefined || currentUser?.displayName === undefined) {
      hydratedProfileRef.current = true;
      userService.getMe().catch(() => {});
    }
  }, [isAuthenticated, currentUser?.avatarUrl, currentUser?.displayName]);

  useEffect(() => {
    if (
      trip?.tripId &&
      autoMarkedReadTripRef.current !== trip.tripId
    ) {
      autoMarkedReadTripRef.current = trip.tripId;
      markTripReadMutation.mutate(trip.tripId);
    }
  }, [trip?.tripId, markTripReadMutation]);

  const {
    status: realtimeStatus,
    onlineMembers,
    lastActivity,
    dismissActivity,
  } = useTripRealtime(trip?.tripId ?? id, {
    enabled: Boolean(trip?.tripId),
    onRemoteActivity: () => {
      if (trip?.tripId) {
        setTimeout(() => {
          void notificationService.markAllAsReadForTrip(trip.tripId);
        }, 600);
      }
    },
    onTripDeleted: () => {
      router.replace('/my-trips');
    },
    onSelfRemoved: () => {
      router.replace('/my-trips');
    },
  });

  const { data: collaborators } = useCollaboratorsQuery(trip?.tripId);
  const activeMembers = onlineMembers
    .filter(
      (member) =>
        member.userId === trip?.ownerId ||
        !collaborators ||
        collaborators.some((collaborator) => collaborator.userId === member.userId)
    )
    .map((member) => {
      const matchedCollab = collaborators?.find(
        (c) => Number(c.userId) === Number(member.userId)
      );
      const isSelf =
        currentUser?.id !== undefined &&
        Number(currentUser.id) === Number(member.userId);
      return {
        ...member,
        avatarUrl: isSelf
          ? (currentUser?.avatarUrl ?? matchedCollab?.avatarUrl ?? member.avatarUrl)
          : (matchedCollab?.avatarUrl ?? member.avatarUrl),
      };
    });

  useEffect(() => {
    if (id) {
      setSelectedTripId(id);
    }
  }, [id, setSelectedTripId]);

  const tabs: { key: TripTab; label: string; icon: LucideIcon }[] = [
    { key: 'itinerary', label: 'Lịch trình', icon: CalendarRange },
    { key: 'budget', label: 'Chi phí', icon: Wallet },
    { key: 'checklist', label: 'Hành lý', icon: CheckSquare },
    { key: 'collab', label: 'Cộng tác', icon: Users },
  ];

  if (isLoading) {
    return (
      <div
        style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
        className="flex h-screen w-full flex-col bg-bloom-page"
      >
        <div className="h-16 border-b border-[#EFE7E9] bg-white px-6 flex items-center animate-pulse" />
        <div className="flex-1 p-8">
          <div className="h-8 w-64 rounded bg-slate-200 animate-pulse mb-4" />
          <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !trip) {
    return (
      <div
        style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
        className="flex min-h-screen flex-col items-center justify-center p-6 bg-bloom-page text-center"
      >
        <div className="rounded-[22px] border border-[#EFE7E9] bg-white p-8 max-w-md w-full shadow-xs">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#1F1A24]">
            Không tìm thấy chuyến đi
          </h2>
          <p className="mt-1.5 text-xs text-[#5A5263] leading-relaxed">
            {error?.message || 'Chuyến đi không tồn tại hoặc bạn không có quyền truy cập.'}
          </p>
          <Link
            href="/my-trips"
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2.5 text-xs font-bold text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại danh sách chuyến đi</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="flex h-dvh flex-col overflow-hidden bg-bloom-page"
    >
      {/* Top Navigation & Workspace Header */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-[#EFE7E9] bg-white">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6 gap-3">
          {/* Left: Back button & Trip info */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/my-trips"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#EFE7E9] text-[#5A5263] hover:bg-slate-50 hover:text-[#1F1A24] hover:border-[#E3919F] transition-colors"
              title="Quay lại danh sách chuyến đi"
              aria-label="Quay lại danh sách chuyến đi"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-[#1F1A24] truncate">
                  {trip.name}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#FDF2F4] border border-[#F5D0D6]/80 px-2.5 py-0.5 text-[11px] font-bold text-[#C84662] shrink-0">
                  <MapPin className="w-3 h-3 text-[#C84662]" />
                  <span>
                    {trip.destinationName ||
                      (trip.provinceCode
                        ? `Mã tỉnh #${trip.provinceCode}`
                        : `Điểm đến #${trip.destinationId ?? 1}`)}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-[#5A5263] truncate tabular-nums">
                {trip.startDate} – {trip.endDate} • Tạo bởi @{trip.ownerUsername}
              </p>
            </div>
          </div>

          {/* Center: 4 Tab Switcher */}
          <div className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100 p-1 border border-[#EFE7E9]">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              const IconComp = tab.icon;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#C84662] text-white shadow-xs'
                      : 'text-[#5A5263] hover:text-[#1F1A24] hover:bg-white/60'
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5 stroke-[2.2]" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Realtime Status & Share Action */}
          <div className="flex items-center gap-2">
            {realtimeStatus === 'connected' && (
              <span
                title="Đang đồng bộ thời gian thực với các thành viên trong chuyến đi"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#BBDDCE] bg-[#BBDDCE]/35 px-2.5 py-1.5 text-[11px] font-bold text-[#1F7A63]"
              >
                <span className="h-2 w-2 rounded-full bg-[#1F7A63] animate-pulse" />
                <span>Trực tuyến</span>
              </span>
            )}

            {(realtimeStatus === 'connecting' ||
              realtimeStatus === 'reconnecting') && (
              <span
                title="Đang thiết lập kết nối đồng bộ thời gian thực"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] font-bold text-amber-700"
              >
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Đang đồng bộ...</span>
              </span>
            )}

            {realtimeStatus === 'error' && (
              <span
                title="Mất kết nối đồng bộ trực tiếp"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/70 px-2.5 py-1.5 text-[11px] font-bold text-rose-700"
              >
                <WifiOff className="w-3 h-3" />
                <span>Mất kết nối</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setIsWrappedOpen(true)}
              title="Tạo poster Trip Wrapped tổng kết hành trình (PNG 9:16 & 1:1)"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5D0D6] bg-[#FDF2F4] px-3 py-2 text-xs font-bold text-[#AD354F] hover:bg-[#F5D0D6]/60 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C84662]" />
              <span className="hidden lg:inline">Trip Wrapped</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPdfExportOpen(true)}
              title="Xuất lịch trình PDF để xem ngoại tuyến"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-white px-3 py-2 text-xs font-bold text-[#1F1A24] hover:border-[#E3919F] hover:bg-[#FDF2F4]/40 transition-colors cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-[#C84662]" />
              <span className="hidden sm:inline">Xuất PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('collab');
                openInviteModal();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-white px-3.5 py-2 text-xs font-bold text-[#1F1A24] hover:border-[#2563eb] hover:bg-[#FDF2F4]/40 transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[#2563eb]" />
              <span>Chia sẻ</span>
            </button>

            {currentUser && (
              <Link
                href="/settings"
                title="Cài đặt tài khoản"
                aria-label="Cài đặt tài khoản"
                className="ml-0.5 shrink-0 rounded-full hover:opacity-90 transition-opacity"
              >
                <UserAvatar
                  name={currentUser.displayName || currentUser.username}
                  avatarUrl={currentUser.avatarUrl}
                  sizeClassName="h-[34px] w-[34px] text-xs"
                  fallbackClassName="bg-[#C84662] text-white font-extrabold"
                  className="border-2 border-[#EFE7E9] shadow-2xs"
                  singleCharInitial
                />
              </Link>
            )}
          </div>
        </div>

        {/* Mobile Tab Bar */}
        <div className="flex md:hidden border-t border-[#EFE7E9] px-2 py-1.5 bg-[#FCFBF9] gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            const IconComp = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex-1 shrink-0 py-1.5 px-2 inline-flex items-center justify-center gap-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#C84662] text-white'
                    : 'text-[#5A5263]'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Workspace Body */}
      <main
        className={
          activeTab === 'collab'
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'min-h-0 flex-1 overflow-y-auto'
        }
      >
        <div className={activeTab === 'itinerary' ? 'h-full' : 'hidden'}>
          <ItineraryTab trip={trip} members={activeMembers} active={activeTab === 'itinerary'} />
        </div>
        {activeTab === 'budget' && <BudgetTab trip={trip} />}
        {activeTab === 'checklist' && <ChecklistTab trip={trip} />}
        {activeTab === 'collab' && <CollabTab trip={trip} />}
      </main>

      {/* Modal Trip Wrapped — Poster tổng kết hành trình tải về PNG */}
      <TripWrappedModal
        isOpen={isWrappedOpen}
        onClose={() => setIsWrappedOpen(false)}
        trip={trip}
      />

      {/* Modal Xuất lịch trình PDF xem offline */}
      <TripPdfExportModal
        isOpen={isPdfExportOpen}
        onClose={() => setIsPdfExportOpen(false)}
        trip={trip}
      />

      {/* Toast đồng bộ thời gian thực khi thành viên khác vừa thao tác */}
      {lastActivity && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 flex max-w-sm items-center gap-3 rounded-2xl border border-[#F5D0D6] bg-white px-4 py-3 shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C84662]">
            <Radio className="h-4 w-4" />
          </div>
          <p className="text-xs font-bold text-[#1F1A24] leading-snug">
            {lastActivity.message}
          </p>
          <button
            type="button"
            onClick={dismissActivity}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#5A5263] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
