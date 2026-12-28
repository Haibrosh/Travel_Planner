import type { TripResponse } from '@/types/trip';
import type { ItineraryItemResponse } from '@/services/itinerary.service';
import type { BudgetSummaryDto } from '@/services/budget.service';
import type { CollaboratorDto } from '@/services/collaborator.service';
import type { ChecklistItemDto } from '@/services/checklist.service';
import { DEFAULT_DESTINATIONS } from '@/mocks/exploreData';
import { CATEGORY_LABEL_MAP, normalizeCategoryCode } from '@/services/explore.service';
import { analyzeDaySchedule } from '@/utils/itinerarySchedule';
import { parseLocalDateString } from '@/utils/dateTime';

export interface WrappedHighlightStop {
  order: number;
  dayNumber: number;
  name: string;
  categoryLabel: string;
  rating: number | null;
}

export interface WrappedCategoryBreakdown {
  code: string;
  label: string;
  count: number;
  sharePercent: number;
}

export interface TripWrappedStats {
  tripName: string;
  destinationDisplay: string;
  dateRangeDisplay: string;
  totalDays: number;
  totalStops: number;
  estimatedDistanceKm: number;
  memberNames: string[];
  memberCount: number;
  totalSpent: number;
  totalBudget: number;
  checklistCompleted: number;
  checklistTotal: number;
  personaTitle: string;
  personaSubtitle: string;
  busiestDayLabel: string | null;
  highlightStops: WrappedHighlightStop[];
  categoryBreakdown: WrappedCategoryBreakdown[];
  defaultCoverUrl: string;
  placePhotoCoverUrl: string | null;
}

const PROVINCE_SCENIC_COVERS: Record<string, string> = {
  '37': '/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg',
  '48': '/images/landing/golden-bridge-da-nang-i.jpg',
  '79': '/images/landing/saigon-skyline-night-view.jpg',
  '91': '/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg',
  '77': '/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg',
  '56': '/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg',
  '22': '/images/landing/ha-long-bay-vietnam-view-from-above.jpg',
  '46': '/images/landing/lanterns-in-hoi-an-vietnam-25708206924.jpg',
};

const FALLBACK_LOCAL_COVERS = [
  '/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg',
  '/images/landing/golden-bridge-da-nang-i.jpg',
  '/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg',
  '/images/landing/ha-long-bay-vietnam-view-from-above.jpg',
  '/images/landing/lanterns-in-hoi-an-vietnam-25708206924.jpg',
  '/images/landing/saigon-skyline-night-view.jpg',
];

function formatShortViDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-');
    if (y && m && d) return `${d}/${m}/${y}`;
    return dateStr;
  } catch {
    return dateStr;
  }
}

export function formatCompactVnd(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  if (safe >= 1_000_000) {
    const millions = safe / 1_000_000;
    const formatted = millions.toLocaleString('vi-VN', {
      minimumFractionDigits: millions % 1 === 0 ? 0 : 1,
      maximumFractionDigits: 2,
    });
    return `${formatted} tr đ`;
  }
  if (safe >= 1_000) {
    return `${Math.round(safe / 1_000).toLocaleString('vi-VN')}k đ`;
  }
  return `${safe.toLocaleString('vi-VN')} đ`;
}

export function toCanvasSafeImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return FALLBACK_LOCAL_COVERS[0];
  if (trimmed.startsWith('/') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return trimmed;
    }
    if (parsed.protocol === 'https:') {
      return `/api/image-proxy?url=${encodeURIComponent(trimmed)}`;
    }
  } catch {
    // Fallback sang ảnh nội bộ
  }
  return FALLBACK_LOCAL_COVERS[0];
}

