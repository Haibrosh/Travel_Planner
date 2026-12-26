'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CalendarRange,
  Check,
  CheckSquare,
  Clock,
  FileDown,
  MapPin,
  Phone,
  Printer,
  StickyNote,
  Wallet,
  X,
} from 'lucide-react';
import type { TripResponse } from '@/types/trip';
import { useItineraryQuery } from '@/hooks/useItinerary';
import {
  useBudgetSummaryQuery,
  useExpenseBalancesQuery,
} from '@/hooks/useBudget';
import { useChecklistQuery } from '@/hooks/useChecklist';
import {
  CATEGORY_LABEL_MAP,
} from '@/services/explore.service';
import {
  analyzeDaySchedule,
  formatDurationVietnamese,
} from '@/utils/itinerarySchedule';
import { getLocalDateInputValue, parseLocalDateString } from '@/utils/dateTime';
import type { ItineraryItemResponse } from '@/services/itinerary.service';

export interface TripPdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: TripResponse;
}

const currencyFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

function formatCurrency(value: number): string {
  return currencyFormatter.format(Math.round(Number(value) || 0));
}

function formatViDate(rawDate: string): string {
  try {
    const [y, m, d] = rawDate.split('-');
    if (y && m && d) return `${d}/${m}/${y}`;
    return rawDate;
  } catch {
    return rawDate;
  }
}

function buildTripDays(trip: TripResponse) {
  try {
    const start = parseLocalDateString(trip.startDate);
    const end = parseLocalDateString(trip.endDate);
    const days: { dayNum: number; dateLabel: string; rawDate: string }[] = [];
    const current = new Date(start);
    let dayNum = 1;
    while (current <= end && dayNum <= 30) {
      const dateLabel = current.toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      days.push({
        dayNum,
        dateLabel,
        rawDate: getLocalDateInputValue(current),
      });
      current.setDate(current.getDate() + 1);
      dayNum++;
    }
    return days.length > 0
      ? days
      : [{ dayNum: 1, dateLabel: formatViDate(trip.startDate), rawDate: trip.startDate }];
  } catch {
    return [{ dayNum: 1, dateLabel: formatViDate(trip.startDate), rawDate: trip.startDate }];
  }
}

