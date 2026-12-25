import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checklistService,
  type ChecklistItemDto,
  type UpsertChecklistItemPayload,
} from '@/services/checklist.service';

export const CHECKLIST_KEYS = {
  all: ['checklists'] as const,
  list: (tripId: number | string) => [...CHECKLIST_KEYS.all, 'list', String(tripId)] as const,
};

export function useChecklistQuery(tripId: number | string | null | undefined) {
  return useQuery<ChecklistItemDto[], Error>({
    queryKey: CHECKLIST_KEYS.list(tripId ?? ''),
    queryFn: () => checklistService.getChecklistItems(tripId as number | string),
    enabled: Boolean(tripId),
    staleTime: 30 * 1000,
  });
}

export function useCreateChecklistItemMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<ChecklistItemDto, Error, UpsertChecklistItemPayload>({
    mutationFn: (payload) => checklistService.createChecklistItem(tripId, payload),
    onSuccess: (created) => {
      queryClient.setQueryData<ChecklistItemDto[]>(
        CHECKLIST_KEYS.list(tripId),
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
      queryClient.invalidateQueries({ queryKey: CHECKLIST_KEYS.list(tripId) });
    },
  });
}

export function useUpdateChecklistItemMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    ChecklistItemDto,
    Error,
    { itemId: number | string; data: UpsertChecklistItemPayload },
    { prevList?: ChecklistItemDto[] }
  >({
    mutationFn: ({ itemId, data }) =>
      checklistService.updateChecklistItem(tripId, itemId, data),
    onMutate: async ({ itemId, data }) => {
      await queryClient.cancelQueries({ queryKey: CHECKLIST_KEYS.list(tripId) });
      const prevList = queryClient.getQueryData<ChecklistItemDto[]>(
        CHECKLIST_KEYS.list(tripId)
      );

      if (prevList) {
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(tripId),
          prevList.map((item) =>
            String(item.itemId) === String(itemId)
              ? {
                  ...item,
                  name: data.name.trim(),
                  category: data.category ?? item.category,
                  isCompleted:
                    data.isCompleted !== undefined ? data.isCompleted : item.isCompleted,
                }
              : item
          )
        );
      }

      return { prevList };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(CHECKLIST_KEYS.list(tripId), ctx.prevList);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: CHECKLIST_KEYS.list(tripId) });
    },
  });
}

export function useToggleChecklistItemMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    ChecklistItemDto,
    Error,
    number | string,
    { prevList?: ChecklistItemDto[] }
  >({
    mutationFn: (itemId) => checklistService.toggleChecklistItem(tripId, itemId),
    onMutate: async (itemId) => {
      await queryClient.cancelQueries({ queryKey: CHECKLIST_KEYS.list(tripId) });
      const prevList = queryClient.getQueryData<ChecklistItemDto[]>(
        CHECKLIST_KEYS.list(tripId)
      );

      if (prevList) {
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(tripId),
          prevList.map((item) =>
            String(item.itemId) === String(itemId)
              ? { ...item, isCompleted: !item.isCompleted }
              : item
          )
        );
      }

      return { prevList };
    },
    onError: (_err, _itemId, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(CHECKLIST_KEYS.list(tripId), ctx.prevList);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: CHECKLIST_KEYS.list(tripId) });
    },
  });
}

export function useDeleteChecklistItemMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    { message: string },
    Error,
    number | string,
    { prevList?: ChecklistItemDto[] }
  >({
    mutationFn: (itemId) => checklistService.deleteChecklistItem(tripId, itemId),
    onMutate: async (itemId) => {
      await queryClient.cancelQueries({ queryKey: CHECKLIST_KEYS.list(tripId) });
      const prevList = queryClient.getQueryData<ChecklistItemDto[]>(
        CHECKLIST_KEYS.list(tripId)
      );

      if (prevList) {
        queryClient.setQueryData<ChecklistItemDto[]>(
          CHECKLIST_KEYS.list(tripId),
          prevList.filter((item) => String(item.itemId) !== String(itemId))
        );
      }

      return { prevList };
    },
    onError: (_err, _itemId, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(CHECKLIST_KEYS.list(tripId), ctx.prevList);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: CHECKLIST_KEYS.list(tripId) });
    },
  });
}
