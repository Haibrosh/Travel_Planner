"use client";

import Link from "next/link";
import {
  Bell,
  Calendar,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { TripResponse } from "@/types/trip";
import { DEFAULT_DESTINATIONS } from "@/mocks/exploreData";

interface TripCardProps {
  trip: TripResponse;
  unreadMessagesCount?: number;
  unreadUpdatesCount?: number;
  onEdit?: (trip: TripResponse) => void;
  onDelete?: (trip: TripResponse) => void;
  onToggleStatus?: (
    trip: TripResponse,
    nextStatus: "PLANNING" | "COMPLETED",
  ) => void;
  isTogglingStatus?: boolean;
}

const PROVINCE_COVER_IMAGES: Record<string, string> = {
  "68": "https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=900&q=80",
  "48": "/images/landing/golden-bridge-da-nang-i.jpg",
  "79": "/images/landing/saigon-skyline-night-view.jpg",
  "01": "https://images.unsplash.com/photo-1555921015-5532091f6026?auto=format&fit=crop&w=900&q=80",
  "77": "/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg",
  "56": "/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg",
  "91": "/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg",
  "37": "/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg",
  "22": "/images/landing/ha-long-bay-vietnam-view-from-above.jpg",
  "46": "/images/landing/lanterns-in-hoi-an-vietnam-25708206924.jpg",
};

const TRIP_FALLBACK_COVERS = [
  "/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg",
  "/images/landing/golden-bridge-da-nang-i.jpg",
  "/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg",
  "/images/landing/ha-long-bay-vietnam-view-from-above.jpg",
  "/images/landing/lanterns-in-hoi-an-vietnam-25708206924.jpg",
];

function getCoverImage(trip: TripResponse): string {
  const code = trip.provinceCode ? String(trip.provinceCode) : "";
  if (code && PROVINCE_COVER_IMAGES[code]) {
    return PROVINCE_COVER_IMAGES[code];
  }
  const idx = Math.abs(Number(trip.tripId) || 0) % TRIP_FALLBACK_COVERS.length;
  return TRIP_FALLBACK_COVERS[idx];
}

export default function TripCard({
  trip,
  unreadMessagesCount = 0,
  unreadUpdatesCount = 0,
  onEdit,
  onDelete,
  onToggleStatus,
  isTogglingStatus = false,
}: TripCardProps) {
  const formatDate = (dateStr: string) => {
    try {
      const [year, month, day] = dateStr.split("-");
      return `${day}/${month}/${year}`;
    } catch {
      return dateStr;
    }
  };

  const calculateDays = (start: string, end: string) => {
    try {
      const s = new Date(start).getTime();
      const e = new Date(end).getTime();
      const days = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
      return days > 0 ? `${days} ngày` : "1 ngày";
    } catch {
      return "1 ngày";
    }
  };

  const destinationLabel =
    trip.destinationName ||
    DEFAULT_DESTINATIONS.find((d) => d.provinceCode === trip.provinceCode)
      ?.name ||
    (trip.provinceCode
      ? `Mã tỉnh #${trip.provinceCode}`
      : `Điểm đến #${trip.destinationId ?? 1}`);

  const coverUrl = getCoverImage(trip);
  const isCompleted = trip.status === "COMPLETED";
  const totalUnread = unreadMessagesCount + unreadUpdatesCount;

  return (
    <article
      style={{
        fontFamily: "'Be Vietnam Pro', system-ui, sans-serif",
      }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#E3CFD4] pastel-shadow pastel-shadow-hover"
    >
      {/* Liên kết phủ toàn thẻ để nhấn bất cứ đâu cũng mở chuyến đi, không cần nút to dưới đáy */}
      <Link
        href={`/trips/${trip.tripId}`}
        aria-label={`Mở lịch trình ${trip.name}`}
        className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84662] focus-visible:ring-offset-2"
      />

      {/* 1. Ảnh bìa theo điểm đến + Scrim trung tính giữ màu ảnh tự nhiên */}
      <div className="relative h-[168px] w-full overflow-hidden bg-slate-100">
        <img
          src={coverUrl}
          alt={trip.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.33,1,0.68,1)] group-hover:scale-105"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isCompleted
              ? "linear-gradient(180deg, rgba(15,23,42,0.06) 35%, rgba(30,41,59,0.84) 100%)"
              : "linear-gradient(180deg, rgba(15,23,42,0.04) 38%, rgba(15,23,42,0.78) 100%)",
          }}
        />

        {/* Góc trái: Badge Tỉnh/Thành + Badge số tin nhắn/cập nhật chưa đọc */}
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[65%]">
          <div className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#1F1A24] shadow-xs">
            <MapPin className="w-3 h-3 text-[#C84662]" />
            <span className="truncate">{destinationLabel}</span>
          </div>

          {unreadMessagesCount > 0 && (
            <span
              title={`${unreadMessagesCount} tin nhắn mới`}
              className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs tabular-nums"
            >
              <MessageSquare className="w-2.5 h-2.5" />
              <span>
                {unreadMessagesCount > 99 ? "99+" : unreadMessagesCount}
              </span>
            </span>
          )}

          {unreadUpdatesCount > 0 && (
            <span
              title={`${unreadUpdatesCount} cập nhật mới`}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs tabular-nums"
            >
              <Bell className="w-2.5 h-2.5" />
              <span>
                {unreadUpdatesCount > 99 ? "99+" : unreadUpdatesCount}
              </span>
            </span>
          )}
        </div>

        {/* Cụm nút thao tác nhanh nhỏ gọn — chỉ xuất hiện khi hover hoặc focus trên desktop */}
        {(onToggleStatus || onEdit || onDelete) && (
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:-translate-y-1 [@media(hover:hover)]:pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:translate-y-0 group-focus-within:pointer-events-auto">
            {onToggleStatus && (
              <button
                type="button"
                disabled={isTogglingStatus}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleStatus(trip, isCompleted ? "PLANNING" : "COMPLETED");
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-full shadow-sm backdrop-blur-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
                  isCompleted
                    ? "bg-[#1F7A63] text-white hover:bg-[#165B49]"
                    : "bg-white/95 text-[#1F7A63] hover:bg-[#1F7A63] hover:text-white"
                }`}
                title={
                  isCompleted
                    ? "Chuyển về đang lên lịch"
                    : "Đánh dấu hoàn thành"
                }
                aria-label={
                  isCompleted
                    ? "Chuyển về đang lên lịch"
                    : "Đánh dấu hoàn thành"
                }
              >
                {isCompleted ? (
                  <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.3]" />
                )}
              </button>
            )}

            {onEdit && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEdit(trip);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#1F1A24] shadow-sm backdrop-blur-xs transition-all hover:bg-[#1F1A24] hover:text-white active:scale-95 cursor-pointer"
                title="Chỉnh sửa chuyến đi"
                aria-label="Chỉnh sửa chuyến đi"
              >
                <Pencil className="w-3 h-3 stroke-[2.2]" />
              </button>
            )}

            {onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDelete(trip);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#5A5263] shadow-sm backdrop-blur-xs transition-all hover:bg-rose-600 hover:text-white active:scale-95 cursor-pointer"
                title="Xóa chuyến đi"
                aria-label="Xóa chuyến đi"
              >
                <Trash2 className="w-3 h-3 stroke-[2.2]" />
              </button>
            )}
          </div>
        )}

        {/* Tên chuyến đi & Nhãn trạng thái ở đáy ảnh bìa */}
        <div className="pointer-events-none absolute bottom-3 left-4 right-4 z-20 flex items-end justify-between gap-2">
          <h3 className="text-[17px] font-extrabold text-white leading-snug line-clamp-1">
            {trip.name}
          </h3>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${
              isCompleted
                ? "bg-slate-900/80 text-slate-100"
                : "bg-white/20 text-white border border-white/35 backdrop-blur-xs"
            }`}
          >
            {isCompleted ? "Hoàn thành" : "Đang lên lịch"}
          </span>
        </div>
      </div>

      {/* 2. Thông tin chi tiết gọn nhẹ, thoáng đãng */}
      <div className="flex flex-1 flex-col justify-between px-4 py-3.5 gap-2.5">
        {trip.description ? (
          <p className="text-xs text-[#5A5263] leading-relaxed line-clamp-2">
            {trip.description}
          </p>
        ) : (
          <p className="text-xs text-[#8D8598]">
            Chưa có ghi chú mô tả cho hành trình này.
          </p>
        )}

        <div className="flex items-center justify-between gap-2 text-xs text-[#5A5263] font-semibold tabular-nums pt-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-[#C84662] shrink-0" />
            <span className="truncate">
              {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-bold text-[#1F1A24] shrink-0">
              {calculateDays(trip.startDate, trip.endDate)}
            </span>
          </div>

          {totalUnread > 0 ? (
            <span className="shrink-0 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-extrabold text-rose-600">
              {totalUnread} mới
            </span>
          ) : (
            <span className="shrink-0 text-xs font-bold text-[#C84662] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:-translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0">
              Mở lịch trình
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
