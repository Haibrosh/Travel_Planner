'use client';

import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { TripResponse } from '@/types/trip';
import {
  ChecklistTab as ChecklistPanel,
  type ChecklistItem,
} from '@/components/trip-workspace/ChecklistTab';
import AiAuditAndPackModal from '@/components/trip-workspace/AiAuditAndPackModal';
import { useTripUiStore } from '@/store/useTripUiStore';
import { useMapStore } from '@/store/useMapStore';
import {
  checklistService,
  type ChecklistItemDto,
} from '@/services/checklist.service';
import {
  CHECKLIST_KEYS,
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
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState<boolean>(false);
  const [isAiPackingOpen, setIsAiPackingOpen] = useState<boolean>(false);
  const setActiveTab = useTripUiStore((s) => s.setActiveTab);
  const setSelectedDayNumber = useTripUiStore((s) => s.setSelectedDayNumber);
  const setSelectedPlaceId = useMapStore((s) => s.setSelectedPlaceId);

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
    if (isSeeding) return;
    setActionError(null);
    const existingNames = new Set(
      (checklistQuery.data ?? []).map((item) => item.name.trim().toLowerCase())
    );
    const missingNames = names
      .map((name) => name.trim())
      .filter((name) => name.length > 0 && !existingNames.has(name.toLowerCase()));

    if (missingNames.length === 0) return;

    setIsSeeding(true);
    try {
      for (const name of missingNames) {
        const created = await checklistService.createChecklistItem(trip.tripId, {
          name,
          category: 'Cơ bản',
          isCompleted: false,
        });
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(trip.tripId),
          (prev) => {
            const current = prev ?? [];
            const exists = current.some(
              (item) => Number(item.itemId) === Number(created.itemId)
            );
            return exists
              ? current.map((item) =>
                  Number(item.itemId) === Number(created.itemId) ? created : item
                )
              : [...current, created];
          }
        );
      }
    } catch (err) {
      setActionError(
        extractChecklistError(err, 'Không thể khởi tạo danh sách hành lý gợi ý.')
      );
    } finally {
      await queryClient.invalidateQueries({
        queryKey: CHECKLIST_KEYS.list(trip.tripId),
      });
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
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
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
        onOpenAiPacking={() => setIsAiPackingOpen(true)}
      />

      <AiAuditAndPackModal
        isOpen={isAiPackingOpen}
        onClose={() => setIsAiPackingOpen(false)}
        trip={trip}
        initialTab="packing"
        onJumpToDay={(dayNum, placeId) => {
          setSelectedDayNumber(dayNum);
          if (placeId) {
            setSelectedPlaceId(String(placeId));
          }
          setActiveTab('itinerary');
        }}
      />
    </div>
  );
}
