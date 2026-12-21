'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  History,
  Hotel,
  Pencil,
  Plus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Ticket,
  Trash2,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import type { ExpenseItem } from '@/components/cards/TotalExpenseCard';
import {
  AddExpenseModal,
  type ExpenseCategory,
  type ExpenseMemberOption,
  type ExpensePayerEntry,
  type ExpenseSplitDetail,
  type ModalExpensePayload,
  type SplitMode,
} from '@/components/modals/AddExpenseModal';
import type { ExpenseBalanceDto } from '@/services/budget.service';
import DeleteConfirmModal from '@/components/modals/DeleteConfirmModal';

export interface ExtendedExpenseItem extends ExpenseItem {
  splitMethod?: SplitMode;
  payers?: ExpensePayerEntry[];
  splits?: ExpenseSplitDetail[];
  receiptUrl?: string | null;
  receiptName?: string | null;
  unpaid?: boolean;
}

export interface SettlementRecord {
  id: string | number;
  from: string;
  fromUserId?: number;
  to: string;
  toUserId?: number;
  amount: number;
  settledAt: string;
}

export interface TransferSuggestion {
  from: string;
  fromUserId?: number;
  to: string;
  toUserId?: number;
  amount: number;
}

export interface TripBudgetPanelProps {
  fundBalance?: number;
  expenses?: ExtendedExpenseItem[];
  currentUsername?: string;
  currentUserId?: number | null;
  defaultPaidBy?: string;
  defaultPaidByUserId?: number | null;
  members?: ExpenseMemberOption[];
  balancesData?: ExpenseBalanceDto | null;
  settlementsList?: SettlementRecord[];
  isLoading?: boolean;
  isSavingBudget?: boolean;
  isSubmittingExpense?: boolean;
  isSubmittingSettlement?: boolean;
  errorMessage?: string | null;
  onDismissError?: () => void;
  onUpdateBalance?: (newBalance: number) => void | Promise<void>;
  onAddExpense?: (expense: ModalExpensePayload) => void | Promise<void>;
  onEditExpense?: (
    id: string | number,
    expense: ModalExpensePayload
  ) => void | Promise<void>;
  onDeleteExpense?: (id: string | number) => void | Promise<void>;
  onCreateSettlement?: (
    transfer: TransferSuggestion
  ) => void | Promise<void>;
  onDeleteSettlement?: (id: string | number) => void | Promise<void>;
}

const CATEGORIES: ExpenseCategory[] = [
  'Ăn uống',
  'Di chuyển',
  'Vé tham quan',
  'Khách sạn',
  'Mua sắm',
  'Hoạt động khác',
];

const CATEGORY_META: Record<
  ExpenseCategory,
  { badge: string; bar: string; icon: React.ReactNode }
> = {
  'Ăn uống': {
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    bar: 'bg-amber-500',
    icon: <Utensils className="w-3.5 h-3.5" />,
  },
  'Di chuyển': {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    bar: 'bg-sky-500',
    icon: <Car className="w-3.5 h-3.5" />,
  },
  'Vé tham quan': {
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
    bar: 'bg-teal-600',
    icon: <Ticket className="w-3.5 h-3.5" />,
  },
  'Khách sạn': {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    bar: 'bg-indigo-500',
    icon: <Hotel className="w-3.5 h-3.5" />,
  },
  'Mua sắm': {
    badge: 'bg-pink-50 text-pink-700 border-pink-200',
    bar: 'bg-pink-500',
    icon: <ShoppingBag className="w-3.5 h-3.5" />,
  },
  'Hoạt động khác': {
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    bar: 'bg-violet-500',
    icon: <Sparkles className="w-3.5 h-3.5" />,
  },
};

const normalizeCategory = (raw?: string): ExpenseCategory => {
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
};

