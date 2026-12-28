'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Luggage,
  MapPin,
  MessageSquareQuote,
  RefreshCw,
  Send,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type { TripResponse } from '@/types/trip';
import {
  aiService,
  type AiChatActionType,
  type AiChatCopilotDto,
  type AiChatProposedAction,
} from '@/services/ai.service';
import { budgetService } from '@/services/budget.service';
import { collabService } from '@/services/collab.service';
import {
  checklistService,
  type ChecklistItemDto,
} from '@/services/checklist.service';
import { BUDGET_KEYS } from '@/hooks/useBudget';
import { CHECKLIST_KEYS } from '@/hooks/useChecklist';
import { CHAT_POLL_KEYS } from '@/hooks/useTripRealtime';
import { useChatCopilotMutation } from '@/hooks/useTripAi';

export interface AiChatCopilotModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: TripResponse;
  currentUserId?: number | null;
  initialInstruction?: string;
  onPostSummaryToChat?: (summaryText: string) => Promise<void>;
}

const QUICK_PROMPTS = [
  'Tóm tắt chat & việc cần làm',
  'Trích xuất khoản chi để chia đều',
  'Đề xuất bình chọn cho vấn đề chưa chốt',
];

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybe = err as {
      userMessage?: string;
      response?: { data?: { message?: string } };
      message?: string;
    };
    if (maybe.userMessage) return maybe.userMessage;
    if (maybe.response?.data?.message) return maybe.response.data.message;
    if (maybe.message) return maybe.message;
  }
  return fallback;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

function getActionMeta(type: AiChatActionType): {
  label: string;
  badgeClass: string;
  iconBg: string;
  icon: React.ReactNode;
} {
  switch (type) {
    case 'CREATE_EXPENSE':
      return {
        label: 'Chi phí',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
        iconBg: 'bg-amber-50 text-amber-700',
        icon: <Wallet className="h-4 w-4" />,
      };
    case 'CREATE_POLL':
      return {
        label: 'Bình chọn',
        badgeClass: 'border-[#F5D0D6] bg-[#FDF2F4] text-[#C84662]',
        iconBg: 'bg-[#FDF2F4] text-[#C84662]',
        icon: <BarChart3 className="h-4 w-4" />,
      };
    case 'ADD_CHECKLIST':
      return {
        label: 'Hành lý',
        badgeClass: 'border-[#BBDDCE] bg-[#E8F5F0] text-[#1F7A63]',
        iconBg: 'bg-[#E8F5F0] text-[#1F7A63]',
        icon: <Luggage className="h-4 w-4" />,
      };
    case 'ADD_ITINERARY_ITEM':
      return {
        label: 'Lịch trình',
        badgeClass: 'border-[#E3919F]/60 bg-[#FDF2F4] text-[#9F1239]',
        iconBg: 'bg-[#FDF2F4] text-[#C84662]',
        icon: <MapPin className="h-4 w-4" />,
      };
  }
}

function buildChatSummaryMessage(result: AiChatCopilotDto): string {
  const lines: string[] = [`[Tóm tắt AI] ${result.summary}`];
  if (result.keyDecisions.length > 0) {
    lines.push('Đã chốt:');
    result.keyDecisions.forEach((d) => lines.push(`• ${d}`));
  }
  if (result.openQuestions.length > 0) {
    lines.push('Cần bàn thêm:');
    result.openQuestions.forEach((q) => lines.push(`• ${q}`));
  }
  return lines.join('\n');
}

export default function AiChatCopilotModal(props: AiChatCopilotModalProps) {
  if (!props.isOpen) return null;
  return <AiChatCopilotModalBody {...props} />;
}

