'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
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
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  GripVertical,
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
import { isRoutePoint } from '@/utils/osrmRoute';
import { ItineraryDayHeader } from '@/components/trip-workspace/ItineraryDayHeader';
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
import { usePlaces } from '@/hooks/usePlaces';
import { getDayColor } from '@/utils/dayColors';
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
      // Chip đang chọn tô đúng màu ngày; đang kéo thẻ qua thì làm nổi viền
      style={isSelected && !isOver ? { backgroundColor: color } : undefined}
      className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer tabular-nums ${
        isOver
          ? 'ring-2 ring-teal-500 bg-teal-50 text-teal-900 scale-[1.03] dark:bg-teal-950/40 dark:text-teal-100'
          : isSelected
            ? 'text-white shadow-xs'
            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700'
      }`}
    >
      {/* Chấm màu để nhận biết màu ngày khi chip chưa được chọn */}
      {!isSelected && (
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
      )}
      <span>
        Ngày {dayNum} ({dateLabel})
      </span>
      {count > 0 && (
        <span
          style={isSelected ? undefined : { backgroundColor: color }}
          className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums ${
            isSelected ? 'bg-white text-zinc-900' : 'text-white'
          }`}
        >
          {count}
        </span>
      )}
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
  isPhotoFailed?: boolean;
  onPhotoError?: (url?: string | null) => void;
  onSelectPlace: (placeId: string) => void;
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
  isPhotoFailed = false,
  onPhotoError,
  onSelectPlace,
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
      onClick={() => onSelectPlace(String(place.placeId))}
      onMouseEnter={() => onHoverPlace(String(place.placeId))}
      onMouseLeave={() => onHoverPlace(null)}
      className={`group relative flex items-start gap-2.5 rounded-2xl border p-3.5 transition-all cursor-pointer ${
        isDragging
          ? 'border-teal-500/70 bg-teal-50/30 opacity-40'
          : justSaved
            ? 'border-emerald-500 bg-emerald-50/30 ring-2 ring-emerald-400/80 dark:bg-emerald-950/20'
            : isSelected
              ? 'border-teal-600 bg-teal-50/40 shadow-xs dark:bg-teal-950/20'
              : 'border-zinc-200 bg-white hover:border-teal-400 hover:shadow-2xs dark:border-zinc-800 dark:bg-zinc-900'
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
        className="mt-1.5 shrink-0 cursor-grab touch-none select-none [-webkit-touch-callout:none] rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 active:cursor-grabbing dark:hover:bg-zinc-800"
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
            <h4 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-100 line-clamp-2 sm:line-clamp-none sm:truncate leading-snug">
              {place.name}
            </h4>
            {justSaved && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 animate-in fade-in duration-150 dark:bg-emerald-950/60 dark:text-emerald-300">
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
                  className="rounded-lg border border-zinc-200 bg-zinc-50 pl-5 pr-1.5 py-1 text-[10px] font-bold text-zinc-600 hover:border-teal-400 focus:border-teal-600 focus:outline-none cursor-pointer tabular-nums dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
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
                  ? 'bg-teal-50 text-teal-700'
                  : 'text-zinc-400 hover:bg-teal-50 hover:text-teal-700'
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
          <span className="rounded-md bg-teal-50 px-2 py-0.5 font-bold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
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
              className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50/70 px-2 py-0.5 text-[11px] font-bold text-teal-800 hover:bg-teal-100 transition-colors cursor-pointer tabular-nums"
            >
              <Clock className="w-3 h-3 text-teal-600" />
              <span>{formattedTimeBadge}</span>
            </button>
          ) : (
            !isEditing && (
              <button
                type="button"
                onClick={handleOpenEditor}
                className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-500 hover:border-teal-400 hover:text-teal-700 transition-colors cursor-pointer"
              >
                <Clock className="w-2.5 h-2.5" />
                <span>+ Giờ tham quan</span>
              </button>
            )
          )}
        </div>

        {place.address && (
          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-zinc-500 truncate">
            <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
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
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-teal-700 transition-colors cursor-pointer"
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
            className="mt-3 space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/30 p-3 dark:border-teal-900 dark:bg-zinc-800/70"
          >
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  <Clock className="h-3 w-3 text-teal-600" />
                  Giờ bắt đầu
                </label>
                <input
                  type="time"
                  value={draftStart}
                  onChange={(e) => {
                    setDraftStart(e.target.value);
                    setTimeError(null);
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 tabular-nums focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  <Clock className="h-3 w-3 text-teal-600" />
                  Giờ kết thúc
                </label>
                <input
                  type="time"
                  value={draftEnd}
                  onChange={(e) => {
                    setDraftEnd(e.target.value);
                    setTimeError(null);
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 tabular-nums focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
              <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                <StickyNote className="h-3 w-3 text-teal-600" />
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
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-600 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  <X className="h-3 w-3" />
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingUpdate}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1 text-[11px] font-bold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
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
  const [activeDragItemId, setActiveDragItemId] = useState<number | null>(null);
  const [failedPhotoUrls, setFailedPhotoUrls] = useState<Record<string, boolean>>({});
  const [isFilteredByMap, setIsFilteredByMap] = useState<boolean>(true);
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
    }, 300);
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
      const start = new Date(trip.startDate);
      const end = new Date(trip.endDate);
      const days: { dayNum: number; dateLabel: string; rawDate: string }[] = [];
      const current = new Date(start);

      let dayNum = 1;
      while (current <= end && dayNum <= 30) {
        const dStr = current.toLocaleDateString('vi-VN', {
          weekday: 'short',
          day: '2-digit',
          month: '2-digit',
        });
        days.push({
          dayNum,
          dateLabel: dStr,
          rawDate: current.toISOString().split('T')[0],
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

  // 2. Lấy danh sách địa điểm gợi ý từ places_v2 theo tỉnh của chuyến đi cho Pool
  const { data: poolPlacesPage, isLoading: isPoolLoading } = usePlaces({
    destinationId: trip.provinceCode,
    q: debouncedPoolSearch,
    category: poolCategory,
    sort: 'popular',
    page: 1,
    size: 12,
  });

  const poolPlaces = poolPlacesPage?.content ?? [];

  // Tách danh sách theo ngày đang chọn và danh sách chưa xếp ngày (dayNumber === null)
  const dayItems = useMemo(
    () =>
      itineraryItems
        .filter((item) => item.dayNumber === activeDayNum)
        .sort((a, b) => a.positionIndex - b.positionIndex),
    [itineraryItems, activeDayNum]
  );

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
    <div className="grid h-full w-full grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden md:grid-cols-[480px_minmax(0,1fr)] md:grid-rows-1 lg:grid-cols-[540px_minmax(0,1fr)]">
      <div className="row-start-1 flex gap-1 border-b border-zinc-200 bg-white px-3 py-2 md:hidden">
        {(['list', 'map'] as const).map((view) => (
          <button
            key={view}
            type="button"
            aria-pressed={itineraryView === view}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold ${itineraryView === view ? 'bg-teal-700 text-white' : 'text-slate-600'}`}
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
        <div className={`${itineraryView === 'list' ? 'flex' : 'hidden md:flex'} col-start-1 row-start-2 flex-col overflow-y-auto border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 md:row-start-1`}>
          {/* Day Selector Chips (Lưu trạng thái vào useTripUiStore.selectedDayNumber + nhận kéo thả đổi ngày) */}
          <div className="sticky top-0 z-10 border-b border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-900/95">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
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
              <div className="rounded-2xl border border-dashed border-zinc-200 p-7 text-center dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-600 mb-2">
                  <MapPin className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                  Chưa có địa điểm nào trong Ngày {activeDayNum}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Bấm nút <span className="font-bold text-teal-600">+</span> ở danh sách Pool địa điểm bên dưới hoặc từ trang Khám phá để thêm vào Ngày {activeDayNum}.
                </p>
              </div>
            ) : (
              <SortableContext
                items={dayItems.map((item) => item.itemId)}
                strategy={verticalListSortingStrategy}
              >
                <div
                  className={`space-y-3 transition-all ${
                    activeDragItemId !== null
                      ? 'rounded-2xl bg-teal-50/30 ring-1 ring-dashed ring-teal-400/60 p-1.5 -m-1.5'
                      : ''
                  }`}
                >
                  {dayItems.map((item, idx) => {
                    const isSelected =
                      selectedPlaceId !== null &&
                      String(selectedPlaceId) === String(item.place.placeId);

                    return (
                      <SortableItineraryCard
                        key={item.itemId}
                        item={item}
                        idx={idx}
                        color={activeDayColor}
                        activeDayNum={activeDayNum}
                        daysList={daysList}
                        isSelected={isSelected}
                        isSavingUpdate={updateItemMutation.isPending}
                        isPhotoFailed={Boolean(
                          item.place.photoUrl && failedPhotoUrls[item.place.photoUrl.trim()]
                        )}
                        onPhotoError={handlePhotoError}
                        onSelectPlace={setSelectedPlaceId}
                        onHoverPlace={setHoveredPlaceId}
                        onDelete={handleRequestDeletePlace}
                        onSaveMeta={handleSaveCardMeta}
                        onMoveToDay={handleMoveItemToDay}
                      />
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
                        className="flex items-center gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-2.5"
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
                          onClick={() => handleAssignFromPoolToSelectedDay(item.itemId)}
                          title={`Chuyển vào Ngày ${activeDayNum}`}
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-teal-600 hover:bg-teal-700 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ngày {activeDayNum}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestDeletePlace(item.itemId, place.placeId, place.name)
                          }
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
            <div className="space-y-3.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-teal-600" />
                  <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
                    Pool địa điểm gợi ý ({trip.destinationName || `Mã tỉnh #${trip.provinceCode}`})
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-teal-700">
                  Bấm + để thêm vào Ngày {activeDayNum}
                </span>
              </div>

              {/* Ô tìm kiếm nhanh trong Pool */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={poolSearch}
                  onChange={(e) => setPoolSearch(e.target.value)}
                  placeholder="Tìm địa điểm tham quan, nhà hàng, cà phê, khách sạn..."
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 pl-9 pr-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-teal-500 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Bộ lọc 4 mã category của places_v2 */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {POOL_CATEGORIES.map((cat) => {
                  const isActive = poolCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPoolCategory(cat.id)}
                      className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-teal-600 text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Danh sách thẻ địa điểm trong Pool */}
              {isPoolLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((s) => (
                    <div
                      key={s}
                      className="h-16 rounded-xl border border-zinc-200 bg-zinc-50 animate-pulse"
                    />
                  ))}
                </div>
              ) : poolPlaces.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-400">
                  Không tìm thấy địa điểm phù hợp trong khu vực này.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {poolPlaces.map((place) => {
                    const fallbackImg = getPlaceFallbackImage(place.category, place.placeId);
                    const alreadyInActiveDay = dayItems.some(
                      (i) => Number(i.place.placeId) === Number(place.placeId)
                    );
                    const hasRating =
                      place.rating !== null &&
                      place.rating !== undefined &&
                      !Number.isNaN(Number(place.rating));

                    return (
                      <div
                        key={place.placeId}
                        className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 hover:border-teal-300 transition-all dark:border-zinc-800 dark:bg-zinc-800/60"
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
                          className="h-12 w-12 shrink-0 rounded-lg object-cover bg-zinc-100 select-none"
                        />

                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                            {place.name}
                          </p>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                            <span className="font-semibold text-teal-700">
                              {CATEGORY_LABEL_MAP[place.category] ||
                                place.subcategory ||
                                'Khám phá'}
                            </span>
                            <span>•</span>
                            {hasRating ? (
                              <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 tabular-nums">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {formatRatingLabel(place.rating)}
                              </span>
                            ) : (
                              <span className="text-zinc-400">Chưa có đánh giá</span>
                            )}
                          </div>
                        </div>

                        {alreadyInActiveDay ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700">
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã thêm</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={addItemMutation.isPending}
                            onClick={() => handleAddPlaceToSelectedDay(place)}
                            title={`Thêm "${place.name}" vào Ngày ${activeDayNum}`}
                            className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>Ngày {activeDayNum}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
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
                  <div className="pointer-events-none select-none w-full flex items-start gap-2.5 rounded-2xl border border-teal-500 bg-white p-3.5 shadow-2xl ring-2 ring-teal-500/30 rotate-1 scale-[1.02] cursor-grabbing">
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
                      <span className="mt-1 inline-block rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-700">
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

      {/* Cột phải: Bản đồ tương tác (tự động vẽ marker & đường nối theo dayItems của ngày đang chọn) */}
      <div className={`${itineraryView === 'map' ? 'block' : 'hidden md:block'} relative col-start-1 row-start-2 bg-zinc-100 dark:bg-zinc-950 md:col-start-2 md:row-start-1`}>
        <TripMapLoader
          places={mapPlaces}
          tripCoordinates={tripCoordinates}
          routeGroups={mapRoutes}
          dayKey={String(trip.tripId) + (isFilteredByMap ? '-day-' + activeDayNum : '-all')}
          dayColor={activeDayColor}
          ready={!isItineraryLoading}
          members={members}
          layout={active ? itineraryView : 'hidden'}
        />
      </div>

      {/* Toast thông báo kết quả tối ưu lộ trình (đặt phía trên góc phải để không đè thanh bản quyền Leaflet) */}
      {optimizeToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 left-3 right-3 sm:left-auto sm:right-5 z-[650] sm:max-w-md rounded-2xl border bg-white p-4 shadow-xl flex items-start gap-3 animate-in slide-in-from-top-3 duration-200 dark:bg-zinc-900 ${
            optimizeToast.type === 'success'
              ? 'border-teal-200 dark:border-teal-800'
              : 'border-rose-200 dark:border-rose-800'
          }`}
        >
          {optimizeToast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5 dark:text-teal-400" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 dark:text-rose-400" />
          )}
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-extrabold text-slate-900 dark:text-zinc-100">
              {optimizeToast.message}
            </p>
            {optimizeToast.subMessage && (
              <p className="text-slate-500 mt-0.5 tabular-nums dark:text-zinc-400">
                {optimizeToast.subMessage}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOptimizeToast(null)}
            aria-label="Đóng thông báo"
            className="text-slate-400 hover:text-slate-600 cursor-pointer dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
