"use client";

import React, { useMemo, useState } from "react";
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
} from "lucide-react";
import type { ExpenseItem } from "@/components/cards/TotalExpenseCard";
import {
  AddExpenseModal,
  type ExpenseCategory,
  type ExpenseMemberOption,
  type ExpensePayerEntry,
  type ExpenseSplitDetail,
  type ModalExpensePayload,
  type SplitMode,
} from "@/components/modals/AddExpenseModal";
import type { ExpenseBalanceDto } from "@/services/budget.service";
import DeleteConfirmModal from "@/components/modals/DeleteConfirmModal";
import UserAvatar from "@/components/ui/UserAvatar";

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
    expense: ModalExpensePayload,
  ) => void | Promise<void>;
  onDeleteExpense?: (id: string | number) => void | Promise<void>;
  onCreateSettlement?: (transfer: TransferSuggestion) => void | Promise<void>;
  onDeleteSettlement?: (id: string | number) => void | Promise<void>;
}

const CATEGORIES: ExpenseCategory[] = [
  "Ăn uống",
  "Di chuyển",
  "Vé tham quan",
  "Khách sạn",
  "Mua sắm",
  "Hoạt động khác",
];

const CATEGORY_META: Record<
  ExpenseCategory,
  { badge: string; bar: string; icon: React.ReactNode }
> = {
  "Ăn uống": {
    badge: "bg-[#F2C0BD]/30 text-[#9F1239] border-[#E3919F]/45",
    bar: "bg-[#C84662]",
    icon: <Utensils className="w-3.5 h-3.5" />,
  },
  "Di chuyển": {
    badge: "bg-[#BBDDCE]/40 text-[#1F7A63] border-[#9ECAB6]",
    bar: "bg-[#1F7A63]",
    icon: <Car className="w-3.5 h-3.5" />,
  },
  "Vé tham quan": {
    badge: "bg-[#E9F6CE]/65 text-[#3F6212] border-[#CBE19B]",
    bar: "bg-[#65A30D]",
    icon: <Ticket className="w-3.5 h-3.5" />,
  },
  "Khách sạn": {
    badge: "bg-[#FDF2F4] text-[#AD354F] border-[#E3919F]/50",
    bar: "bg-[#E3919F]",
    icon: <Hotel className="w-3.5 h-3.5" />,
  },
  "Mua sắm": {
    badge: "bg-[#FCE7F3] text-[#9D174D] border-[#F9A8D4]",
    bar: "bg-[#DB2777]",
    icon: <ShoppingBag className="w-3.5 h-3.5" />,
  },
  "Hoạt động khác": {
    badge: "bg-[#F3E8FF] text-[#6B21A8] border-[#D8B4FE]",
    bar: "bg-[#7C3AED]",
    icon: <Sparkles className="w-3.5 h-3.5" />,
  },
};

const PASTEL_AVATARS = [
  "bg-[#C84662] text-white",
  "bg-[#1F7A63] text-white",
  "bg-[#F2C0BD] text-[#7A2334] ring-1 ring-[#E3919F]/60",
  "bg-[#E9F6CE] text-[#3F6212] ring-1 ring-[#C6DD94]",
];

function getAvatarClass(index: number): string {
  return PASTEL_AVATARS[Math.abs(index) % PASTEL_AVATARS.length];
}

const normalizeCategory = (raw?: string): ExpenseCategory => {
  if (!raw) return "Ăn uống";
  const trimmed = raw.trim();
  if (
    trimmed === "Ăn uống" ||
    trimmed === "Di chuyển" ||
    trimmed === "Vé tham quan" ||
    trimmed === "Khách sạn" ||
    trimmed === "Mua sắm" ||
    trimmed === "Hoạt động khác"
  ) {
    return trimmed;
  }
  const upper = trimmed.toUpperCase();
  if (upper === "TRANSPORT") return "Di chuyển";
  if (upper === "TICKET") return "Vé tham quan";
  if (upper === "ACCOMMODATION") return "Khách sạn";
  if (upper === "SHOPPING") return "Mua sắm";
  if (upper === "OTHER") return "Hoạt động khác";
  return "Ăn uống";
};

