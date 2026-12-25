import axiosClient from './axiosClient';
import { getLocalDateInputValue } from '@/utils/dateTime';

export type BackendExpenseCategory =
  | 'FOOD'
  | 'TRANSPORT'
  | 'ACCOMMODATION'
  | 'TICKET'
  | 'SHOPPING'
  | 'OTHER';

export type UiExpenseCategory =
  | 'Ăn uống'
  | 'Di chuyển'
  | 'Vé tham quan'
  | 'Khách sạn'
  | 'Mua sắm'
  | 'Hoạt động khác';

export interface ExpenseSplitDto {
  splitId?: number;
  userId: number;
  username?: string;
  splitAmount: number;
}

export interface ExpenseResponseDto {
  expenseId: number;
  tripId: number;
  paidByUserId: number;
  paidByUsername: string;
  title: string;
  category: BackendExpenseCategory | string;
  categoryLabel?: string;
  amount: number;
  splitMethod: 'EQUAL' | 'CUSTOM' | string;
  expenseDate: string; // YYYY-MM-DD
  notes?: string | null;
  splits: ExpenseSplitDto[];
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertExpensePayload {
  title: string;
  category: BackendExpenseCategory | UiExpenseCategory | string;
  amount: number;
  paidByUserId?: number | null;
  splitMethod?: 'EQUAL' | 'CUSTOM';
  expenseDate?: string | null;
  notes?: string | null;
  splits?: { userId: number; splitAmount?: number }[];
}

export interface ExpenseCategorySummaryDto {
  category: BackendExpenseCategory | string;
  categoryLabel: string;
  totalAmount: number;
  expenseCount: number;
  percentage: number;
}

export interface BudgetSummaryDto {
  tripId: number;
  totalBudget: number;
  totalSpent: number;
  remainingBudget: number;
  budgetUsedPercentage: number;
  isOverBudget: boolean;
  expenseCount: number;
  categoryBreakdown: ExpenseCategorySummaryDto[];
}

export interface MemberBalanceDto {
  userId: number;
  username: string;
  avatarUrl: string | null;
  status: string;
  totalPaid: number;
  totalOwed: number;
  totalSettledOut: number;
  totalSettledIn: number;
  netBalance: number;
}

export interface DebtSuggestionDto {
  fromUserId: number;
  fromUsername: string;
  fromAvatarUrl: string | null;
  toUserId: number;
  toUsername: string;
  toAvatarUrl: string | null;
  amount: number;
}

export interface ExpenseBalanceDto {
  tripId: number;
  totalExpenseAmount: number;
  memberBalances: MemberBalanceDto[];
  suggestedSettlements: DebtSuggestionDto[];
}

export interface SettlementDto {
  settlementId: number;
  tripId: number;
  fromUserId: number;
  fromUsername: string;
  fromAvatarUrl: string | null;
  toUserId: number;
  toUsername: string;
  toAvatarUrl: string | null;
  amount: number;
  settledAt: string;
}

export interface CreateSettlementPayload {
  fromUserId: number;
  toUserId: number;
  amount: number;
}

const UI_TO_API_CATEGORY: Record<string, BackendExpenseCategory> = {
  'Ăn uống': 'FOOD',
  'Di chuyển': 'TRANSPORT',
  'Vé tham quan': 'TICKET',
  'Khách sạn': 'ACCOMMODATION',
  'Mua sắm': 'SHOPPING',
  'Hoạt động khác': 'OTHER',
  FOOD: 'FOOD',
  TRANSPORT: 'TRANSPORT',
  TICKET: 'TICKET',
  ACCOMMODATION: 'ACCOMMODATION',
  SHOPPING: 'SHOPPING',
  OTHER: 'OTHER',
};

export function mapUiCategoryToApi(raw?: string | null): BackendExpenseCategory {
  if (!raw) return 'FOOD';
  const trimmed = raw.trim();
  return (
    UI_TO_API_CATEGORY[trimmed] ??
    UI_TO_API_CATEGORY[trimmed.toUpperCase()] ??
    'OTHER'
  );
}

export function mapApiCategoryToUi(
  category?: string | null,
  categoryLabel?: string | null
): UiExpenseCategory {
  const code = String(category ?? '').toUpperCase();
  if (code === 'FOOD') return 'Ăn uống';
  if (code === 'TRANSPORT') return 'Di chuyển';
  if (code === 'TICKET') return 'Vé tham quan';
  if (code === 'ACCOMMODATION') return 'Khách sạn';
  if (code === 'SHOPPING') return 'Mua sắm';
  if (code === 'OTHER') return 'Hoạt động khác';

  if (
    categoryLabel === 'Ăn uống' ||
    categoryLabel === 'Di chuyển' ||
    categoryLabel === 'Vé tham quan' ||
    categoryLabel === 'Khách sạn' ||
    categoryLabel === 'Mua sắm' ||
    categoryLabel === 'Hoạt động khác'
  ) {
    return categoryLabel;
  }
  if (categoryLabel === 'Khác') {
    return 'Hoạt động khác';
  }
  return 'Ăn uống';
}

export function normalizeExpenseDto(raw: Record<string, unknown>): ExpenseResponseDto {
  const rawSplits = Array.isArray(raw.splits)
    ? (raw.splits as Record<string, unknown>[])
    : [];
  return {
    expenseId: Number(raw.expenseId ?? raw.id ?? 0),
    tripId: Number(raw.tripId ?? 0),
    paidByUserId: Number(raw.paidByUserId ?? 0),
    paidByUsername: String(raw.paidByUsername ?? 'Thành viên'),
    title: String(raw.title ?? ''),
    category: String(raw.category ?? 'FOOD'),
    categoryLabel: raw.categoryLabel ? String(raw.categoryLabel) : undefined,
    amount: Number(raw.amount ?? 0),
    splitMethod: String(raw.splitMethod ?? 'EQUAL'),
    expenseDate: raw.expenseDate
      ? String(raw.expenseDate)
      : getLocalDateInputValue(),
    notes: raw.notes !== undefined && raw.notes !== null ? String(raw.notes) : null,
    splits: rawSplits.map((s) => ({
      splitId: s.splitId !== undefined ? Number(s.splitId) : undefined,
      userId: Number(s.userId ?? 0),
      username: s.username ? String(s.username) : undefined,
      splitAmount: Number(s.splitAmount ?? 0),
    })),
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

export function normalizeSummaryDto(raw: Record<string, unknown>): BudgetSummaryDto {
  const rawBreakdown = Array.isArray(raw.categoryBreakdown)
    ? (raw.categoryBreakdown as Record<string, unknown>[])
    : [];

  return {
    tripId: Number(raw.tripId ?? 0),
    totalBudget: Number(raw.totalBudget ?? 0),
    totalSpent: Number(raw.totalSpent ?? 0),
    remainingBudget: Number(raw.remainingBudget ?? 0),
    budgetUsedPercentage: Number(raw.budgetUsedPercentage ?? 0),
    isOverBudget: Boolean(raw.isOverBudget),
    expenseCount: Number(raw.expenseCount ?? 0),
    categoryBreakdown: rawBreakdown.map((item) => ({
      category: String(item.category ?? 'OTHER'),
      categoryLabel: String(item.categoryLabel ?? 'Khác'),
      totalAmount: Number(item.totalAmount ?? 0),
      expenseCount: Number(item.expenseCount ?? 0),
      percentage: Number(item.percentage ?? 0),
    })),
  };
}

export function normalizeExpenseBalanceDto(
  raw: Record<string, unknown>
): ExpenseBalanceDto {
  const rawMembers = Array.isArray(raw.memberBalances)
    ? (raw.memberBalances as Record<string, unknown>[])
    : [];
  const rawSuggestions = Array.isArray(raw.suggestedSettlements)
    ? (raw.suggestedSettlements as Record<string, unknown>[])
    : [];

  return {
    tripId: Number(raw.tripId ?? 0),
    totalExpenseAmount: Number(raw.totalExpenseAmount ?? 0),
    memberBalances: rawMembers.map((m) => ({
      userId: Number(m.userId ?? 0),
      username: String(m.username ?? 'Thành viên'),
      avatarUrl:
        m.avatarUrl !== undefined && m.avatarUrl !== null
          ? String(m.avatarUrl)
          : null,
      status: String(m.status ?? 'ACTIVE'),
      totalPaid: Number(m.totalPaid ?? 0),
      totalOwed: Number(m.totalOwed ?? 0),
      totalSettledOut: Number(m.totalSettledOut ?? 0),
      totalSettledIn: Number(m.totalSettledIn ?? 0),
      netBalance: Number(m.netBalance ?? 0),
    })),
    suggestedSettlements: rawSuggestions.map((s) => ({
      fromUserId: Number(s.fromUserId ?? 0),
      fromUsername: String(s.fromUsername ?? 'Thành viên'),
      fromAvatarUrl:
        s.fromAvatarUrl !== undefined && s.fromAvatarUrl !== null
          ? String(s.fromAvatarUrl)
          : null,
      toUserId: Number(s.toUserId ?? 0),
      toUsername: String(s.toUsername ?? 'Thành viên'),
      toAvatarUrl:
        s.toAvatarUrl !== undefined && s.toAvatarUrl !== null
          ? String(s.toAvatarUrl)
          : null,
      amount: Number(s.amount ?? 0),
    })),
  };
}

export function normalizeSettlementDto(
  raw: Record<string, unknown>
): SettlementDto {
  return {
    settlementId: Number(raw.settlementId ?? raw.id ?? 0),
    tripId: Number(raw.tripId ?? 0),
    fromUserId: Number(raw.fromUserId ?? 0),
    fromUsername: String(raw.fromUsername ?? 'Thành viên'),
    fromAvatarUrl:
      raw.fromAvatarUrl !== undefined && raw.fromAvatarUrl !== null
        ? String(raw.fromAvatarUrl)
        : null,
    toUserId: Number(raw.toUserId ?? 0),
    toUsername: String(raw.toUsername ?? 'Thành viên'),
    toAvatarUrl:
      raw.toAvatarUrl !== undefined && raw.toAvatarUrl !== null
        ? String(raw.toAvatarUrl)
        : null,
    amount: Number(raw.amount ?? 0),
    settledAt: raw.settledAt
      ? String(raw.settledAt)
      : new Date().toISOString(),
  };
}

function buildExpenseRequestBody(payload: UpsertExpensePayload) {
  const safeAmount = Math.max(1, Math.round(Number(payload.amount) || 0));
  const resolvedSplitMethod = payload.splitMethod === 'CUSTOM' ? 'CUSTOM' : 'EQUAL';

  const body: Record<string, unknown> = {
    title: payload.title.trim(),
    category: mapUiCategoryToApi(payload.category),
    amount: safeAmount,
    splitMethod: resolvedSplitMethod,
  };

  if (
    payload.paidByUserId !== undefined &&
    payload.paidByUserId !== null &&
    payload.paidByUserId > 0
  ) {
    body.paidByUserId = Number(payload.paidByUserId);
  }
  if (payload.expenseDate) {
    body.expenseDate = payload.expenseDate;
  }
  if (payload.notes !== undefined) {
    body.notes = payload.notes ? payload.notes.trim() : null;
  }

  if (payload.splits && payload.splits.length > 0) {
    const seen = new Set<number>();
    if (resolvedSplitMethod === 'CUSTOM') {
      const cleanedCustom = payload.splits
        .map((s) => ({
          userId: Number(s.userId),
          splitAmount: Math.round(Number(s.splitAmount) || 0),
        }))
        .filter((s) => {
          if (!s.userId || s.userId <= 0 || s.splitAmount <= 0 || seen.has(s.userId)) {
            return false;
          }
          seen.add(s.userId);
          return true;
        });
      if (cleanedCustom.length > 0) {
        body.splits = cleanedCustom;
      }
    } else {
      const cleanedEqual = payload.splits
        .map((s) => ({ userId: Number(s.userId) }))
        .filter((s) => {
          if (!s.userId || s.userId <= 0 || seen.has(s.userId)) {
            return false;
          }
          seen.add(s.userId);
          return true;
        });
      if (cleanedEqual.length > 0) {
        body.splits = cleanedEqual;
      }
    }
  }

  return body;
}

export const budgetService = {
  /**
   * Lấy toàn bộ danh sách khoản chi của chuyến đi
   * GET /api/v1/trips/{tripId}/budgets
   */
  getExpenses: async (tripId: number | string): Promise<ExpenseResponseDto[]> => {
    const response = await axiosClient.get(`/api/v1/trips/${tripId}/budgets`);
    const list = Array.isArray(response) ? (response as Record<string, unknown>[]) : [];
    return list.map(normalizeExpenseDto);
  },

  /**
   * Lấy thống kê tổng hợp chi phí & ngân sách dự kiến
   * GET /api/v1/trips/{tripId}/budgets/summary
   */
  getBudgetSummary: async (tripId: number | string): Promise<BudgetSummaryDto> => {
    const response = await axiosClient.get(`/api/v1/trips/${tripId}/budgets/summary`);
    return normalizeSummaryDto((response as unknown as Record<string, unknown>) || {});
  },

  /**
   * Cập nhật tổng ngân sách dự kiến của chuyến đi (bảng app.trips.budget - V12)
   * PATCH /api/v1/trips/{tripId}/budgets
   */
  updateTripBudget: async (
    tripId: number | string,
    budget: number
  ): Promise<BudgetSummaryDto> => {
    const safeBudget = Math.max(0, Math.round(Number(budget) || 0));
    const response = await axiosClient.patch(`/api/v1/trips/${tripId}/budgets`, {
      budget: safeBudget,
    });
    return normalizeSummaryDto((response as unknown as Record<string, unknown>) || {});
  },

  /**
   * Tạo mới khoản chi phí
   * POST /api/v1/trips/{tripId}/budgets
   */
  createExpense: async (
    tripId: number | string,
    payload: UpsertExpensePayload
  ): Promise<ExpenseResponseDto> => {
    const response = await axiosClient.post(
      `/api/v1/trips/${tripId}/budgets`,
      buildExpenseRequestBody(payload)
    );
    return normalizeExpenseDto((response as unknown as Record<string, unknown>) || {});
  },

  /**
   * Cập nhật khoản chi phí hiện có
   * PUT /api/v1/trips/{tripId}/budgets/{expenseId}
   */
  updateExpense: async (
    tripId: number | string,
    expenseId: number | string,
    payload: UpsertExpensePayload
  ): Promise<ExpenseResponseDto> => {
    const response = await axiosClient.put(
      `/api/v1/trips/${tripId}/budgets/${expenseId}`,
      buildExpenseRequestBody(payload)
    );
    return normalizeExpenseDto((response as unknown as Record<string, unknown>) || {});
  },

  /**
   * Xóa khoản chi phí
   * DELETE /api/v1/trips/{tripId}/budgets/{expenseId}
   */
  deleteExpense: async (
    tripId: number | string,
    expenseId: number | string
  ): Promise<{ message: string }> => {
    const response = await axiosClient.delete(
      `/api/v1/trips/${tripId}/budgets/${expenseId}`
    );
    return (response as unknown as { message: string }) || { message: 'Đã xóa khoản chi' };
  },

  /**
   * Lấy bảng cân bằng công nợ từng thành viên & gợi ý chuyển khoản tối giản (Greedy Debt Simplification)
   * GET /api/v1/trips/{tripId}/expenses/balances
   */
  getBalances: async (tripId: number | string): Promise<ExpenseBalanceDto> => {
    const response = await axiosClient.get(
      `/api/v1/trips/${tripId}/expenses/balances`
    );
    return normalizeExpenseBalanceDto(
      (response as unknown as Record<string, unknown>) || {}
    );
  },

  /**
   * Lấy lịch sử các giao dịch đã thanh toán công nợ của chuyến đi
   * GET /api/v1/trips/{tripId}/settlements
   */
  getSettlements: async (tripId: number | string): Promise<SettlementDto[]> => {
    const response = await axiosClient.get(
      `/api/v1/trips/${tripId}/settlements`
    );
    const list = Array.isArray(response)
      ? (response as Record<string, unknown>[])
      : [];
    return list.map(normalizeSettlementDto);
  },

  /**
   * Ghi nhận một giao dịch đã thanh toán công nợ giữa 2 thành viên
   * POST /api/v1/trips/{tripId}/settlements
   */
  createSettlement: async (
    tripId: number | string,
    payload: CreateSettlementPayload
  ): Promise<SettlementDto> => {
    const response = await axiosClient.post(
      `/api/v1/trips/${tripId}/settlements`,
      {
        fromUserId: Number(payload.fromUserId),
        toUserId: Number(payload.toUserId),
        amount: Math.max(1, Math.round(Number(payload.amount) || 0)),
      }
    );
    return normalizeSettlementDto(
      (response as unknown as Record<string, unknown>) || {}
    );
  },

  /**
   * Hoàn tác / xóa một giao dịch thanh toán công nợ
   * DELETE /api/v1/trips/{tripId}/settlements/{settlementId}
   */
  deleteSettlement: async (
    tripId: number | string,
    settlementId: number | string
  ): Promise<{ message: string }> => {
    const response = await axiosClient.delete(
      `/api/v1/trips/${tripId}/settlements/${settlementId}`
    );
    return (
      (response as unknown as { message: string }) || {
        message: 'Đã xóa giao dịch thanh toán',
      }
    );
  },
};
