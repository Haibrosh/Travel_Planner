'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ImagePlus,
  Receipt,
  Trash2,
  Users,
  User,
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

const CATEGORIES: ExpenseCategory[] = [
  'Ăn uống',
  'Di chuyển',
  'Vé tham quan',
  'Khách sạn',
  'Mua sắm',
  'Hoạt động khác',
];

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
  const todayStr = new Date().toISOString().split('T')[0];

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

  // Người trả: 1 người hoặc nhiều người hoặc chưa trả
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

  // Chia tiền: EQUAL hoặc CUSTOM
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

  // Đính kèm ảnh hóa đơn
  const [receiptUrl, setReceiptUrl] = useState<string | null>(
    initialExpense?.receiptUrl ?? null
  );
  const [receiptName, setReceiptName] = useState<string | null>(
    initialExpense?.receiptName ?? null
  );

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

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSubmitError('Vui lòng chọn file ảnh hóa đơn hợp lệ (JPG, PNG, WEBP).');
      e.target.value = '';
      return;
    }
    setSubmitError(null);
    setReceiptUrl(URL.createObjectURL(file));
    setReceiptName(file.name);
    e.target.value = '';
  };

  const handleRemoveReceipt = () => {
    setReceiptUrl(null);
    setReceiptName(null);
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
          `Tổng số tiền các người trả (${multiPayerSum.toLocaleString('vi-VN')}đ) chưa khớp tổng khoản chi (${numericAmount.toLocaleString('vi-VN')}đ).`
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
          `Tổng tiền chia tùy chỉnh (${customSplitSum.toLocaleString('vi-VN')}đ) chưa khớp tổng khoản chi (${numericAmount.toLocaleString('vi-VN')}đ).`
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
      receiptUrl,
      receiptName,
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

  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      className="w-full max-w-xl max-h-[90vh] overflow-y-auto custom-scrollbar rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-extrabold text-[#0F172A]">
            {isEditMode ? 'Chỉnh sửa khoản chi' : 'Thêm khoản chi mới'}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Chọn người trả, cách chia tiền và đính kèm ảnh hóa đơn
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {submitError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Tên khoản chi & Danh mục */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-bold text-slate-700">
              Tên khoản chi
            </label>
            <input
              type="text"
              required
              disabled={busy}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Ăn tối hải sản, Vé cáp treo, Mua quà..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#14B8A6] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Danh mục</label>
            <select
              disabled={busy}
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#14B8A6] focus:bg-white focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Số tiền & Ngày chi tiêu */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">
              Tổng số tiền (VND)
            </label>
            <input
              type="number"
              min={1}
              step={1}
              required
              disabled={busy}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="200000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 tabular-nums focus:border-[#14B8A6] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">
              Ngày chi tiêu
            </label>
            <input
              type="date"
              disabled={busy}
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-[#14B8A6] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* WHO PAID: 1 người trả / Nhiều người trả */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800">
              Ai là người trả?
            </span>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setIsUnpaid(false);
                  setMultiPayerMode(false);
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                  !multiPayerMode && !isUnpaid
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <User className="w-3 h-3" />
                <span>1 người trả</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsUnpaid(false);
                  setMultiPayerMode(true);
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                  multiPayerMode && !isUnpaid
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Users className="w-3 h-3" />
                <span>Nhiều người trả</span>
              </button>
              <button
                type="button"
                onClick={() => setIsUnpaid((prev) => !prev)}
                className={`rounded-md px-2 py-1 cursor-pointer transition-colors ${
                  isUnpaid
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                Chưa trả
              </button>
            </div>
          </div>

          {!isUnpaid && !multiPayerMode && (
            <div className="flex flex-wrap gap-1.5">
              {roster.map((m) => {
                const active = String(m.userId) === singlePayerUserId;
                return (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => setSinglePayerUserId(String(m.userId))}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0D9488] bg-[#0D9488] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
                    }`}
                  >
                    @{m.username}
                  </button>
                );
              })}
            </div>
          )}

          {!isUnpaid && multiPayerMode && (
            <div className="space-y-2">
              {roster.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200/80 px-3 py-1.5"
                >
                  <span className="text-xs font-bold text-slate-800 truncate">
                    @{m.username}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={customPayerAmounts[m.username] ?? '0'}
                    onChange={(e) =>
                      setCustomPayerAmounts((prev) => ({
                        ...prev,
                        [m.username]: e.target.value,
                      }))
                    }
                    className="w-24 sm:w-32 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-right text-xs font-bold text-slate-900 tabular-nums focus:border-[#14B8A6] focus:bg-white focus:outline-none"
                  />
                </div>
              ))}
              <div className="flex items-center justify-between text-[11px] font-bold px-1">
                <span className="text-slate-500">Tổng đã nhập người trả:</span>
                <span
                  className={
                    multiPayerSum === numericAmount
                      ? 'text-emerald-700 tabular-nums'
                      : 'text-amber-700 tabular-nums'
                  }
                >
                  {multiPayerSum.toLocaleString('vi-VN')}đ /{' '}
                  {numericAmount.toLocaleString('vi-VN')}đ
                </span>
              </div>
            </div>
          )}
        </div>

        {/* SPLIT: Chia đều / Tùy chỉnh */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800">
              Chia khoản chi cho ai?
            </span>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setSplitMode('EQUAL')}
                className={`rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                  splitMode === 'EQUAL'
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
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
                className={`rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                  splitMode === 'CUSTOM'
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Tùy chỉnh
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {roster.map((m) => {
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
                  onClick={() => handleToggleSplitMember(m.username)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                    checked
                      ? 'border-[#14B8A6] bg-teal-50/40'
                      : 'border-slate-200/70 bg-white/60 opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-2.5 text-xs font-bold text-slate-800 select-none">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleSplitMember(m.username)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-4 w-4 rounded border-slate-300 accent-[#0D9488] focus:ring-[#14B8A6] cursor-pointer"
                    />
                    <span>@{m.username}</span>
                  </div>

                  {splitMode === 'CUSTOM' && checked ? (
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={customSplitAmounts[m.username] ?? '0'}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setCustomSplitAmounts((prev) => ({
                          ...prev,
                          [m.username]: e.target.value,
                        }))
                      }
                      className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-right text-xs font-bold text-slate-900 tabular-nums focus:border-[#14B8A6] focus:outline-none"
                    />
                  ) : (
                    <span className="text-xs font-extrabold text-[#0F766E] tabular-nums">
                      {shareVal.toLocaleString('vi-VN')}đ
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {splitMode === 'CUSTOM' && (
            <div className="flex items-center justify-between text-[11px] font-bold px-1">
              <span className="text-slate-500">Tổng phần chia tùy chỉnh:</span>
              <span
                className={
                  customSplitSum === numericAmount
                    ? 'text-emerald-700 tabular-nums'
                    : 'text-amber-700 tabular-nums'
                }
              >
                {customSplitSum.toLocaleString('vi-VN')}đ /{' '}
                {numericAmount.toLocaleString('vi-VN')}đ
              </span>
            </div>
          )}
        </div>

        {/* Đính kèm ảnh hóa đơn & Ghi chú */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">
              Ảnh hóa đơn (tùy chọn)
            </label>
            {receiptUrl ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/50 p-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={receiptUrl}
                    alt={receiptName || 'Hóa đơn'}
                    className="h-9 w-9 rounded-lg object-cover border border-teal-200 shrink-0"
                  />
                  <span className="text-[11px] font-bold text-slate-800 truncate">
                    {receiptName || 'Ảnh hóa đơn'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveReceipt}
                  title="Gỡ ảnh hóa đơn"
                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-teal-50/50 hover:border-teal-400 px-3 py-2 text-xs font-bold text-slate-600 hover:text-teal-700 transition-colors cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                <span>Chọn ảnh hóa đơn</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReceiptChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">
              Ghi chú (tùy chọn)
            </label>
            <input
              type="text"
              disabled={busy}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="VD: Hóa đơn quán cơm trưa..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#14B8A6] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>
              {busy
                ? 'Đang lưu...'
                : isEditMode
                  ? 'Lưu thay đổi'
                  : 'Lưu khoản chi'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  isOpen,
  onClose,
  onAddExpense,
  onEditExpense,
  initialExpense = null,
  defaultPaidBy = 'Trưởng nhóm',
  defaultPaidByUserId = null,
  members,
  isSubmitting = false,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <ExpenseModalForm
        key={initialExpense ? `edit-${initialExpense.id}` : 'create-expense'}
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
