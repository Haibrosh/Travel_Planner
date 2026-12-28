'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { TripResponse } from '@/types/trip';
import type {
  AiGenerateItineraryPayload,
  AiItineraryDraftDto,
  AiItineraryScope,
  AiTripPace,
  AiTripStyle,
} from '@/services/ai.service';
import {
  useApplyAiItineraryMutation,
  useGenerateAiItineraryMutation,
} from '@/hooks/useTripAi';
import {
  CATEGORY_LABEL_MAP,
  formatRatingLabel,
  getPlaceFallbackImage,
} from '@/services/explore.service';
import { getDayColor } from '@/utils/dayColors';

export interface AiItineraryArchitectModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: TripResponse;
  totalDays: number;
  emptyDayCount: number;
  hasScheduledStops: boolean;
  onApplied?: (appliedCount: number, daysCount: number) => void;
}

const PACE_OPTIONS: {
  id: AiTripPace;
  title: string;
  desc: string;
}[] = [
  {
    id: 'RELAXED',
    title: 'Thong dong',
    desc: '~3 điểm/ngày · Dư dả nghỉ ngơi',
  },
  {
    id: 'BALANCED',
    title: 'Cân bằng',
    desc: '~4 điểm/ngày · Vừa vặn di chuyển',
  },
  {
    id: 'INTENSIVE',
    title: 'Khám phá dày',
    desc: '~5 điểm/ngày · Trải nghiệm tối đa',
  },
];

const STYLE_OPTIONS: {
  id: AiTripStyle;
  label: string;
}[] = [
  { id: 'ATTRACTION_CULTURE', label: 'Danh thắng & Văn hóa' },
  { id: 'FOOD_CAFE', label: 'Ẩm thực & Cà phê' },
  { id: 'NATURE_RELAX', label: 'Thiên nhiên & Nghỉ dưỡng' },
  { id: 'PHOTO_CHECKIN', label: 'Góc chụp ảnh đẹp' },
];

const START_HOUR_OPTIONS = ['07:30', '08:30', '09:30'] as const;

function extractAiError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeErr = err as {
      userMessage?: string;
      response?: { data?: { message?: string } };
      message?: string;
    };
    if (maybeErr.userMessage) return maybeErr.userMessage;
    if (maybeErr.response?.data?.message) return maybeErr.response.data.message;
  }
  return fallback;
}

function buildStopKey(dayNumber: number, placeId: number): string {
  return `${dayNumber}:${placeId}`;
}

export default function AiItineraryArchitectModal(
  props: AiItineraryArchitectModalProps
) {
  if (!props.isOpen) return null;
  return <AiItineraryArchitectModalBody {...props} />;
}

