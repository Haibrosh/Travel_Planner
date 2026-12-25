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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[3px] p-0 sm:p-6 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={displayTitle}
        onClick={(e) => e.stopPropagation()}
        style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
        className="w-full max-w-2xl max-h-[90dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/90 animate-in slide-in-from-bottom-4 duration-200"
      >
        {/* 1. Header ảnh & Nút đóng */}
        <div className="relative w-full h-[230px] sm:h-[270px] shrink-0 bg-slate-100">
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
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/25 to-slate-900/10" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết địa điểm"
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#1F1A24] shadow-md flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4.5 h-4.5 stroke-[2.4]" />
          </button>

          <div className="absolute bottom-4 left-5 right-5 sm:bottom-5 sm:left-6 sm:right-6">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold bg-[#C84662] text-white px-3 py-1 rounded-full uppercase tracking-wide shadow-xs">
                {displayCategory}
              </span>
              {displayPrice && (
                <span className="text-xs font-bold bg-white/95 text-[#1F1A24] px-3 py-1 rounded-full flex items-center gap-1 shadow-xs">
                  <Tag className="w-3.5 h-3.5 text-[#C84662]" />
                  {displayPrice}
                </span>
              )}
              {displayContent?.language === 'en' && (
                <span className="text-xs font-bold bg-sky-600/95 text-white px-3 py-1 rounded-full shadow-xs">
                  Wikipedia EN
                </span>
              )}
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-2.5 leading-snug line-clamp-2 drop-shadow-sm">
              {displayTitle}
            </h3>
          </div>
        </div>

        {showPhotoAttribution && (
          <div className="shrink-0 px-5 sm:px-6 py-2 bg-slate-50 border-b border-[#EFE7E9]/70">
            <p
              className="text-xs text-[#5A5263] leading-snug truncate"
              title={displayPhotoAttribution ?? undefined}
            >
              {displayPhotoAttribution}
            </p>
          </div>
        )}

        {/* 2. Nội dung chi tiết (cuộn độc lập) */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {isLoading && (
            <div className="h-1 w-full bg-slate-100 overflow-hidden rounded-full">
              <div className="h-full w-1/2 bg-[#C84662] animate-pulse rounded-full" />
            </div>
          )}

          {/* Đánh giá */}
          <div className="flex items-center gap-2 text-sm font-bold text-[#1F1A24]">
            {hasValidRating ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-amber-700 font-extrabold tabular-nums">
                  <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                  {Number(displayRating).toFixed(1)}
                </span>
                <span className="text-[#5A5263] font-medium tabular-nums">
                  {displayReviews
                    ? `${displayReviews.toLocaleString('vi-VN')} đánh giá`
                    : 'Google Maps Rating'}
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#5A5263] font-semibold">
                <Star className="w-4 h-4 text-slate-300" />
                Chưa có đánh giá
              </span>
            )}
          </div>

          {/* Mô tả */}
          {displayDescription && (
            <p className="text-sm sm:text-[15px] text-[#5A5263] leading-relaxed">
              {displayDescription}
            </p>
          )}

          {/* Khối thông tin địa điểm (địa chỉ, giờ mở cửa, liên hệ) */}
          <div className="rounded-2xl bg-slate-50 border border-[#EFE7E9] p-4 space-y-3 text-sm text-[#1F1A24]">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4.5 h-4.5 text-rose-500 shrink-0 mt-0.5" />
              <span className="leading-snug font-medium">{displayAddress}</span>
            </div>

            {displayHours && (
              <div className="flex items-start gap-2.5">
                <Clock className="w-4.5 h-4.5 text-[#C84662] shrink-0 mt-0.5" />
                <span className="leading-snug font-medium">{displayHours}</span>
              </div>
            )}

            {(displayPhone || displayWebsite) && (
              <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-[#EFE7E9]">
                {displayPhone && (
                  <a
                    href={`tel:${displayPhone}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#1F1A24] hover:text-[#AD354F] transition-colors"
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
                    className="inline-flex items-center gap-1.5 text-[#C84662] hover:underline font-bold"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Trang web chính thức</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Attribution bản quyền Wikipedia / Wikidata */}
          {displayContent && (
            <div className="rounded-2xl border border-[#F5D0D6] bg-[#FDF2F4]/40 p-4 text-xs text-[#5A5263] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#AD354F]">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>
                  Giới thiệu từ{' '}
                  {displayContent.contentSource === 'wikidata'
                    ? 'Wikidata'
                    : 'Wikipedia'}
                </span>
              </div>
              {displayContent.attribution && (
                <p className="leading-relaxed text-[#5A5263]">
                  {displayContent.attribution}
                </p>
              )}
              {displayContent.sourceWikiUrl && (
                <a
                  href={displayContent.sourceWikiUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-bold text-[#C84662] hover:underline pt-0.5"
                >
                  Xem bài gốc ({displayContent.license}) →
                </a>
              )}
            </div>
          )}
        </div>

        {/* 3. Thanh hành động cố định phía dưới */}
        <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-[#EFE7E9]/70 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onToggleVisited?.(place.id)}
            className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              place.isVisited
                ? 'bg-[#E8F5F0] text-[#1F7A63] border border-[#BBDDCE]'
                : 'bg-white border border-[#EFE7E9] hover:bg-slate-100 text-[#1F1A24]'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{place.isVisited ? 'Đã ghé thăm' : 'Đánh dấu đã ghé'}</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <a
              href={`https://google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 bg-white border border-[#F5D0D6] hover:bg-[#FDF2F4] text-[#C84662] rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors"
            >
              <Navigation className="w-4 h-4" />
              <span>Chỉ đường</span>
            </a>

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
                className="h-10 px-5 bg-[#C84662] hover:bg-[#AD354F] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm shadow-[#C84662]/20 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Thêm vào lịch</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
