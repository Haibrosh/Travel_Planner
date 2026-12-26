'use client';

import React, { useMemo, useState } from 'react';
import { getLocalDateInputValue } from '@/utils/dateTime';
import {
  AlertCircle,
  Car,
  Hotel,
  Minus,
  Plus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Ticket,
  Utensils,
  X,
} from 'lucide-react';
import type { ExpenseItem } from '@/components/cards/TotalExpenseCard';

export type ExpenseCategory =
  | 'Ăn uống'
  | 'Di chuyển'
  | 'Vé tham quan'
  | 'Khách sạn'
  | 'Mua sắm'
  | 'Hoạt động khác';

export type SplitMode = 'EQUAL' | 'CUSTOM';

export interface ExpenseMemberOption {
  userId: number;
  username: string;
}

export interface ExpensePayerEntry {
  userId?: number;
  username: string;
  amount: number;
}

export interface ExpenseSplitDetail {
  userId?: number;
  username: string;
  shareAmount: number;
}

export interface ModalExpensePayload extends Omit<ExpenseItem, 'id'> {
  splitMethod?: SplitMode;
  payers?: ExpensePayerEntry[];
  splits?: ExpenseSplitDetail[];
  receiptUrl?: string | null;
  receiptName?: string | null;
  unpaid?: boolean;
}

export interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddExpense: (expense: ModalExpensePayload) => void | Promise<void>;
  onEditExpense?: (
    id: string | number,
    expense: ModalExpensePayload
  ) => void | Promise<void>;
  initialExpense?: (ExpenseItem & {
    splitMethod?: SplitMode;
    payers?: ExpensePayerEntry[];
    splits?: ExpenseSplitDetail[];
    receiptUrl?: string | null;
    receiptName?: string | null;
    unpaid?: boolean;
  }) | null;
  defaultPaidBy?: string;
  defaultPaidByUserId?: number | null;
  members?: ExpenseMemberOption[];
  isSubmitting?: boolean;
}

const CATEGORY_OPTIONS: {
  id: ExpenseCategory;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'Ăn uống', icon: Utensils },
  { id: 'Di chuyển', icon: Car },
  { id: 'Vé tham quan', icon: Ticket },
  { id: 'Khách sạn', icon: Hotel },
  { id: 'Mua sắm', icon: ShoppingBag },
  { id: 'Hoạt động khác', icon: Sparkles },
];

const PASTEL_AVATARS = [
  'bg-[#C84662] text-white',
  'bg-[#1F7A63] text-white',
  'bg-[#F2C0BD] text-[#7A2334] ring-1 ring-[#E3919F]/60',
  'bg-[#E9F6CE] text-[#3F6212] ring-1 ring-[#C6DD94]',
];

function getAvatarClass(index: number): string {
  return PASTEL_AVATARS[Math.abs(index) % PASTEL_AVATARS.length];
}