function formatDateHeading(dateStr?: string | null): string {
  if (!dateStr) return "Không rõ ngày";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function computeMinimalTransfers(
  netBalances: Record<string, number>,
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
    fundBalance ?? 10000000,
  );
  const [internalExpenses, setInternalExpenses] = useState<
    ExtendedExpenseItem[]
  >([]);
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<
    "Tất cả" | ExpenseCategory
  >("Tất cả");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] =
    useState<ExtendedExpenseItem | null>(null);
  const [pendingDeleteExpense, setPendingDeleteExpense] =
    useState<ExtendedExpenseItem | null>(null);
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>(
    {},
  );
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);

  const budgetAmount =
    onUpdateBalance && fundBalance !== undefined ? fundBalance : internalBudget;
  const activeExpenses = expenses ?? internalExpenses;
  const activeSettlements = settlementsList ?? settlements;

  const activeMeLabel =
    currentUsername || defaultPaidBy || members?.[0]?.username || "Bạn";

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
    if (set.size === 0) set.add("Bạn");
    return Array.from(set);
  }, [members, balancesData, activeMeLabel, activeExpenses]);

  const memberAvatarByName = useMemo(() => {
    const map: Record<string, string | null> = {};
    (members ?? []).forEach((m) => {
      if (m.username?.trim() && m.avatarUrl) {
        map[m.username.trim()] = m.avatarUrl;
      }
    });
    balancesData?.memberBalances.forEach((mb) => {
      if (mb.username?.trim() && mb.avatarUrl && !map[mb.username.trim()]) {
        map[mb.username.trim()] = mb.avatarUrl;
      }
    });
    balancesData?.suggestedSettlements.forEach((s) => {
      if (s.fromUsername?.trim() && s.fromAvatarUrl && !map[s.fromUsername.trim()]) {
        map[s.fromUsername.trim()] = s.fromAvatarUrl;
      }
      if (s.toUsername?.trim() && s.toAvatarUrl && !map[s.toUsername.trim()]) {
        map[s.toUsername.trim()] = s.toAvatarUrl;
      }
    });
    return map;
  }, [members, balancesData]);

  const totalSpent = useMemo(
    () =>
      activeExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [activeExpenses],
  );

  const outstandingAmount = useMemo(
    () =>
      activeExpenses
        .filter((item) => item.unpaid || !item.paidBy)
        .reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [activeExpenses],
  );

  const remaining = budgetAmount - totalSpent;
  const spentPercent =
    budgetAmount > 0
      ? Math.min(100, Math.round((totalSpent / budgetAmount) * 100))
      : 0;

  const categoryTotals = useMemo(() => {
    const totals: Record<ExpenseCategory, number> = {
      "Ăn uống": 0,
      "Di chuyển": 0,
      "Vé tham quan": 0,
      "Khách sạn": 0,
      "Mua sắm": 0,
      "Hoạt động khác": 0,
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
          mb.username === activeMeLabel,
      );

      const myPaid = Math.round(
        meRecord?.totalPaid ?? paidMap[activeMeLabel] ?? 0,
      );
      const myShare = Math.round(
        meRecord?.totalOwed ?? shareMap[activeMeLabel] ?? 0,
      );
      const myNet = Math.round(
        meRecord?.netBalance ?? adjustedNet[activeMeLabel] ?? 0,
      );

      const youOwe = remainingTransfers
        .filter((t) =>
          currentUserId !== null && t.fromUserId !== undefined
            ? Number(t.fromUserId) === Number(currentUserId)
            : t.from === activeMeLabel,
        )
        .reduce((sum, t) => sum + t.amount, 0);

      const youAreOwed = remainingTransfers
        .filter((t) =>
          currentUserId !== null && t.toUserId !== undefined
            ? Number(t.toUserId) === Number(currentUserId)
            : t.to === activeMeLabel,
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
          const name = p.username || "Thành viên";
          paidMap[name] = (paidMap[name] ?? 0) + (Number(p.amount) || 0);
        });
      } else if (!exp.unpaid && exp.paidBy) {
        const payerName = exp.paidBy;
        paidMap[payerName] = (paidMap[payerName] ?? 0) + amount;
      }

      if (exp.splits && exp.splits.length > 0) {
        exp.splits.forEach((s) => {
          const name = s.username || "Thành viên";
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
    if (selectedCategory === "Tất cả") return activeExpenses;
    return activeExpenses.filter(
      (item) => normalizeCategory(item.category) === selectedCategory,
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
      const key = item.expenseDate || "unknown";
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
    `${Math.round(val)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ".")} đ`;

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

    const nowLabel = new Date().toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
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

  const handleCreateExpense = async (
    newExpensePayload: ModalExpensePayload,
  ) => {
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
    updatedPayload: ModalExpensePayload,
  ) => {
    if (onEditExpense) {
      await onEditExpense(id, updatedPayload);
    } else {
      setInternalExpenses((prev) =>
        prev.map((item) =>
          String(item.id) === String(id)
            ? { ...item, ...updatedPayload }
            : item,
        ),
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
    <div className="w-full flex flex-col gap-5 animate-in fade-in duration-200 pb-8 min-w-0">
      {errorMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E3919F]/60 bg-[#F2C0BD]/30 px-4 py-3 text-sm font-medium text-[#9F1239]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-lg p-1 text-[#BE123C] hover:bg-white/60 cursor-pointer shrink-0"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* 1. Header + 4 thẻ KPI tint 4 màu Pastel + Ngân sách dự kiến */}
      <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white/95 backdrop-blur-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C84662]">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#1F1A24] tracking-tight truncate">
                Chi phí & Chia tiền nhóm
              </h2>
              <p className="text-sm text-[#5A5263] line-clamp-1 sm:line-clamp-none">
                Tổng quan công nợ cá nhân, phân bổ theo ngày và cân bằng thanh
                toán
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm khoản chi</span>
          </button>
        </div>

        {/* 4 thẻ KPI dùng tint 4 màu Pastel */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Bạn nợ — Blush Peach / Dusty Rose */}
          <div className="rounded-2xl border border-[#E3919F]/40 bg-[#F2C0BD]/30 p-3.5 sm:p-4 min-w-0">
            <span className="text-xs font-bold text-[#9F1239] block truncate">
              Bạn nợ
            </span>
            <p className="mt-1 text-lg sm:text-2xl font-extrabold text-[#BE123C] tabular-nums truncate">
              {formatVND(memberLedger.youOwe)}
            </p>
            <span className="mt-1 inline-block text-xs text-[#5A5263] line-clamp-1 sm:line-clamp-none">
              {memberLedger.youOwe > 0
                ? "Cần chuyển khoản cho thành viên"
                : "Bạn đã thanh toán hết phần nợ"}
            </span>
          </div>

          {/* Bạn được nhận — Soft Mint */}
          <div className="rounded-2xl border border-[#BBDDCE] bg-[#BBDDCE]/35 p-3.5 sm:p-4 min-w-0">
            <span className="text-xs font-bold text-[#1F7A63] block truncate">
              Bạn được nhận
            </span>
            <p className="mt-1 text-lg sm:text-2xl font-extrabold text-[#1F7A63] tabular-nums truncate">
              {formatVND(memberLedger.youAreOwed)}
            </p>
            <span className="mt-1 inline-block text-xs text-[#5A5263] line-clamp-1 sm:line-clamp-none">
              {memberLedger.youAreOwed > 0
                ? "Thành viên đang nợ lại bạn"
                : "Chưa có khoản nào cần thu lại"}
            </span>
          </div>

          {/* Chưa rõ người trả — Soft Lime */}
          <div className="rounded-2xl border border-[#D5E8A8] bg-[#E9F6CE]/55 p-3.5 sm:p-4 min-w-0">
            <span className="text-xs font-bold text-[#3F6212] block truncate">
              Chưa rõ người trả
            </span>
            <p className="mt-1 text-lg sm:text-2xl font-extrabold text-[#4D7C0F] tabular-nums truncate">
              {formatVND(outstandingAmount)}
            </p>
            <span className="mt-1 inline-block text-xs text-[#5A5263] line-clamp-1 sm:line-clamp-none">
              Khoản chi chưa gán người thanh toán
            </span>
          </div>

          {/* Tổng chi chuyến đi — Pure White */}
          <div className="rounded-2xl border border-[#EFE7E9] bg-white p-3.5 sm:p-4 shadow-sm min-w-0">
            <span className="text-xs font-bold text-[#5A5263] block truncate">
              Tổng chi chuyến đi
            </span>
            <p className="mt-1 text-lg sm:text-2xl font-extrabold text-[#1F1A24] tabular-nums truncate">
              {formatVND(totalSpent)}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              <span className="rounded-md border border-[#EFE7E9] bg-[#FCF8F9] px-2 py-0.5 text-[#1F1A24] tabular-nums truncate">
                Phần bạn: {formatVND(memberLedger.myShare)}
              </span>
              <span className="rounded-md border border-[#E3919F]/50 bg-[#FDF2F4] px-2 py-0.5 text-[#C84662] tabular-nums truncate">
                Đã trả: {formatVND(memberLedger.myPaid)}
              </span>
            </div>
          </div>
        </div>

        {/* Khối Ngân sách dự kiến & thanh progress bar */}
        <div className="rounded-2xl border border-[#E8E2E4] bg-[#FCFBF9] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-[#5A5263]">
                Ngân sách dự kiến:
              </span>
              <span className="font-extrabold text-[#1F1A24] tabular-nums">
                {formatVND(budgetAmount)}
              </span>
              {isSavingBudget && (
                <span className="text-xs font-semibold text-[#C84662]">
                  Đang lưu...
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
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
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void commitBudgetDraft();
                  } else if (e.key === "Escape") {
                    setBudgetDraft(null);
                  }
                }}
                aria-label="Ngân sách dự kiến"
                placeholder="Nhập ngân sách dự kiến..."
                className="w-36 sm:w-44 rounded-lg border border-[#EFE7E9] bg-white px-3 py-1.5 text-sm font-semibold text-[#1F1A24] tabular-nums focus:border-[#C84662] focus:ring-2 focus:ring-[#C84662]/15 focus:outline-none"
              />
              {hasUnsavedBudget && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    void commitBudgetDraft();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#C84662] hover:bg-[#AD354F] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Lưu</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold">
              <span
                className={
                  remaining < 0 ? "font-bold text-[#BE123C]" : "text-[#5A5263]"
                }
              >
                {budgetAmount === 0
                  ? "Chưa đặt hạn mức ngân sách"
                  : remaining < 0
                    ? `Vượt ngân sách ${formatVND(Math.abs(remaining))} • ${spentPercent}% đã dùng`
                    : `Còn lại ${formatVND(remaining)} • ${spentPercent}% đã dùng`}
              </span>
              <span
                className={`font-extrabold tabular-nums ${
                  remaining < 0 ? "text-[#BE123C]" : "text-[#1F7A63]"
                }`}
              >
                {spentPercent}%
              </span>
            </div>
            <div
              className={`h-2.5 w-full overflow-hidden rounded-full ${
                remaining < 0 ? "bg-[#BE123C]/15" : "bg-[#1F7A63]/15"
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  remaining < 0 ? "bg-[#BE123C]" : "bg-[#1F7A63]"
                }`}
                style={{ width: `${spentPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Khung chính 2 cột (65% / 35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Cột trái (~65%) */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* Danh sách chi tiêu theo ngày */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white overflow-hidden">
            <div className="border-b border-[#EFE7E9] px-4 sm:px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-extrabold text-[#1F1A24]">
                  Chi tiêu theo ngày ({filteredExpenses.length} khoản)
                </h3>
                <span className="text-xs font-medium text-[#5A5263]">
                  Bấm từng ngày để thu gọn / mở rộng
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(["Tất cả", ...CATEGORIES] as const).map((tabCat) => {
                  const isActive = selectedCategory === tabCat;
                  return (
                    <button
                      key={tabCat}
                      type="button"
                      onClick={() => setSelectedCategory(tabCat)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        isActive
                          ? "bg-[#1F1A24] text-white shadow-sm"
                          : "bg-[#FCF8F9] text-[#5A5263] ring-1 ring-[#EFE7E9] hover:bg-[#F4EFF0] hover:text-[#1F1A24]"
                      }`}
                    >
                      {tabCat}
                    </button>
                  );
                })}
              </div>
            </div>

            {isLoading ? (
              <div className="p-8 text-center text-sm font-medium text-[#5A5263] animate-pulse">
                Đang tải dữ liệu chi phí từ máy chủ...
              </div>
            ) : groupedByDate.length === 0 ? (
              <div className="p-8 text-center space-y-2.5">
                <p className="text-sm font-medium text-[#5A5263]">
                  Chưa có khoản chi nào trong danh mục này.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#C84662] hover:underline cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tạo khoản chi đầu tiên</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#EFE7E9]">
                {groupedByDate.map((group) => {
                  const isCollapsed = Boolean(collapsedDays[group.dateKey]);
                  return (
                    <div key={group.dateKey} className="bg-white">
                      <button
                        type="button"
                        onClick={() => toggleDayCollapse(group.dateKey)}
                        aria-expanded={!isCollapsed}
                        className="flex w-full items-center justify-between gap-2 bg-[#FCF8F9] hover:bg-[#FDF2F4]/70 px-4 sm:px-5 py-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isCollapsed ? (
                            <ChevronRight className="w-4 h-4 text-[#5A5263] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#C84662] shrink-0" />
                          )}
                          <span className="text-xs font-extrabold text-[#1F1A24] uppercase tracking-wide truncate">
                            {group.label}
                          </span>
                          <span className="rounded-md border border-[#EFE7E9] bg-white px-2 py-0.5 text-[11px] font-bold text-[#5A5263] tabular-nums shrink-0">
                            {group.items.length} khoản
                          </span>
                        </div>
                        <span className="text-sm font-bold text-[#1F1A24] tabular-nums shrink-0">
                          {formatVND(group.dayTotal)}
                        </span>
                      </button>

                      {!isCollapsed && (
                        <div className="divide-y divide-[#EFE7E9]/60">
                          {group.items.map((item) => {
                            const cat = normalizeCategory(item.category);
                            return (
                              <div
                                key={item.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 hover:bg-[#FCF8F9]/70 transition"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="text-[15px] font-bold text-[#1F1A24] truncate">
                                      {item.title}
                                    </p>
                                    {item.receiptUrl && (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-[#FDF2F4] px-1.5 py-0.5 text-[10px] font-bold text-[#C84662] shrink-0">
                                        <Receipt className="w-3 h-3" />
                                        <span>Hóa đơn</span>
                                      </span>
                                    )}
                                  </div>

                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-[13px] text-[#5A5263]">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${CATEGORY_META[cat].badge}`}
                                    >
                                      {CATEGORY_META[cat].icon}
                                      <span>{cat}</span>
                                    </span>
                                    {item.paidBy ? (
                                      <span className="inline-flex items-center gap-1.5">
                                        <span>Trả bởi</span>
                                        <UserAvatar
                                          name={item.paidBy}
                                          avatarUrl={memberAvatarByName[item.paidBy]}
                                          sizeClassName="h-4 w-4 text-[9px]"
                                          fallbackClassName="bg-[#C84662] text-white"
                                          singleCharInitial
                                        />
                                        <strong className="text-[#2563eb]">
                                          @{item.paidBy}
                                        </strong>
                                      </span>
                                    ) : (
                                      <span className="font-semibold text-[#4D7C0F]">
                                        Chưa rõ người trả
                                      </span>
                                    )}
                                    {item.splits && item.splits.length > 0 && (
                                      <span>
                                        • Chia {item.splits.length} người
                                      </span>
                                    )}
                                  </div>

                                  {item.notes && (
                                    <p className="mt-1 text-xs text-[#5A5263] truncate">
                                      Ghi chú: {item.notes}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#EFE7E9]/60">
                                  <span className="sm:mr-2 text-[15px] font-extrabold text-[#1F1A24] tabular-nums">
                                    {formatVND(Number(item.amount) || 0)}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditModal(item)}
                                      title="Chỉnh sửa khoản chi"
                                      className="rounded-lg p-1.5 text-[#5A5263] hover:bg-[#FDF2F4] hover:text-[#C84662] transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingDeleteExpense(item)
                                      }
                                      title="Xóa khoản chi"
                                      className="rounded-lg p-1.5 text-[#5A5263] hover:bg-rose-50 hover:text-[#BE123C] transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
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

          {/* Lịch sử thanh toán (đưa sang cột rộng để hiển thị đầy đủ tên thành viên) */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#5A5263]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1F1A24]">
                  Lịch sử thanh toán ({activeSettlements.length})
                </h3>
              </div>
            </div>

            {activeSettlements.length === 0 ? (
              <p className="text-sm text-[#5A5263] py-4 text-center">
                Chưa có giao dịch xác nhận thanh toán nào.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar">
                {activeSettlements.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#EFE7E9] bg-[#FCF8F9] px-4 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#1F1A24] break-words leading-snug">
                        <span className="text-[#BE123C]">@{s.from}</span>
                        <span className="mx-1.5 text-[#5A5263]">→</span>
                        <span className="text-[#1F7A63]">@{s.to}</span>
                      </p>
                      <p className="text-xs text-[#5A5263] flex items-center gap-1 mt-1 tabular-nums">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{s.settledAt}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-[#EFE7E9]/70">
                      <span className="font-extrabold text-[#1F7A63] tabular-nums">
                        {formatVND(s.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={isSubmittingSettlement}
                        onClick={() => {
                          void handleRemoveSettlement(s.id);
                        }}
                        title="Hoàn tác xác nhận thanh toán"
                        aria-label="Hoàn tác xác nhận thanh toán"
                        className="rounded-md p-1.5 text-[#5A5263] hover:bg-rose-50 hover:text-[#BE123C] cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Cột phải (~35%) */}
        <aside className="lg:col-span-4 space-y-5 min-w-0">
          {/* Cân bằng chi tiêu (Ai nợ ai) & Số dư từng thành viên */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Coins className="w-4 h-4 text-[#5A5263] shrink-0" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1F1A24] truncate">
                  Cân bằng chi tiêu (Ai nợ ai)
                </h3>
              </div>
              <span className="rounded-full border border-[#E5E0E2] bg-[#F5F3F2] px-2.5 py-0.5 text-xs font-bold text-[#1F1A24] tabular-nums shrink-0">
                {memberLedger.remainingTransfers.length} khoản
              </span>
            </div>

            {memberLedger.remainingTransfers.length === 0 ? (
              <div className="rounded-xl border border-[#BBDDCE] bg-[#BBDDCE]/35 p-3.5 text-center space-y-1">
                <CheckCircle2 className="w-5 h-5 text-[#1F7A63] mx-auto" />
                <p className="text-sm font-bold text-[#1F7A63]">
                  Tất cả công nợ đã cân bằng!
                </p>
                <p className="text-xs text-[#5A5263]">
                  Không còn khoản chuyển khoản nào đang chờ thanh toán.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {memberLedger.remainingTransfers.map((t, idx) => {
                  const fromIdx = participantNames.indexOf(t.from);
                  return (
                    <div
                      key={`${t.from}-${t.to}-${idx}`}
                      className="rounded-xl border border-[#E8E2E4] bg-[#FAF9F8] p-3 space-y-2.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start gap-2 text-sm font-bold min-w-0">
                          <UserAvatar
                            name={t.from}
                            avatarUrl={memberAvatarByName[t.from]}
                            sizeClassName="h-6 w-6 text-[10px]"
                            fallbackClassName={getAvatarClass(fromIdx)}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug break-words">
                            <span className="text-[#BE123C]">@{t.from}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#5A5263] shrink-0" />
                            <span className="text-[#1F7A63]">@{t.to}</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pl-8">
                          <span className="text-xs font-medium text-[#5A5263]">
                            Cần chuyển
                          </span>
                          <span className="text-sm font-extrabold text-[#1F1A24] tabular-nums">
                            {formatVND(t.amount)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isSubmittingSettlement}
                        onClick={() => {
                          void handleMarkSettled(t);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E0E2] bg-[#F3F1F2] hover:bg-[#1F7A63] hover:border-[#1F7A63] px-3 py-2 text-xs font-bold text-[#5A5263] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {isSubmittingSettlement
                            ? "Đang ghi nhận..."
                            : "Đã thanh toán"}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Số dư từng thành viên */}
            <div className="pt-3.5 border-t border-[#EFE7E9] space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5A5263]">
                Số dư từng thành viên
              </p>
              <div className="space-y-2">
                {participantNames.map((name, idx) => {
                  const net = Math.round(memberLedger.adjustedNet[name] ?? 0);
                  return (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-2 text-sm py-2 px-3 rounded-xl bg-[#FCF8F9]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          name={name}
                          avatarUrl={memberAvatarByName[name]}
                          sizeClassName="h-7 w-7 text-[11px]"
                          fallbackClassName={getAvatarClass(idx)}
                        />
                        <span className="font-semibold text-[#1F1A24] truncate">
                          @{name}
                        </span>
                      </div>
                      <span
                        className={`font-extrabold tabular-nums shrink-0 ${
                          net > 0
                            ? "text-[#1F7A63]"
                            : net < 0
                              ? "text-[#BE123C]"
                              : "text-[#5A5263]"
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

          {/* Chi tiêu theo danh mục (đưa sang cột phải, xếp dọc gọn gàng dễ so sánh) */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white p-4 sm:p-5 space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5A5263]">
              Chi tiêu theo danh mục
            </h3>

            <div className="space-y-2.5">
              {CATEGORIES.map((cat) => {
                const catTotal = categoryTotals[cat];
                const ratio =
                  totalSpent > 0
                    ? Math.round((catTotal / totalSpent) * 100)
                    : 0;
                return (
                  <div
                    key={cat}
                    className="rounded-xl border border-[#EFE7E9] bg-[#FCF8F9]/60 p-3 space-y-2 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F1A24] truncate">
                        <span className="text-[#5A5263]">
                          {CATEGORY_META[cat].icon}
                        </span>
                        <span className="truncate">{cat}</span>
                      </span>
                      <span className="font-extrabold text-[#1F1A24] tabular-nums shrink-0">
                        {formatVND(catTotal)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2C0BD]/30">
                      <div
                        className={`h-full rounded-full ${CATEGORY_META[cat].bar} transition-all duration-300`}
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#5A5263] tabular-nums">
                      {ratio}% tổng chi
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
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
