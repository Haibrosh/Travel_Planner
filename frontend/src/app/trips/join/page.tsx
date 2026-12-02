'use client';

import { Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import Navbar from '@/components/layout/Navbar';
import { decodeInviteTokenPreview } from '@/services/collaborator.service';
import { useJoinTripMutation } from '@/hooks/useCollaborators';
import { useAuthStore } from '@/store/useAuthStore';

const emptySubscribe = () => () => {};

function extractJoinError(err: unknown): string {
  const apiErr = err as {
    response?: { status?: number; data?: { message?: string } };
    message?: string;
  };
  if (apiErr?.response?.data?.message) {
    return apiErr.response.data.message;
  }
  if (apiErr?.response?.status === 401) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tham gia chuyến đi.';
  }
  return (
    apiErr?.message ||
    'Link mời không hợp lệ hoặc đã hết hạn. Vui lòng xin lại đường dẫn mới từ chủ chuyến đi.'
  );
}

function JoinTripContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';

  const { user, isAuthenticated, hydrateAuth, logout } = useAuthStore();
  const joinMutation = useJoinTripMutation();

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

  const hasStoredToken =
    isHydrated &&
    (isAuthenticated || Boolean(window.localStorage.getItem('accessToken')));

  const preview = decodeInviteTokenPreview(token);
  const currentInvitePath = token
    ? `/trips/join?token=${encodeURIComponent(token)}`
    : '/trips/join';
  const loginHref = `/login?redirect=${encodeURIComponent(currentInvitePath)}`;
  const registerHref = `/register?redirect=${encodeURIComponent(currentInvitePath)}`;

  const autoJoinTriggeredRef = useRef<string | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isHydrated || !hasStoredToken || !token || preview.isExpired) {
      return;
    }

    const triggerKey = `${user?.email || user?.username || 'token'}:${token}`;
    if (autoJoinTriggeredRef.current === triggerKey) {
      return;
    }
    autoJoinTriggeredRef.current = triggerKey;

    joinMutation.mutate(token, {
      onSuccess: (res) => {
        if (res.tripId) {
          const delayMs = res.alreadyMember ? 1600 : 1000;
          redirectTimerRef.current = setTimeout(() => {
            router.replace(`/trips/${res.tripId}`);
          }, delayMs);
        }
      },
    });

    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, [
    isHydrated,
    hasStoredToken,
    token,
    preview.isExpired,
    user?.email,
    user?.username,
    joinMutation,
    router,
  ]);

  const handleSwitchAccount = () => {
    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
    logout();
    router.push(loginHref);
  };

  const handleManualJoin = () => {
    if (!token) return;
    joinMutation.mutate(token, {
      onSuccess: (res) => {
        if (res.tripId) {
          router.replace(`/trips/${res.tripId}`);
        }
      },
    });
  };

  const expDateLabel =
    preview.exp !== null
      ? new Date(preview.exp * 1000).toLocaleDateString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      : null;

  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      className="min-h-screen flex flex-col bg-[#F8FAFC]"
    >
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg rounded-[24px] border border-[#E2E8F0] bg-white p-7 sm:p-8 shadow-sm space-y-6">
          {/* Header Badge */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 border border-teal-100 text-[#0F766E]">
              <Users className="h-7 w-7" />
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200/80 px-3 py-1 text-[11px] font-extrabold tracking-wide text-[#0F766E]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>LỜI MỜI CỘNG TÁC CHUYẾN ĐI</span>
            </span>

            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
              Tham gia lên kế hoạch chuyến đi
            </h1>

            {preview.tripId && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-[#64748B]">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 tabular-nums">
                  Mã chuyến đi #{preview.tripId}
                </span>
                <span className="rounded-lg bg-teal-50 px-2.5 py-1 font-bold text-[#0F766E]">
                  Quyền cộng tác viên
                </span>
                {expDateLabel && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600 tabular-nums">
                    <Clock className="h-3 w-3" />
                    <span>Hạn đến {expDateLabel}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 1. Thiếu token hoặc token hết hạn ngay phía client */}
          {!token || preview.isExpired ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="text-sm font-extrabold text-amber-900">
                    {!token
                      ? 'Không tìm thấy mã lời mời trên đường dẫn'
                      : 'Đường dẫn mời đã hết thời hạn 7 ngày'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-800">
                    {!token
                      ? 'Vui lòng kiểm tra lại toàn bộ đường dẫn ?token=... mà chủ chuyến đi đã chia sẻ cho bạn.'
                      : 'Vui lòng nhờ chủ chuyến đi bấm "Làm mới link" trong tab Cộng tác để nhận đường dẫn mới.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3">
                <Link
                  href="/my-trips"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] px-5 py-2.5 text-xs font-bold text-white transition-colors"
                >
                  <span>Về danh sách chuyến đi</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : !isHydrated ? (
            /* 2. Đang khởi tạo trạng thái đăng nhập */
            <div className="flex flex-col items-center justify-center py-6 text-center space-y-2">
              <Loader2 className="h-6 w-6 animate-spin text-[#14B8A6]" />
              <p className="text-xs font-semibold text-slate-500">
                Đang kiểm tra thông tin tài khoản...
              </p>
            </div>
          ) : !hasStoredToken ? (
            /* 3. Người dùng chưa đăng nhập -> giữ nguyên link mời qua ?redirect=... */
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-center space-y-1.5">
                <p className="text-xs font-bold text-[#0F172A]">
                  Bạn cần đăng nhập để tham gia vào chuyến đi chung
                </p>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Sau khi đăng nhập hoặc đăng ký tài khoản mới, hệ thống sẽ tự động xác nhận lời mời và chuyển bạn thẳng vào chuyến đi.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Link
                  href={loginHref}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] px-4 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Đăng nhập để tham gia</span>
                </Link>
                <Link
                  href={registerHref}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 text-xs font-bold text-[#0F172A] transition-colors"
                >
                  <UserPlus className="h-4 w-4 text-[#0F766E]" />
                  <span>Tạo tài khoản mới</span>
                </Link>
              </div>
            </div>
          ) : joinMutation.isPending ? (
            /* 4. Đang gọi POST /api/v1/trips/join */
            <div className="flex flex-col items-center justify-center py-6 text-center space-y-3">
              <Loader2 className="h-7 w-7 animate-spin text-[#14B8A6]" />
              <div>
                <p className="text-sm font-extrabold text-[#0F172A]">
                  Đang xác nhận lời mời tham gia chuyến đi...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Tài khoản hiện tại: @{user?.username || 'Thành viên'}
                </p>
              </div>
            </div>
          ) : joinMutation.isError ? (
            /* 5. Lỗi từ Backend (token sai chữ ký, chuyến đi bị xóa, v.v.) */
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-left">
                <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <p className="text-sm font-extrabold text-rose-900">
                    Không thể xác nhận tham gia chuyến đi
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-700">
                    {extractJoinError(joinMutation.error)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleManualJoin}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
                >
                  <span>Thử lại</span>
                </button>
                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Đổi tài khoản khác</span>
                </button>
              </div>
            </div>
          ) : joinMutation.isSuccess && joinMutation.data ? (
            /* 6. Tham gia thành công -> chuyển hướng vào /trips/[id] */
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                <div>
                  <p className="text-sm font-extrabold text-emerald-900">
                    {joinMutation.data.alreadyMember
                      ? `Bạn đã là thành viên của «${joinMutation.data.tripName || `Chuyến đi #${joinMutation.data.tripId}`}»`
                      : `Tham gia «${joinMutation.data.tripName || `Chuyến đi #${joinMutation.data.tripId}`}» thành công!`}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                    Đang tự động chuyển bạn vào không gian làm việc chung...
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href={`/trips/${joinMutation.data.tripId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] px-5 py-2.5 text-xs font-bold text-white transition-colors"
                >
                  <span>Mở chuyến đi ngay</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-600 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Đổi sang tài khoản khác</span>
                </button>
              </div>
            </div>
          ) : (
            /* Fallback nút bấm thủ công */
            <div className="space-y-3 text-center">
              <button
                type="button"
                onClick={handleManualJoin}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] px-5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <span>Xác nhận tham gia chuyến đi</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function JoinTripPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
          <Loader2 className="h-7 w-7 animate-spin text-[#14B8A6]" />
        </div>
      }
    >
      <JoinTripContent />
    </Suspense>
  );
}
