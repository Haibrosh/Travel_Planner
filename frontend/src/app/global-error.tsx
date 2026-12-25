'use client';

import { useEffect } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import './globals.css';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('[TravelPlanner GlobalError]', error);
  }, [error]);

  const handleHardReload = () => {
    if (typeof window !== 'undefined') {
      window.location.replace(new URL('/', window.location.origin).href);
    }
  };

  return (
    <html lang="vi" className="h-full antialiased">
      <head>
        <title>Sự cố hệ thống | Travel Planner</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
        className="flex min-h-screen flex-col items-center justify-center bg-bloom-page px-4 py-12 text-[#1F1A24]"
      >
        <div className="w-full max-w-lg rounded-3xl border border-[#EFE7E9] bg-white p-6 sm:p-8 shadow-sm text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
            <AlertTriangle className="h-7 w-7" strokeWidth={2} />
          </div>

          <p className="text-xs font-bold uppercase tracking-wider text-[#C84662]">
            Travel Planner
          </p>
          <h1 className="mt-1.5 text-xl sm:text-2xl font-extrabold tracking-tight text-[#1F1A24]">
            Ứng dụng cần được tải lại
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#5A5263]">
            Một lỗi hệ thống vừa làm gián đoạn phiên làm việc của bạn. Nhấn thử
            lại hoặc quay về trang chủ để tiếp tục lập kế hoạch chuyến đi.
          </p>

          {error.digest && (
            <div className="mt-4 inline-flex items-center rounded-full border border-[#EFE7E9] bg-slate-50 px-3 py-1 text-xs font-medium text-[#5A5263]">
              Mã tham chiếu:{' '}
              <span className="ml-1 font-mono">{error.digest}</span>
            </div>
          )}

          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#C84662] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#AD354F] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Thử lại
            </button>

            <button
              type="button"
              onClick={handleHardReload}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#EFE7E9] bg-white px-5 py-2.5 text-sm font-semibold text-[#5A5263] transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              Về trang chủ
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
