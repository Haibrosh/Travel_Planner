import axiosClient from './axiosClient';

export interface ChecklistItemDto {
  itemId: number;
  tripId: number;
  name: string;
  category: string;
  isCompleted: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertChecklistItemPayload {
  name: string;
  category?: string | null;
  isCompleted?: boolean;
}

export function normalizeChecklistItem(raw: Record<string, unknown>): ChecklistItemDto {
  return {
    itemId: Number(raw.itemId ?? raw.id ?? 0),
    tripId: Number(raw.tripId ?? 0),
    name: String(raw.name ?? ''),
    category: raw.category ? String(raw.category) : 'Cá nhân',
    isCompleted: Boolean(raw.isCompleted ?? raw.checked ?? false),
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

export const checklistService = {
  /**
   * Lấy danh sách mục hành lý của chuyến đi
   * GET /api/v1/trips/{tripId}/checklists
   */
  getChecklistItems: async (tripId: number | string): Promise<ChecklistItemDto[]> => {
    const response = await axiosClient.get(`/api/v1/trips/${tripId}/checklists`);
    const list = Array.isArray(response) ? (response as Record<string, unknown>[]) : [];
    return list.map(normalizeChecklistItem);
  },

  /**
   * Thêm mới một món đồ hành lý
   * POST /api/v1/trips/{tripId}/checklists
   */
  createChecklistItem: async (
    tripId: number | string,
    payload: UpsertChecklistItemPayload
  ): Promise<ChecklistItemDto> => {
    const response = await axiosClient.post(`/api/v1/trips/${tripId}/checklists`, {
      name: payload.name.trim(),
      category: payload.category?.trim() || 'Cá nhân',
      isCompleted: Boolean(payload.isCompleted),
    });
    return normalizeChecklistItem((response as unknown as Record<string, unknown>) || {});
  },

  /**
   * Cập nhật tên / danh mục / trạng thái món đồ hành lý
   * PUT /api/v1/trips/{tripId}/checklists/{itemId}
   */
  updateChecklistItem: async (
    tripId: number | string,
    itemId: number | string,
    payload: UpsertChecklistItemPayload
  ): Promise<ChecklistItemDto> => {
    const response = await axiosClient.put(
      `/api/v1/trips/${tripId}/checklists/${itemId}`,
      {
        name: payload.name.trim(),
        category: payload.category?.trim() || undefined,
        isCompleted: payload.isCompleted,
      }
    );
    return normalizeChecklistItem((response as unknown as Record<string, unknown>) || {});
  },

  /**
   * Đảo trạng thái hoàn thành (isCompleted) của món đồ hành lý
   * PATCH /api/v1/trips/{tripId}/checklists/{itemId}/toggle
   */
  toggleChecklistItem: async (
    tripId: number | string,
    itemId: number | string
  ): Promise<ChecklistItemDto> => {
    const response = await axiosClient.patch(
      `/api/v1/trips/${tripId}/checklists/${itemId}/toggle`
    );
    return normalizeChecklistItem((response as unknown as Record<string, unknown>) || {});
  },

  /**
   * Xóa một món đồ khỏi danh sách hành lý
   * DELETE /api/v1/trips/{tripId}/checklists/{itemId}
   */
  deleteChecklistItem: async (
    tripId: number | string,
    itemId: number | string
  ): Promise<{ message: string }> => {
    const response = await axiosClient.delete(
      `/api/v1/trips/${tripId}/checklists/${itemId}`
    );
    return (response as unknown as { message: string }) || { message: 'Đã xóa mục hành lý' };
  },
};
