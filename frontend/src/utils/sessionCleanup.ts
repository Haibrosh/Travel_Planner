import type { QueryClient } from '@tanstack/react-query';
import { useTripUiStore } from '@/store/useTripUiStore';
import { useMapStore } from '@/store/useMapStore';
import { useMapHoverStore } from '@/store/useMapHoverStore';
import { useBudgetUiStore } from '@/store/useBudgetUiStore';
import { useCollabUiStore } from '@/store/useCollabUiStore';

/**
 * Xóa toàn bộ dữ liệu cache trong React Query và đưa các UI store về mặc định
 * khi người dùng đăng xuất hoặc đổi tài khoản, tránh lộ chuyến đi / thông báo cũ.
 */
export function clearClientSession(queryClient?: QueryClient): void {
  if (queryClient) {
    queryClient.clear();
  }
  useTripUiStore.getState().resetTripUi();
  useMapStore.getState().resetMapState();
  useMapHoverStore.getState().setHoveredPlaceId(null);
  useBudgetUiStore.getState().resetBudgetUi();
  useCollabUiStore.getState().resetCollabUi();
}
