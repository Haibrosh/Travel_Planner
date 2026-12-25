import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth.service';
import { tripService } from '@/services/trip.service';
import { useAuthStore } from '@/store/useAuthStore';
import type { CreateTripRequest, TripResponse, UpdateTripRequest } from '@/types/trip';

export const TRIP_KEYS = {
  all: ['trips'] as const,
  lists: () => [...TRIP_KEYS.all, 'list'] as const,
  detail: (id: number | string) => [...TRIP_KEYS.all, 'detail', String(id)] as const,
};

// Hook lấy danh sách chuyến đi của người dùng hiện tại (chỉ gọi API khi đã đăng nhập)
export function useMyTrips(options?: { enabled?: boolean }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasToken = isAuthenticated || Boolean(authService.getToken());

  return useQuery<TripResponse[], Error>({
    queryKey: TRIP_KEYS.lists(),
    queryFn: tripService.getMyTrips,
    enabled: (options?.enabled ?? true) && hasToken,
    staleTime: 30 * 1000, // 30s cache
  });
}

// Hook lấy chi tiết một chuyến đi theo ID
export function useTrip(tripId: number | string | undefined | null) {
  return useQuery<TripResponse, Error>({
    queryKey: TRIP_KEYS.detail(tripId ?? ''),
    queryFn: () => tripService.getTripById(tripId!),
    enabled: Boolean(tripId),
    staleTime: 60 * 1000,
  });
}

// Hook tạo chuyến đi mới (tự động invalidate cache danh sách chuyến đi)
export function useCreateTrip() {
  const queryClient = useQueryClient();

  return useMutation<TripResponse, Error, CreateTripRequest>({
    mutationFn: tripService.createTrip,
    onSuccess: (newTrip) => {
      // Invalidate query danh sách để cập nhật lại
      queryClient.invalidateQueries({ queryKey: TRIP_KEYS.lists() });
      // Đặt trước data cho query chi tiết của trip mới
      queryClient.setQueryData(TRIP_KEYS.detail(newTrip.tripId), newTrip);
    },
  });
}

// Hook cập nhật thông tin chuyến đi (PUT /api/v1/trips/{id})
export function useUpdateTrip() {
  const queryClient = useQueryClient();

  return useMutation<
    TripResponse,
    Error,
    { tripId: number | string; data: UpdateTripRequest }
  >({
    mutationFn: ({ tripId, data }) => tripService.updateTrip(tripId, data),
    onSuccess: (updatedTrip) => {
      queryClient.invalidateQueries({ queryKey: TRIP_KEYS.lists() });
      queryClient.setQueryData(TRIP_KEYS.detail(updatedTrip.tripId), updatedTrip);
    },
  });
}

// Hook cập nhật nhanh trạng thái chuyến đi (PATCH /api/v1/trips/{id}/status)
export function useUpdateTripStatus() {
  const queryClient = useQueryClient();

  return useMutation<
    TripResponse,
    Error,
    { tripId: number | string; status: 'PLANNING' | 'COMPLETED' },
    { prevList?: TripResponse[]; prevDetail?: TripResponse }
  >({
    mutationFn: ({ tripId, status }) => tripService.updateTripStatus(tripId, status),
    onMutate: async ({ tripId, status }) => {
      await queryClient.cancelQueries({ queryKey: TRIP_KEYS.lists() });
      await queryClient.cancelQueries({ queryKey: TRIP_KEYS.detail(tripId) });

      const prevList = queryClient.getQueryData<TripResponse[]>(TRIP_KEYS.lists());
      const prevDetail = queryClient.getQueryData<TripResponse>(TRIP_KEYS.detail(tripId));

      if (prevList) {
        queryClient.setQueryData<TripResponse[]>(
          TRIP_KEYS.lists(),
          prevList.map((trip) =>
            String(trip.tripId) === String(tripId) ? { ...trip, status } : trip
          )
        );
      }

      if (prevDetail) {
        queryClient.setQueryData<TripResponse>(TRIP_KEYS.detail(tripId), {
          ...prevDetail,
          status,
        });
      }

      return { prevList, prevDetail };
    },
    onError: (_err, { tripId }, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(TRIP_KEYS.lists(), ctx.prevList);
      }
      if (ctx?.prevDetail) {
        queryClient.setQueryData(TRIP_KEYS.detail(tripId), ctx.prevDetail);
      }
    },
    onSettled: (_data, _err, { tripId }) => {
      queryClient.invalidateQueries({ queryKey: TRIP_KEYS.lists() });
      queryClient.invalidateQueries({ queryKey: TRIP_KEYS.detail(tripId) });
    },
  });
}

// Hook xóa chuyến đi (DELETE /api/v1/trips/{id})
export function useDeleteTrip() {
  const queryClient = useQueryClient();

  return useMutation<{ message: string }, Error, number | string>({
    mutationFn: tripService.deleteTrip,
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: TRIP_KEYS.lists() });
      queryClient.removeQueries({ queryKey: TRIP_KEYS.detail(deletedId) });
    },
  });
}
