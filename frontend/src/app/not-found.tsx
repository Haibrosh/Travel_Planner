import Link from 'next/link';
import { ArrowLeft, Compass, Map, MapPinOff } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12 text-[#0F172A]"
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-10 shadow-sm text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-[#0F766E] ring-1 ring-teal-100">
          <MapPinOff className="h-8 w-8" strokeWidth={1.85} />
        </div>

        <span className="inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-extrabold tracking-widest text-[#0F766E]">
          404 · KHÔNG TÌM THẤY TRANG
        </span>

        <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Điểm đến này không tồn tại
        </h1>

        <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
          Đường dẫn bạn truy cập có thể đã thay đổi, chuyến đi đã bị xóa hoặc
          bạn chưa có quyền xem nội dung này.
        </p>

        <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/explore"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#14B8A6] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0F766E]"
          >
            <Compass className="h-4 w-4" />
            Khám phá địa điểm
          </Link>

          <Link
            href="/my-trips"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Map className="h-4 w-4" />
            Chuyến đi của tôi
          </Link>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition-colors hover:text-[#0F766E]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại trang chủ TravelSync
          </Link>
        </div>
      </div>
    </div>
  );
}
