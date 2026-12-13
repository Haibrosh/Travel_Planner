import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  budgetService,
  type BudgetSummaryDto,
  type CreateSettlementPayload,
  type ExpenseBalanceDto,
  type ExpenseResponseDto,
  type SettlementDto,
  type UpsertExpensePayload,
} from '@/services/budget.service';
import { TRIP_KEYS } from './useTrips';
import type { TripResponse } from '@/types/trip';

export const BUDGET_KEYS = {
  all: ['budgets'] as const,
  expenses: (tripId: number | string) =>
    [...BUDGET_KEYS.all, 'list', String(tripId)] as const,
  summary: (tripId: number | string) =>
    [...BUDGET_KEYS.all, 'summary', String(tripId)] as const,
  balances: (tripId: number | string) =>
    [...BUDGET_KEYS.all, 'balances', String(tripId)] as const,
  settlements: (tripId: number | string) =>
    [...BUDGET_KEYS.all, 'settlements', String(tripId)] as const,
};

export function useExpensesQuery(tripId: number | string | null | undefined) {
  return useQuery<ExpenseResponseDto[], Error>({
    queryKey: BUDGET_KEYS.expenses(tripId ?? ''),
    queryFn: () => budgetService.getExpenses(tripId as number | string),
    enabled: Boolean(tripId),
    staleTime: 30 * 1000,
  });
}

export function useBudgetSummaryQuery(tripId: number | string | null | undefined) {
  return useQuery<BudgetSummaryDto, Error>({
    queryKey: BUDGET_KEYS.summary(tripId ?? ''),
    queryFn: () => budgetService.getBudgetSummary(tripId as number | string),
    enabled: Boolean(tripId),
    staleTime: 30 * 1000,
  });
}

export function useExpenseBalancesQuery(
  tripId: number | string | null | undefined
) {
  return useQuery<ExpenseBalanceDto, Error>({
    queryKey: BUDGET_KEYS.balances(tripId ?? ''),
    queryFn: () => budgetService.getBalances(tripId as number | string),
    enabled: Boolean(tripId),
    staleTime: 20 * 1000,
  });
}

export function useSettlementsQuery(
  tripId: number | string | null | undefined
) {
  return useQuery<SettlementDto[], Error>({
    queryKey: BUDGET_KEYS.settlements(tripId ?? ''),
    queryFn: () => budgetService.getSettlements(tripId as number | string),
    enabled: Boolean(tripId),
    staleTime: 20 * 1000,
  });
}

export function useUpdateTripBudgetMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    BudgetSummaryDto,
    Error,
    number,
    { prevSummary?: BudgetSummaryDto; prevTrip?: TripResponse }
  >({
    mutationFn: (newBudget) => budgetService.updateTripBudget(tripId, newBudget),
    onMutate: async (newBudget) => {
      const safeBudget = Math.max(0, Math.round(Number(newBudget) || 0));
      await queryClient.cancelQueries({ queryKey: BUDGET_KEYS.summary(tripId) });

      const prevSummary = queryClient.getQueryData<BudgetSummaryDto>(
        BUDGET_KEYS.summary(tripId)
      );
      const prevTrip = queryClient.getQueryData<TripResponse>(TRIP_KEYS.detail(tripId));

      if (prevSummary) {
        const remaining = safeBudget - prevSummary.totalSpent;
        const pct =
          safeBudget > 0
            ? Math.round((prevSummary.totalSpent / safeBudget) * 10000) / 100
            : 0;
        queryClient.setQueryData<BudgetSummaryDto>(BUDGET_KEYS.summary(tripId), {
          ...prevSummary,
          totalBudget: safeBudget,
          remainingBudget: remaining,
          budgetUsedPercentage: pct,
          isOverBudget: remaining < 0,
        });
      }

      if (prevTrip) {
        queryClient.setQueryData<TripResponse>(TRIP_KEYS.detail(tripId), {
          ...prevTrip,
          budget: safeBudget,
        });
      }

      return { prevSummary, prevTrip };
    },
    onError: (_err, _newBudget, ctx) => {
      if (ctx?.prevSummary) {
        queryClient.setQueryData(BUDGET_KEYS.summary(tripId), ctx.prevSummary);
      }
      if (ctx?.prevTrip) {
        queryClient.setQueryData(TRIP_KEYS.detail(tripId), ctx.prevTrip);
      }
    },
    onSuccess: (summary) => {
      queryClient.setQueryData(BUDGET_KEYS.summary(tripId), summary);
      queryClient.invalidateQueries({ queryKey: TRIP_KEYS.detail(tripId) });
    },
  });
}

