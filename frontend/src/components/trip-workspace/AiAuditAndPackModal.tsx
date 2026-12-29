'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CloudRain,
  Lightbulb,
  Loader2,
  Luggage,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { TripResponse } from '@/types/trip';
import type {
  AiAuditAndPackDto,
  AiAuditSeverity,
  AiPackingSuggestionDto,
} from '@/services/ai.service';
import {
  checklistService,
  type ChecklistItemDto,
} from '@/services/checklist.service';
import { CHECKLIST_KEYS } from '@/hooks/useChecklist';
import { useAuditAndPackMutation } from '@/hooks/useTripAi';

export type AiAuditModalTab = 'audit' | 'packing';

export interface AiAuditAndPackModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: TripResponse;
  initialTab?: AiAuditModalTab;
  onJumpToDay?: (dayNumber: number, placeId?: number | null) => void;
  onAddedChecklist?: (addedCount: number) => void;
}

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

function getScoreTone(score: number): {
  text: string;
  bar: string;
  ring: string;
  badgeBg: string;
  label: string;
} {
  if (score >= 85) {
    return {
      text: 'text-[#1F7A63]',
      bar: 'bg-[#1F7A63]',
      ring: 'border-[#BBDDCE] bg-[#E8F5F0]/70',
      badgeBg: 'bg-[#BBDDCE]/40 text-[#1F7A63]',
      label: 'Rất hợp lý',
    };
  }
  if (score >= 65) {
    return {
      text: 'text-amber-700',
      bar: 'bg-amber-500',
      ring: 'border-amber-200 bg-amber-50/70',
      badgeBg: 'bg-amber-100 text-amber-800',
      label: 'Khá ổn, nên tinh chỉnh',
    };
  }
  return {
    text: 'text-rose-700',
    bar: 'bg-rose-500',
    ring: 'border-rose-200 bg-rose-50/70',
    badgeBg: 'bg-rose-100 text-rose-700',
    label: 'Cần cân đối lại',
  };
}

function getSeverityMeta(severity: AiAuditSeverity): {
  card: string;
  icon: React.ReactNode;
  badge: string;
  label: string;
} {
  if (severity === 'HIGH') {
    return {
      card: 'border-rose-200 bg-rose-50/70',
      icon: <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />,
      badge: 'bg-rose-100 text-rose-700',
      label: 'Ưu tiên xử lý',
    };
  }
  if (severity === 'MEDIUM') {
    return {
      card: 'border-amber-200 bg-amber-50/70',
      icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />,
      badge: 'bg-amber-100 text-amber-800',
      label: 'Nên cân nhắc',
    };
  }
  return {
    card: 'border-[#BBDDCE] bg-[#E8F5F0]/55',
    icon: <Lightbulb className="h-4 w-4 shrink-0 text-[#1F7A63] mt-0.5" />,
    badge: 'bg-[#BBDDCE]/50 text-[#1F7A63]',
    label: 'Gợi ý hay',
  };
}

export default function AiAuditAndPackModal(props: AiAuditAndPackModalProps) {
  if (!props.isOpen) return null;
  return <AiAuditAndPackModalBody {...props} />;
}

