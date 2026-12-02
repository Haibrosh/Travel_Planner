'use client';

import { useMemo, useState } from 'react';
import type { TripResponse } from '@/types/trip';
import {
  ChecklistTab as ChecklistPanel,
  type ChecklistItem,
} from '@/components/trip-workspace/ChecklistTab';
import {
  useChecklistQuery,
  useCreateChecklistItemMutation,
  useDeleteChecklistItemMutation,
  useToggleChecklistItemMutation,
  useUpdateChecklistItemMutation,
} from '@/hooks/useChecklist';

interface WorkspaceChecklistTabProps {
  trip: TripResponse;
}

function extractChecklistError(err: unknown, fallback: string): string {
  const apiErr = err as {
    response?: { data?: { message?: string } };
    message?: string;
  };
  return apiErr?.response?.data?.message || apiErr?.message || fallback;
}

export default function ChecklistTab({ trip }: WorkspaceChecklistTabProps) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState<boolean>(false);

  const checklistQuery = useChecklistQuery(trip.tripId);
  const createMutation = useCreateChecklistItemMutation(trip.tripId);
  const updateMutation = useUpdateChecklistItemMutation(trip.tripId);
  const toggleMutation = useToggleChecklistItemMutation(trip.tripId);
  const deleteMutation = useDeleteChecklistItemMutation(trip.tripId);

  const mappedItems: ChecklistItem[] = useMemo(() => {
    const rawList = checklistQuery.data ?? [];
    return rawList.map((item) => ({
      id: item.itemId,
      name: item.name,
      checked: item.isCompleted,
      category: item.category,
    }));
  }, [checklistQuery.data]);

  const handleAddItem = async (name: string) => {
    setActionError(null);
    try {
      await createMutation.mutateAsync({
        name,
        category: 'Cá nhân',
        isCompleted: false,
      });
    } catch (err) {
      setActionError(
        extractChecklistError(err, 'Không thể thêm vật dụng vào danh sách hành lý.')
      );
    }
  };

  const handleToggleItem = async (id: string | number) => {
    setActionError(null);
    try {
      await toggleMutation.mutateAsync(id);
    } catch (err) {
      setActionError(
        extractChecklistError(err, 'Không thể cập nhật trạng thái vật dụng.')
      );
    }
  };

  const handleEditItem = async (id: string | number, nextName: string) => {
    setActionError(null);
    const existing = checklistQuery.data?.find(
      (row) => String(row.itemId) === String(id)
    );
    try {
      await updateMutation.mutateAsync({
        itemId: id,
        data: {
          name: nextName,
          category: existing?.category ?? 'Cá nhân',
          isCompleted: existing?.isCompleted ?? false,
        },
      });
    } catch (err) {
      setActionError(
        extractChecklistError(err, 'Không thể đổi tên vật dụng hành lý.')
      );
    }
  };

  const handleDeleteItem = async (id: string | number) => {
    setActionError(null);
    try {
      await deleteMutation.mutateAsync(id);
    } catch (err) {
      setActionError(extractChecklistError(err, 'Không thể xóa vật dụng này.'));
    }
  };

  const handleSeedDefaults = async (names: string[]) => {
    setActionError(null);
    setIsSeeding(true);
    try {
      for (const name of names) {
        await createMutation.mutateAsync({
          name,
          category: 'Cơ bản',
          isCompleted: false,
        });
      }
    } catch (err) {
      setActionError(
        extractChecklistError(err, 'Không thể khởi tạo danh sách hành lý gợi ý.')
      );
    } finally {
      setIsSeeding(false);
    }
  };

  const queryError = checklistQuery.error
    ? extractChecklistError(
        checklistQuery.error,
        'Không thể tải danh sách hành lý từ máy chủ.'
      )
    : null;

  return (
    <div className="mx-auto max-w-4xl p-6 sm:p-8">
      <ChecklistPanel
        items={mappedItems}
        isLoading={checklistQuery.isLoading}
        isSeeding={isSeeding}
        errorMessage={actionError ?? queryError}
        onDismissError={() => setActionError(null)}
        onAddItem={handleAddItem}
        onToggleItem={handleToggleItem}
        onEditItem={handleEditItem}
        onDeleteItem={handleDeleteItem}
        onSeedDefaults={handleSeedDefaults}
      />
    </div>
  );
}
