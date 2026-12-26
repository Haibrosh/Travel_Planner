import type { ItineraryItemResponse } from '@/services/itinerary.service';
import { isRoutePoint, type RoadLeg } from '@/utils/osrmRoute';
import {
  buildRoadLegKey,
  estimateFallbackTravelMinutes,
  formatCoordKey,
  haversineDistanceMeters,
} from '@/hooks/useRoadLegs';

export type LegConflictSeverity = 'ok' | 'warning' | 'error';

export type LegConflictKind =
  | 'ok'
  | 'time_order_reversed'
  | 'time_overlap'
  | 'insufficient_travel_time'
  | 'tight_buffer'
  | 'long_interprovince_leg';

export interface SuggestedShift {
  nextStartTime: string;
  nextEndTime: string | null;
}

export interface ItineraryLegAnalysis {
  fromItemId: number;
  toItemId: number;
  hasCoordinates: boolean;
  distanceKm: number | null;
  travelMinutes: number | null;
  isEstimated: boolean;
  gapMinutes: number | null;
  severity: LegConflictSeverity;
  kind: LegConflictKind;
  headline: string | null;
  detail: string | null;
  suggestedShift: SuggestedShift | null;
}

export interface DayScheduleSummary {
  legs: ItineraryLegAnalysis[];
  errorCount: number;
  warningCount: number;
  totalDistanceKm: number;
  totalTravelMinutes: number;
}

const TIGHT_BUFFER_MINUTES = 10;
const SUGGESTED_BUFFER_MINUTES = 10;
const LONG_INTERPROVINCE_DISTANCE_KM = 100;

