'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authService } from '@/services/auth.service';
import type { RegisterRequest } from '@/types/auth';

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

const AUTO_PLAY_MS = 4000;

interface RegisterFormData extends RegisterRequest {
  confirmPassword: string;
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect');

  const loginHref = redirectParam
    ? `/login?redirect=${encodeURIComponent(redirectParam)}`
    : '/login';

  const [formData, setFormData] = useState<RegisterFormData>({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  const [activeScene, setActiveScene] = useState(0);
  const [isTabsHovered, setIsTabsHovered] = useState(false);
  const [timerResetKey, setTimerResetKey] = useState(0);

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

  const validate = (): boolean => {
    if (formData.password.length < 6) {
      setError('Mật khẩu phải từ 6 ký tự trở lên.');
      return false;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    setError('');

    try {
      await authService.register({
        username: formData.username,
        email: formData.email,
        password: formData.password,
      });
      const nextLogin = redirectParam
        ? `/login?registered=true&redirect=${encodeURIComponent(redirectParam)}`
        : '/login?registered=true';
      router.push(nextLogin);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      setError(
        apiErr?.response?.data?.message ?? 'Đăng ký thất bại. Vui lòng thử lại.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="fixed inset-0 z-10 overflow-y-auto bg-[#1F1A24] text-[#1F1A24] font-sans">
      <div className="relative min-h-dvh w-full grid grid-cols-1 lg:grid-cols-[1fr_minmax(500px,580px)] items-stretch overflow-hidden">
        {/* Ảnh nền toàn màn hình pure opacity cross-fade mượt */}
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
              Bắt đầu chuyến đi đầu tiên cùng cả nhóm.
            </h2>
            <p className="hidden lg:block text-[15px] leading-[1.6] text-white/85 max-w-[44ch]">
              Đồng bộ lịch trình, bản đồ 34 tỉnh thành và chia chi phí minh bạch
              chỉ trong một không gian duy nhất.
            </p>

            {/* Thanh 4 nút chuyển cảnh */}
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

        {/* Cột phải: Khung form đăng ký */}
        <section className="relative z-20 flex items-start lg:items-center justify-center lg:justify-start px-5 pt-4 pb-8 lg:py-7 lg:pl-5 lg:pr-16 xl:pr-24">
          <div className="w-full max-w-[472px] rounded-[20px] bg-[#FCFBF9]/[0.96] backdrop-blur-[18px] border border-white/70 p-7 sm:p-10 shadow-[0_24px_60px_-16px_rgba(31,26,36,0.36)] flex flex-col gap-5">
            <div>
              <h1 className="text-[28px] font-extrabold tracking-[-0.025em] leading-[1.2] text-[#1F1A24]">
                Tạo tài khoản mới
              </h1>
              <p className="mt-2 text-[15px] leading-[1.55] text-[#5A5263]">
                Đồng bộ lịch trình, bản đồ và chi phí chuyến đi cùng bạn bè.
              </p>
            </div>

            {/* Invite Redirect Notice */}
            {redirectParam && redirectParam.startsWith('/trips/join') && (
              <div className="rounded-xl bg-[#FDF2F4] border border-[#F5D0D6] px-4 py-3 text-sm font-semibold text-[#C84662]">
                Sau khi tạo tài khoản và đăng nhập, bạn sẽ được đưa thẳng vào
                chuyến đi được mời.
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">
                {error}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="username"
                  className="text-sm font-semibold text-[#1F1A24]"
                >
                  Tên hiển thị (Username)
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  autoComplete="username"
                  value={formData.username}
                  onChange={handleChange}
                  placeholder="nguyenvana"
                  className="w-full h-[46px] px-3.5 rounded-xl border border-[#EFE7E9] bg-white text-[15px] text-[#1F1A24] placeholder:text-[#5A5263]/55 outline-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#C84662] focus:shadow-[0_0_0_3px_rgba(200,70,98,0.14)]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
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

              <div className="flex flex-col gap-1.5">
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
                    autoComplete="new-password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Ít nhất 6 ký tự"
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

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="confirmPassword"
                  className="text-sm font-semibold text-[#1F1A24]"
                >
                  Xác nhận mật khẩu
                </label>
                <div className="relative flex items-center">
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Nhập lại mật khẩu"
                    className="w-full h-[46px] pl-3.5 pr-14 rounded-xl border border-[#EFE7E9] bg-white text-[15px] text-[#1F1A24] placeholder:text-[#5A5263]/55 outline-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#C84662] focus:shadow-[0_0_0_3px_rgba(200,70,98,0.14)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2.5 px-1.5 py-1 rounded-lg text-sm font-semibold text-[#5A5263] hover:text-[#1F1A24] transition-colors duration-150 cursor-pointer"
                  >
                    {showConfirmPassword ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 mt-1 rounded-xl bg-[#C84662] hover:bg-[#AD354F] active:scale-[0.99] px-4 text-[15px] font-bold text-white shadow-[0_8px_22px_-6px_rgba(200,70,98,0.45)] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none focus:ring-2 focus:ring-[#C84662]/30 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isLoading ? 'Đang tạo tài khoản...' : 'Đăng ký'}
              </button>
            </form>

            <div className="h-px bg-[#EFE7E9]" />

            <div className="flex flex-col items-center gap-2.5 text-sm text-[#5A5263]">
              <p>
                Đã có tài khoản?{' '}
                <Link
                  href={loginHref}
                  className="font-bold text-[#C84662] hover:text-[#AD354F] hover:underline underline-offset-3 transition-colors duration-150"
                >
                  Đăng nhập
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

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
