'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  DndContext,
  DragOverlay,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  GripVertical,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type { OnlineMember, TripResponse } from '@/types/trip';
import type { Place as MapPlace } from '@/types/place';
import type { Place as ExplorePlace } from '@/types/explore';
import {
  sortItineraryItems,
  type ItineraryItemResponse,
} from '@/services/itinerary.service';
import TripMapLoader from '@/components/map/TripMapLoader';
import type { MapRouteGroup } from '@/components/map/TripRoute';
import { isRoutePoint, type RoutePoint } from '@/utils/osrmRoute';
import { buildGoogleMapsDayUrl } from '@/utils/googleMaps';
import { useOsrmRoadLegs } from '@/hooks/useRoadLegs';
import {
  analyzeDaySchedule,
  formatDurationVietnamese,
  type ItineraryLegAnalysis,
} from '@/utils/itinerarySchedule';
import { useDayWeatherForecasts } from '@/hooks/useWeather';
import {
  buildWeatherGridKey,
  resolveStopWeather,
  type StopWeatherSnapshot,
} from '@/services/weather.service';
import { StopWeatherBadge } from '@/components/trip-workspace/WeatherBadge';
import { ItineraryDayHeader } from '@/components/trip-workspace/ItineraryDayHeader';
import AiItineraryArchitectModal from '@/components/trip-workspace/AiItineraryArchitectModal';
import AiAuditAndPackModal from '@/components/trip-workspace/AiAuditAndPackModal';
import {
  MapPlaceInfoCard,
  type InspectedPlaceSummary,
} from '@/components/trips/workspace/MapPlaceInfoCard';
import DeleteConfirmModal from '@/components/modals/DeleteConfirmModal';
import { useTripUiStore } from '@/store/useTripUiStore';
import { useMapStore } from '@/store/useMapStore';
import { useMapHoverStore } from '@/store/useMapHoverStore';
import {
  useAddItineraryItemMutation,
  useDeleteItineraryItemMutation,
  useItineraryQuery,
  useOptimizeDayRouteMutation,
  useReorderItineraryMutation,
  useUpdateItineraryItemMutation,
} from '@/hooks/useItinerary';
import { useDestinations, useInfinitePlaces } from '@/hooks/usePlaces';
import { getDayColor } from '@/utils/dayColors';
import { getLocalDateInputValue, parseLocalDateString } from '@/utils/dateTime';
import {
  CATEGORY_LABEL_MAP,
  formatRatingLabel,
  getPlaceFallbackImage,
} from '@/services/explore.service';

interface ItineraryTabProps {
  trip: TripResponse;
  members: OnlineMember[];
  active: boolean;
}

const EMPTY_ITINERARY: ItineraryItemResponse[] = [];

const POOL_CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'attraction', label: 'Điểm tham quan' },
  { id: 'restaurant', label: 'Nhà hàng' },
  { id: 'cafe', label: 'Quán cà phê' },
  { id: 'hotel', label: 'Khách sạn' },
] as const;

const POOL_PAGE_SIZE = 12;

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthR = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * earthR * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function quantizeCoord(value: number): number {
  // Lưới ~0.01 độ (~1.1 km) giúp neo chính xác khu vực ven biển mà không refetch liên tục
  return Math.round(value * 100) / 100;
}

// Con trỏ nằm trong chip ngày thì ưu tiên chip, ngược lại dùng closestCenter cho thẻ
const collisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  return pointerHits.length > 0 ? pointerHits : closestCenter(args);
};

interface DroppableDayChipProps {
  dayNum: number;
  dateLabel: string;
  count: number;
  color: string; // màu của ngày, khớp marker và polyline trên bản đồ
  isSelected: boolean;
  onSelect: () => void;
}

function DroppableDayChip({
  dayNum,
  dateLabel,
  count,
  color,
  isSelected,
  onSelect,
}: DroppableDayChipProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `day-drop-${dayNum}`,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onSelect}
      style={
        isOver
          ? undefined
          : isSelected
            ? {
                borderColor: color,
                backgroundColor: `${color}14`,
                boxShadow: `inset 0 0 0 1px ${color}33`,
              }
            : undefined
      }
      className={`group flex min-w-[104px] flex-col items-start gap-1 rounded-xl border px-3.5 py-2 text-left transition-all cursor-pointer tabular-nums shrink-0 ${
        isOver
          ? 'ring-2 ring-[#E3919F] border-[#C84662] bg-[#FDF2F4] text-[#8E2840] scale-[1.02]'
          : isSelected
            ? 'text-zinc-900'
            : 'border-zinc-200/80 bg-zinc-50/70 text-zinc-700 hover:border-zinc-300 hover:bg-white'
      }`}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-tight">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span>Ngày {dayNum}</span>
        </span>
        {count > 0 ? (
          <span
            style={
              isSelected
                ? { backgroundColor: color, color: '#FFFFFF' }
                : { backgroundColor: `${color}1F`, color }
            }
            className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold tabular-nums"
          >
            {count}
          </span>
        ) : (
          <span className="h-4.5 min-w-4.5 inline-flex items-center justify-center rounded-full bg-zinc-200/70 px-1.5 text-[10px] font-bold text-zinc-500">
            0
          </span>
        )}
      </div>
      <span
        className={`text-[11px] font-medium leading-none truncate w-full ${
          isSelected ? 'text-zinc-700' : 'text-zinc-500'
        }`}
      >
        {dateLabel}
      </span>
    </button>
  );
}

interface SortableItineraryCardProps {
  item: ItineraryItemResponse;
  idx: number;
  color: string; // màu của ngày, khớp marker trên bản đồ
  activeDayNum: number;
  daysList: { dayNum: number; dateLabel: string; rawDate: string }[];
  isSelected: boolean;
  isSavingUpdate: boolean;
  stopWeather?: StopWeatherSnapshot | null;
  isPhotoFailed?: boolean;
  onPhotoError?: (url?: string | null) => void;
  onSelectPlace: (placeId: string) => void;
  onInspectPlace: (place: InspectedPlaceSummary) => void;
  onHoverPlace: (placeId: string | null) => void;
  onDelete: (itemId: number, placeId: number, placeName?: string) => void;
  onSaveMeta: (
    itemId: number,
    payload: { startTime: string | null; endTime: string | null; note: string }
  ) => void;
  onMoveToDay: (item: ItineraryItemResponse, targetDayNum: number) => void;
}

