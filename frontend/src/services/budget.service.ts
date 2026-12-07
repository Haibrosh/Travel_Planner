import axiosClient from './axiosClient';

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
  | 'Khách sạn';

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

const UI_TO_API_CATEGORY: Record<string, BackendExpenseCategory> = {
  'Ăn uống': 'FOOD',
  'Di chuyển': 'TRANSPORT',
  'Vé tham quan': 'TICKET',
  'Khách sạn': 'ACCOMMODATION',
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
  return UI_TO_API_CATEGORY[trimmed] ?? UI_TO_API_CATEGORY[trimmed.toUpperCase()] ?? 'OTHER';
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

  if (
    categoryLabel === 'Ăn uống' ||
    categoryLabel === 'Di chuyển' ||
    categoryLabel === 'Vé tham quan' ||
    categoryLabel === 'Khách sạn'
  ) {
    return categoryLabel;
  }
  return 'Ăn uống';
}

export function normalizeExpenseDto(raw: Record<string, unknown>): ExpenseResponseDto {
  const rawSplits = Array.isArray(raw.splits) ? (raw.splits as Record<string, unknown>[]) : [];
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
      : new Date().toISOString().split('T')[0],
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

function buildExpenseRequestBody(payload: UpsertExpensePayload) {
  const safeAmount = Math.max(1, Math.round(Number(payload.amount) || 0));
  const body: Record<string, unknown> = {
    title: payload.title.trim(),
    category: mapUiCategoryToApi(payload.category),
    amount: safeAmount,
    splitMethod: payload.splitMethod || 'EQUAL',
  };

  if (payload.paidByUserId !== undefined && payload.paidByUserId !== null && payload.paidByUserId > 0) {
    body.paidByUserId = Number(payload.paidByUserId);
  }
  if (payload.expenseDate) {
    body.expenseDate = payload.expenseDate;
  }
  if (payload.notes !== undefined) {
    body.notes = payload.notes ? payload.notes.trim() : null;
  }
  if (payload.splits && payload.splits.length > 0) {
    body.splits = payload.splits;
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
};