function formatDateHeading(dateStr?: string | null): string {
  if (!dateStr) return 'Không rõ ngày';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function computeMinimalTransfers(
  netBalances: Record<string, number>
): { from: string; to: string; amount: number }[] {
  const debtors: { name: string; amount: number }[] = [];
  const creditors: { name: string; amount: number }[] = [];

  Object.entries(netBalances).forEach(([name, bal]) => {
    const rounded = Math.round(bal);
    if (rounded < 0) {
      debtors.push({ name, amount: Math.abs(rounded) });
    } else if (rounded > 0) {
      creditors.push({ name, amount: rounded });
    }
  });

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers: { from: string; to: string; amount: number }[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 0) {
      transfers.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount: pay,
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }

  return transfers;
}

export const TripBudgetPanel: React.FC<TripBudgetPanelProps> = ({
  fundBalance,
  expenses,
  currentUsername,
  currentUserId = null,
  defaultPaidBy,
  defaultPaidByUserId = null,
  members,
  balancesData,
  settlementsList,
  isLoading = false,
  isSavingBudget = false,
  isSubmittingExpense = false,
  isSubmittingSettlement = false,
  errorMessage = null,
  onDismissError,
  onUpdateBalance,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onCreateSettlement,
  onDeleteSettlement,
}) => {
  const [internalBudget, setInternalBudget] = useState<number>(
    fundBalance ?? 10000000
  );
  const [internalExpenses, setInternalExpenses] = useState<ExtendedExpenseItem[]>(
    []
  );
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<
    'Tất cả' | ExpenseCategory
  >('Tất cả');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] =
    useState<ExtendedExpenseItem | null>(null);
  const [pendingDeleteExpense, setPendingDeleteExpense] =
  useState<ExtendedExpenseItem | null>(null);
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>(
    {}
  );
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);

  const budgetAmount =
    onUpdateBalance && fundBalance !== undefined ? fundBalance : internalBudget;
  const activeExpenses = expenses ?? internalExpenses;
  const activeSettlements = settlementsList ?? settlements;

  const activeMeLabel =
    currentUsername || defaultPaidBy || members?.[0]?.username || 'Bạn';

  const participantNames = useMemo(() => {
    const set = new Set<string>();
    (members ?? []).forEach((m) => {
      if (m.username?.trim()) set.add(m.username.trim());
    });
    balancesData?.memberBalances.forEach((m) => {
      if (m.username?.trim()) set.add(m.username.trim());
    });
    if (activeMeLabel?.trim()) set.add(activeMeLabel.trim());
    activeExpenses.forEach((exp) => {
      if (exp.paidBy?.trim()) set.add(exp.paidBy.trim());
      exp.payers?.forEach((p) => {
        if (p.username?.trim()) set.add(p.username.trim());
      });
      exp.splits?.forEach((s) => {
        if (s.username?.trim()) set.add(s.username.trim());
      });
    });
    if (set.size === 0) set.add('Bạn');
    return Array.from(set);
  }, [members, balancesData, activeMeLabel, activeExpenses]);

  const totalSpent = useMemo(
    () =>
      activeExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [activeExpenses]
  );

  const outstandingAmount = useMemo(
    () =>
      activeExpenses
        .filter((item) => item.unpaid || !item.paidBy)
        .reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [activeExpenses]
  );

  const remaining = budgetAmount - totalSpent;
  const spentPercent =
    budgetAmount > 0
      ? Math.min(100, Math.round((totalSpent / budgetAmount) * 100))
      : 0;

  const categoryTotals = useMemo(() => {
    const totals: Record<ExpenseCategory, number> = {
      'Ăn uống': 0,
      'Di chuyển': 0,
      'Vé tham quan': 0,
      'Khách sạn': 0,
      'Mua sắm': 0,
      'Hoạt động khác': 0,
    };
    for (const item of activeExpenses) {
      const cat = normalizeCategory(item.category);
      totals[cat] += Number(item.amount) || 0;
    }
    return totals;
  }, [activeExpenses]);

  const memberLedger = useMemo(() => {
    if (balancesData) {
      const paidMap: Record<string, number> = {};
      const shareMap: Record<string, number> = {};
      const adjustedNet: Record<string, number> = {};

      participantNames.forEach((name) => {
        paidMap[name] = 0;
        shareMap[name] = 0;
        adjustedNet[name] = 0;
      });

      balancesData.memberBalances.forEach((mb) => {
        paidMap[mb.username] = mb.totalPaid;
        shareMap[mb.username] = mb.totalOwed;
        adjustedNet[mb.username] = mb.netBalance;
      });

      const remainingTransfers: TransferSuggestion[] =
        balancesData.suggestedSettlements.map((s) => ({
          from: s.fromUsername,
          fromUserId: s.fromUserId,
          to: s.toUsername,
          toUserId: s.toUserId,
          amount: Math.round(s.amount),
        }));

      const meRecord = balancesData.memberBalances.find(
        (mb) =>
          (currentUserId !== null &&
            Number(mb.userId) === Number(currentUserId)) ||
          mb.username === activeMeLabel
      );

      const myPaid = Math.round(
        meRecord?.totalPaid ?? paidMap[activeMeLabel] ?? 0
      );
      const myShare = Math.round(
        meRecord?.totalOwed ?? shareMap[activeMeLabel] ?? 0
      );
      const myNet = Math.round(
        meRecord?.netBalance ?? adjustedNet[activeMeLabel] ?? 0
      );

      const youOwe = remainingTransfers
        .filter((t) =>
          currentUserId !== null && t.fromUserId !== undefined
            ? Number(t.fromUserId) === Number(currentUserId)
            : t.from === activeMeLabel
        )
        .reduce((sum, t) => sum + t.amount, 0);

      const youAreOwed = remainingTransfers
        .filter((t) =>
          currentUserId !== null && t.toUserId !== undefined
            ? Number(t.toUserId) === Number(currentUserId)
            : t.to === activeMeLabel
        )
        .reduce((sum, t) => sum + t.amount, 0);

      return {
        paidMap,
        shareMap,
        adjustedNet,
        remainingTransfers,
        myPaid,
        myShare,
        myNet,
        youOwe,
        youAreOwed,
      };
    }

    const paidMap: Record<string, number> = {};
    const shareMap: Record<string, number> = {};
    participantNames.forEach((name) => {
      paidMap[name] = 0;
      shareMap[name] = 0;
    });

    activeExpenses.forEach((exp) => {
      const amount = Number(exp.amount) || 0;
      if (amount <= 0) return;

      if (exp.payers && exp.payers.length > 0) {
        exp.payers.forEach((p) => {
          const name = p.username || 'Thành viên';
          paidMap[name] = (paidMap[name] ?? 0) + (Number(p.amount) || 0);
        });
      } else if (!exp.unpaid && exp.paidBy) {
        const payerName = exp.paidBy;
        paidMap[payerName] = (paidMap[payerName] ?? 0) + amount;
      }

      if (exp.splits && exp.splits.length > 0) {
        exp.splits.forEach((s) => {
          const name = s.username || 'Thành viên';
          shareMap[name] = (shareMap[name] ?? 0) + (Number(s.shareAmount) || 0);
        });
      } else {
        const group =
          participantNames.length > 0 ? participantNames : [activeMeLabel];
        const eachShare = amount / group.length;
        group.forEach((name) => {
          shareMap[name] = (shareMap[name] ?? 0) + eachShare;
        });
      }
    });

    const netBeforeSettlement: Record<string, number> = {};
    participantNames.forEach((name) => {
      netBeforeSettlement[name] = (paidMap[name] ?? 0) - (shareMap[name] ?? 0);
    });

    const rawTransfers = computeMinimalTransfers(netBeforeSettlement);

    const remainingTransfers: TransferSuggestion[] = rawTransfers
      .map((t) => {
        const settledSum = activeSettlements
          .filter((s) => s.from === t.from && s.to === t.to)
          .reduce((acc, s) => acc + s.amount, 0);
        return {
          ...t,
          amount: Math.max(0, t.amount - settledSum),
        };
      })
      .filter((t) => t.amount > 0);

    const adjustedNet: Record<string, number> = { ...netBeforeSettlement };
    activeSettlements.forEach((s) => {
      adjustedNet[s.from] = (adjustedNet[s.from] ?? 0) + s.amount;
      adjustedNet[s.to] = (adjustedNet[s.to] ?? 0) - s.amount;
    });

    const myPaid = Math.round(paidMap[activeMeLabel] ?? 0);
    const myShare = Math.round(shareMap[activeMeLabel] ?? 0);
    const myNet = Math.round(adjustedNet[activeMeLabel] ?? 0);
    const youOwe = remainingTransfers
      .filter((t) => t.from === activeMeLabel)
      .reduce((sum, t) => sum + t.amount, 0);
    const youAreOwed = remainingTransfers
      .filter((t) => t.to === activeMeLabel)
      .reduce((sum, t) => sum + t.amount, 0);

    return {
      paidMap,
      shareMap,
      adjustedNet,
      remainingTransfers,
      myPaid,
      myShare,
      myNet,
      youOwe,
      youAreOwed,
    };
  }, [
    balancesData,
    currentUserId,
    activeExpenses,
    participantNames,
    activeMeLabel,
    activeSettlements,
  ]);

  const filteredExpenses = useMemo(() => {
    if (selectedCategory === 'Tất cả') return activeExpenses;
    return activeExpenses.filter(
      (item) => normalizeCategory(item.category) === selectedCategory
    );
  }, [activeExpenses, selectedCategory]);

  const groupedByDate = useMemo(() => {
    const groups: {
      dateKey: string;
      label: string;
      dayTotal: number;
      items: ExtendedExpenseItem[];
    }[] = [];
    const map = new Map<
      string,
      {
        dateKey: string;
        label: string;
        dayTotal: number;
        items: ExtendedExpenseItem[];
      }
    >();

    for (const item of filteredExpenses) {
      const key = item.expenseDate || 'unknown';
      if (!map.has(key)) {
        const entry = {
          dateKey: key,
          label: formatDateHeading(item.expenseDate),
          dayTotal: 0,
          items: [],
        };
        map.set(key, entry);
        groups.push(entry);
      }
      const target = map.get(key)!;
      target.items.push(item);
      target.dayTotal += Number(item.amount) || 0;
    }

    return groups;
  }, [filteredExpenses]);

  const formatVND = (val: number) =>
    new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(Math.round(val));

  const toggleDayCollapse = (dateKey: string) => {
    setCollapsedDays((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey],
    }));
  };

  const handleMarkSettled = async (transfer: TransferSuggestion) => {
    if (onCreateSettlement) {
      await onCreateSettlement(transfer);
      return;
    }

    const nowLabel = new Date().toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
    setSettlements((prev) => [
      {
        id: `${prev.length + 1}-${transfer.from}-${transfer.to}`,
        from: transfer.from,
        fromUserId: transfer.fromUserId,
        to: transfer.to,
        toUserId: transfer.toUserId,
        amount: Math.round(transfer.amount),
        settledAt: nowLabel,
      },
      ...prev,
    ]);
  };

  const handleRemoveSettlement = async (id: string | number) => {
    if (onDeleteSettlement) {
      await onDeleteSettlement(id);
      return;
    }
    setSettlements((prev) => prev.filter((s) => String(s.id) !== String(id)));
  };

  const commitBudgetDraft = async () => {
    if (budgetDraft === null) return;
    const parsed = Math.max(0, Math.round(Number(budgetDraft) || 0));
    setBudgetDraft(null);
    if (parsed === budgetAmount) return;

    if (onUpdateBalance) {
      await onUpdateBalance(parsed);
    } else {
      setInternalBudget(parsed);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingExpense(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: ExtendedExpenseItem) => {
    setEditingExpense(item);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingExpense(null);
  };

  const handleCreateExpense = async (newExpensePayload: ModalExpensePayload) => {
    if (onAddExpense) {
      await onAddExpense(newExpensePayload);
    } else {
      setInternalExpenses((prev) => [
        { id: Date.now(), ...newExpensePayload },
        ...prev,
      ]);
    }
  };

  const handleUpdateExpense = async (
    id: string | number,
    updatedPayload: ModalExpensePayload
  ) => {
    if (onEditExpense) {
      await onEditExpense(id, updatedPayload);
    } else {
      setInternalExpenses((prev) =>
        prev.map((item) =>
          String(item.id) === String(id) ? { ...item, ...updatedPayload } : item
        )
      );
    }
  };

  const handleRemoveExpense = async (id: string | number) => {
    if (onDeleteExpense) {
      await onDeleteExpense(id);
    } else {
      setInternalExpenses((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const budgetInputValue =
    budgetDraft !== null ? budgetDraft : String(budgetAmount);
  const hasUnsavedBudget =
    budgetDraft !== null &&
    Math.max(0, Math.round(Number(budgetDraft) || 0)) !== budgetAmount;

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-5 animate-in fade-in duration-200 pb-8 min-w-0">
      {errorMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 cursor-pointer shrink-0"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 1. Header & 4 thẻ tóm tắt (lưới 2x2 gọn trên mobile, 4 cột trên desktop) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-2xs space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] tracking-tight truncate">
                CHI PHÍ & CHIA TIỀN NHÓM
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 line-clamp-1 sm:line-clamp-none">
                Tổng quan công nợ cá nhân, phân bổ theo ngày và cân bằng thanh toán
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-bold text-white transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Thêm khoản chi</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-2.5 sm:p-3.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-bold text-rose-700 block truncate">
              Bạn nợ
            </span>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-lg font-extrabold text-rose-600 tabular-nums truncate">
              {formatVND(memberLedger.youOwe)}
            </p>
            <span className="mt-0.5 sm:mt-1 inline-block text-[10px] sm:text-[11px] text-slate-500 line-clamp-1 sm:line-clamp-none">
              {memberLedger.youOwe > 0
                ? 'Cần chuyển khoản cho thành viên'
                : 'Bạn đã thanh toán hết phần nợ'}
            </span>
          </div>

          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-2.5 sm:p-3.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-bold text-emerald-700 block truncate">
              Bạn được nhận
            </span>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-lg font-extrabold text-emerald-700 tabular-nums truncate">
              {formatVND(memberLedger.youAreOwed)}
            </p>
            <span className="mt-0.5 sm:mt-1 inline-block text-[10px] sm:text-[11px] text-slate-500 line-clamp-1 sm:line-clamp-none">
              {memberLedger.youAreOwed > 0
                ? 'Thành viên đang nợ lại bạn'
                : 'Chưa có khoản nào cần thu lại'}
            </span>
          </div>

          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-2.5 sm:p-3.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-bold text-amber-800 block truncate">
              Chưa rõ người trả
            </span>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-lg font-extrabold text-amber-700 tabular-nums truncate">
              {formatVND(outstandingAmount)}
            </p>
            <span className="mt-0.5 sm:mt-1 inline-block text-[10px] sm:text-[11px] text-slate-500 line-clamp-1 sm:line-clamp-none">
              Khoản chi chưa gán người thanh toán
            </span>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 sm:p-3.5 min-w-0">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-600 block truncate">
              Tổng chi chuyến đi
            </span>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-lg font-extrabold text-slate-900 tabular-nums truncate">
              {formatVND(totalSpent)}
            </p>
            <div className="mt-1 sm:mt-1.5 flex flex-wrap items-center gap-1 text-[9px] sm:text-[10px] font-bold">
              <span className="rounded-md bg-white px-1.5 sm:px-2 py-0.5 text-slate-700 border border-slate-200 tabular-nums truncate">
                Phần bạn: {formatVND(memberLedger.myShare)}
              </span>
              <span className="rounded-md bg-teal-50 px-1.5 sm:px-2 py-0.5 text-teal-700 border border-teal-200 tabular-nums truncate">
                Đã trả: {formatVND(memberLedger.myPaid)}
              </span>
            </div>
          </div>
        </div>

        {/* Ngân sách dự kiến & thanh tiến độ chung */}
        <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-2.5 sm:p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold text-slate-700">
              <span>Ngân sách dự kiến:</span>
              <span className="font-extrabold text-slate-900 tabular-nums">
                {formatVND(budgetAmount)}
              </span>
              {isSavingBudget && (
                <span className="text-[10px] font-bold text-teal-600">
                  Đang lưu...
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                step={100000}
                value={budgetInputValue}
                onChange={(e) => setBudgetDraft(e.target.value)}
                onBlur={() => {
                  void commitBudgetDraft();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void commitBudgetDraft();
                  } else if (e.key === 'Escape') {
                    setBudgetDraft(null);
                  }
                }}
                aria-label="Ngân sách dự kiến"
                placeholder="Nhập ngân sách dự kiến..."
                className="w-28 sm:w-40 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 tabular-nums focus:border-teal-500 focus:outline-none"
              />
              {hasUnsavedBudget && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    void commitBudgetDraft();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-600 hover:bg-teal-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Lưu</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold">
              <span
                className={
                  remaining < 0 ? 'text-rose-600' : 'text-slate-500'
                }
              >
                {budgetAmount === 0
                  ? 'Chưa đặt hạn mức ngân sách'
                  : remaining < 0
                    ? `Vượt ngân sách ${formatVND(Math.abs(remaining))}`
                    : `Còn lại ${formatVND(remaining)} (${spentPercent}% đã dùng)`}
              </span>
              <span className="text-teal-700 tabular-nums">{spentPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
              <div
                className={`h-full transition-all duration-300 ${
                  remaining < 0 ? 'bg-rose-500' : 'bg-teal-600'
                }`}
                style={{ width: `${spentPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Khung chính 2 cột */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-5 items-start">
        <div className="lg:col-span-2 space-y-3.5 sm:space-y-5 min-w-0">
          {/* Danh sách chi tiêu nhóm theo ngày */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="border-b border-slate-100 px-3.5 sm:px-5 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  Chi tiêu theo ngày ({filteredExpenses.length} khoản)
                </h3>
                <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400">
                  Bấm từng ngày để thu gọn / mở rộng
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(['Tất cả', ...CATEGORIES] as const).map((tabCat) => {
                  const isActive = selectedCategory === tabCat;
                  return (
                    <button
                      key={tabCat}
                      type="button"
                      onClick={() => setSelectedCategory(tabCat)}
                      className={`rounded-lg px-2 py-1 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tabCat}
                    </button>
                  );
                })}
              </div>
            </div>

            {isLoading ? (
              <div className="p-6 sm:p-8 text-center text-xs font-semibold text-slate-400 animate-pulse">
                Đang tải dữ liệu chi phí từ máy chủ...
              </div>
            ) : groupedByDate.length === 0 ? (
              <div className="p-6 sm:p-8 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  Chưa có khoản chi nào trong danh mục này.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo khoản chi đầu tiên</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80">
                {groupedByDate.map((group) => {
                  const isCollapsed = Boolean(collapsedDays[group.dateKey]);
                  return (
                    <div key={group.dateKey} className="bg-white">
                      <button
                        type="button"
                        onClick={() => toggleDayCollapse(group.dateKey)}
                        aria-expanded={!isCollapsed}
                        className="flex w-full items-center justify-between gap-2 bg-slate-50/80 hover:bg-slate-100/70 px-3.5 sm:px-5 py-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isCollapsed ? (
                            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-teal-700 shrink-0" />
                          )}
                          <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 uppercase tracking-wide truncate">
                            {group.label}
                          </span>
                          <span className="rounded-md bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 tabular-nums shrink-0">
                            {group.items.length} khoản
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-teal-700 tabular-nums shrink-0">
                          {formatVND(group.dayTotal)}
                        </span>
                      </button>

                      {!isCollapsed && (
                        <div className="divide-y divide-slate-100">
                          {group.items.map((item) => {
                            const cat = normalizeCategory(item.category);
                            return (
                              <div
                                key={item.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-5 py-3 hover:bg-slate-50/60"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="text-xs font-extrabold text-slate-900 truncate">
                                      {item.title}
                                    </p>
                                    {item.receiptUrl && (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                                        <Receipt className="w-3 h-3 text-teal-700" />
                                        <span>Hóa đơn</span>
                                      </span>
                                    )}
                                  </div>

                                  <div className="mt-1 flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-500">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 sm:px-2 py-0.5 font-bold ${CATEGORY_META[cat].badge}`}
                                    >
                                      {CATEGORY_META[cat].icon}
                                      <span>{cat}</span>
                                    </span>
                                    {item.paidBy ? (
                                      <span>
                                        Trả bởi <strong>@{item.paidBy}</strong>
                                      </span>
                                    ) : (
                                      <span className="font-semibold text-amber-700">
                                        Chưa rõ người trả
                                      </span>
                                    )}
                                    {item.splits && item.splits.length > 0 && (
                                      <span className="text-[10px] text-slate-400">
                                        • Chia {item.splits.length} người
                                      </span>
                                    )}
                                  </div>

                                  {item.notes && (
                                    <p className="mt-1 text-[11px] text-slate-400 truncate">
                                      {item.notes}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                                  <span className="sm:mr-1.5 text-xs font-extrabold text-slate-900 tabular-nums">
                                    {formatVND(Number(item.amount) || 0)}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditModal(item)}
                                      title="Chỉnh sửa khoản chi"
                                      className="rounded-lg p-1.5 text-slate-400 hover:bg-teal-50 hover:text-teal-700 transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPendingDeleteExpense(item)}
                                      title="Xóa khoản chi"
                                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Biểu đồ chi tiêu theo 6 danh mục */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-2xs space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Chi tiêu theo danh mục
            </h3>

            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {CATEGORIES.map((cat) => {
                const catTotal = categoryTotals[cat];
                const ratio =
                  totalSpent > 0 ? Math.round((catTotal / totalSpent) * 100) : 0;
                return (
                  <div
                    key={cat}
                    className="rounded-xl border border-slate-200/70 p-2.5 sm:p-3 space-y-1.5 min-w-0"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 truncate">
                        {CATEGORY_META[cat].icon}
                        <span className="truncate">{cat}</span>
                      </span>
                      <span className="font-extrabold text-slate-900 tabular-nums text-[11px] sm:text-xs">
                        {formatVND(catTotal)}
                      </span>
                    </div>
                    <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full ${CATEGORY_META[cat].bar} transition-all duration-300`}
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                    <p className="text-[10px] sm:text-[11px] text-slate-400 tabular-nums">
                      {ratio}% tổng chi
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Cột phải (1 phần): Cân bằng chi tiêu & Lịch sử thanh toán */}
        <div className="space-y-3.5 sm:space-y-5 min-w-0">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Coins className="w-4 h-4 text-teal-700 shrink-0" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 truncate">
                  Cân bằng chi tiêu (Ai nợ ai)
                </h3>
              </div>
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700 tabular-nums shrink-0">
                {memberLedger.remainingTransfers.length} khoản
              </span>
            </div>

            {memberLedger.remainingTransfers.length === 0 ? (
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3 text-center space-y-1">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto" />
                <p className="text-xs font-bold text-emerald-800">
                  Tất cả công nợ đã cân bằng!
                </p>
                <p className="text-[11px] text-emerald-700/80">
                  Không còn khoản chuyển khoản nào đang chờ thanh toán.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {memberLedger.remainingTransfers.map((t, idx) => (
                  <div
                    key={`${t.from}-${t.to}-${idx}`}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 sm:p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-slate-800 min-w-0">
                        <span className="truncate text-rose-700">@{t.from}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate text-teal-700">@{t.to}</span>
                      </div>
                      <span className="font-extrabold text-slate-900 tabular-nums shrink-0">
                        {formatVND(t.amount)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isSubmittingSettlement}
                      onClick={() => {
                        void handleMarkSettled(t);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {isSubmittingSettlement ? 'Đang ghi nhận...' : 'Đã thanh toán'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <p className="text-[11px] font-bold text-slate-500">
                Số dư từng thành viên
              </p>
              <div className="space-y-1.5">
                {participantNames.map((name) => {
                  const net = Math.round(memberLedger.adjustedNet[name] ?? 0);
                  return (
                    <div
                      key={name}
                      className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-slate-50"
                    >
                      <span className="font-bold text-slate-700 truncate">
                        @{name}
                      </span>
                      <span
                        className={`font-extrabold tabular-nums ${
                          net > 0
                            ? 'text-emerald-700'
                            : net < 0
                              ? 'text-rose-600'
                              : 'text-slate-500'
                        }`}
                      >
                        {net > 0
                          ? `+${formatVND(net)}`
                          : net < 0
                            ? `-${formatVND(Math.abs(net))}`
                            : formatVND(0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Lịch sử thanh toán ({activeSettlements.length})
              </h3>
            </div>

            {activeSettlements.length === 0 ? (
              <p className="text-[11px] text-slate-400 py-2 text-center">
                Chưa có giao dịch xác nhận thanh toán nào.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
                {activeSettlements.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 truncate">
                        @{s.from} → @{s.to}
                      </p>
                      <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        <span>{s.settledAt}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-extrabold text-emerald-700 tabular-nums">
                        {formatVND(s.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={isSubmittingSettlement}
                        onClick={() => {
                          void handleRemoveSettlement(s.id);
                        }}
                        title="Hoàn tác xác nhận thanh toán"
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

    <DeleteConfirmModal
      isOpen={Boolean(pendingDeleteExpense)}
      onClose={() => setPendingDeleteExpense(null)}
      onConfirm={async () => {
        if (!pendingDeleteExpense) return;
        const targetId = pendingDeleteExpense.id;
        setPendingDeleteExpense(null);
        await handleRemoveExpense(targetId);
      }}
      title="XÁC NHẬN XÓA KHOẢN CHI"
      description={`Bạn có chắc muốn xóa khoản chi "${pendingDeleteExpense?.title}"?`}
      warningText="Số dư chi tiêu và bảng cân bằng công nợ của nhóm sẽ được cập nhật lại."
      confirmLabel="Xóa khoản chi"
    />

      {/* Modal thêm / chỉnh sửa khoản chi */}
      <AddExpenseModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onAddExpense={handleCreateExpense}
        onEditExpense={handleUpdateExpense}
        initialExpense={editingExpense}
        defaultPaidBy={defaultPaidBy}
        defaultPaidByUserId={defaultPaidByUserId}
        members={members}
        isSubmitting={isSubmittingExpense}
      />
    </div>
  );
};
