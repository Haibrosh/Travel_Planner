"use client";

import React from "react";
import Link from "next/link";
import { Calendar, Compass, MapPin, Sparkles } from "lucide-react";

export interface ItineraryDayHeaderProps {
  dayNumber?: number;
  currentDate: string;
  totalPlaces: number;
  isFilteredByMap?: boolean;
  onToggleMapFilter?: () => void;
  onOptimizeRoute?: () => void;
  isOptimizing?: boolean;
  canOptimize?: boolean;
  exploreHref?: string;
}

export const ItineraryDayHeader: React.FC<ItineraryDayHeaderProps> = ({
  dayNumber,
  currentDate,
  totalPlaces,
  isFilteredByMap = false,
  onToggleMapFilter,
  onOptimizeRoute,
  isOptimizing = false,
  canOptimize = totalPlaces >= 2,
  exploreHref,
}) => {
  const isOptimizeDisabled = isOptimizing || !canOptimize || !onOptimizeRoute;
  const optimizeTitle = !canOptimize
    ? "Cần ít nhất 2 địa điểm trong ngày để tối ưu lộ trình"
    : "Tự động sắp xếp lại lộ trình tối ưu (2-opt)";

  return (
    <div className="flex flex-col gap-3 bg-white p-4 rounded-2xl border border-[#EFE7E9] shadow-xs">
      {/* Hàng trên: Ngày & Tổng số địa điểm */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 shrink-0 rounded-xl bg-[#FDF2F4] flex items-center justify-center text-[#C84662]">
          <Calendar className="w-5 h-5 stroke-[2.2]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-[#1F1A24] tracking-tight">
            {dayNumber !== undefined
              ? `Lộ trình Ngày ${dayNumber}`
              : `Lịch trình ngày ${currentDate}`}
          </h2>
          <p className="text-xs font-medium text-[#5A5263] tabular-nums">
            {dayNumber !== undefined ? (
              <>
                {currentDate} • Tổng số:{" "}
                <span className="font-bold text-[#C84662]">{totalPlaces}</span>{" "}
                địa điểm
              </>
            ) : (
              <>
                Tổng số:{" "}
                <span className="font-bold text-[#C84662]">{totalPlaces}</span>{" "}
                địa điểm
              </>
            )}
          </p>
        </div>
      </div>

      {/* Hàng dưới: Các nút tương tác (Lọc bản đồ, Tối ưu lộ trình, Khám phá thêm) */}
      <div className="flex flex-wrap items-center gap-2">
        {onToggleMapFilter && (
          <button
            type="button"
            onClick={onToggleMapFilter}
            aria-pressed={isFilteredByMap}
            className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              isFilteredByMap
                ? "bg-[#C84662] text-white shadow-xs hover:bg-[#AD354F]"
                : "bg-slate-100 hover:bg-slate-200 text-[#5A5263]"
            }`}
            title={
              isFilteredByMap
                ? "Đang chỉ xem các địa điểm của ngày này trên bản đồ — bấm để xem cả chuyến đi"
                : "Chỉ hiển thị các điểm của ngày này lên bản đồ"
            }
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isFilteredByMap
                ? "Đang lọc ngày này"
                : "Xem ngày này trên bản đồ"}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOptimizeRoute}
          disabled={isOptimizeDisabled}
          className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#E3919F] to-[#C84662] hover:from-[#C84662] hover:to-[#AD354F] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
          title={optimizeTitle}
        >
          <Sparkles
            className={`w-3.5 h-3.5 shrink-0 ${isOptimizing ? "animate-spin" : ""}`}
          />
          <span>{isOptimizing ? "Đang tối ưu..." : "Tối ưu lộ trình"}</span>
        </button>

        {exploreHref && (
          <Link
            href={exploreHref}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C84662]/30 bg-[#FDF2F4]/70 px-3 py-2 text-xs font-bold text-[#AD354F] hover:bg-[#F5D0D6]/50 transition-colors"
          >
            <Compass className="w-3.5 h-3.5 text-[#C84662]" />
            <span>Khám phá thêm</span>
          </Link>
        )}
      </div>
    </div>
  );
};