function AiChatCopilotModalBody({
  onClose,
  trip,
  currentUserId,
  initialInstruction = '',
  onPostSummaryToChat,
}: AiChatCopilotModalProps) {
  const queryClient = useQueryClient();
  const copilotMutation = useChatCopilotMutation(trip.tripId);
  const autoTriggeredRef = useRef(false);

  const [instruction, setInstruction] = useState(initialInstruction);
  const [result, setResult] = useState<AiChatCopilotDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [executedIds, setExecutedIds] = useState<Record<string, boolean>>({});
  const [executingIds, setExecutingIds] = useState<Record<string, boolean>>({});
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [isPostingSummary, setIsPostingSummary] = useState(false);
  const [summaryPosted, setSummaryPosted] = useState(false);

  const runAnalysis = (overrideInstruction?: string) => {
    const query = (overrideInstruction ?? instruction).trim();
    setErrorMsg(null);
    setActionErrors({});
    setExecutedIds({});
    setSummaryPosted(false);

    copilotMutation.mutate(
      {
        instruction: query || undefined,
        messageLimit: 35,
      },
      {
        onSuccess: (data) => {
          setResult(data);
        },
        onError: (err) => {
          setErrorMsg(
            extractErrorMessage(
              err,
              'Không thể phân tích hội thoại lúc này. Vui lòng thử lại.'
            )
          );
        },
      }
    );
  };

  useEffect(() => {
    if (!autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      runAnalysis(initialInstruction);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRunningAll && !isPostingSummary) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose, isRunningAll, isPostingSummary]);

  const pendingActions = useMemo(() => {
    if (!result) return [];
    return result.actions.filter((a) => !executedIds[a.actionId]);
  }, [result, executedIds]);

  const executeSingleAction = async (
    action: AiChatProposedAction
  ): Promise<boolean> => {
    if (executedIds[action.actionId] || executingIds[action.actionId]) {
      return false;
    }

    setActionErrors((prev) => {
      const next = { ...prev };
      delete next[action.actionId];
      return next;
    });
    setExecutingIds((prev) => ({ ...prev, [action.actionId]: true }));

    try {
      if (action.type === 'CREATE_EXPENSE' && action.expense) {
        const exp = action.expense;
        await budgetService.createExpense(trip.tripId, {
          title: exp.title,
          category: exp.category,
          amount: exp.amount,
          paidByUserId: exp.paidByUserId,
          splitMethod: 'EQUAL',
          expenseDate: exp.expenseDate,
          notes: exp.notes ?? null,
        });
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.expenses(trip.tripId),
        });
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.summary(trip.tripId),
        });
        void queryClient.invalidateQueries({
          queryKey: BUDGET_KEYS.balances(trip.tripId),
        });
      } else if (action.type === 'CREATE_POLL' && action.poll) {
        const createdPoll = await collabService.createPoll(
          trip.tripId,
          {
            question: action.poll.question,
            options: action.poll.options,
          },
          currentUserId ?? null
        );
        queryClient.setQueryData(
          CHAT_POLL_KEYS.polls(trip.tripId),
          (prev: unknown) => {
            const list = Array.isArray(prev) ? prev : [];
            const exists = list.some(
              (p) =>
                Number((p as { pollId?: number }).pollId) ===
                Number(createdPoll.pollId)
            );
            return exists ? list : [createdPoll, ...list];
          }
        );
        void queryClient.invalidateQueries({
          queryKey: CHAT_POLL_KEYS.polls(trip.tripId),
        });
      } else if (action.type === 'ADD_CHECKLIST' && action.checklist) {
        const createdItem = await checklistService.createChecklistItem(
          trip.tripId,
          {
            name: action.checklist.name,
            category: action.checklist.category || 'Cá nhân',
            isCompleted: false,
          }
        );
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(trip.tripId),
          (prev) => {
            const current = prev ?? [];
            const exists = current.some(
              (row) => Number(row.itemId) === Number(createdItem.itemId)
            );
            return exists ? current : [...current, createdItem];
          }
        );
        void queryClient.invalidateQueries({
          queryKey: CHECKLIST_KEYS.list(trip.tripId),
        });
      } else if (action.type === 'ADD_ITINERARY_ITEM' && action.itinerary) {
        const iti = action.itinerary;
        await aiService.createItineraryStopStrict(trip.tripId, {
          placeId: iti.placeId,
          dayNumber: iti.dayNumber,
          startTime: iti.startTime ?? null,
          endTime: iti.endTime ?? null,
          note: iti.note ?? null,
        });
        void queryClient.invalidateQueries({
          queryKey: ['itinerary', String(trip.tripId)],
        });
      } else {
        throw new Error('Dữ liệu hành động đề xuất chưa đầy đủ.');
      }

      setExecutedIds((prev) => ({ ...prev, [action.actionId]: true }));
      return true;
    } catch (err) {
      setActionErrors((prev) => ({
        ...prev,
        [action.actionId]: extractErrorMessage(
          err,
          'Không thể thực hiện hành động này lúc này.'
        ),
      }));
      return false;
    } finally {
      setExecutingIds((prev) => {
        const next = { ...prev };
        delete next[action.actionId];
        return next;
      });
    }
  };

  const handleRunAll = async () => {
    if (pendingActions.length === 0 || isRunningAll) return;
    setIsRunningAll(true);
    try {
      for (const action of pendingActions) {
        await executeSingleAction(action);
      }
    } finally {
      setIsRunningAll(false);
    }
  };

  const handlePostSummary = async () => {
    if (!result || !onPostSummaryToChat || isPostingSummary || summaryPosted) {
      return;
    }
    setIsPostingSummary(true);
    setErrorMsg(null);
    try {
      await onPostSummaryToChat(buildChatSummaryMessage(result));
      setSummaryPosted(true);
    } catch (err) {
      setErrorMsg(
        extractErrorMessage(err, 'Không thể đăng tóm tắt vào chat nhóm.')
      );
    } finally {
      setIsPostingSummary(false);
    }
  };

  const isBusy = copilotMutation.isPending || isRunningAll;

  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="fixed inset-0 z-[700] flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px] animate-in fade-in duration-150"
      onClick={() => {
        if (!isRunningAll && !isPostingSummary) onClose();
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
                AI Thư ký nhóm
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5263] truncate">
                {trip.name} · Đọc chat &amp; tạo nhanh chi phí, bình chọn, hành lý, lịch trình
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => runAnalysis()}
              title="Phân tích lại"
              className="inline-flex items-center gap-1 rounded-xl border border-[#EFE7E9] bg-white hover:border-[#E3919F] hover:text-[#C84662] px-2.5 py-1.5 text-xs font-bold text-[#5A5263] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  copilotMutation.isPending ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">Phân tích lại</span>
            </button>
            <button
              type="button"
              disabled={isRunningAll || isPostingSummary}
              onClick={onClose}
              aria-label="Đóng AI Thư ký nhóm"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#1F1A24] transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Instruction input & quick chips */}
        <div className="border-b border-[#EFE7E9] bg-[#FCF9FA] px-5 py-3.5 space-y-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isBusy) runAnalysis();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder='VD: "Tối nay ăn lẩu gà 600k chia đều, vote 7h hay 8h sáng mai đi..."'
              className="min-w-0 flex-1 rounded-xl border border-[#EFE7E9] bg-white px-3.5 py-2 text-xs sm:text-sm text-[#1F1A24] placeholder:text-[#5A5263] outline-none focus:border-[#C84662] focus:ring-2 focus:ring-[#C84662]/15"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-3.5 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {copilotMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>Phân tích</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setInstruction(chip);
                  runAnalysis(chip);
                }}
                className="rounded-full border border-[#EFE7E9] bg-white hover:border-[#E3919F] hover:bg-[#FDF2F4] hover:text-[#C84662] px-2.5 py-1 text-[11px] font-semibold text-[#5A5263] transition-colors cursor-pointer disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {copilotMutation.isPending ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F4] text-[#C84662]">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <p className="text-sm font-extrabold text-[#1F1A24]">
                AI đang đọc hội thoại và trích xuất việc cần làm...
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#5A5263] leading-relaxed">
                Đối chiếu thành viên, danh sách đồ đã có, bình chọn đang mở và địa điểm thực tế trước khi đề xuất.
              </p>
            </div>
          ) : !result ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-bold text-[#5A5263]">
                Nhập yêu cầu hoặc bấm Phân tích để AI tóm tắt chat nhóm.
              </p>
            </div>
          ) : (
            <>
              {/* Summary card */}
              <div className="rounded-2xl border border-[#EFE7E9] bg-[#FCF9FA] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquareQuote className="h-4 w-4 shrink-0 text-[#C84662]" />
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1F1A24]">
                      Tóm tắt cuộc trao đổi
                    </h3>
                    <span className="rounded-full border border-[#EFE7E9] bg-white px-2 py-0.5 text-[10px] font-bold text-[#5A5263] tabular-nums">
                      {result.analyzedMessageCount} tin nhắn
                    </span>
                  </div>

                  {onPostSummaryToChat && result.summary && (
                    <button
                      type="button"
                      disabled={isPostingSummary || summaryPosted}
                      onClick={() => {
                        void handlePostSummary();
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-70 ${
                        summaryPosted
                          ? 'border-[#BBDDCE] bg-[#E8F5F0] text-[#1F7A63]'
                          : 'border-[#EFE7E9] bg-white text-[#5A5263] hover:border-[#E3919F] hover:text-[#C84662]'
                      }`}
                    >
                      {isPostingSummary ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : summaryPosted ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                      <span>
                        {summaryPosted
                          ? 'Đã đăng vào chat'
                          : 'Đăng tóm tắt vào chat'}
                      </span>
                    </button>
                  )}
                </div>

                <p className="text-xs sm:text-sm font-medium text-[#1F1A24] leading-relaxed">
                  {result.summary}
                </p>

                {(result.keyDecisions.length > 0 ||
                  result.openQuestions.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#EFE7E9] pt-3">
                    {result.keyDecisions.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#1F7A63]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Đã thống nhất</span>
                        </p>
                        <ul className="space-y-1 text-xs text-[#1F1A24]">
                          {result.keyDecisions.map((item, idx) => (
                            <li
                              key={`dec-${idx}`}
                              className="flex items-start gap-1.5 leading-relaxed"
                            >
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1F7A63]" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {result.openQuestions.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-700">
                          <HelpCircle className="h-3.5 w-3.5" />
                          <span>Còn đang bàn</span>
                        </p>
                        <ul className="space-y-1 text-xs text-[#1F1A24]">
                          {result.openQuestions.map((item, idx) => (
                            <li
                              key={`open-${idx}`}
                              className="flex items-start gap-1.5 leading-relaxed"
                            >
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Proposed Actions */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5A5263]">
                    Đề xuất hành động ({result.actions.length})
                  </h3>
                  {result.actions.length > 0 && (
                    <span className="text-[11px] font-medium text-[#5A5263] tabular-nums">
                      Còn {pendingActions.length} việc chưa thực hiện
                    </span>
                  )}
                </div>

                {result.actions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#EFE7E9] bg-white p-6 text-center text-xs text-[#5A5263]">
                    Chưa phát hiện thao tác cụ thể nào cần tạo. Bạn có thể nhập lệnh trực tiếp ở ô trên để nhờ AI trích xuất.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {result.actions.map((action) => {
                      const meta = getActionMeta(action.type);
                      const isDone = Boolean(executedIds[action.actionId]);
                      const isWorking = Boolean(executingIds[action.actionId]);
                      const itemError = actionErrors[action.actionId];

                      return (
                        <div
                          key={action.actionId}
                          className={`rounded-2xl border p-3.5 transition-colors ${
                            isDone
                              ? 'border-[#BBDDCE] bg-[#E8F5F0]/45'
                              : 'border-[#EFE7E9] bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <div
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.iconBg}`}
                              >
                                {meta.icon}
                              </div>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <p className="text-xs sm:text-sm font-extrabold text-[#1F1A24]">
                                    {action.title}
                                  </p>
                                </div>

                                {action.type === 'CREATE_EXPENSE' &&
                                  action.expense && (
                                    <p className="text-xs text-[#1F1A24] tabular-nums">
                                      <span className="font-extrabold text-[#C84662]">
                                        {formatVnd(action.expense.amount)}
                                      </span>
                                      {' · '}
                                      <span>{action.expense.categoryLabel}</span>
                                      {' · '}
                                      <span>
                                        @{action.expense.paidByName} trả (chia đều)
                                      </span>
                                    </p>
                                  )}

                                {action.type === 'CREATE_POLL' &&
                                  action.poll && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {action.poll.options.map((opt, idx) => (
                                        <span
                                          key={`${action.actionId}-opt-${idx}`}
                                          className="rounded-lg border border-[#EFE7E9] bg-[#FCF9FA] px-2 py-0.5 text-[11px] font-semibold text-[#1F1A24]"
                                        >
                                          {opt}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                {action.type === 'ADD_CHECKLIST' &&
                                  action.checklist && (
                                    <p className="text-xs text-[#1F1A24]">
                                      <span className="font-bold">
                                        {action.checklist.name}
                                      </span>
                                      {' · '}
                                      <span className="text-[#5A5263]">
                                        Danh mục: {action.checklist.category}
                                      </span>
                                    </p>
                                  )}

                                {action.type === 'ADD_ITINERARY_ITEM' &&
                                  action.itinerary && (
                                    <p className="text-xs text-[#1F1A24] tabular-nums">
                                      <span className="font-bold">
                                        Ngày {action.itinerary.dayNumber}
                                      </span>
                                      {action.itinerary.startTime && (
                                        <>
                                          {' · '}
                                          <span>
                                            {action.itinerary.startTime}
                                            {action.itinerary.endTime
                                              ? `–${action.itinerary.endTime}`
                                              : ''}
                                          </span>
                                        </>
                                      )}
                                      {action.itinerary.provinceName && (
                                        <>
                                          {' · '}
                                          <span className="text-[#5A5263]">
                                            {action.itinerary.provinceName}
                                          </span>
                                        </>
                                      )}
                                    </p>
                                  )}

                                {action.rationale && (
                                  <p className="text-[11px] text-[#5A5263] leading-relaxed">
                                    {action.rationale}
                                  </p>
                                )}

                                {itemError && (
                                  <p className="flex items-center gap-1 text-[11px] font-semibold text-rose-700 pt-0.5">
                                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                    <span>{itemError}</span>
                                  </p>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={isDone || isWorking || isRunningAll}
                              onClick={() => {
                                void executeSingleAction(action);
                              }}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:cursor-default ${
                                isDone
                                  ? 'bg-[#BBDDCE]/60 text-[#1F7A63]'
                                  : 'bg-[#C84662] text-white hover:bg-[#AD354F] disabled:opacity-60'
                              }`}
                            >
                              {isWorking ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>Đang tạo</span>
                                </>
                              ) : isDone ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Đã thực hiện</span>
                                </>
                              ) : (
                                <span>Thực hiện</span>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EFE7E9] bg-[#FCF9FA] px-5 py-3.5">
          <span className="text-[11px] text-[#5A5263]">
            Mọi hành động chỉ được tạo vào chuyến đi khi bạn bấm xác nhận.
          </span>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={isRunningAll || isPostingSummary}
              onClick={onClose}
              className="rounded-xl border border-[#EFE7E9] bg-white px-4 py-2 text-xs font-bold text-[#5A5263] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Đóng
            </button>

            {pendingActions.length > 0 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void handleRunAll();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F7A63] hover:bg-[#17614E] px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {isRunningAll ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Đang thực hiện...</span>
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Thực hiện tất cả ({pendingActions.length})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