function AiAuditAndPackModalBody({
  onClose,
  trip,
  initialTab = 'audit',
  onJumpToDay,
  onAddedChecklist,
}: AiAuditAndPackModalProps) {
  const queryClient = useQueryClient();
  const auditMutation = useAuditAndPackMutation(trip.tripId);
  const autoTriggeredRef = useRef(false);

  const [activeTab, setActiveTab] = useState<AiAuditModalTab>(initialTab);
  const [result, setResult] = useState<AiAuditAndPackDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [excludedNames, setExcludedNames] = useState<Record<string, boolean>>({});
  const [addedNames, setAddedNames] = useState<Record<string, boolean>>({});
  const [isAddingItems, setIsAddingItems] = useState(false);
  const [addSuccessMsg, setAddSuccessMsg] = useState<string | null>(null);

  const runAnalysis = () => {
    setErrorMsg(null);
    setAddSuccessMsg(null);
    auditMutation.mutate(undefined, {
      onSuccess: (data) => {
        setResult(data);
        setExcludedNames({});
        setAddedNames({});
      },
      onError: (err) => {
        setErrorMsg(
          extractAiError(
            err,
            'Không thể phân tích hành trình lúc này. Vui lòng thử lại.'
          )
        );
      },
    });
  };

  useEffect(() => {
    if (!autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      runAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isAddingItems) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose, isAddingItems]);

  const routeLabel = useMemo(() => {
    if (trip.destinations && trip.destinations.length > 0) {
      return trip.destinations.map((d) => d.name).join(' → ');
    }
    return trip.destinationName || `Mã tỉnh #${trip.provinceCode}`;
  }, [trip.destinations, trip.destinationName, trip.provinceCode]);

  const selectableSuggestions = useMemo(() => {
    if (!result) return [];
    return result.packingSuggestions.filter((item) => {
      const key = item.name.trim().toLowerCase();
      return !addedNames[key] && !excludedNames[key];
    });
  }, [result, addedNames, excludedNames]);

  const remainingSuggestionCount = useMemo(() => {
    if (!result) return 0;
    return result.packingSuggestions.filter(
      (item) => !addedNames[item.name.trim().toLowerCase()]
    ).length;
  }, [result, addedNames]);

  const handleToggleItem = (name: string) => {
    const key = name.trim().toLowerCase();
    if (addedNames[key]) return;
    setExcludedNames((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAddSelectedToChecklist = async () => {
    if (selectableSuggestions.length === 0 || isAddingItems) return;
    setErrorMsg(null);
    setAddSuccessMsg(null);
    setIsAddingItems(true);

    const addedKeys: string[] = [];
    try {
      for (const item of selectableSuggestions) {
        const created = await checklistService.createChecklistItem(trip.tripId, {
          name: item.name,
          category: item.category || 'Cá nhân',
          isCompleted: false,
        });
        addedKeys.push(item.name.trim().toLowerCase());
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(trip.tripId),
          (prev) => {
            const current = prev ?? [];
            const exists = current.some(
              (row) => Number(row.itemId) === Number(created.itemId)
            );
            return exists
              ? current.map((row) =>
                  Number(row.itemId) === Number(created.itemId) ? created : row
                )
              : [...current, created];
          }
        );
      }

      if (addedKeys.length > 0) {
        setAddedNames((prev) => {
          const next = { ...prev };
          for (const k of addedKeys) next[k] = true;
          return next;
        });
        setAddSuccessMsg(
          `Đã thêm ${addedKeys.length} món vào Danh sách hành lý của chuyến đi.`
        );
        onAddedChecklist?.(addedKeys.length);
      }
    } catch (err) {
      if (addedKeys.length > 0) {
        setAddedNames((prev) => {
          const next = { ...prev };
          for (const k of addedKeys) next[k] = true;
          return next;
        });
      }
      setErrorMsg(
        extractAiError(err, 'Không thể thêm một số món vào danh sách hành lý.')
      );
    } finally {
      void queryClient.invalidateQueries({
        queryKey: CHECKLIST_KEYS.list(trip.tripId),
      });
      setIsAddingItems(false);
    }
  };

  const overallTone = getScoreTone(result?.overallScore ?? 0);

  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="fixed inset-0 z-[700] flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px] animate-in fade-in duration-150"
      onClick={() => {
        if (!isAddingItems) onClose();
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
                Kiểm tra hành trình &amp; Gợi ý hành lý
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5263] truncate">
                {trip.name} · {routeLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={auditMutation.isPending || isAddingItems}
              onClick={runAnalysis}
              title="Phân tích lại theo dữ liệu mới nhất"
              className="inline-flex items-center gap-1 rounded-xl border border-[#EFE7E9] bg-white hover:border-[#E3919F] hover:text-[#C84662] px-2.5 py-1.5 text-xs font-bold text-[#5A5263] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  auditMutation.isPending ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">Phân tích lại</span>
            </button>
            <button
              type="button"
              disabled={isAddingItems}
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#1F1A24] transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-2 border-b border-[#EFE7E9] bg-[#FCFBF9] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-white text-[#C84662] border border-[#F5D0D6] shadow-2xs'
                : 'text-[#5A5263] hover:text-[#1F1A24]'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Chấm điểm lịch trình</span>
            {result && (
              <span className="rounded-md bg-[#FDF2F4] px-1.5 py-0.5 text-[10px] font-extrabold text-[#C84662] tabular-nums">
                {result.overallScore}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('packing')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'packing'
                ? 'bg-white text-[#C84662] border border-[#F5D0D6] shadow-2xs'
                : 'text-[#5A5263] hover:text-[#1F1A24]'
            }`}
          >
            <Luggage className="h-3.5 w-3.5" />
            <span>Hành lý thông minh</span>
            {result && (
              <span className="rounded-md bg-[#E8F5F0] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1F7A63] tabular-nums">
                {remainingSuggestionCount}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {addSuccessMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-[#BBDDCE] bg-[#E8F5F0] px-3.5 py-2.5 text-xs font-bold text-[#1F7A63]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{addSuccessMsg}</span>
            </div>
          )}

          {auditMutation.isPending ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F4] text-[#C84662] mb-3">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <p className="text-sm font-extrabold text-[#1F1A24]">
                AI đang phân tích lịch trình &amp; thời tiết chuyến đi...
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#5A5263] leading-relaxed">
                Đối chiếu nhịp độ tham quan, quãng đường giữa các điểm, dự báo Open-Meteo và danh sách đồ bạn đã chuẩn bị.
              </p>
            </div>
          ) : !result ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm font-bold text-[#5A5263]">
                Chưa có kết quả phân tích.
              </p>
              <button
                type="button"
                onClick={runAnalysis}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Thử phân tích lại</span>
              </button>
            </div>
          ) : activeTab === 'audit' ? (
            <div className="space-y-4">
              {/* Tổng điểm & 3 chỉ số con */}
              <div className={`rounded-2xl border p-4 sm:p-5 ${overallTone.ring}`}>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-3.5 shrink-0">
                    <div className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl bg-white border border-black/5 shadow-2xs">
                      <span
                        className={`text-2xl font-extrabold leading-none tabular-nums ${overallTone.text}`}
                      >
                        {result.overallScore}
                      </span>
                      <span className="text-[10px] font-bold text-[#5A5263]">
                        /100
                      </span>
                    </div>
                    <div className="sm:hidden">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${overallTone.badgeBg}`}
                      >
                        {overallTone.label}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="hidden sm:flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${overallTone.badgeBg}`}
                      >
                        {overallTone.label}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-[#1F1A24] leading-relaxed">
                      {result.summary}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-black/5 pt-3.5">
                  {[
                    { label: 'Nhịp độ', val: result.scores.pace },
                    { label: 'Phù hợp thời tiết', val: result.scores.weatherFit },
                    { label: 'Logic khung giờ', val: result.scores.timingLogic },
                  ].map((metric) => {
                    const tone = getScoreTone(metric.val);
                    return (
                      <div key={metric.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#5A5263]">
                            {metric.label}
                          </span>
                          <span className={`font-extrabold tabular-nums ${tone.text}`}>
                            {metric.val}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/80">
                          <div
                            className={`h-full rounded-full ${tone.bar} transition-all duration-300`}
                            style={{ width: `${metric.val}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tóm tắt thời tiết từng ngày */}
              {result.weatherIncluded && result.weatherHighlights.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1F1A24]">
                    <CloudRain className="h-3.5 w-3.5 text-[#1F7A63]" />
                    <span>Dữ liệu thời tiết Open-Meteo đã đối chiếu</span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {result.weatherHighlights.map((w) => (
                      <div
                        key={w.dayNumber}
                        className="shrink-0 rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-3 py-2 text-[11px]"
                      >
                        <p className="font-extrabold text-[#1F1A24]">
                          Ngày {w.dayNumber} ·{' '}
                          <span className="text-[#C84662] tabular-nums">
                            {w.tempMinC ?? '?'}°–{w.tempMaxC ?? '?'}°C
                          </span>
                        </p>
                        <p className="mt-0.5 text-[#5A5263] tabular-nums">
                          {w.conditionLabel || 'Ôn hòa'}
                          {typeof w.precipProbability === 'number'
                            ? ` · Mưa ${w.precipProbability}%`
                            : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] px-3.5 py-2.5 text-[11px] text-[#5A5263]">
                  Ngày đi nằm ngoài cửa sổ dự báo 16 ngày của Open-Meteo nên nhận xét dựa trên địa hình, tuyến tỉnh và loại địa điểm.
                </p>
              )}

              {/* Danh sách nhận xét / cảnh báo */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5A5263]">
                  Nhận xét &amp; Đề xuất ({result.findings.length})
                </h3>
                {result.findings.length === 0 ? (
                  <p className="rounded-xl border border-[#EFE7E9] bg-white px-4 py-5 text-center text-xs text-[#5A5263]">
                    Chưa phát hiện bất hợp lý đáng chú ý nào trong lịch trình của bạn.
                  </p>
                ) : (
                  result.findings.map((finding, idx) => {
                    const meta = getSeverityMeta(finding.severity);
                    return (
                      <div
                        key={`${finding.title}-${idx}`}
                        className={`rounded-2xl border p-3.5 ${meta.card}`}
                      >
                        <div className="flex items-start gap-2.5">
                          {meta.icon}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${meta.badge}`}
                              >
                                {meta.label}
                              </span>
                              {finding.dayNumber && (
                                <span className="rounded-md bg-white/80 border border-black/5 px-2 py-0.5 text-[10px] font-bold text-[#1F1A24] tabular-nums">
                                  Ngày {finding.dayNumber}
                                </span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm font-extrabold text-[#1F1A24]">
                              {finding.title}
                            </p>
                            {finding.detail && (
                              <p className="text-xs text-[#5A5263] leading-relaxed">
                                {finding.detail}
                              </p>
                            )}
                            {finding.dayNumber && onJumpToDay && (
                              <button
                                type="button"
                                onClick={() => {
                                  onJumpToDay(finding.dayNumber!, finding.placeId);
                                  onClose();
                                }}
                                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#C84662] hover:underline cursor-pointer"
                              >
                                <span>Xem Ngày {finding.dayNumber}</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* TAB 2: CHECKLIST HÀNH LÝ THÔNG MINH */
            <div className="space-y-3">
              <p className="text-xs text-[#5A5263]">
                AI đã loại bỏ sẵn các món đã có trong danh sách hành lý của bạn. Hãy bỏ chọn món không cần thiết rồi bấm thêm hàng loạt.
              </p>

              {result.packingSuggestions.length === 0 ? (
                <div className="rounded-2xl border border-[#BBDDCE] bg-[#E8F5F0]/60 p-6 text-center">
                  <CheckCircle2 className="h-6 w-6 text-[#1F7A63] mx-auto mb-2" />
                  <p className="text-sm font-extrabold text-[#1F7A63]">
                    Hành lý của bạn đã khá đầy đủ!
                  </p>
                  <p className="mt-1 text-xs text-[#5A5263]">
                    Không còn món đồ quan trọng nào bị thiếu so với lịch trình hiện tại.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#EFE7E9] overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white">
                  {result.packingSuggestions.map((item: AiPackingSuggestionDto) => {
                    const key = item.name.trim().toLowerCase();
                    const isAdded = Boolean(addedNames[key]);
                    const isChecked = !isAdded && !excludedNames[key];
                    const isEssential = item.priority === 'ESSENTIAL';

                    return (
                      <div
                        key={key}
                        onClick={() => handleToggleItem(item.name)}
                        className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                          isAdded
                            ? 'bg-[#E8F5F0]/45 opacity-80'
                            : isChecked
                              ? 'bg-white hover:bg-[#FCFBF9] cursor-pointer'
                              : 'bg-slate-50/70 opacity-60 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked || isAdded}
                          disabled={isAdded}
                          onChange={() => {}}
                          aria-label={`Chọn ${item.name}`}
                          className="mt-1 h-4 w-4 shrink-0 accent-[#1F7A63] cursor-pointer"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-extrabold text-[#1F1A24]">
                              {item.name}
                            </span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#5A5263]">
                              {item.category}
                            </span>
                            {isAdded ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#BBDDCE]/60 px-2 py-0.5 text-[10px] font-extrabold text-[#1F7A63]">
                                <Check className="h-3 w-3" />
                                <span>Đã thêm</span>
                              </span>
                            ) : isEssential ? (
                              <span className="rounded-md bg-[#FDF2F4] border border-[#F5D0D6] px-2 py-0.5 text-[10px] font-extrabold text-[#C84662]">
                                Thiết yếu
                              </span>
                            ) : (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#5A5263]">
                                Nên mang
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#5A5263] leading-relaxed">
                            {item.reason}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EFE7E9] bg-[#FCFBF9] px-5 py-3.5">
          {activeTab === 'audit' ? (
            <>
              <span className="text-[11px] text-[#5A5263]">
                {result
                  ? `Còn ${remainingSuggestionCount} gợi ý hành lý phù hợp theo lịch này`
                  : 'Chấm điểm tự động dựa trên dữ liệu chuyến đi'}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#EFE7E9] bg-white px-4 py-2 text-xs font-bold text-[#5A5263] hover:bg-slate-50 cursor-pointer"
                >
                  Đóng
                </button>
                {result && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('packing')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Luggage className="h-3.5 w-3.5" />
                    <span>Xem hành lý gợi ý ({remainingSuggestionCount})</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <span className="text-xs font-bold text-[#1F1A24] tabular-nums">
                Đã chọn {selectableSuggestions.length} món để thêm
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={isAddingItems}
                  onClick={onClose}
                  className="rounded-xl border border-[#EFE7E9] bg-white px-4 py-2 text-xs font-bold text-[#5A5263] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={
                    selectableSuggestions.length === 0 ||
                    isAddingItems ||
                    auditMutation.isPending
                  }
                  onClick={() => {
                    void handleAddSelectedToChecklist();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F7A63] hover:bg-[#17614E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isAddingItems ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Đang thêm...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        Thêm {selectableSuggestions.length} món vào Hành lý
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
