'use client';

import React from 'react';
import {
  X,
  Star,
  MapPin,
  Check,
  Navigation,
  Clock,
  Phone,
  Globe,
  Plus,
  Tag,
  BookOpen,
} from 'lucide-react';
import { usePlaceDetail } from '@/hooks/usePlaces';
import { getPlaceFallbackImage } from '@/services/explore.service';
import type { PlaceContent } from '@/types/explore';

export interface PlaceDetailData {
  id: string | number;
  title: string;
  category: string;
  subcategory?: string | null;
  address?: string;
  rating?: number | null;
  reviewCount?: number | null;
  imageUrl?: string;
  photoSource?: string | null;
  photoAttribution?: string | null;
  description?: string | null;
  openingHours?: string | null;
  phone?: string | null;
  website?: string | null;
  price?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rankingScore?: number | null;
  hasContent?: boolean;
  content?: PlaceContent | null;
  isVisited?: boolean;
}

export interface PlaceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  place: PlaceDetailData | null;
  onToggleVisited?: (id: string | number) => void;
  onAddToTrip?: (place: PlaceDetailData) => void;
}

export const PlaceDetailModal: React.FC<PlaceDetailModalProps> = ({
  isOpen,
  onClose,
  place,
  onToggleVisited,
  onAddToTrip,
}) => {
  const { data: fetchedPlace, isLoading } = usePlaceDetail(
    isOpen && place?.id ? place.id : null
  );
  const [failedImageSrc, setFailedImageSrc] = React.useState<string | null>(null);

  if (!isOpen || !place) return null;

  const rawCategory = fetchedPlace?.category || place.category || 'attraction';
  const fallbackImage = getPlaceFallbackImage(rawCategory, place.id);

  const displayTitle = fetchedPlace?.name || place.title;
  const displayCategory =
    fetchedPlace?.subcategory || fetchedPlace?.tags?.[0] || place.subcategory || place.category;
  const displayAddress =
    fetchedPlace?.address || place.address || 'Việt Nam';
  const displayRating =
    fetchedPlace !== undefined ? fetchedPlace.rating : (place.rating ?? null);
  const displayReviews =
    fetchedPlace !== undefined ? fetchedPlace.reviewCount : (place.reviewCount ?? null);
  const displayImage =
    fetchedPlace?.photoUrl || place.imageUrl || fallbackImage;
  const imgFailed = failedImageSrc === displayImage;
  const displayPhotoSource =
    fetchedPlace?.photoSource ?? place.photoSource ?? null;
  const displayPhotoAttribution =
    fetchedPlace?.photoAttribution ?? place.photoAttribution ?? null;
  const showPhotoAttribution =
    !imgFailed &&
    displayPhotoSource === 'wikimedia_commons' &&
    Boolean(displayPhotoAttribution);
  const displayContent = fetchedPlace?.content ?? place.content ?? null;
  const displayDescription =
    displayContent?.summary ?? fetchedPlace?.description ?? place.description;
  const displayHours = fetchedPlace?.openingHours ?? place.openingHours;
  const displayPhone = fetchedPlace?.phone ?? place.phone;
  const displayWebsite = fetchedPlace?.website ?? place.website;
  const displayPrice = fetchedPlace?.price ?? place.price;
  const lat = fetchedPlace?.latitude ?? place.latitude;
  const lng = fetchedPlace?.longitude ?? place.longitude;

  const hasValidRating =
    displayRating !== null &&
    displayRating !== undefined &&
    !Number.isNaN(Number(displayRating));

  const mapsQuery =
    lat !== null && lat !== undefined && lng !== null && lng !== undefined
      ? `${lat},${lng}`
      : `${displayTitle} ${displayAddress}`;

  const resolvedImage =
    !displayImage || imgFailed ? fallbackImage : displayImage;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-3 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={displayTitle}
        onClick={(e) => e.stopPropagation()}
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
        className="w-full max-w-[440px] max-h-[90dvh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-slate-200 animate-in slide-in-from-bottom-4 duration-200"
      >
        {/* 1. Header ảnh & Nút đóng */}
        <div className="relative w-full h-[180px] bg-slate-100">
          <img
            src={resolvedImage}
            alt={displayTitle}
            referrerPolicy="no-referrer"
            onError={() => {
              if (displayImage && failedImageSrc !== displayImage) {
                setFailedImageSrc(displayImage);
              }
            }}
            className="w-full h-full object-cover"
          />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-xs flex items-center justify-center text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="absolute bottom-3 left-4 right-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-extrabold bg-teal-600 text-white px-2.5 py-0.5 rounded-md uppercase tracking-wide">
              {displayCategory}
            </span>
            {displayPrice && (
              <span className="text-[10px] font-bold bg-white/90 text-slate-800 px-2 py-0.5 rounded-md flex items-center gap-1">
                <Tag className="w-3 h-3 text-teal-600" />
                {displayPrice}
              </span>
            )}
            {displayContent?.language === 'en' && (
              <span className="text-[10px] font-bold bg-sky-500/90 text-white px-2 py-0.5 rounded-md">
                Wikipedia EN
              </span>
            )}
          </div>
          <h3 className="text-base font-extrabold text-white mt-1.5 truncate drop-shadow-sm">
            {displayTitle}
          </h3>
        </div>
      </div>

      {showPhotoAttribution && (
        <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-100">
          <p className="text-[11px] text-slate-500 leading-snug truncate" title={displayPhotoAttribution ?? undefined}>
            {displayPhotoAttribution}
          </p>
        </div>
      )}

      {/* 2. Nội dung chi tiết */}
      <div className="p-4 flex flex-col gap-3 max-h-[60vh] overflow-y-auto">
        {isLoading && (
          <div className="h-1 w-full bg-slate-100 overflow-hidden rounded-full">
            <div className="h-full w-1/2 bg-teal-500 animate-pulse rounded-full" />
          </div>
        )}

        {/* Đánh giá & Mô tả */}
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            {hasValidRating ? (
              <>
                <span className="text-amber-500 font-extrabold flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-500" />
                  {Number(displayRating).toFixed(1)}
                </span>
                <span className="text-slate-400 font-medium">
                  {displayReviews
                    ? `(${displayReviews.toLocaleString('vi-VN')} đánh giá)`
                    : 'Google Maps Rating'}
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-500 font-semibold">
                <Star className="w-3.5 h-3.5 text-slate-300" />
                Chưa có đánh giá
              </span>
            )}
          </div>

          {displayDescription && (
            <p className="text-slate-600 leading-relaxed line-clamp-4">
              {displayDescription}
            </p>
          )}

          {/* Attribution bản quyền Wikipedia / Wikidata theo chuẩn V2 */}
          {displayContent && (
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 text-[11px] text-slate-500 space-y-1">
              <div className="flex items-center gap-1 font-semibold text-teal-700">
                <BookOpen className="w-3 h-3 shrink-0" />
                <span>Giới thiệu từ {displayContent.contentSource === 'wikidata' ? 'Wikidata' : 'Wikipedia'}</span>
              </div>
              {displayContent.attribution && (
                <p className="text-[10px] leading-snug text-slate-500 line-clamp-2">
                  {displayContent.attribution}
                </p>
              )}
              {displayContent.sourceWikiUrl && (
                <a
                  href={displayContent.sourceWikiUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-[10px] font-bold text-teal-600 hover:underline"
                >
                  Xem bài gốc ({displayContent.license}) →
                </a>
              )}
            </div>
          )}

          <div className="flex items-start gap-2 text-slate-600 font-medium pt-0.5">
            <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span className="leading-snug">{displayAddress}</span>
          </div>

          {displayHours && (
            <div className="flex items-center gap-2 text-slate-600 font-medium">
              <Clock className="w-4 h-4 text-teal-600 shrink-0" />
              <span>{displayHours}</span>
            </div>
          )}

          {(displayPhone || displayWebsite) && (
            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-slate-600">
              {displayPhone && (
                <a
                  href={`tel:${displayPhone}`}
                  className="inline-flex items-center gap-1 hover:text-teal-600 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-teal-600" />
                  <span>{displayPhone}</span>
                </a>
              )}
              {displayWebsite && (
                <a
                  href={displayWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-teal-600 hover:underline font-semibold"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Website</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Nút hành động */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onToggleVisited?.(place.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              place.isVisited
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{place.isVisited ? 'Đã ghé thăm' : 'Đánh dấu đã ghé'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            {onAddToTrip && (
              <button
                type="button"
                onClick={() =>
                  onAddToTrip({
                    ...place,
                    title: displayTitle,
                    category: rawCategory,
                    address: displayAddress,
                    rating: displayRating,
                    imageUrl: displayImage,
                    latitude: lat,
                    longitude: lng,
                  })
                }
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm vào lịch</span>
              </button>
            )}

            <a
              href={`https://google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Chỉ đường</span>
            </a>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
