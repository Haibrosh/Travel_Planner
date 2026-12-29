'use client';

import { useMemo, useState } from 'react';
import type { TripResponse } from '@/types/trip';
import type { ModalExpensePayload } from '@/components/modals/AddExpenseModal';
import {
  TripBudgetPanel,
  type ExtendedExpenseItem,
  type SettlementRecord,
  type TransferSuggestion,
} from '@/components/trip-workspace/TripBudgetPanel';
import { mapApiCategoryToUi } from '@/services/budget.service';
import {
  useBudgetSummaryQuery,
  useCreateExpenseMutation,
  useCreateSettlementMutation,
  useDeleteExpenseMutation,
  useDeleteSettlementMutation,
  useExpenseBalancesQuery,
  useExpensesQuery,
  useSettlementsQuery,
  useUpdateExpenseMutation,
  useUpdateTripBudgetMutation,
} from '@/hooks/useBudget';
import { useCollaboratorsQuery } from '@/hooks/useCollaborators';
import { useAuthStore } from '@/store/useAuthStore';
import { parseServerTimestamp } from '@/utils/dateTime';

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

function formatSettledAt(isoStr?: string | null): string {
  if (!isoStr) return 'Vừa xong';
  const parsed = parseServerTimestamp(isoStr);
  if (!parsed) return isoStr;
  return parsed.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

export default function BudgetTab({ trip }: BudgetTabProps) {
  const user = useAuthStore((s) => s.user);
  const [actionError, setActionError] = useState<string | null>(null);

  const expensesQuery = useExpensesQuery(trip.tripId);
  const summaryQuery = useBudgetSummaryQuery(trip.tripId);
  const balancesQuery = useExpenseBalancesQuery(trip.tripId);
  const settlementsQuery = useSettlementsQuery(trip.tripId);
  const collaboratorsQuery = useCollaboratorsQuery(trip.tripId);

  const updateBudgetMutation = useUpdateTripBudgetMutation(trip.tripId);
  const createExpenseMutation = useCreateExpenseMutation(trip.tripId);
  const updateExpenseMutation = useUpdateExpenseMutation(trip.tripId);
  const deleteExpenseMutation = useDeleteExpenseMutation(trip.tripId);
  const createSettlementMutation = useCreateSettlementMutation(trip.tripId);
  const deleteSettlementMutation = useDeleteSettlementMutation(trip.tripId);

  const memberOptions = useMemo(() => {
    const collabs = collaboratorsQuery.data ?? [];
    if (collabs.length > 0) {
      return collabs.map((c) => {
        const isSelf = Boolean(
          user &&
            ((user.id !== undefined && Number(user.id) === Number(c.userId)) ||
              (user.email && c.email === user.email) ||
              c.username === user.username)
        );
        return {
          userId: c.userId,
          username: c.username,
          avatarUrl: isSelf
            ? (user?.avatarUrl ?? c.avatarUrl ?? null)
            : (c.avatarUrl ?? null),
        };
      });
    }
    const isOwnerSelf = Boolean(
      user &&
        ((user.id !== undefined && Number(user.id) === Number(trip.ownerId)) ||
          user.username === trip.ownerUsername)
    );
    return [
      {
        userId: trip.ownerId,
        username: trip.ownerUsername,
        avatarUrl: isOwnerSelf ? (user?.avatarUrl ?? null) : null,
      },
    ];
  }, [collaboratorsQuery.data, trip.ownerId, trip.ownerUsername, user]);

  const mappedExpenses: ExtendedExpenseItem[] = useMemo(() => {
    const rawList = expensesQuery.data ?? [];
    return rawList.map((e) => ({
      id: e.expenseId,
      title: e.title,
      category: mapApiCategoryToUi(e.category, e.categoryLabel),
      amount: e.amount,
      paidBy: e.paidByUsername,
      paidByUserId: e.paidByUserId,
      splitMethod: e.splitMethod === 'CUSTOM' ? 'CUSTOM' : 'EQUAL',
      splits: (e.splits ?? []).map((s) => {
        const matchedName =
          s.username ||
          memberOptions.find((m) => Number(m.userId) === Number(s.userId))
            ?.username ||
          `Thành viên #${s.userId}`;
        return {
          userId: s.userId,
          username: matchedName,
          shareAmount: s.splitAmount,
        };
      }),
      expenseDate: e.expenseDate,
      notes: e.notes ?? null,
    }));
  }, [expensesQuery.data, memberOptions]);

  const mappedSettlements: SettlementRecord[] = useMemo(() => {
    const rawList = settlementsQuery.data ?? [];
    return rawList.map((s) => ({
      id: s.settlementId,
      from: s.fromUsername,
      fromUserId: s.fromUserId,
      to: s.toUsername,
      toUserId: s.toUserId,
      amount: s.amount,
      settledAt: formatSettledAt(s.settledAt),
    }));
  }, [settlementsQuery.data]);

  const currentMember = useMemo(() => {
    const collabs = collaboratorsQuery.data ?? [];
    if (user) {
      return (
        collabs.find(
          (c) => c.email === user.email || c.username === user.username
        ) ?? null
      );
    }
    return null;
  }, [collaboratorsQuery.data, user]);

  const currentMemberUserId = useMemo(() => {
    if (currentMember) return currentMember.userId;
    if (user?.id !== undefined) return Number(user.id);
    return trip.ownerId;
  }, [currentMember, user, trip.ownerId]);

  const currentMemberUsername =
    currentMember?.username || user?.username || trip.ownerUsername;

  const fundBalance =
    summaryQuery.data?.totalBudget ??
    (trip.budget !== undefined && trip.budget !== null ? Number(trip.budget) : 0);

  const buildSplitsForApi = (payload: ModalExpensePayload) => {
    if (!payload.splits || payload.splits.length === 0) return undefined;
    return payload.splits
      .map((s) => {
        const resolvedUserId =
          s.userId ??
          memberOptions.find((m) => m.username === s.username)?.userId ??
          0;
        return {
          userId: Number(resolvedUserId),
          splitAmount: Math.round(Number(s.shareAmount) || 0),
        };
      })
      .filter((s) => s.userId > 0);
  };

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

  const handleAddExpense = async (payload: ModalExpensePayload) => {
    setActionError(null);
    await createExpenseMutation.mutateAsync({
      title: payload.title,
      category: payload.category,
      amount: payload.amount,
      paidByUserId: payload.paidByUserId ?? undefined,
      splitMethod: payload.splitMethod === 'CUSTOM' ? 'CUSTOM' : 'EQUAL',
      splits: buildSplitsForApi(payload),
      expenseDate: payload.expenseDate,
      notes: payload.notes,
    });
  };

  const handleEditExpense = async (
    id: string | number,
    payload: ModalExpensePayload
  ) => {
    setActionError(null);
    await updateExpenseMutation.mutateAsync({
      expenseId: id,
      data: {
        title: payload.title,
        category: payload.category,
        amount: payload.amount,
        paidByUserId: payload.paidByUserId ?? undefined,
        splitMethod: payload.splitMethod === 'CUSTOM' ? 'CUSTOM' : 'EQUAL',
        splits: buildSplitsForApi(payload),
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

  const handleCreateSettlement = async (transfer: TransferSuggestion) => {
    setActionError(null);
    const fromUserId =
      transfer.fromUserId ??
      memberOptions.find((m) => m.username === transfer.from)?.userId;
    const toUserId =
      transfer.toUserId ??
      memberOptions.find((m) => m.username === transfer.to)?.userId;

    if (!fromUserId || !toUserId) {
      setActionError('Không xác định được thành viên thanh toán công nợ.');
      return;
    }

    try {
      await createSettlementMutation.mutateAsync({
        fromUserId,
        toUserId,
        amount: transfer.amount,
      });
    } catch (err) {
      setActionError(
        extractErrorMessage(err, 'Không thể ghi nhận giao dịch thanh toán.')
      );
    }
  };

  const handleDeleteSettlement = async (settlementId: string | number) => {
    setActionError(null);
    try {
      await deleteSettlementMutation.mutateAsync(settlementId);
    } catch (err) {
      setActionError(
        extractErrorMessage(err, 'Không thể hoàn tác giao dịch thanh toán này.')
      );
    }
  };

  const queryError = expensesQuery.error
    ? extractErrorMessage(expensesQuery.error, 'Không thể tải danh sách chi phí.')
    : balancesQuery.error
      ? extractErrorMessage(balancesQuery.error, 'Không thể tải bảng cân bằng chi tiêu.')
      : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <TripBudgetPanel
        fundBalance={fundBalance}
        expenses={mappedExpenses}
        currentUsername={currentMemberUsername}
        currentUserId={currentMemberUserId}
        defaultPaidBy={currentMemberUsername}
        defaultPaidByUserId={currentMemberUserId}
        members={memberOptions}
        balancesData={balancesQuery.data ?? null}
        settlementsList={mappedSettlements}
        isLoading={expensesQuery.isLoading}
        isSavingBudget={updateBudgetMutation.isPending}
        isSubmittingExpense={
          createExpenseMutation.isPending || updateExpenseMutation.isPending
        }
        isSubmittingSettlement={
          createSettlementMutation.isPending || deleteSettlementMutation.isPending
        }
        errorMessage={actionError ?? queryError}
        onDismissError={() => setActionError(null)}
        onUpdateBalance={handleUpdateBalance}
        onAddExpense={handleAddExpense}
        onEditExpense={handleEditExpense}
        onDeleteExpense={handleDeleteExpense}
        onCreateSettlement={handleCreateSettlement}
        onDeleteSettlement={handleDeleteSettlement}
      />
    </div>
  );
}