function derivePersona(
  counts: Record<string, number>,
  totalStops: number,
  totalDays: number
): { title: string; subtitle: string } {
  if (totalStops === 0) {
    return {
      title: ' Bản phác thảo đầu tiên',
      subtitle: 'Hành trình sẵn sàng đón những điểm dừng chân mới',
    };
  }

  const foodAndCafe = (counts.restaurant ?? 0) + (counts.cafe ?? 0);
  const attractions = counts.attraction ?? 0;
  const hotels = counts.hotel ?? 0;
  const stopsPerDay = totalStops / Math.max(1, totalDays);

  if (foodAndCafe > 0 && foodAndCafe / totalStops >= 0.48) {
    return {
      title: 'Hành trình Ẩm thực & Quán xá',
      subtitle: 'Ưu tiên thưởng thức hương vị bản địa ở từng chặng dừng',
    };
  }
  if (stopsPerDay >= 4) {
    return {
      title: 'Nhà Thám hiểm Không mỏi',
      subtitle: `Nhịp độ sôi nổi với trung bình ${stopsPerDay.toFixed(1).replace('.', ',')} điểm ghé mỗi ngày`,
    };
  }
  if (hotels > 0 && stopsPerDay <= 2) {
    return {
      title: 'Chuyến đi Nghỉ dưỡng Thong dong',
      subtitle: 'Dành trọn không gian tận hưởng nhịp sống chậm rãi',
    };
  }
  if (attractions / totalStops >= 0.55) {
    return {
      title: 'Chuyến du ngoạn Danh thắng',
      subtitle: 'Theo dấu những tọa độ cảnh quan và văn hóa tiêu biểu',
    };
  }
  return {
    title: 'Hành trình Khám phá Cân bằng',
    subtitle: 'Kết hợp hài hòa giữa tham quan, ẩm thực và nghỉ ngơi',
  };
}

