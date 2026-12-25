"use client";

import React, { useState } from "react";
import { MapPin, Plus, Star, BookOpen } from "lucide-react";
import { getPlaceFallbackImage } from "@/services/explore.service";

export interface ExploreCardProps {
  id: string | number;
  title: string;
  imageUrl: string;
  category?: string;
  rating?: number | null;
  reviewCount?: number | null;
  hasContent?: boolean;
  tags: string[];
  address: string;
  onAddToTrip?: (id: string | number) => void;
  onClick?: (id: string | number) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  attraction: "Điểm tham quan",
  restaurant: "Nhà hàng",
  cafe: "Quán cà phê",
  hotel: "Khách sạn",
};

export const ExploreCard: React.FC<ExploreCardProps> = ({
  id,
  title,
  imageUrl,
  category = "attraction",
  rating,
  reviewCount,
  hasContent,
  tags,
  address,
  onAddToTrip,
  onClick,
}) => {
  const fallbackImg = getPlaceFallbackImage(category, id);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const resolvedSrc =
    !imageUrl || failedImageUrl === imageUrl ? fallbackImg : imageUrl;
  const hasValidRating =
    rating !== null && rating !== undefined && !Number.isNaN(Number(rating));
  const primaryBadge = tags?.[0] || CATEGORY_LABELS[category] || "Khám phá";

  return (
    <article
      onClick={() => onClick?.(id)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick?.(id);
        }
      }}
      className="pastel-shadow pastel-shadow-hover group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#E3CFD4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84662] focus-visible:ring-offset-2"
    >
      {/* 1. Ảnh bìa tỉ lệ 16/10 + Thao tác Thêm ẩn hiện tinh tế góc dưới phải khi hover */}
      <div className="relative aspect-[16/10] w-full flex-shrink-0 overflow-hidden bg-[#F2C0BD]/20">
        <img
          src={resolvedSrc}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            if (imageUrl && failedImageUrl !== imageUrl) {
              setFailedImageUrl(imageUrl);
            }
          }}
          className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.33,1,0.68,1)] group-hover:scale-105"
        />

        {/* Lớp phủ đáy nhẹ chỉ xuất hiện khi hover để nổi bật nút Thêm mà không làm đục ảnh khi nghỉ */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100"
          style={{
            background:
              "linear-gradient(180deg, rgba(15,23,42,0) 0%, rgba(15,23,42,0.52) 100%)",
          }}
        />

        {/* Badge phân loại góc trái trên */}
        <span className="pointer-events-none absolute left-2.5 top-2.5 max-w-[58%] truncate rounded-full bg-slate-950/60 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
          {primaryBadge}
        </span>

        {/* Rating sao góc phải trên */}
        <div className="pointer-events-none absolute right-2.5 top-2.5 flex items-center gap-1">
          {hasContent && (
            <span
              title="Có bài giới thiệu Wikipedia / Wikidata"
              className="inline-flex items-center justify-center rounded-full bg-[#C84662]/90 p-1 text-white shadow-xs backdrop-blur-xs"
            >
              <BookOpen className="h-3 w-3" />
            </span>
          )}
          {hasValidRating ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-xs font-bold text-[#1F1A24] shadow-xs tabular-nums">
              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
              {Number(rating).toFixed(1)}
              {reviewCount ? (
                <span className="text-[11px] font-medium text-[#5A5263]">
                  ({reviewCount.toLocaleString("vi-VN")})
                </span>
              ) : null}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[#5A5263] shadow-xs">
              Mới
            </span>
          )}
        </div>

        {/* Nút "+ Thêm vào chuyến đi" nhỏ gọn, chỉ trượt lên khi hover/focus trên desktop */}
        {onAddToTrip && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToTrip(id);
            }}
            aria-label={`Thêm ${title} vào chuyến đi`}
            className="absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-[#1F1A24] shadow-md backdrop-blur-xs transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#C84662] hover:text-white active:scale-95 cursor-pointer [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:translate-y-1.5 [@media(hover:hover)]:pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:translate-y-0 group-focus-within:pointer-events-auto"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Thêm vào chuyến đi</span>
          </button>
        )}
      </div>

      {/* 2. Nội dung thoáng gọn, không bị nút to chiếm 1/2 diện tích */}
      <div className="flex flex-1 flex-col justify-center px-3.5 py-3">
        <h3 className="line-clamp-1 text-[15px] font-bold text-[#1F1A24] transition-colors duration-150 group-hover:text-[#C84662]">
          {title}
        </h3>

        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#5A5263]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C84662]" />
          <span className="truncate">{address}</span>
        </p>
      </div>
    </article>
  );
};
