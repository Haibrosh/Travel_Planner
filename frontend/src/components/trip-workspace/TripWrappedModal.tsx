'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  RectangleVertical,
  Share2,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { TripResponse } from '@/types/trip';
import { useItineraryQuery } from '@/hooks/useItinerary';
import { useBudgetSummaryQuery } from '@/hooks/useBudget';
import { useCollaboratorsQuery } from '@/hooks/useCollaborators';
import { useChecklistQuery } from '@/hooks/useChecklist';
import { computeTripWrappedStats } from '@/utils/tripWrappedStats';
import {
  loadCanvasImage,
  renderTripWrappedToCanvas,
  WRAPPED_THEMES,
  type WrappedAspectRatio,
  type WrappedThemeId,
} from '@/utils/tripWrappedCanvas';

export interface TripWrappedModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: TripResponse;
}

function sanitizeSlug(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50) || 'Hanh_Trinh'
  );
}

export default function TripWrappedModal({
  isOpen,
  onClose,
  trip,
}: TripWrappedModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [aspect, setAspect] = useState<WrappedAspectRatio>('story');
  const [theme, setTheme] = useState<WrappedThemeId>('editorial-ivory');
  const [coverSource, setCoverSource] = useState<'scenic' | 'place'>('scenic');
  const [showExpenseStat, setShowExpenseStat] = useState(true);
  const [loadedCover, setLoadedCover] = useState<{
    url: string;
    img: HTMLImageElement | null;
  } | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );

  const { data: itineraryItems = [] } = useItineraryQuery(
    isOpen ? trip.tripId : null
  );
  const { data: budgetSummary } = useBudgetSummaryQuery(
    isOpen ? trip.tripId : null
  );
  const { data: collaborators } = useCollaboratorsQuery(
    isOpen ? trip.tripId : null
  );
  const { data: checklistItems } = useChecklistQuery(
    isOpen ? trip.tripId : null
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const stats = useMemo(
    () =>
      computeTripWrappedStats({
        trip,
        itineraryItems,
        budgetSummary,
        collaborators,
        checklistItems,
      }),
    [trip, itineraryItems, budgetSummary, collaborators, checklistItems]
  );

  const activeCoverUrl =
    coverSource === 'place' && stats.placePhotoCoverUrl
      ? stats.placePhotoCoverUrl
      : stats.defaultCoverUrl;

  const isCoverLoading = isOpen && loadedCover?.url !== activeCoverUrl;
  const loadedCoverImg =
    loadedCover?.url === activeCoverUrl ? loadedCover.img : null;

  // Tải ảnh bìa an toàn cho Canvas (tự động lùi về ảnh phong cảnh nội bộ nếu ảnh địa điểm lỗi)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const load = async () => {
      let img = await loadCanvasImage(activeCoverUrl);
      if (!img && activeCoverUrl !== stats.defaultCoverUrl) {
        img = await loadCanvasImage(stats.defaultCoverUrl);
      }
      if (!cancelled) {
        setLoadedCover({ url: activeCoverUrl, img });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeCoverUrl, stats.defaultCoverUrl]);

  // Vẽ lại Canvas tức thì mỗi khi đổi tỷ lệ, bảng màu, ảnh bìa hoặc dữ liệu
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    let cancelled = false;

    const paint = async () => {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // Bỏ qua nếu font đã sẵn sàng
        }
      }
      if (cancelled || !canvasRef.current) return;
      renderTripWrappedToCanvas(
        canvasRef.current,
        stats,
        {
          aspect,
          theme,
          showExpenseStat,
        },
        loadedCoverImg
      );
    };

    void paint();
    return () => {
      cancelled = true;
    };
  }, [isOpen, stats, aspect, theme, showExpenseStat, loadedCoverImg]);

  const canvasToBlob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(null);
        return;
      }
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
      } catch {
        resolve(null);
      }
    });

  const buildFilename = () => {
    const ratioTag = aspect === 'story' ? '9x16' : '1x1';
    return `TripWrapped_${sanitizeSlug(trip.name)}_${ratioTag}.png`;
  };

  const handleDownloadPng = async () => {
    setIsExporting(true);
    try {
      const blob = await canvasToBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = buildFilename();
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyOrShareImage = async () => {
    const blob = await canvasToBlob();
    if (!blob) {
      setCopyStatus('error');
      return;
    }

    // Ưu tiên sao chép ảnh PNG vào Clipboard để dán thẳng vào Zalo / Messenger / Discord
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.write &&
      typeof ClipboardItem !== 'undefined'
    ) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopyStatus('copied');
        window.setTimeout(() => setCopyStatus('idle'), 2200);
        return;
      } catch {
        // Thử tiếp Web Share API trên thiết bị di động
      }
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([blob], buildFilename(), { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${trip.name} — Trip Wrapped`,
            files: [file],
          });
          return;
        }
      } catch {
        // Người dùng hủy hộp thoại chia sẻ
        return;
      }
    }

    setCopyStatus('error');
    window.setTimeout(() => setCopyStatus('idle'), 2500);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="trip-wrapped-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-5 backdrop-blur-xs print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFE7E9] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C84662]">
              <Sparkles className="h-4 w-4 stroke-[2.3]" />
            </div>
            <div>
              <h2
                id="trip-wrapped-modal-title"
                className="text-sm font-extrabold text-[#1F1A24]"
              >
                Trip Wrapped — Poster tổng kết hành trình
              </h2>
              <p className="text-xs text-[#5A5263]">
                Tải ảnh PNG chất lượng cao (1080p) để lưu kỷ niệm hoặc chia sẻ mạng xã hội
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Trip Wrapped"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body 2 cột */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          {/* Cột trái: Khung xem trước Canvas đúng từng pixel với file PNG xuất ra */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center bg-[#18151E] p-4 sm:p-6">
            <div className="relative flex items-center justify-center w-full">
              <canvas
                ref={canvasRef}
                className={`rounded-xl shadow-2xl border border-white/10 object-contain ${
                  aspect === 'story'
                    ? 'max-h-[56dvh] lg:max-h-[66dvh] w-auto aspect-[9/16]'
                    : 'max-h-[48dvh] lg:max-h-[60dvh] w-auto aspect-square'
                }`}
              />
              {isCoverLoading && (
                <span className="absolute top-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
                  Đang tải ảnh bìa...
                </span>
              )}
            </div>
          </div>

          {/* Cột phải: Bảng điều khiển tuỳ biến Poster */}
          <div className="lg:col-span-5 flex flex-col justify-between p-5 space-y-5 bg-white">
            <div className="space-y-4">
              {/* 1. Chọn tỷ lệ khung hình */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#1F1A24]">
                  Tỷ lệ khung hình
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAspect('story')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                      aspect === 'story'
                        ? 'border-[#C84662] bg-[#FDF2F4] text-[#C84662]'
                        : 'border-[#EFE7E9] bg-white text-[#5A5263] hover:bg-slate-50'
                    }`}
                  >
                    <RectangleVertical className="h-3.5 w-3.5" />
                    <span>Story 9:16</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAspect('square')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                      aspect === 'square'
                        ? 'border-[#C84662] bg-[#FDF2F4] text-[#C84662]'
                        : 'border-[#EFE7E9] bg-white text-[#5A5263] hover:bg-slate-50'
                    }`}
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Bài đăng 1:1</span>
                  </button>
                </div>
              </div>

              {/* 2. Chọn bảng màu Poster */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#1F1A24]">
                  Phong cách màu sắc
                </label>
                <div className="space-y-1.5">
                  {(Object.keys(WRAPPED_THEMES) as WrappedThemeId[]).map(
                    (themeId) => {
                      const info = WRAPPED_THEMES[themeId];
                      const active = theme === themeId;
                      return (
                        <button
                          key={themeId}
                          type="button"
                          onClick={() => setTheme(themeId)}
                          className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-[#C84662] bg-[#FDF2F4] text-[#1F1A24]'
                              : 'border-[#EFE7E9] bg-white text-[#5A5263] hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              className="h-4 w-4 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: info.swatch }}
                            />
                            <span>{info.name}</span>
                          </span>
                          {active && (
                            <Check className="h-3.5 w-3.5 text-[#C84662]" />
                          )}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* 3. Chọn nguồn ảnh bìa (nếu địa điểm trong lịch trình có ảnh riêng) */}
              {stats.placePhotoCoverUrl && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-[#1F1A24]">
                    Ảnh bìa trên poster
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCoverSource('scenic')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        coverSource === 'scenic'
                          ? 'border-[#C84662] bg-[#FDF2F4] text-[#C84662]'
                          : 'border-[#EFE7E9] bg-white text-[#5A5263] hover:bg-slate-50'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Ảnh vùng miền</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverSource('place')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        coverSource === 'place'
                          ? 'border-[#C84662] bg-[#FDF2F4] text-[#C84662]'
                          : 'border-[#EFE7E9] bg-white text-[#5A5263] hover:bg-slate-50'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Điểm nổi bật</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 4. Quyền riêng tư chi phí */}
              {stats.totalSpent > 0 && (
                <label className="flex items-center gap-2.5 rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-3 py-2.5 text-xs font-semibold text-[#1F1A24] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showExpenseStat}
                    onChange={(e) => setShowExpenseStat(e.target.checked)}
                    className="h-4 w-4 accent-[#C84662] rounded cursor-pointer"
                  />
                  <span>Hiển thị tổng chi tiêu lên poster</span>
                </label>
              )}

              {/* Tóm tắt nhanh số liệu thực đang in trên poster */}
              <div className="rounded-xl bg-[#F5F3F2] px-3.5 py-2.5 text-[11px] text-[#463F4E] space-y-0.5 tabular-nums">
                <p className="font-bold text-[#1F1A24]">
                  {stats.personaTitle}
                </p>
                <p>
                  {stats.totalDays} ngày · {stats.totalStops} điểm dừng
                  {stats.estimatedDistanceKm > 0
                    ? ` · ≈ ${stats.estimatedDistanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
                    : ''}
                  {stats.busiestDayLabel ? ` · Sôi động nhất: ${stats.busiestDayLabel}` : ''}
                </p>
              </div>
            </div>

            {/* Cụm nút Tải PNG & Sao chép ảnh */}
            <div className="space-y-2 pt-2 border-t border-[#EFE7E9]">
              <button
                type="button"
                disabled={isExporting || isCoverLoading}
                onClick={handleDownloadPng}
                className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C84662] hover:bg-[#AD354F] text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>
                  {isExporting
                    ? 'Đang kết xuất ảnh...'
                    : `Tải poster PNG (${aspect === 'story' ? '1080×1920' : '1080×1080'})`}
                </span>
              </button>

              <button
                type="button"
                disabled={isCoverLoading}
                onClick={handleCopyOrShareImage}
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-white hover:bg-slate-50 text-xs font-bold text-[#1F1A24] transition-colors cursor-pointer disabled:opacity-50"
              >
                {copyStatus === 'copied' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#1F7A63]" />
                    <span className="text-[#1F7A63]">
                      Đã sao chép ảnh vào Clipboard!
                    </span>
                  </>
                ) : copyStatus === 'error' ? (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-rose-600" />
                    <span className="text-rose-600">
                      Trình duyệt chưa hỗ trợ copy ảnh, hãy bấm Tải PNG
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#C84662]" />
                    <span>Sao chép / Chia sẻ nhanh ảnh</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