export function computeTripWrappedStats(params: {
  trip: TripResponse;
  itineraryItems: ItineraryItemResponse[];
  budgetSummary?: BudgetSummaryDto | null;
  collaborators?: CollaboratorDto[] | null;
  checklistItems?: ChecklistItemDto[] | null;
}): TripWrappedStats {
  const {
    trip,
    itineraryItems,
    budgetSummary,
    collaborators,
    checklistItems,
  } = params;

  // 1. Số ngày chuyến đi
  let totalDays = 1;
  try {
    const s = parseLocalDateString(trip.startDate);
    const e = parseLocalDateString(trip.endDate);
    const diff = Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
    totalDays = Math.max(1, Math.min(60, diff));
  } catch {
    totalDays = 1;
  }

  const dateRangeDisplay =
    trip.startDate === trip.endDate
      ? formatShortViDate(trip.startDate)
      : `${formatShortViDate(trip.startDate)} – ${formatShortViDate(trip.endDate)}`;

  // 2. Gom nhóm điểm dừng theo ngày để tính tổng km & ngày sôi động nhất
  const scheduled = itineraryItems
    .filter((i) => i.dayNumber !== null && i.dayNumber > 0)
    .sort(
      (a, b) =>
        (a.dayNumber ?? 0) - (b.dayNumber ?? 0) ||
        a.positionIndex - b.positionIndex
    );

  const byDay = new Map<number, ItineraryItemResponse[]>();
  for (const item of scheduled) {
    const d = item.dayNumber as number;
    const list = byDay.get(d) ?? [];
    list.push(item);
    byDay.set(d, list);
  }

  let estimatedDistanceKm = 0;
  let busiestDayNum: number | null = null;
  let busiestDayStops = 0;

  for (const [dayNum, list] of byDay.entries()) {
    const analysis = analyzeDaySchedule(list);
    estimatedDistanceKm += analysis.totalDistanceKm;
    if (list.length > busiestDayStops) {
      busiestDayStops = list.length;
      busiestDayNum = dayNum;
    }
  }
  estimatedDistanceKm = Math.round(estimatedDistanceKm * 10) / 10;

  // 3. Điểm đến (ưu tiên danh sách đa tỉnh từ trip.destinations để tránh lặp tên tỉnh khi ghép chuỗi)
  const baseDestination =
    trip.destinationName ||
    DEFAULT_DESTINATIONS.find((d) => d.provinceCode === trip.provinceCode)
      ?.name ||
    (trip.provinceCode ? `Mã tỉnh #${trip.provinceCode}` : 'Việt Nam');

  const distinctDestinations: string[] = [];
  if (trip.destinations && trip.destinations.length > 0) {
    for (const dest of trip.destinations) {
      const cleanName = dest.name?.trim();
      if (
        cleanName &&
        !distinctDestinations.some(
          (existing) => existing.toLowerCase() === cleanName.toLowerCase()
        )
      ) {
        distinctDestinations.push(cleanName);
      }
    }
  } else if (baseDestination) {
    distinctDestinations.push(baseDestination);
  }
  for (const item of scheduled) {
    const placeDest = (item.place as { destinationName?: string }).destinationName?.trim();
    if (
      placeDest &&
      !distinctDestinations.some(
        (existing) => existing.toLowerCase() === placeDest.toLowerCase()
      )
    ) {
      distinctDestinations.push(placeDest);
    }
  }
  const destinationDisplay =
    distinctDestinations.length <= 2
      ? distinctDestinations.join(' · ')
      : `${distinctDestinations.slice(0, 2).join(' · ')} +${distinctDestinations.length - 2}`;

  // 4. Phân bổ danh mục & Phong cách chuyến đi
  const categoryCounts: Record<string, number> = {};
  for (const item of scheduled) {
    const code = normalizeCategoryCode(item.place.category);
    categoryCounts[code] = (categoryCounts[code] ?? 0) + 1;
  }

  const categoryBreakdown: WrappedCategoryBreakdown[] = Object.entries(
    categoryCounts
  )
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => ({
      code,
      label: CATEGORY_LABEL_MAP[code] || 'Khám phá',
      count,
      sharePercent:
        scheduled.length > 0 ? Math.round((count / scheduled.length) * 100) : 0,
    }));

  const persona = derivePersona(categoryCounts, scheduled.length, totalDays);

  // 5. Danh sách điểm dừng tiêu biểu (tối đa 5 điểm theo trình tự hành trình)
  const highlightStops: WrappedHighlightStop[] = scheduled
    .slice(0, 5)
    .map((item, idx) => ({
      order: idx + 1,
      dayNumber: item.dayNumber ?? 1,
      name: item.place.name,
      categoryLabel:
        CATEGORY_LABEL_MAP[normalizeCategoryCode(item.place.category)] ||
        item.place.subcategory ||
        'Điểm dừng',
      rating: item.place.rating,
    }));

  // 6. Thành viên tham gia
  const memberSet = new Set<string>();
  if (trip.ownerUsername) memberSet.add(trip.ownerUsername);
  for (const c of collaborators ?? []) {
    if (c.username) memberSet.add(c.username);
  }
  const memberNames = [...memberSet];

  // 7. Ảnh bìa mặc định nội bộ (100% không lỗi CORS) + ảnh thực của địa điểm nổi bật nếu có
  const codeKey = trip.provinceCode ? String(trip.provinceCode) : '';
  const defaultCoverUrl =
    (codeKey && PROVINCE_SCENIC_COVERS[codeKey]) ||
    FALLBACK_LOCAL_COVERS[
      Math.abs(Number(trip.tripId) || 0) % FALLBACK_LOCAL_COVERS.length
    ];

  const topPlaceWithPhoto = [...scheduled]
    .sort((a, b) => (b.place.rating ?? 0) - (a.place.rating ?? 0))
    .find((i) => Boolean(i.place.photoUrl && i.place.photoUrl.trim() !== ''));

  const placePhotoCoverUrl = topPlaceWithPhoto?.place.photoUrl
    ? toCanvasSafeImageUrl(topPlaceWithPhoto.place.photoUrl)
    : null;

  const checklistList = checklistItems ?? [];
  const checklistCompleted = checklistList.filter((i) => i.isCompleted).length;

  return {
    tripName: trip.name,
    destinationDisplay,
    dateRangeDisplay,
    totalDays,
    totalStops: scheduled.length,
    estimatedDistanceKm,
    memberNames,
    memberCount: Math.max(1, memberNames.length),
    totalSpent: budgetSummary?.totalSpent ?? 0,
    totalBudget: budgetSummary?.totalBudget ?? trip.budget ?? 0,
    checklistCompleted,
    checklistTotal: checklistList.length,
    personaTitle: persona.title.trim(),
    personaSubtitle: persona.subtitle,
    busiestDayLabel:
      busiestDayNum !== null && busiestDayStops > 0
        ? `Ngày ${busiestDayNum} (${busiestDayStops} điểm)`
        : null,
    highlightStops,
    categoryBreakdown,
    defaultCoverUrl,
    placePhotoCoverUrl,
  };
}