export function parseTimeToMinutes(raw?: string | null): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatDurationVietnamese(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) return `${rounded} phút`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`;
}

function roundUpTo5Minutes(minutes: number): number {
  return Math.ceil(minutes / 5) * 5;
}

function buildSuggestedShift(
  anchorMinutes: number,
  travelMinutes: number,
  nextItem: ItineraryItemResponse
): SuggestedShift | null {
  const proposedStart = roundUpTo5Minutes(
    anchorMinutes + travelMinutes + SUGGESTED_BUFFER_MINUTES
  );
  if (proposedStart > 23 * 60 + 50) return null;

  const existingStart = parseTimeToMinutes(nextItem.startTime);
  const existingEnd = parseTimeToMinutes(nextItem.endTime);

  let nextEndTime: string | null = null;
  if (existingStart !== null && existingEnd !== null && existingEnd >= existingStart) {
    const visitDuration = existingEnd - existingStart;
    nextEndTime = formatMinutesToTime(proposedStart + visitDuration);
  }

  return {
    nextStartTime: formatMinutesToTime(proposedStart),
    nextEndTime,
  };
}

/**
 * Phân tích toàn bộ các chặng nối tiếp nhau trong 1 ngày:
 * - Khoảng cách & thời gian di chuyển (ưu tiên OSRM thực tế, fallback Haversine 30 km/h)
 * - Trùng giờ tham quan / giờ bị đảo ngược
 * - Thiếu thời gian di chuyển hoặc khoảng đệm quá sát (< 10 phút)
 */
export function analyzeDaySchedule(
  dayItems: ItineraryItemResponse[],
  roadLegsByKey?: Record<string, RoadLeg>
): DayScheduleSummary {
  const legs: ItineraryLegAnalysis[] = [];
  let errorCount = 0;
  let warningCount = 0;
  let totalDistanceKm = 0;
  let totalTravelMinutes = 0;

  for (let i = 0; i + 1 < dayItems.length; i++) {
    const prev = dayItems[i];
    const next = dayItems[i + 1];

    const startCoord = [prev.place.latitude, prev.place.longitude];
    const endCoord = [next.place.latitude, next.place.longitude];
    const hasCoordinates = isRoutePoint(startCoord) && isRoutePoint(endCoord);

    let distanceKm: number | null = null;
    let travelMinutes: number | null = null;
    let isEstimated = false;

    if (hasCoordinates) {
      const key = buildRoadLegKey(
        formatCoordKey(startCoord[0], startCoord[1]),
        formatCoordKey(endCoord[0], endCoord[1])
      );
      const osrmLeg = roadLegsByKey?.[key];
      if (osrmLeg) {
        distanceKm = Math.round((osrmLeg.distanceMeters / 1000) * 10) / 10;
        travelMinutes =
          osrmLeg.durationSeconds > 0
            ? Math.max(1, Math.round(osrmLeg.durationSeconds / 60))
            : 0;
        isEstimated = false;
      } else {
        const straightMeters = haversineDistanceMeters(startCoord, endCoord);
        distanceKm = Math.round((straightMeters / 1000) * 10) / 10;
        travelMinutes = estimateFallbackTravelMinutes(straightMeters);
        isEstimated = true;
      }

      totalDistanceKm += distanceKm;
      totalTravelMinutes += travelMinutes;
    }

    const prevStart = parseTimeToMinutes(prev.startTime);
    const prevEnd = parseTimeToMinutes(prev.endTime);
    const nextStart = parseTimeToMinutes(next.startTime);

    let severity: LegConflictSeverity = 'ok';
    let kind: LegConflictKind = 'ok';
    let headline: string | null = null;
    let detail: string | null = null;
    let gapMinutes: number | null = null;
    let suggestedShift: SuggestedShift | null = null;

    const effectiveTravel = travelMinutes ?? 0;

    if (prevEnd !== null && nextStart !== null) {
      gapMinutes = nextStart - prevEnd;
      if (gapMinutes < 0) {
        const overlap = Math.abs(gapMinutes);
        severity = 'error';
        kind = 'time_overlap';
        headline = `Trùng giờ ${formatDurationVietnamese(overlap)}`;
        detail =
          effectiveTravel > 0
            ? `Điểm trước kết thúc lúc ${prev.endTime}, sau giờ bắt đầu điểm kế (${next.startTime}) và chưa tính ${formatDurationVietnamese(effectiveTravel)} di chuyển.`
            : `Điểm trước kết thúc lúc ${prev.endTime}, sau giờ bắt đầu điểm kế (${next.startTime}).`;
        suggestedShift = buildSuggestedShift(prevEnd, effectiveTravel, next);
      } else if (effectiveTravel > 0 && gapMinutes < effectiveTravel) {
        const shortfall = effectiveTravel - gapMinutes;
        severity = 'error';
        kind = 'insufficient_travel_time';
        headline = `Thiếu ${formatDurationVietnamese(shortfall)} di chuyển`;
        detail = `Khoảng trống giữa 2 điểm là ${formatDurationVietnamese(gapMinutes)} (${prev.endTime} → ${next.startTime}), nhưng di chuyển cần ${isEstimated ? 'ước tính ' : ''}${formatDurationVietnamese(effectiveTravel)}.`;
        suggestedShift = buildSuggestedShift(prevEnd, effectiveTravel, next);
      } else if (
        effectiveTravel > 0 &&
        gapMinutes - effectiveTravel < TIGHT_BUFFER_MINUTES
      ) {
        const buffer = gapMinutes - effectiveTravel;
        severity = 'warning';
        kind = 'tight_buffer';
        headline =
          buffer === 0
            ? 'Không có thời gian dự phòng'
            : `Lịch sát giờ (dư ${buffer} phút)`;
        detail = `Di chuyển mất ${isEstimated ? 'ước tính ' : ''}${formatDurationVietnamese(effectiveTravel)} trong khoảng trống ${formatDurationVietnamese(gapMinutes)}. Nên chừa thêm 10–15 phút gửi xe và di chuyển bộ.`;
        suggestedShift = buildSuggestedShift(prevEnd, effectiveTravel, next);
      }
    } else if (prevStart !== null && nextStart !== null && nextStart < prevStart) {
      severity = 'error';
      kind = 'time_order_reversed';
      headline = 'Thứ tự giờ bị ngược';
      detail = `Điểm sau bắt đầu lúc ${next.startTime}, sớm hơn giờ bắt đầu điểm trước (${prev.startTime}).`;
      suggestedShift = buildSuggestedShift(prevStart + 30, effectiveTravel, next);
    }

    if (
      severity === 'ok' &&
      distanceKm !== null &&
      distanceKm >= LONG_INTERPROVINCE_DISTANCE_KM
    ) {
      severity = 'warning';
      kind = 'long_interprovince_leg';
      headline = `Chặng di chuyển xa (${distanceKm.toLocaleString('vi-VN', {
        maximumFractionDigits: 1,
      })} km)`;
      detail = `Hai địa điểm cách nhau hơn 100 km trong cùng một ngày${
        effectiveTravel > 0
          ? ` (khoảng ${formatDurationVietnamese(effectiveTravel)} di chuyển)`
          : ''
      } — hãy kiểm tra phương tiện liên tỉnh hoặc tách sang ngày kế tiếp.`;
    }

    if (severity === 'error') errorCount++;
    if (severity === 'warning') warningCount++;

    legs.push({
      fromItemId: prev.itemId,
      toItemId: next.itemId,
      hasCoordinates,
      distanceKm,
      travelMinutes,
      isEstimated,
      gapMinutes,
      severity,
      kind,
      headline,
      detail,
      suggestedShift,
    });
  }

  return {
    legs,
    errorCount,
    warningCount,
    totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
    totalTravelMinutes,
  };
}
