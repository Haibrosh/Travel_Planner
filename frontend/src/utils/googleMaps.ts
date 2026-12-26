import type { ItineraryItemResponse } from '@/services/itinerary.service';
import { isRoutePoint } from '@/utils/osrmRoute';

/**
 * Google Maps Directions URL chính thức hỗ trợ tối đa 1 điểm đầu + 9 điểm trung gian + 1 điểm cuối = 11 điểm.
 */
export const MAX_GOOGLE_MAPS_STOPS = 11;

export interface GoogleMapsRouteResult {
  url: string | null;
  totalStops: number;
  includedStops: number;
  truncatedCount: number;
}

function formatPlaceQueryParam(item: ItineraryItemResponse): string | null {
  const { place } = item;
  const coords = [place.latitude, place.longitude];
  if (isRoutePoint(coords)) {
    return `${coords[0]},${coords[1]}`;
  }

  const fallbackText = [place.name, place.address]
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(', ');

  return fallbackText || null;
}

/**
 * Tạo đường dẫn Google Maps Directions (https://www.google.com/maps/dir/?api=1&...)
 * nối toàn bộ địa điểm trong một ngày theo đúng thứ tự hiện tại.
 */
export function buildGoogleMapsDayUrl(
  items: ItineraryItemResponse[],
  travelMode: 'driving' | 'walking' | 'two-wheeler' | 'transit' = 'driving'
): GoogleMapsRouteResult {
  const validTargets = items
    .map(formatPlaceQueryParam)
    .filter((value): value is string => Boolean(value));

  if (validTargets.length === 0) {
    return {
      url: null,
      totalStops: 0,
      includedStops: 0,
      truncatedCount: 0,
    };
  }

  const sliced = validTargets.slice(0, MAX_GOOGLE_MAPS_STOPS);
  const truncatedCount = Math.max(0, validTargets.length - sliced.length);

  const params = new URLSearchParams({
    api: '1',
    travelmode: travelMode,
  });

  if (sliced.length === 1) {
    // 1 địa điểm: mở chỉ đường từ vị trí GPS hiện tại của người dùng tới địa điểm đó
    params.set('destination', sliced[0]);
  } else {
    params.set('origin', sliced[0]);
    params.set('destination', sliced[sliced.length - 1]);
    if (sliced.length > 2) {
      params.set('waypoints', sliced.slice(1, -1).join('|'));
    }
  }

  return {
    url: `https://www.google.com/maps/dir/?${params.toString()}`,
    totalStops: validTargets.length,
    includedStops: sliced.length,
    truncatedCount,
  };
}
