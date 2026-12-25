'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authService } from '@/services/auth.service';
import type { RegisterRequest } from '@/types/auth';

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
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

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
    <div className="bg-white rounded-[22px] border border-[#EFE7E9] shadow-sm p-8">
      {/* Header với Logo TravelSync */}
      <div className="text-center mb-7">
        <Link href="/" className="inline-flex items-center gap-2.5 group">
          <div className="w-10 h-10 rounded-[11px] bg-[#C84662] group-hover:bg-[#AD354F] transition-colors flex items-center justify-center shadow-xs">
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
          <span className="text-2xl font-extrabold tracking-tight text-[#1F1A24]">
            TravelSync
          </span>
        </Link>
        <h1 className="mt-4 text-xl font-extrabold text-[#1F1A24]">
          Tạo tài khoản mới
        </h1>
        <p className="mt-1 text-xs text-[#5A5263]">
          Đồng bộ lịch trình, bản đồ và chi phí chuyến đi cùng bạn bè
        </p>
      </div>

      {/* Invite Redirect Notice */}
      {redirectParam && redirectParam.startsWith('/trips/join') && (
        <div className="mb-4 rounded-xl bg-[#FDF2F4] border border-[#F5D0D6] px-4 py-3 text-xs font-semibold text-[#C84662]">
          Sau khi tạo tài khoản và đăng nhập, bạn sẽ được đưa thẳng vào chuyến đi được mời.
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="username" className="block text-xs font-bold text-[#1F1A24] mb-1.5">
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
            className="w-full rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-4 py-2.5 text-sm text-[#1F1A24]
                       placeholder:text-slate-400 outline-none transition
                       focus:border-[#C84662] focus:bg-white focus:ring-2 focus:ring-[#C84662]/20"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-xs font-bold text-[#1F1A24] mb-1.5">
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
            className="w-full rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-4 py-2.5 text-sm text-[#1F1A24]
                       placeholder:text-slate-400 outline-none transition
                       focus:border-[#C84662] focus:bg-white focus:ring-2 focus:ring-[#C84662]/20"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-bold text-[#1F1A24] mb-1.5">
            Mật khẩu
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="new-password"
            value={formData.password}
            onChange={handleChange}
            placeholder="Ít nhất 6 ký tự"
            className="w-full rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-4 py-2.5 text-sm text-[#1F1A24]
                       placeholder:text-slate-400 outline-none transition
                       focus:border-[#C84662] focus:bg-white focus:ring-2 focus:ring-[#C84662]/20"
          />
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-xs font-bold text-[#1F1A24] mb-1.5">
            Xác nhận mật khẩu
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            autoComplete="new-password"
            value={formData.confirmPassword}
            onChange={handleChange}
            placeholder="Nhập lại mật khẩu"
            className="w-full rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-4 py-2.5 text-sm text-[#1F1A24]
                       placeholder:text-slate-400 outline-none transition
                       focus:border-[#C84662] focus:bg-white focus:ring-2 focus:ring-[#C84662]/20"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-11 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 text-sm font-bold text-white
                     transition focus:outline-none focus:ring-2 focus:ring-[#C84662]/30
                     disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {isLoading ? 'Đang tạo tài khoản...' : 'Đăng ký'}
        </button>
      </form>

      {/* Switch to Login */}
      <p className="mt-6 text-center text-xs text-[#5A5263]">
        Đã có tài khoản?{' '}
        <Link href={loginHref} className="font-bold text-[#C84662] hover:text-[#AD354F]">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
