import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { ItineraryItemResponse } from '@/services/itinerary.service';
import { isRoutePoint } from '@/utils/osrmRoute';
import {
  buildWeatherGridKey,
  roundWeatherCoord,
  weatherService,
  type WeatherForecastResponse,
} from '@/services/weather.service';

interface GridCellTarget {
  gridKey: string;
  lat: number;
  lng: number;
}

/**
 * Truy vấn dự báo thời tiết cho tất cả địa điểm trong một ngày, tự gom nhóm theo ô lưới 0.01 độ (~1.1 km)
 * để các điểm gần nhau dùng chung 1 request, đồng thời vẫn hỗ trợ chính xác khi 1 ngày đi qua nhiều vùng khí hậu / liên tỉnh.
 */
export function useDayWeatherForecasts(
  dayItems: ItineraryItemResponse[],
  rawDate: string | null | undefined,
  options?: { enabled?: boolean }
) {
  const uniqueCells = useMemo<GridCellTarget[]>(() => {
    const map = new Map<string, GridCellTarget>();
    for (const item of dayItems) {
      const coords = [item.place.latitude, item.place.longitude];
      if (!isRoutePoint(coords)) continue;
      const gridKey = buildWeatherGridKey(coords[0], coords[1]);
      if (!map.has(gridKey)) {
        map.set(gridKey, {
          gridKey,
          lat: roundWeatherCoord(coords[0]),
          lng: roundWeatherCoord(coords[1]),
        });
      }
    }
    return [...map.values()];
  }, [dayItems]);

  const isEnabled =
    (options?.enabled ?? true) &&
    Boolean(rawDate) &&
    uniqueCells.length > 0;

  const queries = useQueries({
    queries: uniqueCells.map((cell) => ({
      queryKey: ['weather-forecast', cell.gridKey, rawDate ?? ''],
      queryFn: () =>
        weatherService.getForecast(cell.lat, cell.lng, rawDate as string),
      enabled: isEnabled,
      staleTime: 30 * 60 * 1000,
      gcTime: 60 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    })),
  });

  const forecastByGridKey = useMemo(() => {
    const map: Record<string, WeatherForecastResponse> = {};
    uniqueCells.forEach((cell, idx) => {
      const data = queries[idx]?.data;
      if (data) {
        map[cell.gridKey] = data;
      }
    });
    return map;
  }, [uniqueCells, queries]);

  const primaryForecast = useMemo<WeatherForecastResponse | null>(() => {
    for (const cell of uniqueCells) {
      const data = forecastByGridKey[cell.gridKey];
      if (data) return data;
    }
    return null;
  }, [uniqueCells, forecastByGridKey]);

  const isLoading = queries.some((q) => q.isLoading);

  return {
    forecastByGridKey,
    primaryForecast,
    isLoading,
  };
}
