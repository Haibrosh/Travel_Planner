'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth.service';
import { clearClientSession } from '@/utils/sessionCleanup';
import type { LoginRequest } from '@/types/auth';

const SCENES = [
  {
    id: 'ha-long',
    label: 'Hạ Long',
    imageUrl: '/images/landing/ha-long-bay-vietnam-view-from-above.jpg',
  },
  {
    id: 'trang-an',
    label: 'Tràng An',
    imageUrl: '/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg',
  },
  {
    id: 'da-nang',
    label: 'Đà Nẵng',
    imageUrl: '/images/landing/golden-bridge-da-nang-i.jpg',
  },
  {
    id: 'hoi-an',
    label: 'Hội An',
    imageUrl: '/images/landing/lanterns-in-hoi-an-vietnam-25708206924.jpg',
  },
] as const;

const AUTO_PLAY_MS = 3000;

function resolveSafeRedirect(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  return '/';
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const redirectParam = searchParams.get('redirect');
  const safeRedirect = resolveSafeRedirect(redirectParam);
  const registerHref = redirectParam
    ? `/register?redirect=${encodeURIComponent(redirectParam)}`
    : '/register';

  const [formData, setFormData] = useState<LoginRequest>({
    email: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>('');
  const [hideRegisteredBanner, setHideRegisteredBanner] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [activeScene, setActiveScene] = useState(0);
  const [isTabsHovered, setIsTabsHovered] = useState(false);
  const [timerResetKey, setTimerResetKey] = useState(0);

  const showRegisteredSuccess =
    searchParams.get('registered') === 'true' && !hideRegisteredBanner;

  // Tự động chuyển cảnh mỗi 4.5s, tạm dừng khi hover thanh nút, reset khi tự chọn, tôn trọng prefers-reduced-motion
  useEffect(() => {
    if (isTabsHovered) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setActiveScene((prev) => (prev + 1) % SCENES.length);
    }, AUTO_PLAY_MS);

    return () => window.clearInterval(intervalId);
  }, [isTabsHovered, timerResetKey]);

  const handleSelectScene = (index: number) => {
    setActiveScene(index);
    setTimerResetKey((k) => k + 1);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setHideRegisteredBanner(true);

    try {
      clearClientSession(queryClient);
      await authService.login(formData);
      router.push(safeRedirect);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(
        apiErr?.response?.data?.message ?? 'Đăng nhập thất bại. Vui lòng thử lại.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="fixed inset-0 z-10 overflow-y-auto bg-[#1F1A24] text-[#1F1A24] font-sans">
      <div className="relative min-h-dvh w-full grid grid-cols-1 lg:grid-cols-[1fr_minmax(500px,580px)] items-stretch overflow-hidden">
        {/* Ảnh nền toàn màn hình cross-fade mượt, không nháy trắng */}
        <div aria-hidden="true" className="absolute inset-0 z-0 bg-[#1F1A24]">
          {SCENES.map((scene, idx) => {
            const isActive = idx === activeScene;
            return (
              <img
                key={scene.id}
                src={scene.imageUrl}
                alt=""
                decoding="sync"
                fetchPriority={idx === 0 ? 'high' : 'auto'}
                className={`absolute inset-0 h-full w-full object-cover transform-gpu will-change-[opacity] transition-opacity duration-[1200ms] ease-in-out motion-reduce:transition-none ${
                  isActive ? 'opacity-100' : 'opacity-0'
                }`}
              />
            );
          })}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(31, 26, 36, 0.62) 0%, rgba(31, 26, 36, 0.32) 55%, rgba(31, 26, 36, 0.48) 100%), linear-gradient(180deg, rgba(31, 26, 36, 0.25) 0%, transparent 35%, rgba(31, 26, 36, 0.68) 100%)',
            }}
          />
        </div>

        {/* Cột trái: Brand + Tiêu đề editorial + Thanh chuyển 4 cảnh */}
        <section className="relative z-10 flex flex-col justify-between px-6 pt-6 pb-3 lg:px-14 lg:pt-10 lg:pb-11 text-white">
          <Link
            href="/"
            className="inline-flex items-center gap-3 w-fit text-white group"
          >
            <span
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-[#C84662] grid place-items-center shadow-[0_8px_20px_-4px_rgba(200,70,98,0.45)] transition-transform duration-150 group-hover:scale-[1.03]"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
              </svg>
            </span>
            <span className="text-xl font-extrabold tracking-[-0.02em]">
              Travel Planner
            </span>
          </Link>

          <div className="max-w-[520px] flex flex-col gap-5 mt-6 lg:mt-0">
            <h2 className="text-[28px] sm:text-[36px] lg:text-[48px] font-extrabold leading-[1.08] tracking-[-0.03em] text-white">
              Mở lại bản đồ cho hành trình tiếp theo.
            </h2>
            <p className="hidden lg:block text-[15px] leading-[1.6] text-white/85 max-w-[44ch]">
              Đồng bộ lịch trình theo ngày, danh sách địa điểm yêu thích và chi
              phí cả nhóm trong một không gian duy nhất.
            </p>

            {/* Thanh 4 nút chuyển cảnh (hover để tạm dừng auto-play) */}
            <div
              role="tablist"
              aria-label="Chọn khung cảnh nền"
              onMouseEnter={() => setIsTabsHovered(true)}
              onMouseLeave={() => setIsTabsHovered(false)}
              className="hidden lg:inline-flex items-center gap-1 p-1 rounded-full bg-[#1F1A24]/50 backdrop-blur-md border border-white/15 w-fit"
            >
              {SCENES.map((scene, idx) => {
                const isSelected = idx === activeScene;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleSelectScene(idx)}
                    className={`px-3.5 py-[7px] rounded-full text-sm font-semibold cursor-pointer transition-[background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isSelected
                        ? 'bg-white text-[#1F1A24]'
                        : 'bg-transparent text-white/80 hover:text-white'
                    }`}
                  >
                    {scene.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Cột phải: Khung form đăng nhập */}
        <section className="relative z-20 flex items-start lg:items-center justify-center lg:justify-start px-5 pt-4 pb-8 lg:py-7 lg:pl-5 lg:pr-16 xl:pr-24">
          <div className="w-full max-w-[472px] rounded-[20px] bg-[#FCFBF9]/[0.96] backdrop-blur-[18px] border border-white/70 p-7 sm:p-10 shadow-[0_24px_60px_-16px_rgba(31,26,36,0.36)] flex flex-col gap-6">
            <div>
              <h1 className="text-[28px] font-extrabold tracking-[-0.025em] leading-[1.2] text-[#1F1A24]">
                Đăng nhập tài khoản
              </h1>
              <p className="mt-2 text-[15px] leading-[1.55] text-[#5A5263]">
                Chào mừng bạn quay trở lại cùng những hành trình mới.
              </p>
            </div>

            {/* Invite Redirect Notice */}
            {safeRedirect.startsWith('/trips/join') && (
              <div className="rounded-xl bg-[#FDF2F4] border border-[#F5D0D6] px-4 py-3 text-sm font-semibold text-[#C84662]">
                Đăng nhập để tiếp tục xác nhận lời mời tham gia chuyến đi chung.
              </div>
            )}

            {/* Registration Success Banner */}
            {showRegisteredSuccess && (
              <div className="rounded-xl bg-[#E8F5F0] border border-[#BBDDCE] px-4 py-3 text-sm font-semibold text-[#1F7A63]">
                Đăng ký tài khoản thành công! Vui lòng đăng nhập.
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">
                {error}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]">
              <div className="flex flex-col gap-[7px]">
                <label
                  htmlFor="email"
                  className="text-sm font-semibold text-[#1F1A24]"
                >
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="example@email.com"
                  className="w-full h-[46px] px-3.5 rounded-xl border border-[#EFE7E9] bg-white text-[15px] text-[#1F1A24] placeholder:text-[#5A5263]/55 outline-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#C84662] focus:shadow-[0_0_0_3px_rgba(200,70,98,0.14)]"
                />
              </div>

              <div className="flex flex-col gap-[7px]">
                <label
                  htmlFor="password"
                  className="text-sm font-semibold text-[#1F1A24]"
                >
                  Mật khẩu
                </label>
                <div className="relative flex items-center">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="••••••••"
                    className="w-full h-[46px] pl-3.5 pr-14 rounded-xl border border-[#EFE7E9] bg-white text-[15px] text-[#1F1A24] placeholder:text-[#5A5263]/55 outline-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#C84662] focus:shadow-[0_0_0_3px_rgba(200,70,98,0.14)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 px-1.5 py-1 rounded-lg text-sm font-semibold text-[#5A5263] hover:text-[#1F1A24] transition-colors duration-150 cursor-pointer"
                  >
                    {showPassword ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-xl bg-[#C84662] hover:bg-[#AD354F] active:scale-[0.99] px-4 text-[15px] font-bold text-white shadow-[0_8px_22px_-6px_rgba(200,70,98,0.45)] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none focus:ring-2 focus:ring-[#C84662]/30 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isLoading ? 'Đang đăng nhập...' : 'Đăng nhập'}
              </button>
            </form>

            <div className="h-px bg-[#EFE7E9]" />

            <div className="flex flex-col items-center gap-2.5 text-sm text-[#5A5263]">
              <p>
                Chưa có tài khoản?{' '}
                <Link
                  href={registerHref}
                  className="font-bold text-[#C84662] hover:text-[#AD354F] hover:underline underline-offset-3 transition-colors duration-150"
                >
                  Đăng ký ngay
                </Link>
              </p>
              <Link
                href="/explore"
                className="font-semibold text-[#1F1A24] hover:text-[#C84662] transition-colors duration-150"
              >
                Quay lại khám phá điểm đến →
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
