'use client';

import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { ExpenseItem } from '@/components/cards/TotalExpenseCard';

export type ExpenseCategory = 'Ăn uống' | 'Di chuyển' | 'Vé tham quan' | 'Khách sạn';

export interface ExpenseMemberOption {
  userId: number;
  username: string;
}

export interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddExpense: (expense: Omit<ExpenseItem, 'id'>) => void | Promise<void>;
  onEditExpense?: (
    id: string | number,
    expense: Omit<ExpenseItem, 'id'>
  ) => void | Promise<void>;
  initialExpense?: ExpenseItem | null;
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
];

function normalizeModalCategory(raw?: string): ExpenseCategory {
  if (
    raw === 'Ăn uống' ||
    raw === 'Di chuyển' ||
    raw === 'Vé tham quan' ||
    raw === 'Khách sạn'
  ) {
    return raw;
  }
  return 'Ăn uống';
}

interface ExpenseModalFormProps {
  onClose: () => void;
  onAddExpense: (expense: Omit<ExpenseItem, 'id'>) => void | Promise<void>;
  onEditExpense?: (
    id: string | number,
    expense: Omit<ExpenseItem, 'id'>
  ) => void | Promise<void>;
  initialExpense?: ExpenseItem | null;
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

  const initialMemberId =
    initialExpense?.paidByUserId ??
    defaultPaidByUserId ??
    (members && members.length > 0 ? members[0].userId : null);

  const [title, setTitle] = useState<string>(initialExpense?.title ?? '');
  const [category, setCategory] = useState<ExpenseCategory>(
    normalizeModalCategory(initialExpense?.category)
  );
  const [amount, setAmount] = useState<string>(
    initialExpense?.amount ? String(Math.round(initialExpense.amount)) : ''
  );
  const [paidBy, setPaidBy] = useState<string>(
    initialExpense?.paidBy ?? defaultPaidBy
  );
  const [selectedUserId, setSelectedUserId] = useState<string>(
    initialMemberId != null ? String(initialMemberId) : ''
  );
  const [expenseDate, setExpenseDate] = useState<string>(
    initialExpense?.expenseDate ?? todayStr
  );
  const [notes, setNotes] = useState<string>(initialExpense?.notes ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [localPending, setLocalPending] = useState<boolean>(false);

  const busy = isSubmitting || localPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const numericAmount = Math.round(Number(amount));
    if (!title.trim()) {
      setSubmitError('Vui lòng nhập tên khoản chi.');
      return;
    }
    if (!numericAmount || numericAmount < 1) {
      setSubmitError('Số tiền khoản chi phải là số nguyên lớn hơn 0.');
      return;
    }

    let resolvedPaidByUserId: number | null = null;
    let resolvedPaidByName = paidBy.trim() || defaultPaidBy || 'Thành viên';

    if (members && members.length > 0 && selectedUserId) {
      const found = members.find((m) => String(m.userId) === selectedUserId);
      if (found) {
        resolvedPaidByUserId = found.userId;
        resolvedPaidByName = found.username;
      }
    }

    const payload: Omit<ExpenseItem, 'id'> = {
      title: title.trim(),
      category,
      amount: numericAmount,
      paidBy: resolvedPaidByName,
      paidByUserId: resolvedPaidByUserId,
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
      className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150"
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-extrabold text-[#0F172A]">
            {isEditMode ? 'Chỉnh sửa khoản chi' : 'Thêm khoản chi mới'}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isEditMode
              ? 'Cập nhật số tiền, danh mục hoặc người thanh toán'
              : 'Khoản chi sẽ được lưu và đồng bộ vào ngân sách chuyến đi'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer disabled:opacity-50"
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

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700">Tên khoản chi</label>
          <input
            type="text"
            required
            disabled={busy}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Ăn trưa hải sản, Vé tham quan, Đặt phòng..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Danh mục</label>
            <select
              disabled={busy}
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Số tiền (VND)</label>
            <input
              type="number"
              min={1}
              step={1}
              required
              disabled={busy}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="200000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Người thanh toán</label>
            {members && members.length > 0 ? (
              <select
                disabled={busy}
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
              >
                {members.map((m) => (
                  <option key={m.userId} value={String(m.userId)}>
                    @{m.username}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                disabled={busy}
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                placeholder="Trưởng nhóm"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
              />
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Ngày chi tiêu</label>
            <input
              type="date"
              disabled={busy}
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700">Ghi chú (tùy chọn)</label>
          <input
            type="text"
            disabled={busy}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="VD: Chia đều cho các thành viên trong chuyến đi"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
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
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Đang lưu...' : isEditMode ? 'Lưu thay đổi' : 'Lưu khoản chi'}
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