export function useCreateExpenseMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<ExpenseResponseDto, Error, UpsertExpensePayload>({
    mutationFn: (payload) => budgetService.createExpense(tripId, payload),
    onSuccess: (created) => {
      queryClient.setQueryData<ExpenseResponseDto[]>(
        BUDGET_KEYS.expenses(tripId),
        (prev) => (prev ? [created, ...prev] : [created])
      );
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.expenses(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.summary(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.balances(tripId) });
    },
  });
}

export function useUpdateExpenseMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    ExpenseResponseDto,
    Error,
    { expenseId: number | string; data: UpsertExpensePayload },
    { prevList?: ExpenseResponseDto[] }
  >({
    mutationFn: ({ expenseId, data }) =>
      budgetService.updateExpense(tripId, expenseId, data),
    onMutate: async ({ expenseId, data }) => {
      await queryClient.cancelQueries({ queryKey: BUDGET_KEYS.expenses(tripId) });
      const prevList = queryClient.getQueryData<ExpenseResponseDto[]>(
        BUDGET_KEYS.expenses(tripId)
      );

      if (prevList) {
        queryClient.setQueryData<ExpenseResponseDto[]>(
          BUDGET_KEYS.expenses(tripId),
          prevList.map((item) =>
            String(item.expenseId) === String(expenseId)
              ? {
                  ...item,
                  title: data.title,
                  amount: Math.max(1, Math.round(Number(data.amount) || 0)),
                  category: data.category,
                  notes: data.notes ?? item.notes,
                  expenseDate: data.expenseDate ?? item.expenseDate,
                }
              : item
          )
        );
      }

      return { prevList };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(BUDGET_KEYS.expenses(tripId), ctx.prevList);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.expenses(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.summary(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.balances(tripId) });
    },
  });
}

export function useDeleteExpenseMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    { message: string },
    Error,
    number | string,
    { prevList?: ExpenseResponseDto[] }
  >({
    mutationFn: (expenseId) => budgetService.deleteExpense(tripId, expenseId),
    onMutate: async (expenseId) => {
      await queryClient.cancelQueries({ queryKey: BUDGET_KEYS.expenses(tripId) });
      const prevList = queryClient.getQueryData<ExpenseResponseDto[]>(
        BUDGET_KEYS.expenses(tripId)
      );

      if (prevList) {
        queryClient.setQueryData<ExpenseResponseDto[]>(
          BUDGET_KEYS.expenses(tripId),
          prevList.filter((item) => String(item.expenseId) !== String(expenseId))
        );
      }

      return { prevList };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(BUDGET_KEYS.expenses(tripId), ctx.prevList);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.expenses(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.summary(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.balances(tripId) });
    },
  });
}

export function useCreateSettlementMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<SettlementDto, Error, CreateSettlementPayload>({
    mutationFn: (payload) => budgetService.createSettlement(tripId, payload),
    onSuccess: (created) => {
      queryClient.setQueryData<SettlementDto[]>(
        BUDGET_KEYS.settlements(tripId),
        (prev) => (prev ? [created, ...prev] : [created])
      );
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.settlements(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.balances(tripId) });
    },
  });
}

export function useDeleteSettlementMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    { message: string },
    Error,
    number | string,
    { prevList?: SettlementDto[] }
  >({
    mutationFn: (settlementId) =>
      budgetService.deleteSettlement(tripId, settlementId),
    onMutate: async (settlementId) => {
      const key = BUDGET_KEYS.settlements(tripId);
      await queryClient.cancelQueries({ queryKey: key });
      const prevList = queryClient.getQueryData<SettlementDto[]>(key);
      if (prevList) {
        queryClient.setQueryData<SettlementDto[]>(
          key,
          prevList.filter(
            (s) => String(s.settlementId) !== String(settlementId)
          )
        );
      }
      return { prevList };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(BUDGET_KEYS.settlements(tripId), ctx.prevList);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.settlements(tripId) });
      queryClient.invalidateQueries({ queryKey: BUDGET_KEYS.balances(tripId) });
    },
  });
}