function getInitials(name: string): string {
  const cleaned = name.trim().replace(/^@/, '');
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDots(num: number): string {
  return Math.max(0, Math.round(num))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? String(parseInt(digits, 10)) : '';
}

function normalizeModalCategory(raw?: string): ExpenseCategory {
  if (!raw) return 'Ăn uống';
  const trimmed = raw.trim();
  if (
    trimmed === 'Ăn uống' ||
    trimmed === 'Di chuyển' ||
    trimmed === 'Vé tham quan' ||
    trimmed === 'Khách sạn' ||
    trimmed === 'Mua sắm' ||
    trimmed === 'Hoạt động khác'
  ) {
    return trimmed;
  }
  const upper = trimmed.toUpperCase();
  if (upper === 'TRANSPORT') return 'Di chuyển';
  if (upper === 'TICKET') return 'Vé tham quan';
  if (upper === 'ACCOMMODATION') return 'Khách sạn';
  if (upper === 'SHOPPING') return 'Mua sắm';
  if (upper === 'OTHER') return 'Hoạt động khác';
  return 'Ăn uống';
}

function calcEqualShares(
  totalAmount: number,
  selectedUsernames: string[]
): Record<string, number> {
  const result: Record<string, number> = {};
  if (selectedUsernames.length === 0) return result;
  const base = Math.floor(totalAmount / selectedUsernames.length);
  let remainder = totalAmount - base * selectedUsernames.length;

  selectedUsernames.forEach((uname) => {
    const extra = remainder > 0 ? 1 : 0;
    result[uname] = base + extra;
    if (remainder > 0) remainder -= 1;
  });

  return result;
}

interface ExpenseModalFormProps {
  onClose: () => void;
  onAddExpense: (expense: ModalExpensePayload) => void | Promise<void>;
  onEditExpense?: (
    id: string | number,
    expense: ModalExpensePayload
  ) => void | Promise<void>;
  initialExpense?: AddExpenseModalProps['initialExpense'];
  defaultPaidBy: string;
  defaultPaidByUserId?: number | null;
  members?: ExpenseMemberOption[];
  isSubmitting?: boolean;
}

const ExpenseModalForm: React.FC<ExpenseModalFormProps> = ({
  onClose,
  onAddExpense,
  onEditExpense,
  initialExpense,
  defaultPaidBy,
  defaultPaidByUserId,
  members,
  isSubmitting = false,
}) => {
  const isEditMode = Boolean(initialExpense);
  const todayStr = getLocalDateInputValue();

  const roster: ExpenseMemberOption[] = useMemo(() => {
    if (members && members.length > 0) return members;
    const fallbackName = (initialExpense?.paidBy || defaultPaidBy || 'Bạn').trim();
    return [
      {
        userId: defaultPaidByUserId ?? 1,
        username: fallbackName,
      },
    ];
  }, [members, initialExpense?.paidBy, defaultPaidBy, defaultPaidByUserId]);

  const initialMember = useMemo(() => {
    if (initialExpense?.paidByUserId != null) {
      const byId = roster.find(
        (m) => Number(m.userId) === Number(initialExpense.paidByUserId)
      );
      if (byId) return byId;
    }
    if (initialExpense?.paidBy) {
      const byName = roster.find((m) => m.username === initialExpense.paidBy);
      if (byName) return byName;
    }
    if (defaultPaidByUserId != null) {
      const byDefaultId = roster.find(
        (m) => Number(m.userId) === Number(defaultPaidByUserId)
      );
      if (byDefaultId) return byDefaultId;
    }
    return roster[0];
  }, [initialExpense, roster, defaultPaidByUserId]);

  const initialAmountNum = initialExpense?.amount
    ? Math.round(Number(initialExpense.amount))
    : 0;

  const [title, setTitle] = useState<string>(initialExpense?.title ?? '');
  const [category, setCategory] = useState<ExpenseCategory>(
    normalizeModalCategory(initialExpense?.category)
  );
  const [amount, setAmount] = useState<string>(
    initialAmountNum > 0 ? String(initialAmountNum) : ''
  );
  const [expenseDate, setExpenseDate] = useState<string>(
    initialExpense?.expenseDate ?? todayStr
  );
  const [notes, setNotes] = useState<string>(initialExpense?.notes ?? '');
  const [showNote, setShowNote] = useState<boolean>(
    Boolean(initialExpense?.notes && initialExpense.notes.trim())
  );

  // Người trả: 1 người / nhiều người / chưa trả
  const hasMultipleInitialPayers = Boolean(
    initialExpense?.payers && initialExpense.payers.length > 1
  );
  const [multiPayerMode, setMultiPayerMode] = useState<boolean>(
    hasMultipleInitialPayers
  );
  const [isUnpaid, setIsUnpaid] = useState<boolean>(
    Boolean(initialExpense?.unpaid)
  );
  const [singlePayerUserId, setSinglePayerUserId] = useState<string>(
    initialMember ? String(initialMember.userId) : ''
  );
  const [customPayerAmounts, setCustomPayerAmounts] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    roster.forEach((m) => {
      const existing = initialExpense?.payers?.find(
        (p) =>
          (p.userId != null && Number(p.userId) === Number(m.userId)) ||
          p.username === m.username
      );
      map[m.username] = existing ? String(Math.round(existing.amount)) : '0';
    });
    if (!initialExpense?.payers && initialMember && initialAmountNum > 0) {
      map[initialMember.username] = String(initialAmountNum);
    }
    return map;
  });

  // Chia tiền: EQUAL / CUSTOM
  const [splitMode, setSplitMode] = useState<SplitMode>(
    initialExpense?.splitMethod === 'CUSTOM' ? 'CUSTOM' : 'EQUAL'
  );
  const [selectedSplitUsernames, setSelectedSplitUsernames] = useState<
    string[]
  >(() => {
    if (initialExpense?.splits && initialExpense.splits.length > 0) {
      return initialExpense.splits.map((s) => s.username);
    }
    return roster.map((m) => m.username);
  });
  const [customSplitAmounts, setCustomSplitAmounts] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    roster.forEach((m) => {
      const existing = initialExpense?.splits?.find(
        (s) =>
          (s.userId != null && Number(s.userId) === Number(m.userId)) ||
          s.username === m.username
      );
      map[m.username] = existing
        ? String(Math.round(existing.shareAmount))
        : '0';
    });
    return map;
  });

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [localPending, setLocalPending] = useState<boolean>(false);

  const busy = isSubmitting || localPending;
  const numericAmount = Math.max(0, Math.round(Number(amount) || 0));

  const multiPayerSum = useMemo(() => {
    return roster.reduce(
      (sum, m) =>
        sum + Math.max(0, Math.round(Number(customPayerAmounts[m.username]) || 0)),
      0
    );
  }, [roster, customPayerAmounts]);

  const equalSharesMap = useMemo(
    () => calcEqualShares(numericAmount, selectedSplitUsernames),
    [numericAmount, selectedSplitUsernames]
  );

  const customSplitSum = useMemo(() => {
    return selectedSplitUsernames.reduce(
      (sum, uname) =>
        sum + Math.max(0, Math.round(Number(customSplitAmounts[uname]) || 0)),
      0
    );
  }, [selectedSplitUsernames, customSplitAmounts]);

  const handleToggleSplitMember = (username: string) => {
    setSelectedSplitUsernames((prev) => {
      const exists = prev.includes(username);
      if (exists) {
        if (prev.length === 1) return prev;
        return prev.filter((u) => u !== username);
      }
      return [...prev, username];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!title.trim()) {
      setSubmitError('Vui lòng nhập tên khoản chi.');
      return;
    }
    if (!numericAmount || numericAmount < 1) {
      setSubmitError('Số tiền khoản chi phải lớn hơn 0.');
      return;
    }
    if (selectedSplitUsernames.length === 0) {
      setSubmitError('Vui lòng chọn ít nhất 1 người để chia khoản chi.');
      return;
    }

    let payersList: ExpensePayerEntry[] = [];
    let primaryPayerName = initialMember?.username || defaultPaidBy || 'Bạn';
    let primaryPayerUserId: number | null = initialMember?.userId ?? null;

    if (isUnpaid) {
      payersList = [];
      primaryPayerName = '';
      primaryPayerUserId = null;
    } else if (multiPayerMode) {
      payersList = roster
        .map((m) => ({
          userId: m.userId,
          username: m.username,
          amount: Math.max(
            0,
            Math.round(Number(customPayerAmounts[m.username]) || 0)
          ),
        }))
        .filter((p) => p.amount > 0);

      if (payersList.length === 0) {
        setSubmitError('Vui lòng nhập số tiền cho ít nhất một người trả.');
        return;
      }
      if (multiPayerSum !== numericAmount) {
        setSubmitError(
          `Tổng số tiền các người trả (${formatDots(multiPayerSum)} đ) chưa khớp tổng khoản chi (${formatDots(numericAmount)} đ).`
        );
        return;
      }
      const topPayer = [...payersList].sort((a, b) => b.amount - a.amount)[0];
      primaryPayerName = topPayer.username;
      primaryPayerUserId = topPayer.userId ?? null;
    } else {
      const chosen =
        roster.find((m) => String(m.userId) === singlePayerUserId) ?? roster[0];
      primaryPayerName = chosen?.username || defaultPaidBy || 'Bạn';
      primaryPayerUserId = chosen?.userId ?? null;
      payersList = [
        {
          userId: chosen?.userId,
          username: primaryPayerName,
          amount: numericAmount,
        },
      ];
    }

    let splitsDetail: ExpenseSplitDetail[] = [];
    if (splitMode === 'CUSTOM') {
      if (customSplitSum !== numericAmount) {
        setSubmitError(
          `Tổng tiền chia tùy chỉnh (${formatDots(customSplitSum)} đ) chưa khớp tổng khoản chi (${formatDots(numericAmount)} đ).`
        );
        return;
      }
      splitsDetail = selectedSplitUsernames.map((uname) => {
        const memberObj = roster.find((m) => m.username === uname);
        return {
          userId: memberObj?.userId,
          username: uname,
          shareAmount: Math.max(
            0,
            Math.round(Number(customSplitAmounts[uname]) || 0)
          ),
        };
      });
    } else {
      splitsDetail = selectedSplitUsernames.map((uname) => {
        const memberObj = roster.find((m) => m.username === uname);
        return {
          userId: memberObj?.userId,
          username: uname,
          shareAmount: equalSharesMap[uname] ?? 0,
        };
      });
    }

    const payload: ModalExpensePayload = {
      title: title.trim(),
      category,
      amount: numericAmount,
      paidBy: primaryPayerName,
      paidByUserId: primaryPayerUserId,
      splitMethod: splitMode,
      payers: payersList,
      splits: splitsDetail,
      unpaid: isUnpaid,
      expenseDate: expenseDate || todayStr,
      notes: notes.trim() ? notes.trim() : null,
    };

    try {
      setLocalPending(true);
      if (isEditMode && initialExpense && onEditExpense) {
        await onEditExpense(initialExpense.id, payload);
      } else {
        await onAddExpense(payload);
      }
      onClose();
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      setSubmitError(
        apiErr?.response?.data?.message ||
          apiErr?.message ||
          'Không thể lưu khoản chi. Vui lòng kiểm tra lại dữ liệu.'
      );
    } finally {
      setLocalPending(false);
    }
  };

  const splitDiff = numericAmount - customSplitSum;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="relative flex w-full max-w-xl max-h-[92vh] flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white shadow-2xl animate-in zoom-in-95 duration-150"
    >
      {/* Mesh Pastel Header */}
      <div className="mesh-modal-head flex items-center justify-between border-b border-[#EFE7E9] px-5 py-3.5">
        <div>
          <h3 className="text-base font-extrabold text-[#1F1A24]">
            {isEditMode ? 'Chỉnh sửa khoản chi' : 'Thêm khoản chi mới'}
          </h3>
          <p className="text-xs text-[#5A5263] mt-0.5">
            Chọn người trả, cách chia tiền và ghi chú cho khoản chi
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Đóng"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5263] transition hover:bg-white/80 hover:text-[#C84662] cursor-pointer disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <form
        id="add-expense-modal-form"
        onSubmit={handleSubmit}
        className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4"
      >
        {submitError && (
          <div className="flex items-start gap-2 rounded-xl border border-[#E3919F]/60 bg-[#F2C0BD]/30 px-3.5 py-2.5 text-sm font-medium text-[#9F1239]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Hero Amount Input */}
        <div className="rounded-2xl border border-[#EFE7E9] bg-[#FCF8F9] px-4 py-3.5 text-center">
          <label
            htmlFor="expense-hero-amount"
            className="block text-xs font-bold uppercase tracking-wider text-[#5A5263]"
          >
            Tổng số tiền
          </label>
          <div className="mt-1 flex items-baseline justify-center gap-2">
            <input
              id="expense-hero-amount"
              type="text"
              inputMode="numeric"
              disabled={busy}
              value={numericAmount > 0 ? formatDots(numericAmount) : ''}
              onChange={(e) => setAmount(parseDigits(e.target.value))}
              placeholder="200.000"
              className="w-48 bg-transparent text-center text-[28px] font-extrabold tracking-tight text-[#1F1A24] tabular-nums outline-none placeholder:text-slate-300"
            />
            <span className="text-base font-extrabold text-[#C84662]">VNĐ</span>
          </div>
        </div>

        {/* Tên khoản chi & Ngày chi tiêu */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-semibold text-[#1F1A24]">
              Tên khoản chi
            </label>
            <input
              type="text"
              required
              disabled={busy}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Ăn tối hải sản, Vé cáp treo..."
              className="w-full rounded-xl bg-[#FCF8F9] px-3.5 py-2.5 text-[15px] text-[#1F1A24] placeholder:text-[#5A5263]/80 outline-none ring-1 ring-[#EFE7E9] transition focus:bg-white focus:ring-2 focus:ring-[#C84662]/30"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#1F1A24]">
              Ngày chi tiêu
            </label>
            <input
              type="date"
              disabled={busy}
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded-xl bg-[#FCF8F9] px-3 py-2.5 text-sm font-medium text-[#1F1A24] tabular-nums outline-none ring-1 ring-[#EFE7E9] transition focus:bg-white focus:ring-2 focus:ring-[#C84662]/30"
            />
          </div>
        </div>

        {/* Danh mục dạng Icon Chips */}
        <div>
          <span className="mb-2 block text-sm font-semibold text-[#1F1A24]">
            Danh mục
          </span>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = category === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  onClick={() => setCategory(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#1F7A63] text-white shadow-sm'
                      : 'bg-[#FCF8F9] text-[#1F1A24] ring-1 ring-[#EFE7E9] hover:bg-[#F4EFF0]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{opt.id}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* WHO PAID: 1 người trả / Nhiều người trả / Chưa trả */}
        <div className="space-y-3 rounded-xl border border-[#EFE7E9]/80 bg-[#FCF8F9] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#1F1A24]">
              Ai là người trả?
            </span>

            <div className="inline-flex rounded-lg bg-[#F4EFF0] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setIsUnpaid(false);
                  setMultiPayerMode(false);
                }}
                className={`rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                  !multiPayerMode && !isUnpaid
                    ? 'bg-white text-[#1F1A24] font-bold shadow-sm'
                    : 'text-[#5A5263] hover:text-[#1F1A24]'
                }`}
              >
                1 người trả
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsUnpaid(false);
                  setMultiPayerMode(true);
                }}
                className={`rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                  multiPayerMode && !isUnpaid
                    ? 'bg-white text-[#1F1A24] font-bold shadow-sm'
                    : 'text-[#5A5263] hover:text-[#1F1A24]'
                }`}
              >
                Nhiều người trả
              </button>
              <button
                type="button"
                onClick={() => setIsUnpaid((prev) => !prev)}
                className={`rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                  isUnpaid
                    ? 'bg-white text-[#1F1A24] font-bold shadow-sm'
                    : 'text-[#5A5263] hover:text-[#1F1A24]'
                }`}
              >
                Chưa trả
              </button>
            </div>
          </div>

          {isUnpaid && (
            <p className="rounded-lg border border-[#D5E8A8] bg-[#E9F6CE]/55 px-3 py-2 text-sm font-medium text-[#3F6212]">
              Khoản chi này sẽ được ghi nhận vào mục{' '}
              <strong>Chưa rõ người trả</strong> cho đến khi cập nhật.
            </p>
          )}

          {!isUnpaid && !multiPayerMode && (
            <div className="flex flex-wrap gap-2">
              {roster.map((m, idx) => {
                const active = String(m.userId) === singlePayerUserId;
                return (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => setSinglePayerUserId(String(m.userId))}
                    className={`inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#1F7A63] text-white shadow-sm'
                        : 'bg-white text-[#1F1A24] ring-1 ring-[#EFE7E9] hover:bg-[#F4EFF0]'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${getAvatarClass(idx)}`}
                    >
                      {getInitials(m.username)}
                    </span>
                    <span>@{m.username}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!isUnpaid && multiPayerMode && (
            <div className="space-y-2">
              <div className="divide-y divide-[#EFE7E9]/80">
                {roster.map((m, idx) => {
                  const val = Math.max(
                    0,
                    Math.round(Number(customPayerAmounts[m.username]) || 0)
                  );
                  return (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${getAvatarClass(idx)}`}
                        >
                          {getInitials(m.username)}
                        </span>
                        <span className="text-sm font-semibold text-[#1F1A24] truncate">
                          @{m.username}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-[#EFE7E9] focus-within:ring-2 focus-within:ring-[#C84662]/30">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={val > 0 ? formatDots(val) : ''}
                          placeholder="0"
                          onChange={(e) =>
                            setCustomPayerAmounts((prev) => ({
                              ...prev,
                              [m.username]: parseDigits(e.target.value) || '0',
                            }))
                          }
                          className="w-24 bg-transparent text-right text-sm font-bold text-[#1F1A24] tabular-nums outline-none"
                        />
                        <span className="text-xs font-semibold text-[#5A5263]">
                          đ
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between border-t border-[#EFE7E9]/80 pt-2 text-xs font-bold">
                <span className="text-[#5A5263]">Tổng đã nhập người trả:</span>
                <span
                  className={`tabular-nums ${
                    multiPayerSum === numericAmount
                      ? 'text-[#1F7A63]'
                      : 'text-[#C84662]'
                  }`}
                >
                  {formatDots(multiPayerSum)} đ / {formatDots(numericAmount)} đ
                </span>
              </div>
            </div>
          )}
        </div>

        {/* SPLIT: Chia đều / Tùy chỉnh */}
        <div className="space-y-2.5 rounded-xl border border-[#EFE7E9]/80 bg-[#FCF8F9] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#1F1A24]">
              Chia khoản chi cho ai?
            </span>

            <div className="inline-flex rounded-lg bg-[#F4EFF0] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSplitMode('EQUAL')}
                className={`rounded-md px-3 py-1 cursor-pointer transition-colors ${
                  splitMode === 'EQUAL'
                    ? 'bg-white text-[#1F1A24] font-bold shadow-sm'
                    : 'text-[#5A5263] hover:text-[#1F1A24]'
                }`}
              >
                Chia đều
              </button>
              <button
                type="button"
                onClick={() => {
                  if (splitMode !== 'CUSTOM') {
                    const nextMap: Record<string, string> = {};
                    roster.forEach((m) => {
                      nextMap[m.username] = String(
                        equalSharesMap[m.username] ?? 0
                      );
                    });
                    setCustomSplitAmounts(nextMap);
                  }
                  setSplitMode('CUSTOM');
                }}
                className={`rounded-md px-3 py-1 cursor-pointer transition-colors ${
                  splitMode === 'CUSTOM'
                    ? 'bg-white text-[#1F1A24] font-bold shadow-sm'
                    : 'text-[#5A5263] hover:text-[#1F1A24]'
                }`}
              >
                Tùy chỉnh
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#EFE7E9]/80">
            {roster.map((m, idx) => {
              const checked = selectedSplitUsernames.includes(m.username);
              const shareVal =
                splitMode === 'EQUAL'
                  ? checked
                    ? equalSharesMap[m.username] ?? 0
                    : 0
                  : Math.max(
                      0,
                      Math.round(Number(customSplitAmounts[m.username]) || 0)
                    );

              return (
                <div
                  key={m.userId}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <label className="flex flex-1 cursor-pointer items-center gap-2.5 min-w-0 select-none">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleSplitMember(m.username)}
                      className="h-[18px] w-[18px] cursor-pointer rounded accent-[#1F7A63]"
                    />
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${getAvatarClass(idx)}`}
                    >
                      {getInitials(m.username)}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-semibold leading-tight truncate ${
                          checked ? 'text-[#1F1A24]' : 'text-[#5A5263]'
                        }`}
                      >
                        @{m.username}
                      </div>
                    </div>
                  </label>

                  {splitMode === 'CUSTOM' && checked ? (
                    <div className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-[#EFE7E9] focus-within:ring-2 focus-within:ring-[#C84662]/30">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={shareVal > 0 ? formatDots(shareVal) : ''}
                        placeholder="0"
                        onChange={(e) =>
                          setCustomSplitAmounts((prev) => ({
                            ...prev,
                            [m.username]: parseDigits(e.target.value) || '0',
                          }))
                        }
                        className="w-24 bg-transparent text-right text-sm font-bold text-[#1F1A24] tabular-nums outline-none"
                      />
                      <span className="text-xs font-semibold text-[#5A5263]">
                        đ
                      </span>
                    </div>
                  ) : (
                    <span
                      className={`text-sm font-bold tabular-nums shrink-0 ${
                        checked ? 'text-[#1F1A24]' : 'text-slate-400'
                      }`}
                    >
                      {formatDots(shareVal)} đ
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-[#EFE7E9]/80 pt-2.5 text-sm">
            {splitMode === 'EQUAL' ? (
              <>
                <span className="text-[#5A5263]">
                  Chia đều cho{' '}
                  <strong className="text-[#1F1A24]">
                    {selectedSplitUsernames.length} người
                  </strong>
                </span>
                <span className="font-bold text-[#1F7A63] tabular-nums">
                  {selectedSplitUsernames.length > 0
                    ? `${formatDots(numericAmount / selectedSplitUsernames.length)} đ / người`
                    : '0 đ'}
                </span>
              </>
            ) : splitDiff === 0 ? (
              <>
                <span className="text-[#5A5263]">Tổng đã chia</span>
                <span className="font-bold text-[#1F7A63] tabular-nums">
                  Khớp {formatDots(customSplitSum)} đ
                </span>
              </>
            ) : (
              <>
                <span className="text-[#5A5263]">
                  Tổng đã chia:{' '}
                  <strong className="text-[#1F1A24]">
                    {formatDots(customSplitSum)} đ
                  </strong>
                </span>
                <span className="font-bold text-[#C84662] tabular-nums">
                  {splitDiff > 0
                    ? `Còn thiếu ${formatDots(splitDiff)} đ`
                    : `Dư ${formatDots(Math.abs(splitDiff))} đ`}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Ghi chú thu gọn */}
        <div>
          <button
            type="button"
            onClick={() => setShowNote((prev) => !prev)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#1F7A63] transition hover:underline cursor-pointer"
          >
            {showNote ? (
              <Minus className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{showNote ? 'Ẩn ghi chú' : 'Thêm ghi chú'}</span>
          </button>

          {showNote && (
            <div className="mt-2">
              <input
                type="text"
                disabled={busy}
                autoFocus
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="VD: Hóa đơn quán cơm trưa, mã đặt vé..."
                className="w-full rounded-xl bg-[#FCF8F9] px-3.5 py-2.5 text-sm text-[#1F1A24] placeholder:text-[#5A5263]/80 outline-none ring-1 ring-[#EFE7E9] transition focus:bg-white focus:ring-2 focus:ring-[#C84662]/30"
              />
            </div>
          )}
        </div>
      </form>

      {/* Footer */}
      <div className="flex items-center justify-end gap-2.5 border-t border-[#EFE7E9] bg-white px-5 py-3.5">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#5A5263] transition hover:bg-[#FDF2F4] hover:text-[#C84662] cursor-pointer disabled:opacity-50"
        >
          Hủy
        </button>
        <button
          type="submit"
          form="add-expense-modal-form"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition cursor-pointer disabled:opacity-60"
        >
          <Receipt className="w-4 h-4" />
          <span>
            {busy
              ? 'Đang lưu...'
              : isEditMode
                ? 'Lưu thay đổi'
                : 'Lưu khoản chi'}
          </span>
        </button>
      </div>
    </div>
  );
};

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  isOpen,
  onClose,
  onAddExpense,
  onEditExpense,
  initialExpense,
  defaultPaidBy = 'Bạn',
  defaultPaidByUserId = null,
  members,
  isSubmitting = false,
}) => {
  if (!isOpen) return null;

  const formKey = initialExpense ? `edit-${initialExpense.id}` : 'create-new';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1A24]/45 p-4 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <ExpenseModalForm
        key={formKey}
        onClose={onClose}
        onAddExpense={onAddExpense}
        onEditExpense={onEditExpense}
        initialExpense={initialExpense}
        defaultPaidBy={defaultPaidBy}
        defaultPaidByUserId={defaultPaidByUserId}
        members={members}
        isSubmitting={isSubmitting}
      />
    </div>
  );
};
