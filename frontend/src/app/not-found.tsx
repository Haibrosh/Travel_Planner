import Link from 'next/link';
import { ArrowLeft, Compass, Map, MapPinOff } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="flex min-h-screen flex-col items-center justify-center bg-bloom-page px-4 py-12 text-[#1F1A24]"
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#EFE7E9] bg-white p-6 sm:p-10 shadow-sm text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FDF2F4] text-[#C84662] ring-1 ring-[#E3919F]">
          <MapPinOff className="h-8 w-8" strokeWidth={1.85} />
        </div>

        <span className="inline-flex items-center rounded-full bg-[#FDF2F4] px-3 py-1 text-xs font-extrabold tracking-widest text-[#C84662]">
          404 · KHÔNG TÌM THẤY TRANG
        </span>

        <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1F1A24]">
          Điểm đến này không tồn tại
        </h1>

        <p className="mt-2.5 text-sm leading-relaxed text-[#5A5263]">
          Đường dẫn bạn truy cập có thể đã thay đổi, chuyến đi đã bị xóa hoặc
          bạn chưa có quyền xem nội dung này.
        </p>

        <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/explore"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#C84662] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#AD354F]"
          >
            <Compass className="h-4 w-4" />
            Khám phá địa điểm
          </Link>

          <Link
            href="/my-trips"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#EFE7E9] bg-white px-5 py-2.5 text-sm font-semibold text-[#5A5263] transition-colors hover:bg-slate-50"
          >
            <Map className="h-4 w-4" />
            Chuyến đi của tôi
          </Link>
        </div>

        <div className="mt-6 border-t border-[#EFE7E9]/70 pt-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A5263] transition-colors hover:text-[#AD354F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại trang chủ Travel Planner
          </Link>
        </div>
      </div>
    </div>
  );
}