function SortableItineraryCard({
  item,
  idx,
  color,
  activeDayNum,
  daysList,
  isSelected,
  isSavingUpdate,
  stopWeather = null,
  isPhotoFailed = false,
  onPhotoError,
  onSelectPlace,
  onInspectPlace,
  onHoverPlace,
  onDelete,
  onSaveMeta,
  onMoveToDay,
}: SortableItineraryCardProps) {
  const { place } = item;
  const fallbackImg = getPlaceFallbackImage(place.category, place.placeId);
  const resolvedImgSrc =
    !place.photoUrl || isPhotoFailed ? fallbackImg : place.photoUrl;
  const hasRating =
    place.rating !== null &&
    place.rating !== undefined &&
    !Number.isNaN(Number(place.rating));

  const [isEditing, setIsEditing] = useState(false);
  const [draftStart, setDraftStart] = useState(item.startTime ?? '');
  const [draftEnd, setDraftEnd] = useState(item.endTime ?? '');
  const [draftNote, setDraftNote] = useState(item.note ?? '');
  const [timeError, setTimeError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), 1400);
    return () => clearTimeout(timer);
  }, [justSaved]);

  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.itemId });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 40 : undefined,
  };

  const formattedTimeBadge =
    item.startTime && item.endTime
      ? `${item.startTime} – ${item.endTime}`
      : item.startTime
        ? `Từ ${item.startTime}`
        : item.endTime
          ? `Đến ${item.endTime}`
          : null;

  const handleOpenEditor = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraftStart(item.startTime ?? '');
    setDraftEnd(item.endTime ?? '');
    setDraftNote(item.note ?? '');
    setTimeError(null);
    setIsEditing(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const cleanStart = draftStart.trim() || null;
    const cleanEnd = draftEnd.trim() || null;

    if (cleanStart && cleanEnd && cleanEnd < cleanStart) {
      setTimeError('Giờ kết thúc phải lớn hơn hoặc bằng giờ bắt đầu');
      return;
    }

    setTimeError(null);
    onSaveMeta(item.itemId, {
      startTime: cleanStart,
      endTime: cleanEnd,
      note: draftNote.trim(),
    });
    setIsEditing(false);
    setJustSaved(true);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      id={`workspace-itinerary-card-${place.placeId}`}
      onClick={() => {
        onSelectPlace(String(place.placeId));
        onInspectPlace({
          placeId: place.placeId,
          name: place.name,
          category: place.category,
          subcategory: place.subcategory,
          address: place.address,
          rating: place.rating,
          reviewCount: place.reviewCount,
          photoUrl: place.photoUrl,
          description: place.description,
          latitude: place.latitude,
          longitude: place.longitude,
        });
      }}
      onMouseEnter={() => onHoverPlace(String(place.placeId))}
      onMouseLeave={() => onHoverPlace(null)}
      className={`group relative flex items-start gap-2.5 rounded-2xl border p-3.5 transition-all cursor-pointer ${
        isDragging
          ? 'border-[#C84662]/70 bg-[#FDF2F4]/30 opacity-40'
          : justSaved
            ? 'border-[#1F7A63] bg-[#BBDDCE]/35 ring-2 ring-[#BBDDCE]/80'
            : isSelected
              ? 'border-[#C84662] bg-[#FDF2F4]/40 shadow-xs'
              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-md hover:-translate-y-0.5'
      }`}
    >
      {/* Tay nắm kéo thả (@dnd-kit) */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        aria-label="Kéo thả để đổi vị trí địa điểm"
        title="Kéo thả để đổi thứ tự hoặc thả vào chip Ngày phía trên"
        className="mt-1.5 shrink-0 cursor-grab touch-none select-none [-webkit-touch-callout:none] rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      {/* Số thứ tự khớp với Marker trên bản đồ */}
      <div
        style={{ backgroundColor: color }}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-2xs mt-0.5 tabular-nums"
      >
        {idx + 1}
      </div>

      {/* Ảnh địa điểm */}
      <div className="h-12 w-12 sm:h-16 sm:w-16 shrink-0 overflow-hidden rounded-xl bg-zinc-100 select-none">
        <img
          src={resolvedImgSrc}
          alt={place.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={(e) => {
            onPhotoError?.(place.photoUrl);
            if (e.currentTarget.src !== fallbackImg) {
              e.currentTarget.src = fallbackImg;
            }
          }}
          className="h-full w-full object-cover select-none"
        />
      </div>

      {/* Thông tin địa điểm + Giờ tham quan + Ghi chú */}
      <div className="flex-1 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5">
          <div className="flex items-start sm:items-center gap-1.5 min-w-0">
            <h4 className="text-xs font-extrabold text-zinc-900 line-clamp-2 sm:line-clamp-none sm:truncate leading-snug">
              {place.name}
            </h4>
            {justSaved && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-[#BBDDCE]/45 px-2 py-0.5 text-[10px] font-bold text-[#1F7A63] animate-in fade-in duration-150">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
                Đã lưu
              </span>
            )}
          </div>

          <div
            className="flex items-center justify-end sm:justify-start gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Đổi ngày nhanh */}
            {daysList.length > 1 && (
              <div className="relative flex items-center">
                <CalendarDays className="w-3 h-3 text-zinc-400 absolute left-1.5 pointer-events-none" />
                <select
                  aria-label="Chuyển sang ngày khác"
                  title="Chuyển địa điểm sang ngày khác"
                  value={activeDayNum}
                  onChange={(e) => {
                    const targetDay = Number(e.target.value);
                    if (targetDay !== activeDayNum) {
                      onMoveToDay(item, targetDay);
                    }
                  }}
                  className="rounded-lg border border-zinc-200 bg-zinc-50 pl-5 pr-1.5 py-1 text-[10px] font-bold text-zinc-600 hover:border-zinc-400 focus:border-zinc-500 focus:outline-none cursor-pointer tabular-nums"
                >
                  {daysList.map((d) => (
                    <option key={d.dayNum} value={d.dayNum}>
                      Ngày {d.dayNum}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Nút mở form chỉnh sửa giờ & ghi chú */}
            <button
              type="button"
              title="Chỉnh sửa giờ tham quan & ghi chú"
              onClick={handleOpenEditor}
              className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                isEditing
                  ? 'bg-zinc-100 text-zinc-900'
                  : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>

            {/* Nút xóa */}
            <button
              type="button"
              title="Xóa địa điểm khỏi ngày này"
              onClick={() => onDelete(item.itemId, place.placeId, place.name)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Hàng badge Danh mục, Đánh giá và Giờ tham quan */}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-md bg-[#FDF2F4] px-2 py-0.5 font-bold text-[#C84662]">
            {CATEGORY_LABEL_MAP[place.category] ||
              place.subcategory ||
              'Điểm tham quan'}
          </span>

          {hasRating ? (
            <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 tabular-nums">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              {formatRatingLabel(place.rating)}
            </span>
          ) : (
            <span className="text-[10px] font-medium text-zinc-400">
              Chưa có đánh giá
            </span>
          )}

          {formattedTimeBadge ? (
            <button
              type="button"
              onClick={handleOpenEditor}
              title="Bấm để sửa giờ tham quan"
              className="inline-flex items-center gap-1 rounded-md border border-[#F5D0D6] bg-[#FDF2F4]/70 px-2 py-0.5 text-[11px] font-bold text-[#AD354F] hover:bg-[#F5D0D6]/50 transition-colors cursor-pointer tabular-nums"
            >
              <Clock className="w-3 h-3 text-[#C84662]" />
              <span>{formattedTimeBadge}</span>
            </button>
          ) : (
            !isEditing && (
              <button
                type="button"
                onClick={handleOpenEditor}
                className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-500 hover:border-[#E3919F] hover:text-[#AD354F] transition-colors cursor-pointer"
              >
                <Clock className="w-2.5 h-2.5" />
                <span>+ Giờ tham quan</span>
              </button>
            )
          )}

          <StopWeatherBadge snapshot={stopWeather} />
        </div>

        {place.address && (
          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-zinc-500 truncate">
            <MapPin className="w-3 h-3 text-[#C84662] shrink-0" />
            <span className="truncate">{place.address}</span>
          </p>
        )}

        {/* Hiển thị ghi chú hiện tại hoặc nút thêm ghi chú nhanh */}
        {!isEditing && (
          <div className="mt-2">
            {item.note ? (
              <div
                onClick={handleOpenEditor}
                title="Bấm để chỉnh sửa ghi chú"
                className="flex items-start gap-1.5 rounded-xl border border-amber-200/70 bg-amber-50/50 px-2.5 py-1.5 text-[11px] text-zinc-700 hover:border-amber-300 transition-colors"
              >
                <StickyNote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span className="line-clamp-2 break-words">{item.note}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenEditor}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-[#AD354F] transition-colors cursor-pointer"
              >
                <StickyNote className="w-3 h-3" />
                <span>+ Thêm ghi chú cho địa điểm này</span>
              </button>
            )}
          </div>
        )}

        {/* Form inline chỉnh sửa Giờ tham quan (startTime, endTime) & Ghi chú (note) */}
        {isEditing && (
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="mt-3 space-y-2.5 rounded-xl border border-[#F5D0D6] bg-[#FDF2F4]/30 p-3"
          >
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                  <Clock className="h-3 w-3 text-[#C84662]" />
                  Giờ bắt đầu
                </label>
                <input
                  type="time"
                  value={draftStart}
                  onChange={(e) => {
                    setDraftStart(e.target.value);
                    setTimeError(null);
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 tabular-nums focus:border-[#C84662] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                  <Clock className="h-3 w-3 text-[#C84662]" />
                  Giờ kết thúc
                </label>
                <input
                  type="time"
                  value={draftEnd}
                  onChange={(e) => {
                    setDraftEnd(e.target.value);
                    setTimeError(null);
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 tabular-nums focus:border-[#C84662] focus:outline-none"
                />
              </div>
            </div>

            {timeError && (
              <p className="flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{timeError}</span>
              </p>
            )}

            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                <StickyNote className="h-3 w-3 text-[#C84662]" />
                Ghi chú tham quan
              </label>
              <input
                type="text"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setIsEditing(false);
                  }
                }}
                placeholder="VD: Mua vé online trước, mang áo khoác nhẹ, thử món đặc sản..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-[#C84662] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setDraftStart('');
                  setDraftEnd('');
                  setTimeError(null);
                }}
                className="text-[11px] font-semibold text-zinc-500 hover:text-rose-600 cursor-pointer"
              >
                Xóa giờ
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingUpdate}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#C84662] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#8E2840] disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-3 w-3" />
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ItineraryTab({ trip, members, active }: ItineraryTabProps) {
  const selectedDayNumber = useTripUiStore((s) => s.selectedDayNumber);
  const setSelectedDayNumber = useTripUiStore((s) => s.setSelectedDayNumber);
  const itineraryView = useTripUiStore((s) => s.itineraryView);
  const setItineraryView = useTripUiStore((s) => s.setItineraryView);
  const selectedPlaceId = useMapStore((s) => s.selectedPlaceId);
  const setSelectedPlaceId = useMapStore((s) => s.setSelectedPlaceId);
  const setHoveredPlaceId = useMapHoverStore((s) => s.setHoveredPlaceId);

  // State bộ lọc cho Pool địa điểm trong Workspace, lọc bản đồ & Toast tối ưu lộ trình
  const [poolSearch, setPoolSearch] = useState('');
  const [debouncedPoolSearch, setDebouncedPoolSearch] = useState('');
  const [poolCategory, setPoolCategory] = useState<string>('all');
  const [poolProvince, setPoolProvince] = useState<string>(
    () => trip.provinceCode || 'ALL'
  );
  const [poolScopeMode, setPoolScopeMode] = useState<'auto' | 'province'>('auto');
  const [activeDragItemId, setActiveDragItemId] = useState<number | null>(null);
  const [failedPhotoUrls, setFailedPhotoUrls] = useState<Record<string, boolean>>({});
  const [isFilteredByMap, setIsFilteredByMap] = useState<boolean>(true);
  const [isAiArchitectOpen, setIsAiArchitectOpen] = useState<boolean>(false);
  const [isAiAuditOpen, setIsAiAuditOpen] = useState<boolean>(false);
  const [inspectedPlace, setInspectedPlace] = useState<InspectedPlaceSummary | null>(null);
  const dayScrollRef = useRef<HTMLDivElement | null>(null);
  const [pendingDeletePlace, setPendingDeletePlace] = useState<{
    itemId: number;
    placeId: number;
    placeName: string;
  } | null>(null);

  const handlePhotoError = (url?: string | null) => {
    const trimmed = url?.trim();
    if (!trimmed) return;
    setFailedPhotoUrls((prev) => (prev[trimmed] ? prev : { ...prev, [trimmed]: true }));
  };
  const [optimizeToast, setOptimizeToast] = useState<{
    type: 'success' | 'error';
    message: string;
    subMessage?: string;
  } | null>(null);

  useEffect(() => {
    if (!optimizeToast) return;
    const timer = setTimeout(() => setOptimizeToast(null), 4500);
    return () => clearTimeout(timer);
  }, [optimizeToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPoolSearch(poolSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [poolSearch]);

  // Cảm biến kéo thả dnd-kit: MouseSensor cho Desktop + TouchSensor (nhấn giữ 200ms) cho Mobile không cản cuộn trang
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Sinh danh sách các ngày trong chuyến đi
  const daysList = useMemo(() => {
    try {
      const start = parseLocalDateString(trip.startDate);
      const end = parseLocalDateString(trip.endDate);
      const days: { dayNum: number; dateLabel: string; rawDate: string }[] = [];
      const current = new Date(start);

      let dayNum = 1;
      while (current <= end && dayNum <= 30) {
        const dStr = current
          .toLocaleDateString('vi-VN', {
            weekday: 'short',
            day: '2-digit',
            month: '2-digit',
          })
          .replace(/^Th\s*/i, 'T')
          .replace(/^Thứ\s*/i, 'T');
        days.push({
          dayNum,
          dateLabel: dStr,
          rawDate: getLocalDateInputValue(current),
        });
        current.setDate(current.getDate() + 1);
        dayNum++;
      }
      return days.length > 0
        ? days
        : [{ dayNum: 1, dateLabel: trip.startDate, rawDate: trip.startDate }];
    } catch {
      return [{ dayNum: 1, dateLabel: trip.startDate, rawDate: trip.startDate }];
    }
  }, [trip.startDate, trip.endDate]);

  // Đảm bảo selectedDayNumber luôn nằm trong phạm vi ngày hợp lệ của chuyến đi
  const activeDay = useMemo(() => {
    return (
      daysList.find((d) => d.dayNum === selectedDayNumber) ??
      daysList[0] ?? { dayNum: 1, dateLabel: trip.startDate, rawDate: trip.startDate }
    );
  }, [daysList, selectedDayNumber, trip.startDate]);

  const activeDayNum = activeDay.dayNum;
  const activeDayColor = getDayColor(activeDayNum);

  // Click marker trên bản đồ -> cuộn tới thẻ tương ứng trong danh sách
  useEffect(() => {
    if (selectedPlaceId == null || !active) return;
    const card = document.getElementById(`workspace-itinerary-card-${selectedPlaceId}`);
    if (card?.getClientRects().length) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [active, itineraryView, selectedPlaceId]);

  // 1. Gọi React Query lấy danh sách lịch trình của chuyến đi & các mutation Optimistic Update
  const { data: itineraryItems = EMPTY_ITINERARY, isLoading: isItineraryLoading } = useItineraryQuery(
    trip.tripId
  );
  const addItemMutation = useAddItineraryItemMutation(trip.tripId);
  const deleteItemMutation = useDeleteItineraryItemMutation(trip.tripId);
  const updateItemMutation = useUpdateItineraryItemMutation(trip.tripId);
  const reorderMutation = useReorderItineraryMutation(trip.tripId);
  const optimizeRouteMutation = useOptimizeDayRouteMutation(trip.tripId);

  // Danh sách các tỉnh trong hành trình (hỗ trợ cả đơn tỉnh & liên tỉnh)
  const tripProvinceTabs = useMemo(() => {
    if (trip.destinations && trip.destinations.length > 0) {
      return trip.destinations.map((d) => ({
        provinceCode: d.provinceCode,
        name: d.name,
      }));
    }
    if (trip.provinceCode) {
      return [
        {
          provinceCode: trip.provinceCode,
          name: trip.destinationName || `Mã tỉnh #${trip.provinceCode}`,
        },
      ];
    }
    return [];
  }, [trip.destinations, trip.provinceCode, trip.destinationName]);

  const effectivePoolProvince = useMemo(() => {
    if (poolProvince === 'ALL') return 'ALL';
    if (tripProvinceTabs.some((p) => p.provinceCode === poolProvince)) {
      return poolProvince;
    }
    return tripProvinceTabs[0]?.provinceCode ?? 'ALL';
  }, [poolProvince, tripProvinceTabs]);

  // Lấy danh sách tỉnh để căn tâm bản đồ mặc định theo đúng tỉnh chuyến đi khi trip chưa có điểm nào
  const { data: destinationsList } = useDestinations();
  const tripDefaultMapCenter = useMemo<[number, number] | undefined>(() => {
    const targetCode = trip.provinceCode || tripProvinceTabs[0]?.provinceCode;
    if (!targetCode || !destinationsList || destinationsList.length === 0) {
      return undefined;
    }
    const matched = destinationsList.find((d) => d.provinceCode === targetCode);
    if (
      matched &&
      matched.centerLat !== undefined &&
      matched.centerLng !== undefined &&
      Number.isFinite(matched.centerLat) &&
      Number.isFinite(matched.centerLng)
    ) {
      return [matched.centerLat, matched.centerLng];
    }
    return undefined;
  }, [trip.provinceCode, tripProvinceTabs, destinationsList]);

  // Tách danh sách theo ngày đang chọn
  const dayItems = useMemo(
    () =>
      itineraryItems
        .filter((item) => item.dayNumber === activeDayNum)
        .sort((a, b) => a.positionIndex - b.positionIndex),
    [itineraryItems, activeDayNum]
  );

  // Tâm cụm địa điểm cho Phương án 1 (ưu tiên Ngày đang chọn; nếu trống thì tham chiếu mềm ngày gần nhất)
  const dayAnchor = useMemo(() => {
    const activeCoords = dayItems
      .map((item) => [item.place.latitude, item.place.longitude] as const)
      .filter((c): c is readonly [number, number] => isRoutePoint([c[0], c[1]]));

    if (activeCoords.length > 0) {
      const meanLat =
        activeCoords.reduce((sum, c) => sum + c[0], 0) / activeCoords.length;
      const meanLon =
        activeCoords.reduce((sum, c) => sum + c[1], 0) / activeCoords.length;
      let maxSpread = 0;
      for (const c of activeCoords) {
        const dist = haversineMeters(meanLat, meanLon, c[0], c[1]);
        if (dist > maxSpread) maxSpread = dist;
      }
      const radiusMeters = Math.min(
        35000,
        Math.max(15000, Math.ceil((maxSpread + 12000) / 2000) * 2000)
      );
      return {
        lat: quantizeCoord(meanLat),
        lon: quantizeCoord(meanLon),
        radiusMeters,
        label: `Quanh Ngày ${activeDayNum}`,
        isFallbackPrevDay: false,
      };
    }

    const scheduledWithCoords = itineraryItems
      .filter(
        (item) =>
          item.dayNumber !== null &&
          item.dayNumber > 0 &&
          isRoutePoint([item.place.latitude, item.place.longitude])
      );

    if (scheduledWithCoords.length === 0) return null;

    const earlier = scheduledWithCoords
      .filter((item) => (item.dayNumber ?? 0) < activeDayNum)
      .sort(
        (a, b) =>
          (b.dayNumber ?? 0) - (a.dayNumber ?? 0) ||
          b.positionIndex - a.positionIndex
      );

    const referenceItem =
      earlier[0] ??
      scheduledWithCoords
        .filter((item) => (item.dayNumber ?? 0) > activeDayNum)
        .sort(
          (a, b) =>
            (a.dayNumber ?? 0) - (b.dayNumber ?? 0) ||
            a.positionIndex - b.positionIndex
        )[0];

    if (!referenceItem || referenceItem.dayNumber === null) return null;

    return {
      lat: quantizeCoord(referenceItem.place.latitude as number),
      lon: quantizeCoord(referenceItem.place.longitude as number),
      radiusMeters: 18000,
      label: `Quanh Ngày ${referenceItem.dayNumber}`,
      isFallbackPrevDay: true,
    };
  }, [dayItems, itineraryItems, activeDayNum]);

  const effectivePoolScope: 'day' | 'province' = useMemo(() => {
    if (poolScopeMode === 'province') return 'province';
    return dayAnchor ? 'day' : 'province';
  }, [poolScopeMode, dayAnchor]);

  // Chốt snapshot excludeIds khi đổi bộ lọc/ngày/phạm vi để bấm + không làm nhảy danh sách dưới chuột
  const itineraryItemsRef = useRef(itineraryItems);
  useEffect(() => {
    itineraryItemsRef.current = itineraryItems;
  }, [itineraryItems]);

  const dayAnchorLat = dayAnchor?.lat ?? null;
  const dayAnchorLon = dayAnchor?.lon ?? null;
  const dayAnchorRadius = dayAnchor?.radiusMeters ?? null;

  const excludeSnapshotKey = `${activeDayNum}|${effectivePoolScope}|${effectivePoolProvince}|${poolCategory}|${debouncedPoolSearch}|${dayAnchorLat}|${dayAnchorLon}`;

  const [stabilizedExcludeIds, setStabilizedExcludeIds] = useState<number[]>([]);
  const lastExcludeKeyRef = useRef<string>('');

  useEffect(() => {
    if (lastExcludeKeyRef.current === excludeSnapshotKey) return;
    lastExcludeKeyRef.current = excludeSnapshotKey;
    const ids = Array.from(
      new Set(
        itineraryItemsRef.current
          .map((item) => Number(item.place.placeId))
          .filter((id) => Number.isFinite(id) && id > 0)
      )
    ).sort((a, b) => a - b);
    setStabilizedExcludeIds(ids);
  }, [excludeSnapshotKey]);

  const hasPoolSearchQuery = debouncedPoolSearch.trim().length > 0;
  const shouldWidenSearchToProvince =
    hasPoolSearchQuery &&
    effectivePoolScope === 'day' &&
    Boolean(dayAnchor?.isFallbackPrevDay);

  const poolQueryParams = useMemo(() => {
    const base = {
      q: hasPoolSearchQuery ? debouncedPoolSearch.trim() : undefined,
      category: poolCategory,
      sort: 'popular',
      // Khi người dùng chủ động gõ tìm kiếm, không loại trừ địa điểm đã thêm ở ngày khác
      excludeIds:
        !hasPoolSearchQuery && stabilizedExcludeIds.length > 0
          ? stabilizedExcludeIds
          : undefined,
    };

    if (
      !shouldWidenSearchToProvince &&
      effectivePoolScope === 'day' &&
      dayAnchorLat !== null &&
      dayAnchorLon !== null
    ) {
      return {
        ...base,
        nearLat: dayAnchorLat,
        nearLon: dayAnchorLon,
        radiusMeters: dayAnchorRadius ?? 15000,
      };
    }

    return {
      ...base,
      destinationId:
        effectivePoolProvince === 'ALL' ? undefined : effectivePoolProvince,
    };
  }, [
    hasPoolSearchQuery,
    shouldWidenSearchToProvince,
    debouncedPoolSearch,
    poolCategory,
    stabilizedExcludeIds,
    effectivePoolScope,
    dayAnchorLat,
    dayAnchorLon,
    dayAnchorRadius,
    effectivePoolProvince,
  ]);

  // 2. Lấy danh sách địa điểm gợi ý hỗ trợ "Xem thêm" (infinite query + AbortSignal)
  const {
    data: poolInfiniteData,
    isLoading: isPoolLoading,
    isFetching: isPoolFetching,
    hasNextPage: hasMorePoolPlaces,
    isFetchingNextPage: isLoadingMorePool,
    fetchNextPage: fetchMorePoolPlaces,
  } = useInfinitePlaces(poolQueryParams, POOL_PAGE_SIZE);

  const poolPlaces = useMemo(() => {
    const pages = poolInfiniteData?.pages ?? [];
    const seen = new Set<number>();
    const result: ExplorePlace[] = [];
    const guardByRadius =
      !shouldWidenSearchToProvince &&
      effectivePoolScope === 'day' &&
      dayAnchorLat !== null &&
      dayAnchorLon !== null;
    const maxAllowedMeters = (dayAnchorRadius ?? 15000) * 1.15;

    for (const page of pages) {
      for (const place of page.content) {
        const pid = Number(place.placeId);
        if (seen.has(pid)) continue;
        if (
          guardByRadius &&
          isRoutePoint([place.latitude, place.longitude]) &&
          haversineMeters(
            dayAnchorLat,
            dayAnchorLon,
            place.latitude as number,
            place.longitude as number
          ) > maxAllowedMeters
        ) {
          continue;
        }
        seen.add(pid);
        result.push(place);
      }
    }
    return result;
  }, [
    poolInfiniteData,
    shouldWidenSearchToProvince,
    effectivePoolScope,
    dayAnchorLat,
    dayAnchorLon,
    dayAnchorRadius,
  ]);

  // Bản đồ placeId -> danh sách các ngày khác đã chứa địa điểm (O(1) khi render thẻ Pool)
  const otherDaysByPlaceId = useMemo(() => {
    const map = new Map<number, number[]>();
    for (const item of itineraryItems) {
      if (item.dayNumber === null || item.dayNumber <= 0 || item.dayNumber === activeDayNum) {
        continue;
      }
      const pid = Number(item.place.placeId);
      if (!Number.isFinite(pid)) continue;
      const existing = map.get(pid);
      if (!existing) {
        map.set(pid, [item.dayNumber]);
      } else if (!existing.includes(item.dayNumber)) {
        existing.push(item.dayNumber);
      }
    }
    for (const days of map.values()) {
      days.sort((a, b) => a - b);
    }
    return map;
  }, [itineraryItems, activeDayNum]);

  const totalPoolCount =
    poolInfiniteData?.pages?.[0]?.totalElements ?? poolPlaces.length;

  // Dữ liệu dẫn đường Google Maps 1 chạm cho ngày đang chọn
  const googleMapsRoute = useMemo(
    () => buildGoogleMapsDayUrl(dayItems),
    [dayItems]
  );

  // Dùng chung cache React Query ['osrm-driving', points] với bản đồ để tính thời gian di chuyển từng chặng
  const activeDayCoords = useMemo<RoutePoint[]>(() => {
    const pts: RoutePoint[] = [];
    for (const item of dayItems) {
      const coord = [item.place.latitude, item.place.longitude];
      if (isRoutePoint(coord)) pts.push(coord);
    }
    return pts;
  }, [dayItems]);

  const { data: activeDayRoadLegs } = useOsrmRoadLegs(activeDayCoords, {
    enabled: active && activeDayCoords.length >= 2,
  });

  // Phân tích xung đột giờ & thời gian di chuyển giữa các địa điểm liên tiếp trong ngày
  const daySchedule = useMemo(
    () => analyzeDaySchedule(dayItems, activeDayRoadLegs),
    [dayItems, activeDayRoadLegs]
  );

  // Dự báo thời tiết theo tọa độ từng địa điểm và ngày đang chọn (Open-Meteo, gom ô lưới 0.01 độ)
  const {
    forecastByGridKey: dayWeatherByGrid,
    primaryForecast: activeDayPrimaryWeather,
    isLoading: isDayWeatherLoading,
  } = useDayWeatherForecasts(dayItems, activeDay.rawDate, {
    enabled: active && dayItems.length > 0,
  });

  const activeDragEntry = useMemo(() => {
    if (activeDragItemId === null) return null;
    const idx = dayItems.findIndex((i) => i.itemId === activeDragItemId);
    if (idx < 0) return null;
    return { item: dayItems[idx], idx };
  }, [activeDragItemId, dayItems]);

  const unassignedPoolItems = useMemo(
    () => itineraryItems.filter((item) => item.dayNumber === null),
    [itineraryItems]
  );

  // Đếm số địa điểm của từng ngày để hiển thị trên chip ngày
  const countByDay = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const item of itineraryItems) {
      if (item.dayNumber !== null && item.dayNumber > 0) {
        counts[item.dayNumber] = (counts[item.dayNumber] ?? 0) + 1;
      }
    }
    return counts;
  }, [itineraryItems]);

  const { mapPlaces, mapRoutes } = useMemo(() => {
    const sourceItems = isFilteredByMap
      ? dayItems
      : sortItineraryItems(itineraryItems.filter((item) => (item.dayNumber ?? 0) > 0));
    const seenPlaceIds = new Set<string>();
    const mapPlaces: MapPlace[] = [];
    const routesByDay = new Map<number, MapRouteGroup>();

    for (const [index, item] of sourceItems.entries()) {
      const { dayNumber, place } = item;
      const coordinates = [place.latitude, place.longitude];
      if (dayNumber === null || !isRoutePoint(coordinates)) continue;

      const stop: MapPlace = {
        id: String(place.placeId),
        stopKey: String(item.itemId),
        order: isFilteredByMap ? index + 1 : mapPlaces.length + 1,
        name: place.name,
        lat: coordinates[0],
        lng: coordinates[1],
        category: place.category,
      };

      let route = routesByDay.get(dayNumber);
      if (!route) {
        route = { id: String(dayNumber), color: getDayColor(dayNumber), places: [] };
        routesByDay.set(dayNumber, route);
      }
      route.places.push(stop);

      if (isFilteredByMap || !seenPlaceIds.has(stop.id)) {
        mapPlaces.push(stop);
        seenPlaceIds.add(stop.id);
      }
    }

    return { mapPlaces, mapRoutes: [...routesByDay.values()] };
  }, [dayItems, itineraryItems, isFilteredByMap]);

  const tripCoordinates = useMemo(() => itineraryItems.flatMap(({ dayNumber, place }) => {
    const coordinates = [place.latitude, place.longitude];
    return (dayNumber ?? 0) > 0 && isRoutePoint(coordinates) ? [coordinates] : [];
  }), [itineraryItems]);

  // Xử lý chuyển một địa điểm sang ngày khác (bằng kéo thả lên chip Ngày hoặc chọn từ dropdown)
  const handleMoveItemToDay = (movedItem: ItineraryItemResponse, targetDayNum: number) => {
    if (targetDayNum === movedItem.dayNumber) return;

    const sourceDayRemaining = itineraryItems
      .filter((i) => i.dayNumber === movedItem.dayNumber && i.itemId !== movedItem.itemId)
      .sort((a, b) => a.positionIndex - b.positionIndex)
      .map((item, idx) => ({
        ...item,
        orderIndex: idx + 1,
        positionIndex: idx + 1,
      }));

    const targetDayCurrent = itineraryItems
      .filter((i) => i.dayNumber === targetDayNum && i.itemId !== movedItem.itemId)
      .sort((a, b) => a.positionIndex - b.positionIndex);

    const prevItem =
      targetDayCurrent.length > 0 ? targetDayCurrent[targetDayCurrent.length - 1] : null;
    const newOrderIndex = targetDayCurrent.length + 1;

    const updatedMovedItem: ItineraryItemResponse = {
      ...movedItem,
      dayNumber: targetDayNum,
      orderIndex: newOrderIndex,
      positionIndex: newOrderIndex,
    };

    const targetDayUpdated = [...targetDayCurrent, updatedMovedItem].map((item, idx) => ({
      ...item,
      dayNumber: targetDayNum,
      orderIndex: idx + 1,
      positionIndex: idx + 1,
    }));

    const otherDaysItems = itineraryItems.filter(
      (i) => i.dayNumber !== movedItem.dayNumber && i.dayNumber !== targetDayNum
    );

    const optimisticItems: ItineraryItemResponse[] = [
      ...otherDaysItems,
      ...sourceDayRemaining,
      ...targetDayUpdated,
    ];

    const batchEntries = [...sourceDayRemaining, ...targetDayUpdated].map((i) => ({
      itemId: i.itemId,
      dayNumber: i.dayNumber,
      orderIndex: i.orderIndex,
    }));

    reorderMutation.mutate({
      tripId: trip.tripId,
      items: batchEntries,
      movedItemId: movedItem.itemId,
      targetDayNumber: targetDayNum,
      prevItemId: prevItem?.itemId ?? null,
      nextItemId: null,
      orderIndex: newOrderIndex,
      optimisticItems,
    });
  };

  // Xử lý kéo thả đổi vị trí địa điểm (Optimistic Update: 0ms không nháy, lỗi mới rollback)
  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragItemId(null);
    const { active, over } = event;
    if (!over) return;

    const activeItemId = Number(active.id);
    const movedItem = dayItems.find((i) => i.itemId === activeItemId);
    if (!movedItem) return;

    // Trường hợp 1: Kéo thả thẻ địa điểm vào một chip Ngày khác ("day-drop-X")
    const overIdStr = String(over.id);
    if (overIdStr.startsWith('day-drop-')) {
      const targetDayNum = Number(overIdStr.replace('day-drop-', ''));
      if (!Number.isNaN(targetDayNum) && targetDayNum !== activeDayNum) {
        handleMoveItemToDay(movedItem, targetDayNum);
      }
      return;
    }

    // Trường hợp 2: Kéo thả đổi thứ tự trong cùng ngày đang chọn
    const overItemId = Number(over.id);
    if (activeItemId === overItemId) return;

    const oldIndex = dayItems.findIndex((i) => i.itemId === activeItemId);
    const newIndex = dayItems.findIndex((i) => i.itemId === overItemId);
    if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;

    const reorderedDayItems = arrayMove(dayItems, oldIndex, newIndex).map((item, idx) => ({
      ...item,
      orderIndex: idx + 1,
      positionIndex: idx + 1,
    }));

    const prevItem = newIndex > 0 ? reorderedDayItems[newIndex - 1] : null;
    const nextItem =
      newIndex < reorderedDayItems.length - 1 ? reorderedDayItems[newIndex + 1] : null;

    const otherDaysItems = itineraryItems.filter((i) => i.dayNumber !== activeDayNum);
    const optimisticItems: ItineraryItemResponse[] = [...otherDaysItems, ...reorderedDayItems];

    reorderMutation.mutate({
      tripId: trip.tripId,
      items: reorderedDayItems.map((i) => ({
        itemId: i.itemId,
        dayNumber: activeDayNum,
        orderIndex: i.orderIndex,
      })),
      movedItemId: movedItem.itemId,
      targetDayNumber: activeDayNum,
      prevItemId: prevItem?.itemId ?? null,
      nextItemId: nextItem?.itemId ?? null,
      orderIndex: newIndex + 1,
      optimisticItems,
    });
  };

  // Xử lý lưu chỉnh sửa giờ tham quan (startTime, endTime) và ghi chú (note)
  const handleSaveCardMeta = (
    itemId: number,
    payload: { startTime: string | null; endTime: string | null; note: string }
  ) => {
    updateItemMutation.mutate({
      tripId: trip.tripId,
      itemId,
      startTime: payload.startTime,
      endTime: payload.endTime,
      note: payload.note,
    });
  };

  // Xử lý bấm nút + trong Pool địa điểm để lưu vào ngày đang chọn
  const handleAddPlaceToSelectedDay = (place: ExplorePlace) => {
    addItemMutation.mutate({
      tripId: trip.tripId,
      placeId: place.placeId,
      dayNumber: activeDayNum,
      placeSnapshot: place,
    });
  };

  // Xử lý chuyển địa điểm từ Pool (chưa xếp ngày) vào ngày đang chọn
  const handleAssignFromPoolToSelectedDay = (itemId: number) => {
    updateItemMutation.mutate({
      tripId: trip.tripId,
      itemId,
      dayNumber: activeDayNum,
      positionIndex: dayItems.length + 1,
    });
  };

  // Mở hộp thoại xác nhận trước khi xóa địa điểm khỏi lịch trình
  const handleRequestDeletePlace = (
    itemId: number,
    placeId: number,
    placeName?: string
  ) => {
    setPendingDeletePlace({
      itemId,
      placeId,
      placeName: placeName || 'địa điểm này',
    });
  };

  const handleConfirmDeletePlace = () => {
    if (!pendingDeletePlace) return;
    const { itemId, placeId } = pendingDeletePlace;
    if (String(selectedPlaceId) === String(placeId)) {
      setSelectedPlaceId(null);
    }
    if (inspectedPlace && Number(inspectedPlace.placeId) === Number(placeId)) {
      setInspectedPlace(null);
    }
    deleteItemMutation.mutate({
      tripId: trip.tripId,
      itemId,
    });
    setPendingDeletePlace(null);
  };

  // Xử lý tối ưu lộ trình di chuyển trong ngày & hiển thị Toast thông báo kết quả
  const handleOptimizeRoute = () => {
    if (dayItems.length < 2 || optimizeRouteMutation.isPending) return;

    optimizeRouteMutation.mutate(
      {
        tripId: trip.tripId,
        dayNumber: activeDayNum,
      },
      {
        onSuccess: (result, variables) => {
          const savedValue = Number(result.distanceSavedKm ?? 0);
          const beforeValue = Number(result.distanceBeforeKm ?? 0);
          const afterValue = Number(result.distanceAfterKm ?? 0);
          setOptimizeToast({
            type: 'success',
            message: `Đã sắp xếp lại lộ trình! Tiết kiệm được ${savedValue.toFixed(1)} km di chuyển`,
            subMessage:
              savedValue > 0
                ? `Quãng đường Ngày ${variables.dayNumber}: ${beforeValue.toFixed(1)} km → ${afterValue.toFixed(1)} km`
                : `Lộ trình Ngày ${variables.dayNumber} hiện tại đã ở thứ tự ngắn nhất (${afterValue.toFixed(1)} km)`,
          });
        },
        onError: (err) => {
          setOptimizeToast({
            type: 'error',
            message: 'Không thể tối ưu lộ trình lúc này.',
            subMessage: err?.message || 'Vui lòng thử lại sau.',
          });
        },
      }
    );
  };

  return (
    <div className="relative grid h-full w-full grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden md:grid-cols-[480px_minmax(0,1fr)] md:grid-rows-1 lg:grid-cols-[540px_minmax(0,1fr)]">
      <div className="row-start-1 flex gap-1 border-b border-zinc-200 bg-white px-3 py-2 md:hidden">
        {(['list', 'map'] as const).map((view) => (
          <button
            key={view}
            type="button"
            aria-pressed={itineraryView === view}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold ${itineraryView === view ? 'bg-[#C84662] text-white' : 'text-[#5A5263]'}`}
            onClick={() => setItineraryView(view)}
          >
            {view === 'list' ? 'Danh sách' : 'Bản đồ'}
          </button>
        ))}
      </div>
      {/* Cột trái: Timeline lịch trình các ngày & Pool địa điểm */}
      <DndContext
        id="workspace-itinerary-dnd"
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={(e: DragStartEvent) => setActiveDragItemId(Number(e.active.id))}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveDragItemId(null)}
      >
        <div className={`${itineraryView === 'list' ? 'flex' : 'hidden md:flex'} col-start-1 row-start-2 flex-col overflow-y-auto border-r border-zinc-200 bg-white md:row-start-1`}>
          {/* Day Selector Cards (Lưu trạng thái vào useTripUiStore.selectedDayNumber + nhận kéo thả đổi ngày) */}
          <div className="sticky top-0 z-10 border-b border-zinc-200/90 bg-white/95 px-4 py-3 backdrop-blur-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 tabular-nums">
                Hành trình · {daysList.length} ngày
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsAiAuditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EFE7E9] bg-white hover:border-[#E3919F] hover:text-[#C84662] px-2.5 py-1 text-xs font-bold text-[#5A5263] transition-colors cursor-pointer"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Kiểm tra lịch</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAiArchitectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D0D6] bg-[#FDF2F4] hover:bg-[#C84662] px-3 py-1 text-xs font-bold text-[#C84662] hover:text-white transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI lên lịch</span>
                </button>
              </div>
            </div>
            {daysList.length <= 4 ? (
              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, daysList.length)}, minmax(0, 1fr))`,
                }}
              >
                {daysList.map((d) => (
                  <DroppableDayChip
                    key={d.dayNum}
                    dayNum={d.dayNum}
                    dateLabel={d.dateLabel}
                    count={countByDay[d.dayNum] ?? 0}
                    color={getDayColor(d.dayNum)}
                    isSelected={activeDayNum === d.dayNum}
                    onSelect={() => {
                      setSelectedDayNumber(d.dayNum);
                      setSelectedPlaceId(null);
                      setHoveredPlaceId(null);
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    dayScrollRef.current?.scrollBy({ left: -240, behavior: 'smooth' })
                  }
                  aria-label="Cuộn sang trái"
                  className="hidden sm:flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div
                  ref={dayScrollRef}
                  className="flex flex-1 items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth"
                >
                  {daysList.map((d) => (
                    <DroppableDayChip
                      key={d.dayNum}
                      dayNum={d.dayNum}
                      dateLabel={d.dateLabel}
                      count={countByDay[d.dayNum] ?? 0}
                      color={getDayColor(d.dayNum)}
                      isSelected={activeDayNum === d.dayNum}
                      onSelect={() => {
                        setSelectedDayNumber(d.dayNum);
                        setSelectedPlaceId(null);
                        setHoveredPlaceId(null);
                      }}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    dayScrollRef.current?.scrollBy({ left: 240, behavior: 'smooth' })
                  }
                  aria-label="Cuộn sang phải"
                  className="hidden sm:flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Nội dung ngày được chọn */}
          <div className="flex-1 p-5 space-y-6">
            <ItineraryDayHeader
              dayNumber={activeDayNum}
              currentDate={activeDay.dateLabel}
              totalPlaces={dayItems.length}
              isFilteredByMap={isFilteredByMap}
              onToggleMapFilter={() => setIsFilteredByMap((prev) => !prev)}
              canOptimize={dayItems.length >= 2}
              isOptimizing={optimizeRouteMutation.isPending}
              onOptimizeRoute={handleOptimizeRoute}
              exploreHref="/explore"
              googleMapsRoute={googleMapsRoute}
              totalDistanceKm={daySchedule.totalDistanceKm}
              totalTravelMinutes={daySchedule.totalTravelMinutes}
              conflictErrorCount={daySchedule.errorCount}
              conflictWarningCount={daySchedule.warningCount}
              dayWeather={activeDayPrimaryWeather}
              isWeatherLoading={isDayWeatherLoading}
            />

            {/* 1. Danh sách các địa điểm trong ngày đang chọn (Sortable + Optimistic Reorder + Inline Note/Time Edit) */}
            {isItineraryLoading ? (
              <div className="space-y-3">
                {[1, 2].map((skeleton) => (
                  <div
                    key={skeleton}
                    className="h-24 rounded-2xl border border-zinc-200 bg-zinc-50 animate-pulse"
                  />
                ))}
              </div>
            ) : dayItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-200 p-7 text-center bg-zinc-50/50">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#FDF2F4] text-[#C84662] mb-2">
                  <MapPin className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-zinc-800">
                  Chưa có địa điểm nào trong Ngày {activeDayNum}
                </p>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Bấm nút <span className="font-bold text-[#C84662]">+</span> ở danh sách Pool địa điểm bên dưới hoặc từ trang Khám phá để thêm vào Ngày {activeDayNum}.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAiArchitectOpen(true)}
                  className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[#F5D0D6] bg-white hover:bg-[#FDF2F4] px-3.5 py-2 text-xs font-bold text-[#C84662] shadow-2xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Nhờ AI gợi ý lịch trình tự động</span>
                </button>
              </div>
            ) : (
              <SortableContext
                items={dayItems.map((item) => item.itemId)}
                strategy={verticalListSortingStrategy}
              >
                <div
                  className={`space-y-3 transition-all ${
                    activeDragItemId !== null
                      ? 'rounded-2xl bg-[#FDF2F4]/30 ring-1 ring-dashed ring-[#E3919F]/60 p-1.5 -m-1.5'
                      : ''
                  }`}
                >
                  {dayItems.map((item, idx) => {
                    const isSelected =
                      selectedPlaceId !== null &&
                      String(selectedPlaceId) === String(item.place.placeId);
                    const leg: ItineraryLegAnalysis | undefined =
                      daySchedule.legs[idx];
                    const nextItem = dayItems[idx + 1];
                    const stopCoords = [item.place.latitude, item.place.longitude];
                    const stopForecast = isRoutePoint(stopCoords)
                      ? dayWeatherByGrid[
                          buildWeatherGridKey(stopCoords[0], stopCoords[1])
                        ]
                      : null;
                    const stopWeather = resolveStopWeather(
                      stopForecast,
                      item.startTime,
                      item.endTime
                    );

                    return (
                      <Fragment key={item.itemId}>
                        <SortableItineraryCard
                          item={item}
                          idx={idx}
                          color={activeDayColor}
                          activeDayNum={activeDayNum}
                          daysList={daysList}
                          isSelected={isSelected}
                          isSavingUpdate={updateItemMutation.isPending}
                          stopWeather={stopWeather}
                          isPhotoFailed={Boolean(
                            item.place.photoUrl && failedPhotoUrls[item.place.photoUrl.trim()]
                          )}
                          onPhotoError={handlePhotoError}
                          onSelectPlace={setSelectedPlaceId}
                          onInspectPlace={setInspectedPlace}
                          onHoverPlace={setHoveredPlaceId}
                          onDelete={handleRequestDeletePlace}
                          onSaveMeta={handleSaveCardMeta}
                          onMoveToDay={handleMoveItemToDay}
                        />

                        {leg && nextItem && activeDragItemId === null && (
                          <div className="px-2">
                            {leg.severity === 'ok' ? (
                              leg.hasCoordinates &&
                              leg.distanceKm !== null &&
                              leg.travelMinutes !== null ? (
                                <div className="flex items-center gap-2 pl-6 py-0.5 text-[11px] font-medium text-zinc-500 tabular-nums">
                                  <span className="h-4 w-px bg-zinc-200" />
                                  <span
                                    title={
                                      leg.isEstimated
                                        ? 'Ước tính đường chim bay (30 km/h)'
                                        : 'Thời gian chạy xe thực tế theo OSRM'
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full bg-zinc-50 border border-zinc-200/80 px-2.5 py-0.5 text-[11px] text-zinc-600"
                                  >
                                    <Car className="h-3 w-3 text-zinc-400 shrink-0" />
                                    <span>
                                      {leg.isEstimated ? '≈ ' : ''}
                                      {leg.distanceKm.toLocaleString('vi-VN', {
                                        maximumFractionDigits: 1,
                                      })}{' '}
                                      km · {formatDurationVietnamese(leg.travelMinutes)}
                                    </span>
                                    {leg.gapMinutes !== null &&
                                      leg.gapMinutes >= leg.travelMinutes && (
                                        <span className="text-[#1F7A63] font-semibold">
                                          · dư {leg.gapMinutes - leg.travelMinutes} phút
                                        </span>
                                      )}
                                  </span>
                                </div>
                              ) : null
                            ) : (
                              <div
                                role="alert"
                                className={`ml-3 flex flex-col gap-1.5 rounded-xl border px-3 py-2 text-[11px] ${
                                  leg.severity === 'error'
                                    ? 'border-rose-200 bg-rose-50/90 text-rose-900'
                                    : 'border-amber-200 bg-amber-50/90 text-amber-950'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-extrabold">
                                    {leg.severity === 'error' ? (
                                      <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                    ) : (
                                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                    )}
                                    <span>{leg.headline}</span>
                                    {leg.distanceKm !== null &&
                                      leg.travelMinutes !== null && (
                                        <span className="font-semibold opacity-80 tabular-nums">
                                          ({leg.isEstimated ? '≈ ' : ''}
                                          {leg.distanceKm.toLocaleString('vi-VN', {
                                            maximumFractionDigits: 1,
                                          })}{' '}
                                          km · {formatDurationVietnamese(leg.travelMinutes)})
                                        </span>
                                      )}
                                  </span>

                                  {leg.suggestedShift && (
                                    <button
                                      type="button"
                                      disabled={updateItemMutation.isPending}
                                      onClick={() => {
                                        if (!leg.suggestedShift) return;
                                        handleSaveCardMeta(nextItem.itemId, {
                                          startTime: leg.suggestedShift.nextStartTime,
                                          endTime:
                                            leg.suggestedShift.nextEndTime ??
                                            nextItem.endTime ??
                                            null,
                                          note: nextItem.note ?? '',
                                        });
                                      }}
                                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 tabular-nums ${
                                        leg.severity === 'error'
                                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                                          : 'bg-amber-600 text-white hover:bg-amber-700'
                                      }`}
                                    >
                                      Dời điểm kế sang {leg.suggestedShift.nextStartTime}
                                    </button>
                                  )}
                                </div>

                                {leg.detail && (
                                  <p className="leading-relaxed opacity-90">
                                    {leg.detail}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </Fragment>
                    );
                  })}
                </div>
              </SortableContext>
            )}

            {/* 2. Hàng chờ chưa xếp ngày (Unassigned Pool items nếu có) */}
            {unassignedPoolItems.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-zinc-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-700 uppercase tracking-wider tabular-nums">
                    Hàng chờ chưa xếp ngày ({unassignedPoolItems.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {unassignedPoolItems.map((item) => {
                    const { place } = item;
                    const fallbackImg = getPlaceFallbackImage(place.category, place.placeId);
                    return (
                      <div
                        key={item.itemId}
                        onClick={() =>
                          setInspectedPlace({
                            placeId: place.placeId,
                            name: place.name,
                            category: place.category,
                            subcategory: place.subcategory,
                            address: place.address,
                            rating: place.rating,
                            reviewCount: place.reviewCount,
                            photoUrl: place.photoUrl,
                            description: place.description,
                            latitude: place.latitude,
                            longitude: place.longitude,
                          })
                        }
                        className={`flex items-center gap-3 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                          inspectedPlace &&
                          Number(inspectedPlace.placeId) === Number(place.placeId)
                            ? 'border-[#C84662] bg-[#FDF2F4]/50 ring-1 ring-[#E3919F]/20'
                            : 'border-amber-200/80 bg-amber-50/40 hover:border-[#E3919F]'
                        }`}
                      >
                        <img
                          src={
                            !place.photoUrl || failedPhotoUrls[place.photoUrl.trim()]
                              ? fallbackImg
                              : place.photoUrl
                          }
                          alt={place.name}
                          referrerPolicy="no-referrer"
                          draggable={false}
                          onError={(e) => {
                            handlePhotoError(place.photoUrl);
                            if (e.currentTarget.src !== fallbackImg) {
                              e.currentTarget.src = fallbackImg;
                            }
                          }}
                          className="h-11 w-11 shrink-0 rounded-lg object-cover bg-zinc-100 select-none"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-zinc-900 truncate">
                            {place.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {CATEGORY_LABEL_MAP[place.category] || 'Khám phá'} •{' '}
                            {place.rating !== null
                              ? `⭐ ${formatRatingLabel(place.rating)}`
                              : 'Chưa có đánh giá'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAssignFromPoolToSelectedDay(item.itemId);
                          }}
                          title={`Chuyển vào Ngày ${activeDayNum}`}
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#F3F1F2] hover:bg-[#C84662] px-2.5 py-1.5 text-[11px] font-bold text-[#5A5263] hover:text-white transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ngày {activeDayNum}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRequestDeletePlace(item.itemId, place.placeId, place.name);
                          }}
                          title="Xóa khỏi Pool"
                          className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. Pool Địa điểm gợi ý từ places_v2 (Bấm nút + để lưu vào Ngày đang chọn) */}
            <div className="space-y-3.5 pt-5 border-t border-zinc-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-[#C84662] shrink-0" />
                  <span className="text-sm font-extrabold text-zinc-800 uppercase tracking-wide truncate">
                    Pool địa điểm gợi ý
                  </span>
                  {isPoolFetching && !isLoadingMorePool && poolPlaces.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF2F4] px-2 py-0.5 text-[10px] font-bold text-[#C84662] shrink-0">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Đang lọc...</span>
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-[#5A5263]">
                  Bấm + để thêm vào Ngày {activeDayNum}
                </span>
              </div>

              {/* Dải chip chọn phạm vi gợi ý: Quanh Ngày X | Toàn tỉnh */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                <button
                  type="button"
                  disabled={!dayAnchor}
                  onClick={() => setPoolScopeMode('auto')}
                  title={
                    dayAnchor
                      ? dayAnchor.isFallbackPrevDay
                        ? `Ngày ${activeDayNum} chưa có điểm nên ưu tiên gợi ý gần ${dayAnchor.label.replace('Quanh ', '')}`
                        : `Ưu tiên gợi ý quanh các địa điểm của Ngày ${activeDayNum}`
                      : 'Thêm ít nhất 1 địa điểm để bật gợi ý tự động quanh lịch trình'
                  }
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                    !dayAnchor
                      ? 'border-zinc-200 bg-zinc-50 text-zinc-400 cursor-not-allowed'
                      : effectivePoolScope === 'day'
                        ? 'border-[#C84662] bg-[#FDF2F4] text-[#C84662] cursor-pointer'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-[#E3919F] hover:text-zinc-900 cursor-pointer'
                  }`}
                >
                  <MapPin className="w-3 h-3" />
                  <span>{dayAnchor ? dayAnchor.label : `Quanh Ngày ${activeDayNum}`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPoolScopeMode('province')}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    effectivePoolScope === 'province'
                      ? 'border-[#C84662] bg-[#FDF2F4] text-[#C84662]'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:border-[#E3919F] hover:text-zinc-900'
                  }`}
                >
                  <span>Toàn tỉnh</span>
                </button>
              </div>

              {/* Bộ lọc tỉnh thành (chỉ hiển thị khi đang ở phạm vi Toàn tỉnh) */}
              {effectivePoolScope === 'province' && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {tripProvinceTabs.map((prov, pIdx) => {
                    const isActiveProv =
                      effectivePoolProvince === prov.provinceCode;
                    return (
                      <button
                        key={prov.provinceCode}
                        type="button"
                        onClick={() => {
                          setPoolProvince(prov.provinceCode);
                          setPoolScopeMode('province');
                        }}
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                          isActiveProv
                            ? 'border-[#1F1A24] bg-[#1F1A24] text-white'
                            : 'border-zinc-200 bg-white text-zinc-600 hover:border-[#E3919F] hover:text-zinc-900'
                        }`}
                      >
                        <MapPin className="w-3 h-3" />
                        {tripProvinceTabs.length > 1 && (
                          <span className="text-[10px] opacity-70 tabular-nums">
                            {pIdx + 1}.
                          </span>
                        )}
                        <span>{prov.name}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setPoolProvince('ALL');
                      setPoolScopeMode('province');
                    }}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                      effectivePoolProvince === 'ALL'
                        ? 'border-[#1F1A24] bg-[#1F1A24] text-white'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-[#E3919F] hover:text-zinc-900'
                    }`}
                  >
                    <span>Tất cả 34 tỉnh thành</span>
                  </button>
                </div>
              )}

              {/* Ô tìm kiếm nhanh trong Pool (hỗ trợ tìm theo cả tên & địa chỉ) */}
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={poolSearch}
                  onChange={(e) => setPoolSearch(e.target.value)}
                  placeholder="Tìm theo tên hoặc địa chỉ (VD: Vũng Tàu, Bãi Sau, Trần Phú...)"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 pl-9 pr-9 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#C84662] focus:bg-white focus:outline-none"
                />
                {poolSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setPoolSearch('');
                      setDebouncedPoolSearch('');
                    }}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Bộ lọc 4 mã category của places_v2 */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {POOL_CATEGORIES.map((cat) => {
                  const isActive = poolCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPoolCategory(cat.id)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#1F1A24] text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-[#F4EFF0] hover:text-[#1F1A24]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Danh sách thẻ địa điểm trong Pool */}
              {isPoolLoading && poolPlaces.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((s) => (
                    <div
                      key={s}
                      className="h-20 rounded-xl border border-zinc-200 bg-zinc-50 animate-pulse"
                    />
                  ))}
                </div>
              ) : poolPlaces.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 py-6 px-4 text-center space-y-2.5">
                  <p className="text-sm text-zinc-500 font-medium">
                    Không tìm thấy địa điểm phù hợp trong khu vực này.
                  </p>
                  {effectivePoolScope !== 'province' && (
                    <button
                      type="button"
                      onClick={() => setPoolScopeMode('province')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5D0D6] bg-white px-3.5 py-1.5 text-xs font-bold text-[#C84662] hover:bg-[#FDF2F4] transition-colors cursor-pointer"
                    >
                      <span>Mở rộng xem toàn tỉnh</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {poolPlaces.map((place) => {
                    const fallbackImg = getPlaceFallbackImage(place.category, place.placeId);
                    const alreadyInActiveDay = dayItems.some(
                      (i) => Number(i.place.placeId) === Number(place.placeId)
                    );
                    const otherDays = !alreadyInActiveDay
                      ? otherDaysByPlaceId.get(Number(place.placeId))
                      : undefined;
                    const hasRating =
                      place.rating !== null &&
                      place.rating !== undefined &&
                      !Number.isNaN(Number(place.rating));
                    const cleanAddress =
                      place.address && place.address.trim() !== '' && place.address !== 'Việt Nam'
                        ? place.address.trim()
                        : null;

                    return (
                      <div
                        key={place.placeId}
                        onClick={() =>
                          setInspectedPlace({
                            placeId: place.placeId,
                            name: place.name,
                            category: place.category,
                            subcategory: place.subcategory,
                            address: place.address,
                            rating: place.rating,
                            reviewCount: place.reviewCount,
                            photoUrl: place.photoUrl,
                            description: place.description,
                            latitude: place.latitude,
                            longitude: place.longitude,
                            tags: place.tags,
                          })
                        }
                        className={`flex items-center gap-3.5 rounded-xl border p-3.5 cursor-pointer transition-all ${
                          inspectedPlace &&
                          Number(inspectedPlace.placeId) === Number(place.placeId)
                            ? 'border-[#C84662] bg-[#FDF2F4]/40 ring-1 ring-[#E3919F]/20'
                            : 'border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-md hover:-translate-y-0.5'
                        }`}
                      >
                        <img
                          src={
                            !place.photoUrl || failedPhotoUrls[place.photoUrl.trim()]
                              ? fallbackImg
                              : place.photoUrl
                          }
                          alt={place.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          draggable={false}
                          onError={(e) => {
                            handlePhotoError(place.photoUrl);
                            if (e.currentTarget.src !== fallbackImg) {
                              e.currentTarget.src = fallbackImg;
                            }
                          }}
                          className="h-14 w-14 shrink-0 rounded-xl object-cover bg-zinc-100 select-none"
                        />

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-zinc-900 leading-snug truncate">
                            {place.name}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                            <span className="font-semibold text-[#C84662]">
                              {CATEGORY_LABEL_MAP[place.category] ||
                                place.subcategory ||
                                'Khám phá'}
                            </span>
                            <span>•</span>
                            {hasRating ? (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-600 tabular-nums">
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                {formatRatingLabel(place.rating)}
                              </span>
                            ) : (
                              <span className="text-zinc-400">Chưa có đánh giá</span>
                            )}
                          </div>
                          {cleanAddress && (
                            <p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500 truncate">
                              <MapPin className="w-3 h-3 text-zinc-400 shrink-0" />
                              <span className="truncate">{cleanAddress}</span>
                            </p>
                          )}
                          {otherDays && otherDays.length > 0 && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 tabular-nums">
                              Đã có ở Ngày {otherDays.join(', ')}
                            </p>
                          )}
                        </div>

                        {alreadyInActiveDay ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#E8F5F0] border border-[#BBDDCE] px-3.5 py-2 text-xs font-bold text-[#1F7A63]">
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã thêm</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={addItemMutation.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddPlaceToSelectedDay(place);
                            }}
                            title={`Thêm "${place.name}" vào Ngày ${activeDayNum}`}
                            className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#F3F1F2] hover:bg-[#C84662] px-3.5 py-2 text-xs font-bold text-[#5A5263] hover:text-white shadow-2xs transition-colors active:scale-95 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>Ngày {activeDayNum}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {hasMorePoolPlaces && (
                    <button
                      type="button"
                      disabled={isLoadingMorePool}
                      onClick={() => void fetchMorePoolPlaces()}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white hover:border-[#C84662] hover:bg-[#FDF2F4]/50 hover:text-[#C84662] px-4 py-2.5 text-xs font-bold text-zinc-700 transition-colors cursor-pointer disabled:opacity-60 tabular-nums"
                    >
                      {isLoadingMorePool && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        Xem thêm địa điểm (đang hiện {poolPlaces.length} / {totalPoolCount})
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: 'ease-out' }}>
          {activeDragEntry
            ? (() => {
                const dragPlace = activeDragEntry.item.place;
                const dragFallbackImg = getPlaceFallbackImage(
                  dragPlace.category,
                  dragPlace.placeId
                );
                const dragImgSrc =
                  !dragPlace.photoUrl || failedPhotoUrls[dragPlace.photoUrl.trim()]
                    ? dragFallbackImg
                    : dragPlace.photoUrl;

                return (
                  <div className="pointer-events-none select-none w-full flex items-start gap-2.5 rounded-2xl border border-[#C84662] bg-white p-3.5 shadow-2xl ring-2 ring-[#E3919F]/30 rotate-1 scale-[1.02] cursor-grabbing">
                    <div
                      style={{ backgroundColor: activeDayColor }}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-2xs mt-0.5 tabular-nums"
                    >
                      {activeDragEntry.idx + 1}
                    </div>
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-zinc-100">
                      <img
                        src={dragImgSrc}
                        alt={dragPlace.name}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        onError={(e) => {
                          handlePhotoError(dragPlace.photoUrl);
                          if (e.currentTarget.src !== dragFallbackImg) {
                            e.currentTarget.src = dragFallbackImg;
                          }
                        }}
                        className="h-full w-full object-cover select-none"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-extrabold text-zinc-900 truncate">
                        {dragPlace.name}
                      </p>
                      <span className="mt-1 inline-block rounded-md bg-[#FDF2F4] px-2 py-0.5 text-[11px] font-bold text-[#C84662]">
                        {CATEGORY_LABEL_MAP[dragPlace.category] ||
                          dragPlace.subcategory ||
                          'Điểm tham quan'}
                      </span>
                    </div>
                  </div>
                );
              })()
            : null}
        </DragOverlay>
      </DndContext>

      {/* Cột phải: Bản đồ tương tác (isolate z-0 để giữ z-index nội bộ Leaflet không đè lên modal/toast) */}
      <div className={`${itineraryView === 'map' ? 'block' : 'hidden md:block'} relative isolate z-0 col-start-1 row-start-2 bg-zinc-100 md:col-start-2 md:row-start-1`}>
        <TripMapLoader
          places={mapPlaces}
          tripCoordinates={tripCoordinates}
          routeGroups={mapRoutes}
          dayKey={String(trip.tripId) + (isFilteredByMap ? '-day-' + activeDayNum : '-all')}
          dayColor={activeDayColor}
          ready={!isItineraryLoading}
          members={members}
          layout={active ? itineraryView : 'hidden'}
          defaultCenter={tripDefaultMapCenter}
          defaultZoom={11}
        />
      </div>

      {/* Khung thông tin địa điểm nổi sát cạnh sidebar phía dưới bản đồ */}
      {inspectedPlace && (
        <div className="pointer-events-none fixed bottom-3 left-3 right-3 z-[900] md:absolute md:bottom-0 md:left-[480px] lg:left-[540px] md:right-0 md:z-[500] md:px-4 md:pb-4">
          <MapPlaceInfoCard
            place={inspectedPlace}
            activeDayNum={activeDayNum}
            isInActiveDay={dayItems.some(
              (i) => Number(i.place.placeId) === Number(inspectedPlace.placeId)
            )}
            isAdding={addItemMutation.isPending}
            onClose={() => setInspectedPlace(null)}
            onAddToDay={() => {
              const matchedPool = poolPlaces.find(
                (p) => Number(p.placeId) === Number(inspectedPlace.placeId)
              );
              const matchedUnassigned = unassignedPoolItems.find(
                (i) => Number(i.place.placeId) === Number(inspectedPlace.placeId)
              );
              if (matchedUnassigned) {
                handleAssignFromPoolToSelectedDay(matchedUnassigned.itemId);
              } else if (matchedPool) {
                handleAddPlaceToSelectedDay(matchedPool);
              } else {
                addItemMutation.mutate({
                  tripId: trip.tripId,
                  placeId: inspectedPlace.placeId,
                  dayNumber: activeDayNum,
                  placeSnapshot: {
                    placeId: inspectedPlace.placeId,
                    name: inspectedPlace.name,
                    category: inspectedPlace.category,
                    subcategory: inspectedPlace.subcategory ?? null,
                    address: inspectedPlace.address ?? '',
                    rating: inspectedPlace.rating ?? null,
                    reviewCount: inspectedPlace.reviewCount ?? null,
                    photoUrl: inspectedPlace.photoUrl ?? undefined,
                    description: inspectedPlace.description ?? null,
                    latitude: inspectedPlace.latitude ?? null,
                    longitude: inspectedPlace.longitude ?? null,
                  },
                });
              }
            }}
          />
        </div>
      )}

      {/* Toast thông báo kết quả tối ưu lộ trình (đặt phía trên góc phải để không đè thanh bản quyền Leaflet) */}
      {optimizeToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 left-3 right-3 sm:left-auto sm:right-5 z-[650] sm:max-w-md rounded-2xl border bg-white p-4 shadow-xl flex items-start gap-3 animate-in slide-in-from-top-3 duration-200 ${
            optimizeToast.type === 'success'
              ? 'border-[#F5D0D6]'
              : 'border-rose-200'
          }`}
        >
          {optimizeToast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-[#C84662] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-extrabold text-[#1F1A24]">
              {optimizeToast.message}
            </p>
            {optimizeToast.subMessage && (
              <p className="text-[#5A5263] mt-0.5 tabular-nums">
                {optimizeToast.subMessage}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOptimizeToast(null)}
            aria-label="Đóng thông báo"
            className="text-slate-400 hover:text-[#5A5263] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hộp thoại AI Kiến trúc sư hành trình đa tỉnh (#4) */}
      <AiItineraryArchitectModal
        isOpen={isAiArchitectOpen}
        onClose={() => setIsAiArchitectOpen(false)}
        trip={trip}
        totalDays={daysList.length}
        emptyDayCount={
          daysList.filter((d) => (countByDay[d.dayNum] ?? 0) === 0).length
        }
        hasScheduledStops={Object.values(countByDay).some((c) => c > 0)}
        onApplied={(appliedCount, appliedDaysCount) => {
          setOptimizeToast({
            type: 'success',
            message: `Đã áp dụng ${appliedCount} địa điểm gợi ý từ AI!`,
            subMessage: `Lộ trình trên ${appliedDaysCount} ngày đã được đồng bộ lên bản đồ cho cả nhóm.`,
          });
        }}
      />

      {/* Hộp thoại AI Chấm điểm hành trình & Gợi ý hành lý (#5) */}
      <AiAuditAndPackModal
        isOpen={isAiAuditOpen}
        onClose={() => setIsAiAuditOpen(false)}
        trip={trip}
        initialTab="audit"
        onJumpToDay={(dayNum, placeId) => {
          setSelectedDayNumber(dayNum);
          if (placeId) {
            setSelectedPlaceId(String(placeId));
          }
        }}
        onAddedChecklist={(addedCount) => {
          setOptimizeToast({
            type: 'success',
            message: `Đã thêm ${addedCount} món vào Danh sách hành lý!`,
            subMessage: 'Mở tab Hành lý để theo dõi tiến độ chuẩn bị cùng cả nhóm.',
          });
        }}
      />

      {/* Hộp thoại xác nhận trước khi xóa địa điểm */}
      <DeleteConfirmModal
        isOpen={Boolean(pendingDeletePlace)}
        onClose={() => setPendingDeletePlace(null)}
        onConfirm={handleConfirmDeletePlace}
        title="XÁC NHẬN XÓA ĐỊA ĐIỂM"
        description={`Bạn có chắc muốn xóa "${pendingDeletePlace?.placeName}" khỏi lịch trình chuyến đi?`}
        warningText="Địa điểm này sẽ được gỡ khỏi danh sách lịch trình hiện tại."
        confirmLabel="Xóa địa điểm"
        isLoading={deleteItemMutation.isPending}
      />
    </div>
  );
}
