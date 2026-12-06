'use client';

import { useMemo, useState } from 'react';
import type { TripResponse } from '@/types/trip';
import type { ExpenseItem } from '@/components/cards/TotalExpenseCard';
import { TripBudgetPanel } from '@/components/trip-workspace/TripBudgetPanel';
import { mapApiCategoryToUi } from '@/services/budget.service';
import {
  useBudgetSummaryQuery,
  useCreateExpenseMutation,
  useDeleteExpenseMutation,
  useExpensesQuery,
  useUpdateExpenseMutation,
  useUpdateTripBudgetMutation,
} from '@/hooks/useBudget';
import { useCollaboratorsQuery } from '@/hooks/useCollaborators';
import { useAuthStore } from '@/store/useAuthStore';

interface BudgetTabProps {
  trip: TripResponse;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  const apiErr = err as {
    response?: { data?: { message?: string } };
    message?: string;
  };
  return apiErr?.response?.data?.message || apiErr?.message || fallback;
}

export default function BudgetTab({ trip }: BudgetTabProps) {
  const user = useAuthStore((s) => s.user);
  const [actionError, setActionError] = useState<string | null>(null);

  const expensesQuery = useExpensesQuery(trip.tripId);
  const summaryQuery = useBudgetSummaryQuery(trip.tripId);
  const collaboratorsQuery = useCollaboratorsQuery(trip.tripId);

  const updateBudgetMutation = useUpdateTripBudgetMutation(trip.tripId);
  const createExpenseMutation = useCreateExpenseMutation(trip.tripId);
  const updateExpenseMutation = useUpdateExpenseMutation(trip.tripId);
  const deleteExpenseMutation = useDeleteExpenseMutation(trip.tripId);

  const mappedExpenses: ExpenseItem[] = useMemo(() => {
    const rawList = expensesQuery.data ?? [];
    return rawList.map((e) => ({
      id: e.expenseId,
      title: e.title,
      category: mapApiCategoryToUi(e.category, e.categoryLabel),
      amount: e.amount,
      paidBy: e.paidByUsername,
      paidByUserId: e.paidByUserId,
      expenseDate: e.expenseDate,
      notes: e.notes ?? null,
    }));
  }, [expensesQuery.data]);

  const memberOptions = useMemo(() => {
    const collabs = collaboratorsQuery.data ?? [];
    if (collabs.length > 0) {
      return collabs.map((c) => ({
        userId: c.userId,
        username: c.username,
      }));
    }
    return [
      {
        userId: trip.ownerId,
        username: trip.ownerUsername,
      },
    ];
  }, [collaboratorsQuery.data, trip.ownerId, trip.ownerUsername]);

  const currentMemberUserId = useMemo(() => {
    const collabs = collaboratorsQuery.data ?? [];
    if (user) {
      const matched = collabs.find(
        (c) => c.email === user.email || c.username === user.username
      );
      if (matched) return matched.userId;
      if (user.id !== undefined) return Number(user.id);
    }
    return trip.ownerId;
  }, [collaboratorsQuery.data, user, trip.ownerId]);

  const fundBalance =
    summaryQuery.data?.totalBudget ??
    (trip.budget !== undefined && trip.budget !== null ? Number(trip.budget) : 0);

  const handleUpdateBalance = async (newBudget: number) => {
    setActionError(null);
    try {
      await updateBudgetMutation.mutateAsync(newBudget);
    } catch (err) {
      setActionError(
        extractErrorMessage(err, 'Không thể cập nhật tổng ngân sách dự kiến.')
      );
    }
  };

  const handleAddExpense = async (payload: Omit<ExpenseItem, 'id'>) => {
    setActionError(null);
    await createExpenseMutation.mutateAsync({
      title: payload.title,
      category: payload.category,
      amount: payload.amount,
      paidByUserId: payload.paidByUserId ?? undefined,
      splitMethod: 'EQUAL',
      expenseDate: payload.expenseDate,
      notes: payload.notes,
    });
  };

  const handleEditExpense = async (
    id: string | number,
    payload: Omit<ExpenseItem, 'id'>
  ) => {
    setActionError(null);
    await updateExpenseMutation.mutateAsync({
      expenseId: id,
      data: {
        title: payload.title,
        category: payload.category,
        amount: payload.amount,
        paidByUserId: payload.paidByUserId ?? undefined,
        splitMethod: 'EQUAL',
        expenseDate: payload.expenseDate,
        notes: payload.notes,
      },
    });
  };

  const handleDeleteExpense = async (id: string | number) => {
    setActionError(null);
    try {
      await deleteExpenseMutation.mutateAsync(id);
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Không thể xóa khoản chi phí này.'));
    }
  };

  const queryError = expensesQuery.error
    ? extractErrorMessage(expensesQuery.error, 'Không thể tải danh sách chi phí.')
    : null;

  return (
    <div className="mx-auto max-w-5xl p-6 sm:p-8">
      <TripBudgetPanel
        fundBalance={fundBalance}
        expenses={mappedExpenses}
        defaultPaidBy={user?.username || trip.ownerUsername}
        defaultPaidByUserId={currentMemberUserId}
        members={memberOptions}
        isLoading={expensesQuery.isLoading}
        isSavingBudget={updateBudgetMutation.isPending}
        isSubmittingExpense={
          createExpenseMutation.isPending || updateExpenseMutation.isPending
        }
        errorMessage={actionError ?? queryError}
        onDismissError={() => setActionError(null)}
        onUpdateBalance={handleUpdateBalance}
        onAddExpense={handleAddExpense}
        onEditExpense={handleEditExpense}
        onDeleteExpense={handleDeleteExpense}
      />
    </div>
  );
}
