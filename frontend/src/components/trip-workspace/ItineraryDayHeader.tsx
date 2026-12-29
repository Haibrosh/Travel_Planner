"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  Sparkles,
} from "lucide-react";
import type { GoogleMapsRouteResult } from "@/utils/googleMaps";
import { formatDurationVietnamese } from "@/utils/itinerarySchedule";
import type { WeatherForecastResponse } from "@/services/weather.service";
import { DayWeatherSummaryBadge } from "@/components/trip-workspace/WeatherBadge";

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
  googleMapsRoute?: GoogleMapsRouteResult;
  totalDistanceKm?: number;
  totalTravelMinutes?: number;
  conflictErrorCount?: number;
  conflictWarningCount?: number;
  dayWeather?: WeatherForecastResponse | null;
  isWeatherLoading?: boolean;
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
  googleMapsRoute,
  totalDistanceKm = 0,
  totalTravelMinutes = 0,
  conflictErrorCount = 0,
  conflictWarningCount = 0,
  dayWeather = null,
  isWeatherLoading = false,
}) => {
  const isOptimizeDisabled = isOptimizing || !canOptimize || !onOptimizeRoute;
  const optimizeTitle = !canOptimize
    ? "Cần ít nhất 2 địa điểm trong ngày để tối ưu lộ trình"
    : "Tự động sắp xếp lại lộ trình tối ưu (2-opt)";

  const hasMapsUrl = Boolean(googleMapsRoute?.url);
  const mapsTitle = !hasMapsUrl
    ? "Thêm ít nhất 1 địa điểm để mở chỉ đường trên Google Maps"
    : googleMapsRoute && googleMapsRoute.truncatedCount > 0
      ? `Mở tuyến đường trên Google Maps (hỗ trợ tối đa ${googleMapsRoute.includedStops} điểm đầu tiên trong ngày)`
      : googleMapsRoute && googleMapsRoute.includedStops === 1
        ? "Mở chỉ đường tới địa điểm này trên Google Maps"
        : `Mở chỉ đường nối ${googleMapsRoute?.includedStops ?? totalPlaces} điểm trong ngày trên Google Maps`;

  const totalConflicts = conflictErrorCount + conflictWarningCount;

  return (
    <div className="flex flex-col gap-3 bg-white p-4 rounded-2xl border border-[#EFE7E9] shadow-xs">
      {/* Hàng trên: Ngày, Tổng số địa điểm & Tóm tắt quãng đường / cảnh báo */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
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
                  {currentDate} •{" "}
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
              {totalPlaces >= 2 && totalDistanceKm > 0 && (
                <>
                  {" "}
                  • {totalDistanceKm.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km
                  {totalTravelMinutes > 0
                    ? ` (${formatDurationVietnamese(totalTravelMinutes)})`
                    : ""}
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          {totalPlaces > 0 && (
            <DayWeatherSummaryBadge
              forecast={dayWeather}
              isLoading={isWeatherLoading}
            />
          )}

          {totalConflicts > 0 && (
            <span
              title={
                conflictErrorCount > 0
                  ? `${conflictErrorCount} xung đột giờ hoặc thiếu thời gian di chuyển`
                  : `${conflictWarningCount} chặng sát giờ (< 10 phút dự phòng)`
              }
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                conflictErrorCount > 0
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : "bg-amber-50 text-amber-800 border border-amber-200"
              }`}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>{totalConflicts} cảnh báo giờ</span>
            </span>
          )}
        </div>
      </div>

      {/* Hàng dưới: Các nút tương tác (Lọc bản đồ, Tối ưu lộ trình, Google Maps, Khám phá thêm) */}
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
          className="px-3.5 py-2 rounded-xl bg-[#C84662] hover:bg-[#AD354F] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
          title={optimizeTitle}
        >
          <Sparkles
            className={`w-3.5 h-3.5 shrink-0 ${isOptimizing ? "animate-spin" : ""}`}
          />
          <span>{isOptimizing ? "Đang tối ưu..." : "Tối ưu lộ trình"}</span>
        </button>

        {hasMapsUrl && googleMapsRoute?.url ? (
          <a
            href={googleMapsRoute.url}
            target="_blank"
            rel="noopener noreferrer"
            title={mapsTitle}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBDDCE] bg-[#E8F5F0] hover:bg-[#D5ECE3] px-3 py-2 text-xs font-bold text-[#145C4A] transition-colors"
          >
            <Navigation className="w-3.5 h-3.5 shrink-0 text-[#1F7A63]" />
            <span>Google Maps</span>
            <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            title={mapsTitle}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-bold text-zinc-400 cursor-not-allowed"
          >
            <Navigation className="w-3.5 h-3.5 shrink-0" />
            <span>Google Maps</span>
          </button>
        )}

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