function AiItineraryArchitectModalBody({
  onClose,
  trip,
  totalDays,
  emptyDayCount,
  hasScheduledStops,
  onApplied,
}: AiItineraryArchitectModalProps) {
  const defaultScope: AiItineraryScope =
    hasScheduledStops && emptyDayCount > 0 ? 'EMPTY_DAYS_ONLY' : 'ALL_DAYS';

  const [scope, setScope] = useState<AiItineraryScope>(defaultScope);
  const [pace, setPace] = useState<AiTripPace>('BALANCED');
  const [styles, setStyles] = useState<AiTripStyle[]>([
    'ATTRACTION_CULTURE',
    'FOOD_CAFE',
  ]);
  const [startHour, setStartHour] = useState<string>('08:30');
  const [extraNote, setExtraNote] = useState<string>('');

  const [draft, setDraft] = useState<AiItineraryDraftDto | null>(null);
  const [excludedKeys, setExcludedKeys] = useState<Record<string, boolean>>({});
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const generateMutation = useGenerateAiItineraryMutation(trip.tripId);
  const applyMutation = useApplyAiItineraryMutation(trip.tripId);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !generateMutation.isPending &&
        !applyMutation.isPending
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose, generateMutation.isPending, applyMutation.isPending]);

  const routeLabel = useMemo(() => {
    if (trip.destinations && trip.destinations.length > 0) {
      return trip.destinations.map((d) => d.name).join(' → ');
    }
    return trip.destinationName || `Mã tỉnh #${trip.provinceCode}`;
  }, [trip.destinations, trip.destinationName, trip.provinceCode]);

  const toggleStyle = (styleId: AiTripStyle) => {
    setStyles((prev) => {
      if (prev.includes(styleId)) {
        return prev.length > 1 ? prev.filter((s) => s !== styleId) : prev;
      }
      return [...prev, styleId];
    });
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    const payload: AiGenerateItineraryPayload = {
      pace,
      styles,
      startHour,
      scope,
      extraNote: extraNote.trim() || undefined,
    };
    try {
      const result = await generateMutation.mutateAsync(payload);
      setExcludedKeys({});
      setDraft(result);
    } catch (err) {
      setErrorMsg(
        extractAiError(
          err,
          'Không thể sinh lịch trình gợi ý lúc này. Vui lòng thử lại.'
        )
      );
    }
  };

  const { totalDraftStops, selectedItems, selectedDayCount } = useMemo(() => {
    if (!draft) {
      return { totalDraftStops: 0, selectedItems: [], selectedDayCount: 0 };
    }
    let total = 0;
    const daysSet = new Set<number>();
    const chosen: {
      placeId: number;
      dayNumber: number;
      startTime: string;
      endTime: string;
      note: string | null;
    }[] = [];

    for (const day of draft.days) {
      for (const stop of day.stops) {
        total += 1;
        const key = buildStopKey(day.dayNumber, stop.placeId);
        if (!excludedKeys[key]) {
          daysSet.add(day.dayNumber);
          chosen.push({
            placeId: stop.placeId,
            dayNumber: day.dayNumber,
            startTime: stop.startTime,
            endTime: stop.endTime,
            note: stop.reason ?? null,
          });
        }
      }
    }

    return {
      totalDraftStops: total,
      selectedItems: chosen,
      selectedDayCount: daysSet.size,
    };
  }, [draft, excludedKeys]);

  const handleToggleStop = (dayNumber: number, placeId: number) => {
    const key = buildStopKey(dayNumber, placeId);
    setExcludedKeys((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleApply = async () => {
    if (!draft || selectedItems.length === 0) return;
    setErrorMsg(null);
    const isFullReplace = draft.scope === 'ALL_DAYS';
    try {
      await applyMutation.mutateAsync({
        replaceTargetDays: true,
        clearAllScheduledDays: isFullReplace,
        items: selectedItems,
      });
      onApplied?.(selectedItems.length, selectedDayCount);
      onClose();
    } catch (err) {
      setErrorMsg(
        extractAiError(
          err,
          'Không thể lưu lịch trình vào chuyến đi. Vui lòng thử lại.'
        )
      );
    }
  };

  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="fixed inset-0 z-[700] flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px] animate-in fade-in duration-150"
      onClick={() => {
        if (!generateMutation.isPending && !applyMutation.isPending) {
          onClose();
        }
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#EFE7E9] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C84662]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#1F1A24] truncate">
                AI Kiến trúc sư hành trình
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5A5263] truncate">
                <MapPin className="h-3.5 w-3.5 text-[#C84662] shrink-0" />
                <span className="font-semibold text-[#1F1A24] truncate">
                  {routeLabel}
                </span>
                <span>·</span>
                <span className="shrink-0">{totalDays} ngày</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={generateMutation.isPending || applyMutation.isPending}
            onClick={onClose}
            aria-label="Đóng cửa sổ AI"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#1F1A24] transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!draft ? (
            <form
              id="ai-itinerary-preferences-form"
              onSubmit={(e) => {
                void handleGenerate(e);
              }}
              className="space-y-5"
            >
              {/* Phạm vi áp dụng nếu chuyến đi đã có địa điểm */}
              {hasScheduledStops && (
                <div className="space-y-2">
                  <label className="block text-xs font-extrabold text-[#1F1A24]">
                    Phạm vi lên lịch
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={emptyDayCount === 0}
                      onClick={() => setScope('EMPTY_DAYS_ONLY')}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        emptyDayCount === 0
                          ? 'border-[#EFE7E9] bg-slate-50 opacity-55 cursor-not-allowed'
                          : scope === 'EMPTY_DAYS_ONLY'
                            ? 'border-[#C84662] bg-[#FDF2F4]/80 cursor-pointer'
                            : 'border-[#EFE7E9] bg-white hover:border-[#E3919F] cursor-pointer'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#1F1A24]">
                        Chỉ điền ngày còn trống
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5A5263]">
                        {emptyDayCount > 0
                          ? `Giữ nguyên các ngày đã xếp, điền ${emptyDayCount} ngày trống`
                          : 'Tất cả các ngày hiện đã có địa điểm'}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setScope('ALL_DAYS')}
                      className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        scope === 'ALL_DAYS'
                          ? 'border-[#C84662] bg-[#FDF2F4]/80'
                          : 'border-[#EFE7E9] bg-white hover:border-[#E3919F]'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#1F1A24]">
                        Thiết kế mới toàn bộ
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5A5263]">
                        Lập phương án mới cho trọn vẹn {Math.min(14, totalDays)}{' '}
                        ngày
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Nhịp độ */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-[#1F1A24]">
                  Nhịp độ di chuyển
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PACE_OPTIONS.map((opt) => {
                    const active = pace === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPace(opt.id)}
                        className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#C84662] bg-[#FDF2F4]/80 shadow-2xs'
                            : 'border-[#EFE7E9] bg-[#FCFBF9] hover:border-[#E3919F] hover:bg-white'
                        }`}
                      >
                        <p
                          className={`text-xs font-extrabold ${
                            active ? 'text-[#C84662]' : 'text-[#1F1A24]'
                          }`}
                        >
                          {opt.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5A5263]">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Gu trải nghiệm */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-[#1F1A24]">
                  Ưu tiên trải nghiệm (có thể chọn nhiều)
                </label>
                <div className="flex flex-wrap gap-2">
                  {STYLE_OPTIONS.map((opt) => {
                    const active = styles.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleStyle(opt.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'border-[#C84662] bg-[#C84662] text-white'
                            : 'border-[#EFE7E9] bg-white text-[#5A5263] hover:border-[#E3919F] hover:text-[#1F1A24]'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Giờ bắt đầu mỗi ngày */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-[#1F1A24]">
                  Giờ xuất phát buổi sáng
                </label>
                <div className="inline-flex rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] p-1 gap-1">
                  {START_HOUR_OPTIONS.map((hour) => {
                    const active = startHour === hour;
                    return (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => setStartHour(hour)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#C84662] shadow-2xs border border-[#F5D0D6]'
                            : 'text-[#5A5263] hover:text-[#1F1A24]'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>{hour}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Lưu ý thêm */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#1F1A24]">
                  Lưu ý riêng cho nhóm (tùy chọn)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={extraNote}
                  onChange={(e) => setExtraNote(e.target.value)}
                  placeholder="VD: Đi cùng gia đình có trẻ nhỏ, thích hải sản địa phương, hạn chế leo dốc..."
                  className="w-full rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-3.5 py-2.5 text-xs sm:text-sm text-[#1F1A24] placeholder:text-slate-400 focus:border-[#C84662] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              {generateMutation.isPending && (
                <div className="flex items-center gap-3 rounded-2xl border border-[#F5D0D6] bg-[#FDF2F4]/70 px-4 py-3.5 text-xs text-[#1F1A24]">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#C84662]" />
                  <div>
                    <p className="font-extrabold text-[#C84662]">
                      AI đang phân tích địa điểm thật và gom cụm lộ trình...
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#5A5263]">
                      Đối chiếu tọa độ bản đồ để tránh trùng lặp và xung đột khung giờ di chuyển.
                    </p>
                  </div>
                </div>
              )}
            </form>
          ) : (
            /* STEP 2: BẢN NHÁP XEM TRƯỚC & CHỌN LỌC */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9] px-4 py-3">
                <p className="text-xs leading-relaxed text-[#1F1A24] font-medium">
                  {draft.summary}
                </p>
                <button
                  type="button"
                  disabled={generateMutation.isPending || applyMutation.isPending}
                  onClick={() => setDraft(null)}
                  className="shrink-0 self-start sm:self-auto inline-flex items-center gap-1 text-xs font-bold text-[#C84662] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Đổi tiêu chí</span>
                </button>
              </div>

              <div className="space-y-4">
                {draft.days.map((day) => {
                  const dayColor = getDayColor(day.dayNumber);
                  return (
                    <div
                      key={day.dayNumber}
                      className="overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE7E9]/80 bg-[#FCF8F9] px-4 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            style={{ backgroundColor: dayColor }}
                            className="inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-extrabold text-white shrink-0"
                          >
                            Ngày {day.dayNumber}
                          </span>
                          <span className="text-xs font-extrabold text-[#1F1A24] truncate">
                            {day.themeTitle}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#EFE7E9] px-2.5 py-0.5 text-[11px] font-bold text-[#5A5263] shrink-0">
                          <MapPin className="h-3 w-3 text-[#C84662]" />
                          <span>{day.provinceName}</span>
                        </span>
                      </div>

                      <div className="divide-y divide-[#EFE7E9]/70">
                        {day.stops.map((stop) => {
                          const key = buildStopKey(day.dayNumber, stop.placeId);
                          const isSelected = !excludedKeys[key];
                          const fallbackImg = getPlaceFallbackImage(
                            stop.category,
                            stop.placeId
                          );
                          const photoKey = stop.photoUrl?.trim() || '';
                          const imgSrc =
                            !photoKey || failedPhotos[photoKey]
                              ? fallbackImg
                              : photoKey;

                          return (
                            <div
                              key={key}
                              onClick={() =>
                                handleToggleStop(day.dayNumber, stop.placeId)
                              }
                              className={`flex items-start gap-3 px-4 py-3 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-white hover:bg-[#FCFBF9]'
                                  : 'bg-slate-50/70 opacity-55'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                aria-label={`Chọn ${stop.placeName}`}
                                className="mt-1 h-4 w-4 shrink-0 accent-[#C84662] cursor-pointer"
                              />

                              <img
                                src={imgSrc}
                                alt={stop.placeName}
                                referrerPolicy="no-referrer"
                                onError={() => {
                                  if (photoKey) {
                                    setFailedPhotos((prev) => ({
                                      ...prev,
                                      [photoKey]: true,
                                    }));
                                  }
                                }}
                                className="h-12 w-12 shrink-0 rounded-xl object-cover bg-slate-100"
                              />

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className="rounded-md bg-[#FDF2F4] px-2 py-0.5 font-extrabold text-[#C84662] tabular-nums">
                                    {stop.startTime} – {stop.endTime}
                                  </span>
                                  <span className="font-semibold text-[#5A5263]">
                                    {CATEGORY_LABEL_MAP[stop.category] ||
                                      stop.subcategory ||
                                      'Điểm dừng'}
                                  </span>
                                  {stop.rating !== null &&
                                    stop.rating !== undefined && (
                                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 tabular-nums">
                                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                        {formatRatingLabel(Number(stop.rating))}
                                      </span>
                                    )}
                                </div>

                                <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#1F1A24] leading-snug">
                                  {stop.placeName}
                                </p>

                                {stop.reason && (
                                  <p className="mt-0.5 text-[11px] text-[#5A5263] leading-relaxed">
                                    {stop.reason}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EFE7E9] bg-[#FCFBF9] px-5 py-3.5">
          {!draft ? (
            <>
              <p className="text-[11px] text-[#5A5263]">
                100% địa điểm thật trên bản đồ · Duyệt trước khi lưu
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={generateMutation.isPending}
                  onClick={onClose}
                  className="rounded-xl border border-[#EFE7E9] bg-white px-4 py-2 text-xs font-bold text-[#5A5263] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  form="ai-itinerary-preferences-form"
                  disabled={generateMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {generateMutation.isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Đang thiết kế...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Thiết kế lịch trình</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 text-xs">
                <span className="font-bold text-[#1F1A24] tabular-nums">
                  Đã chọn {selectedItems.length}/{totalDraftStops} địa điểm
                </span>
                <button
                  type="button"
                  disabled={generateMutation.isPending || applyMutation.isPending}
                  onClick={() => {
                    void handleGenerate();
                  }}
                  className="inline-flex items-center gap-1 font-bold text-[#5A5263] hover:text-[#C84662] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      generateMutation.isPending ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Tạo phương án khác</span>
                </button>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={applyMutation.isPending}
                  onClick={onClose}
                  className="rounded-xl border border-[#EFE7E9] bg-white px-4 py-2 text-xs font-bold text-[#5A5263] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={
                    selectedItems.length === 0 ||
                    applyMutation.isPending ||
                    generateMutation.isPending
                  }
                  onClick={() => {
                    void handleApply();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F7A63] hover:bg-[#17614E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {applyMutation.isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Đang áp dụng...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        Áp dụng {selectedItems.length} địa điểm
                      </span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
