import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  isRoutePoint,
  MAX_ROUTE_POINTS,
  type RoadLeg,
  type RoutePoint,
} from '@/utils/osrmRoute';

export const FALLBACK_SPEED_KMH = 30;

export function buildRoadLegKey(start: string, end: string): string {
  return `${start};${end}`;
}

export function formatCoordKey(lat: number, lng: number): string {
  return `${lat},${lng}`;
}

/**
 * Tính khoảng cách đường chim bay (mét) bằng công thức Haversine (thuần JS, dùng được cả SSR).
 */
export function haversineDistanceMeters(a: RoutePoint, b: RoutePoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function estimateFallbackTravelMinutes(distanceMeters: number): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return 0;
  const km = distanceMeters / 1000;
  const rawMinutes = (km * 60) / FALLBACK_SPEED_KMH;
  return rawMinutes > 0 ? Math.max(1, Math.round(rawMinutes)) : 0;
}

/**
 * Hook gọi `/api/routing` dùng chung cache React Query `['osrm-driving', points]`
 * giữa bản đồ (TripRoute) và danh sách lịch trình (ItineraryTab) để không gọi trùng API.
 */
export function useOsrmRoadLegs(
  coords: RoutePoint[],
  options?: { enabled?: boolean }
) {
  const safeCoords = useMemo(
    () =>
      coords
        .filter((pt) => isRoutePoint(pt))
        .slice(0, MAX_ROUTE_POINTS),
    [coords]
  );

  const points = useMemo(
    () => safeCoords.map(([lat, lng]) => formatCoordKey(lat, lng)).join(';'),
    [safeCoords]
  );

  const coordinateKeys = useMemo(
    () => (points ? points.split(';') : []),
    [points]
  );

  const enabled =
    (options?.enabled ?? true) && safeCoords.length >= 2 && Boolean(points);

  return useQuery<Record<string, RoadLeg>>({
    queryKey: ['osrm-driving', points],
    enabled,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ points });
      const response = await fetch(`/api/routing?${params}`, { signal });
      if (!response.ok) throw new Error('Road route unavailable');
      const { legs } = (await response.json()) as { legs: (RoadLeg | null)[] };
      const byCoordinates: Record<string, RoadLeg> = {};
      legs.forEach((leg, index) => {
        if (leg && coordinateKeys[index] && coordinateKeys[index + 1]) {
          byCoordinates[
            buildRoadLegKey(coordinateKeys[index], coordinateKeys[index + 1])
          ] = leg;
        }
      });
      return byCoordinates;
    },
    placeholderData: keepPreviousData,
    staleTime: 60 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}