function sanitizePdfFilename(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

export default function TripPdfExportModal({
  isOpen,
  onClose,
  trip,
}: TripPdfExportModalProps) {
  const [includeItinerary, setIncludeItinerary] = useState(true);
  const [includeBudget, setIncludeBudget] = useState(true);
  const [includeChecklist, setIncludeChecklist] = useState(true);

  const { data: itineraryItems = [], isLoading: isItineraryLoading } =
    useItineraryQuery(isOpen ? trip.tripId : null);
  const { data: budgetSummary, isLoading: isBudgetLoading } =
    useBudgetSummaryQuery(isOpen && includeBudget ? trip.tripId : null);
  const { data: balanceData, isLoading: isBalanceLoading } =
    useExpenseBalancesQuery(isOpen && includeBudget ? trip.tripId : null);
  const { data: checklistItems = [], isLoading: isChecklistLoading } =
    useChecklistQuery(isOpen && includeChecklist ? trip.tripId : null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const daysList = useMemo(() => buildTripDays(trip), [trip]);

  const itemsByDay = useMemo(() => {
    const grouped = new Map<number, ItineraryItemResponse[]>();
    for (const day of daysList) {
      grouped.set(day.dayNum, []);
    }
    for (const item of itineraryItems) {
      if (item.dayNumber !== null && item.dayNumber > 0) {
        const list = grouped.get(item.dayNumber) ?? [];
        list.push(item);
        grouped.set(item.dayNumber, list);
      }
    }
    for (const [dayNum, list] of grouped.entries()) {
      grouped.set(
        dayNum,
        [...list].sort((a, b) => a.positionIndex - b.positionIndex)
      );
    }
    return grouped;
  }, [daysList, itineraryItems]);

  const unassignedItems = useMemo(
    () => itineraryItems.filter((item) => item.dayNumber === null),
    [itineraryItems]
  );

  const scheduledStopCount = useMemo(
    () => itineraryItems.filter((item) => (item.dayNumber ?? 0) > 0).length,
    [itineraryItems]
  );

  const isAnyLoading =
    (includeItinerary && isItineraryLoading) ||
    (includeBudget && (isBudgetLoading || isBalanceLoading)) ||
    (includeChecklist && isChecklistLoading);

  const nothingSelected =
    !includeItinerary && !includeBudget && !includeChecklist;

  const destinationLabel =
    trip.destinationName ||
    (trip.provinceCode ? `Mã tỉnh #${trip.provinceCode}` : 'Việt Nam');

  const handlePrintPdf = () => {
    if (typeof window === 'undefined' || nothingSelected) return;

    const previousTitle = document.title;
    const safeSlug = sanitizePdfFilename(trip.name) || 'Chuyen_Di';
    document.title = `TravelPlanner_${safeSlug}_${trip.startDate}`;

    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };

    window.addEventListener('afterprint', restoreTitle);
    // Đảm bảo React đã commit DOM bản in trước khi mở hộp thoại in/lưu PDF
    window.requestAnimationFrame(() => {
      window.print();
      window.setTimeout(restoreTitle, 3000);
    });
  };

  if (!isOpen) return null;

  const exportedAtLabel = new Date().toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const printableDocument = (
    <div
      className="trip-print-root hidden print:block bg-white text-[#1F1A24]"
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
    >
      {/* Header trang bìa gọn gàng cho bản PDF A4 */}
      <header className="border-b-2 border-[#1F1A24] pb-4 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C84662]">
              Travel Planner · Bản lưu xem ngoại tuyến
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#1F1A24] leading-tight">
              {trip.name}
            </h1>
            {trip.description && (
              <p className="mt-1 text-xs text-[#463F4E] leading-relaxed">
                {trip.description}
              </p>
            )}
          </div>
          <div className="text-right text-xs text-[#463F4E] shrink-0 tabular-nums space-y-0.5">
            <p className="font-bold text-[#1F1A24]">{destinationLabel}</p>
            <p>
              {formatViDate(trip.startDate)} – {formatViDate(trip.endDate)} (
              {daysList.length} ngày)
            </p>
            <p>Người tạo: @{trip.ownerUsername}</p>
            <p className="text-[10px] text-[#5A5263]">Xuất lúc: {exportedAtLabel}</p>
          </div>
        </div>
      </header>

      {/* 1. LỊCH TRÌNH CHI TIẾT TỪNG NGÀY */}
      {includeItinerary && (
        <section className="mb-7 space-y-5">
          <h2 className="text-base font-extrabold text-[#1F1A24] border-b border-[#D8D1D4] pb-1.5">
            Lịch trình chi tiết ({scheduledStopCount} địa điểm)
          </h2>

          {daysList.map((day) => {
            const stops = itemsByDay.get(day.dayNum) ?? [];
            const daySchedule = analyzeDaySchedule(stops);

            return (
              <div key={day.dayNum} className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 rounded-lg bg-[#F5F3F2] px-3 py-2 break-after-avoid">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1F1A24]">
                      Ngày {day.dayNum} — {day.dateLabel}
                    </h3>
                  </div>
                  <p className="text-[11px] font-semibold text-[#463F4E] tabular-nums">
                    {stops.length} điểm dừng
                    {stops.length >= 2 && daySchedule.totalDistanceKm > 0
                      ? ` · ≈ ${daySchedule.totalDistanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km (${formatDurationVietnamese(daySchedule.totalTravelMinutes)})`
                      : ''}
                  </p>
                </div>

                {stops.length === 0 ? (
                  <p className="px-3 text-xs italic text-[#5A5263]">
                    Chưa có địa điểm nào được xếp trong ngày này.
                  </p>
                ) : (
                  <ol className="space-y-2">
                    {stops.map((item, idx) => {
                      const { place } = item;
                      const leg = daySchedule.legs[idx];
                      const timeText =
                        item.startTime && item.endTime
                          ? `${item.startTime} – ${item.endTime}`
                          : item.startTime
                            ? `Từ ${item.startTime}`
                            : item.endTime
                              ? `Đến ${item.endTime}`
                              : 'Chưa hẹn giờ';

                      return (
                        <li
                          key={item.itemId}
                          className="break-inside-avoid rounded-lg border border-[#E5DFE2] px-3 py-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#C84662] text-[10px] font-extrabold text-white mt-0.5 tabular-nums">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-[#1F1A24]">
                                  {place.name}
                                </p>
                                <p className="text-[11px] text-[#463F4E] mt-0.5">
                                  {CATEGORY_LABEL_MAP[place.category] ||
                                    place.subcategory ||
                                    'Điểm tham quan'}
                                  {place.address ? ` · ${place.address}` : ''}
                                </p>
                                {(place.openingHours || place.phone) && (
                                  <p className="text-[10px] text-[#5A5263] mt-0.5 flex flex-wrap gap-3">
                                    {place.openingHours && (
                                      <span>Giờ mở cửa: {place.openingHours}</span>
                                    )}
                                    {place.phone && (
                                      <span className="inline-flex items-center gap-0.5">
                                        <Phone className="inline h-2.5 w-2.5" />
                                        {place.phone}
                                      </span>
                                    )}
                                  </p>
                                )}
                                {item.note && (
                                  <p className="mt-1 rounded bg-[#FDF8EC] px-2 py-1 text-[11px] text-[#4A3B17]">
                                    Ghi chú: {item.note}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="shrink-0 text-[11px] font-bold text-[#AD354F] tabular-nums">
                              {timeText}
                            </span>
                          </div>

                          {leg && (leg.hasCoordinates || leg.severity !== 'ok') && (
                            <div
                              className={`mt-2 pt-1.5 border-t border-dashed border-[#E5DFE2] text-[10px] flex flex-wrap items-center justify-between gap-2 ${
                                leg.severity === 'error'
                                  ? 'text-rose-700 font-bold'
                                  : leg.severity === 'warning'
                                    ? 'text-amber-800 font-semibold'
                                    : 'text-[#5A5263]'
                              }`}
                            >
                              <span>
                                Chặng tới điểm #{idx + 2}:{' '}
                                {leg.distanceKm !== null && leg.travelMinutes !== null
                                  ? `≈ ${leg.distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km (${formatDurationVietnamese(leg.travelMinutes)})`
                                  : 'Chưa có tọa độ'}
                              </span>
                              {leg.headline && <span>Lưu ý: {leg.headline}</span>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            );
          })}

          {unassignedItems.length > 0 && (
            <div className="break-inside-avoid rounded-lg border border-dashed border-[#D8D1D4] p-3">
              <p className="text-xs font-extrabold text-[#1F1A24] mb-1.5">
                Địa điểm dự phòng chưa xếp ngày ({unassignedItems.length})
              </p>
              <ul className="space-y-1 text-[11px] text-[#463F4E]">
                {unassignedItems.map((item) => (
                  <li key={item.itemId}>
                    • <strong className="text-[#1F1A24]">{item.place.name}</strong>
                    {item.place.address ? ` — ${item.place.address}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* 2. TÓM TẮT NGÂN SÁCH & CÔNG NỢ */}
      {includeBudget && budgetSummary && (
        <section className="mb-7 break-inside-avoid space-y-3">
          <h2 className="text-base font-extrabold text-[#1F1A24] border-b border-[#D8D1D4] pb-1.5">
            Ngân sách & Cân bằng chi tiêu
          </h2>

          <div className="grid grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-lg border border-[#E5DFE2] p-3">
              <p className="text-[10px] font-bold uppercase text-[#5A5263]">
                Ngân sách dự kiến
              </p>
              <p className="mt-1 text-sm font-extrabold text-[#1F1A24]">
                {formatCurrency(budgetSummary.totalBudget)}
              </p>
            </div>
            <div className="rounded-lg border border-[#E5DFE2] p-3">
              <p className="text-[10px] font-bold uppercase text-[#5A5263]">
                Tổng đã chi ({budgetSummary.expenseCount} khoản)
              </p>
              <p className="mt-1 text-sm font-extrabold text-[#C84662]">
                {formatCurrency(budgetSummary.totalSpent)}
              </p>
            </div>
            <div className="rounded-lg border border-[#E5DFE2] p-3">
              <p className="text-[10px] font-bold uppercase text-[#5A5263]">
                Còn lại
              </p>
              <p
                className={`mt-1 text-sm font-extrabold ${
                  budgetSummary.remainingBudget < 0
                    ? 'text-rose-700'
                    : 'text-[#1F7A63]'
                }`}
              >
                {formatCurrency(budgetSummary.remainingBudget)}
              </p>
            </div>
          </div>

          {balanceData && balanceData.suggestedSettlements.length > 0 && (
            <div className="rounded-lg border border-[#E5DFE2] p-3">
              <p className="text-xs font-extrabold text-[#1F1A24] mb-1.5">
                Đề xuất chuyển khoản cấn trừ công nợ
              </p>
              <ul className="space-y-1 text-xs text-[#1F1A24] tabular-nums">
                {balanceData.suggestedSettlements.map((s, idx) => (
                  <li
                    key={`${s.fromUserId}-${s.toUserId}-${idx}`}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      @{s.fromUsername} chuyển cho @{s.toUsername}
                    </span>
                    <span className="font-extrabold text-[#C84662]">
                      {formatCurrency(s.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* 3. DANH SÁCH HÀNH LÝ */}
      {includeChecklist && (
        <section className="break-inside-avoid space-y-3">
          <h2 className="text-base font-extrabold text-[#1F1A24] border-b border-[#D8D1D4] pb-1.5">
            Danh sách hành lý ({checklistItems.filter((c) => c.isCompleted).length}/
            {checklistItems.length} đã chuẩn bị)
          </h2>

          {checklistItems.length === 0 ? (
            <p className="text-xs italic text-[#5A5263]">
              Chưa có mục hành lý nào trong chuyến đi.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-x-5 gap-y-1.5">
              {checklistItems.map((item) => (
                <div
                  key={item.itemId}
                  className="flex items-start gap-2 text-xs py-0.5"
                >
                  <span
                    className={`mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border ${
                      item.isCompleted
                        ? 'border-[#1F7A63] bg-[#1F7A63] text-white'
                        : 'border-[#5A5263] bg-white'
                    }`}
                  >
                    {item.isCompleted && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                  <span
                    className={
                      item.isCompleted
                        ? 'line-through text-[#5A5263]'
                        : 'text-[#1F1A24]'
                    }
                  >
                    {item.name}{' '}
                    <span className="text-[10px] text-[#5A5263]">
                      ({item.category})
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );

  return (
    <>
      {/* Modal tuỳ chọn xuất PDF trên màn hình */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-export-modal-title"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs print:hidden"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#EFE7E9] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C84662]">
                <FileDown className="h-4 w-4 stroke-[2.3]" />
              </div>
              <div>
                <h2
                  id="pdf-export-modal-title"
                  className="text-sm font-extrabold text-[#1F1A24]"
                >
                  Xuất lịch trình PDF xem offline
                </h2>
                <p className="text-xs text-[#5A5263]">
                  Chuẩn khổ A4 tiếng Việt, dễ xem khi đi vùng sóng yếu
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp thoại xuất PDF"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {/* Tóm tắt chuyến đi */}
            <div className="rounded-xl bg-[#F5F3F2] px-3.5 py-3 space-y-1">
              <p className="text-xs font-extrabold text-[#1F1A24] truncate">
                {trip.name}
              </p>
              <p className="text-[11px] text-[#5A5263] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#C84662]" />
                  {destinationLabel}
                </span>
                <span>•</span>
                <span>{daysList.length} ngày</span>
                <span>•</span>
                <span>{scheduledStopCount} địa điểm</span>
              </p>
            </div>

            {/* Chọn các mục đưa vào file PDF */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#1F1A24]">
                Chọn nội dung đưa vào bản PDF:
              </p>

              <label className="flex items-start gap-3 rounded-xl border border-[#EFE7E9] p-3 cursor-pointer hover:bg-[#FCFBF9] transition-colors">
                <input
                  type="checkbox"
                  checked={includeItinerary}
                  onChange={(e) => setIncludeItinerary(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#C84662] rounded cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#1F1A24]">
                    <CalendarRange className="h-3.5 w-3.5 text-[#C84662]" />
                    <span>Lịch trình chi tiết từng ngày</span>
                  </span>
                  <span className="block text-[11px] text-[#5A5263] mt-0.5">
                    Giờ tham quan, địa chỉ, ghi chú, số điện thoại và khoảng cách từng chặng.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-[#EFE7E9] p-3 cursor-pointer hover:bg-[#FCFBF9] transition-colors">
                <input
                  type="checkbox"
                  checked={includeBudget}
                  onChange={(e) => setIncludeBudget(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#C84662] rounded cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#1F1A24]">
                    <Wallet className="h-3.5 w-3.5 text-[#C84662]" />
                    <span>Ngân sách & Cấn trừ công nợ</span>
                  </span>
                  <span className="block text-[11px] text-[#5A5263] mt-0.5">
                    Tổng ngân sách, tổng chi tiêu hiện tại và danh sách chuyển khoản.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-[#EFE7E9] p-3 cursor-pointer hover:bg-[#FCFBF9] transition-colors">
                <input
                  type="checkbox"
                  checked={includeChecklist}
                  onChange={(e) => setIncludeChecklist(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#C84662] rounded cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#1F1A24]">
                    <CheckSquare className="h-3.5 w-3.5 text-[#C84662]" />
                    <span>Danh sách hành lý (Checklist)</span>
                  </span>
                  <span className="block text-[11px] text-[#5A5263] mt-0.5">
                    Kèm ô tích chọn gọn gàng để kiểm tra đồ dùng trước khi xuất phát.
                  </span>
                </div>
              </label>
            </div>

            {nothingSelected && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Vui lòng chọn ít nhất một nội dung để xuất PDF.</span>
              </p>
            )}

            <p className="text-[11px] leading-relaxed text-[#5A5263] flex items-start gap-1.5">
              <StickyNote className="h-3.5 w-3.5 text-[#C84662] shrink-0 mt-0.5" />
              <span>
                Trong hộp thoại trình duyệt mở ra, chọn <strong>Lưu dưới dạng PDF (Save as PDF)</strong> để tải file về máy.
              </span>
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#EFE7E9] bg-[#FCFBF9] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#EFE7E9] bg-white px-4 py-2 text-xs font-bold text-[#5A5263] hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={nothingSelected || isAnyLoading}
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isAnyLoading ? (
                <>
                  <Clock className="h-3.5 w-3.5 animate-spin" />
                  <span>Đang tải dữ liệu...</span>
                </>
              ) : (
                <>
                  <Printer className="h-3.5 w-3.5" />
                  <span>In / Lưu file PDF</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Portal đặt bản in trực tiếp trong document.body để không bị cắt bởi h-dvh overflow-hidden */}
      {typeof document !== 'undefined' &&
        createPortal(printableDocument, document.body)}
    </>
  );
}
