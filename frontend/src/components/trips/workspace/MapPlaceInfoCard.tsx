'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Globe,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { usePlaceDetail } from '@/hooks/usePlaces';
import {
  CATEGORY_LABEL_MAP,
  formatRatingLabel,
  getPlaceFallbackImage,
} from '@/services/explore.service';

export interface InspectedPlaceSummary {
  placeId: number;
  name: string;
  category: string;
  subcategory?: string | null;
  address?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  photoUrl?: string | null;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  tags?: string[];
}

export interface MapPlaceInfoCardProps {
  place: InspectedPlaceSummary;
  activeDayNum: number;
  isInActiveDay: boolean;
  isAdding?: boolean;
  onClose: () => void;
  onAddToDay?: () => void;
}

export const MapPlaceInfoCard: React.FC<MapPlaceInfoCardProps> = ({
  place,
  activeDayNum,
  isInActiveDay,
  isAdding = false,
  onClose,
  onAddToDay,
}) => {
  const { data: fetchedPlace, isLoading } = usePlaceDetail(place.placeId);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const rawCategory = fetchedPlace?.category || place.category || 'attraction';
  const fallbackImg = getPlaceFallbackImage(rawCategory, place.placeId);

  const displayName = fetchedPlace?.name || place.name;
  const displayAddress = fetchedPlace?.address || place.address || 'Đang cập nhật địa chỉ';
  const displayRating =
    fetchedPlace !== undefined ? fetchedPlace.rating : (place.rating ?? null);
  const displayReviews =
    fetchedPlace !== undefined ? fetchedPlace.reviewCount : (place.reviewCount ?? null);
  const displayContent = fetchedPlace?.content ?? null;
  const displayDescription =
    displayContent?.summary ?? fetchedPlace?.description ?? place.description;
  const displayHours = fetchedPlace?.openingHours ?? null;
  const displayPhone = fetchedPlace?.phone ?? null;
  const displayWebsite = fetchedPlace?.website ?? null;
  const displayPrice = fetchedPlace?.price ?? null;
  const lat = fetchedPlace?.latitude ?? place.latitude ?? null;
  const lng = fetchedPlace?.longitude ?? place.longitude ?? null;
  const hasCoordinates =
    lat !== null && lng !== null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng));

  const rawPhoto = fetchedPlace?.photoUrl || place.photoUrl || fallbackImg;
  const resolvedPhoto = !rawPhoto || failedSrc === rawPhoto ? fallbackImg : rawPhoto;

  const hasValidRating =
    displayRating !== null &&
    displayRating !== undefined &&
    !Number.isNaN(Number(displayRating));

  const displayTags = Array.from(
    new Set(
      [
        CATEGORY_LABEL_MAP[rawCategory] || null,
        fetchedPlace?.subcategory || place.subcategory || null,
        ...(fetchedPlace?.tags ?? place.tags ?? []),
      ].filter((tag): tag is string => Boolean(tag && tag.trim()))
    )
  ).slice(0, 4);

  const mapsQuery = hasCoordinates
    ? `${lat},${lng}`
    : `${displayName} ${displayAddress}`;

  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="pointer-events-none flex w-full flex-col gap-2"
    >
      {/* Nút đóng nổi góc phải phía trên card */}
      <div className="pointer-events-auto flex items-center justify-end px-1">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung thông tin địa điểm"
          title="Đóng"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#5A5263] shadow-lg ring-1 ring-slate-200/80 hover:bg-slate-100 hover:text-[#1F1A24] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>

      {/* Khung thông tin địa điểm nền trắng */}
      <div className="pointer-events-auto w-full rounded-2xl border border-slate-200/90 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[50vh]">
        {/* Thanh trạng thái đang tải chi tiết */}
        {isLoading && (
          <div className="h-1 w-full bg-slate-100 overflow-hidden shrink-0">
            <div className="h-full w-1/2 bg-[#C84662] animate-pulse" />
          </div>
        )}

        <div className="overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* Phần đầu: Tên + Mô tả bên trái, Ảnh thumbnail bên phải */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-start gap-2">
                <MapPin className="w-5 h-5 text-[#C84662] shrink-0 mt-0.5 stroke-[2.3]" />
                <h3 className="text-lg font-extrabold text-[#1F1A24] leading-snug line-clamp-2">
                  {displayName}
                </h3>
              </div>

              {displayDescription ? (
                <p className="text-sm text-[#5A5263] leading-relaxed line-clamp-4">
                  {displayDescription}
                </p>
              ) : (
                <p className="text-sm text-slate-400 italic">
                  Chưa có mô tả chi tiết cho địa điểm này.
                </p>
              )}
            </div>

            <div className="w-36 h-24 sm:w-44 sm:h-28 shrink-0 overflow-hidden rounded-xl bg-slate-100 border border-[#EFE7E9]">
              <img
                src={resolvedPhoto}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => {
                  if (rawPhoto && failedSrc !== rawPhoto) {
                    setFailedSrc(rawPhoto);
                  }
                }}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Hàng nút hành động */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isInActiveDay ? (
              <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#E8F5F0] border border-[#BBDDCE] px-4 text-xs font-bold text-[#1F7A63]">
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Đã có trong Ngày {activeDayNum}</span>
              </span>
            ) : (
              onAddToDay && (
                <button
                  type="button"
                  disabled={isAdding}
                  onClick={onAddToDay}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>{isAdding ? 'Đang thêm...' : `Thêm vào Ngày ${activeDayNum}`}</span>
                </button>
              )
            )}

            <a
              href={`https://google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-white hover:bg-slate-50 px-3.5 text-xs font-bold text-[#5A5263] transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 text-[#C84662]" />
              <span>Chỉ đường</span>
            </a>

            {displayContent?.sourceWikiUrl && (
              <a
                href={displayContent.sourceWikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-white hover:bg-[#FDF2F4]/60 px-3.5 text-xs font-bold text-[#C84662] transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{displayContent.contentSource === 'wikidata' ? 'Wikidata' : 'Wikipedia'}</span>
              </a>
            )}
          </div>

          {/* Tags danh mục & giá */}
          {(displayTags.length > 0 || displayPrice) && (
            <div className="flex flex-wrap items-center gap-2">
              {displayTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-[#5A5263]"
                >
                  {tag}
                </span>
              ))}
              {displayPrice && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FDF2F4] px-3 py-1 text-xs font-bold text-[#C84662]">
                  <Tag className="w-3.5 h-3.5" />
                  {displayPrice}
                </span>
              )}
            </div>
          )}

          {/* Đánh giá, Địa chỉ, Giờ mở cửa, Liên hệ */}
          <div className="space-y-2 pt-3 border-t border-[#EFE7E9]/70 text-[13px] text-[#5A5263]">
            <div className="flex items-center gap-1.5 font-bold text-[#1F1A24]">
              {hasValidRating ? (
                <>
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span className="tabular-nums">{formatRatingLabel(displayRating)}</span>
                  <span className="font-medium text-[#5A5263] tabular-nums">
                    {displayReviews
                      ? `(${displayReviews.toLocaleString('vi-VN')} đánh giá)`
                      : 'Google Maps Rating'}
                  </span>
                </>
              ) : (
                <>
                  <Star className="w-4 h-4 text-slate-300" />
                  <span className="font-medium text-[#5A5263]">Chưa có đánh giá</span>
                </>
              )}
            </div>

            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span className="leading-snug">{displayAddress}</span>
            </div>

            {displayHours && (
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="leading-snug">{displayHours}</span>
              </div>
            )}

            {(displayPhone || displayWebsite) && (
              <div className="flex flex-wrap items-center gap-4 pt-0.5">
                {displayPhone && (
                  <a
                    href={`tel:${displayPhone}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#5A5263] hover:text-[#AD354F]"
                  >
                    <Phone className="w-4 h-4 text-[#C84662]" />
                    <span>{displayPhone}</span>
                  </a>
                )}
                {displayWebsite && (
                  <a
                    href={displayWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-[#C84662] hover:underline"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Website</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
