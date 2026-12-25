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
      className="pastel-shadow pastel-shadow-hover group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white cursor-pointer transition-all hover:-translate-y-0.5"
    >
      {/* 1. Ảnh bìa tỉ lệ 16/10 */}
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
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* 1 badge phân loại kính mờ góc trái */}
        <span className="absolute left-2.5 top-2.5 max-w-[60%] truncate rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
          {primaryBadge}
        </span>

        {/* Rating sao rõ nét góc phải */}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
          {hasContent && (
            <span
              title="Có bài giới thiệu Wikipedia / Wikidata"
              className="inline-flex items-center justify-center rounded-full bg-[#C84662]/90 p-1 text-white shadow-sm backdrop-blur-xs"
            >
              <BookOpen className="h-3 w-3" />
            </span>
          )}
          {hasValidRating ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-xs font-bold text-[#1F1A24] shadow-sm">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              {Number(rating).toFixed(1)}
              {reviewCount ? (
                <span className="text-[10px] font-medium text-[#5A5263]">
                  ({reviewCount.toLocaleString("vi-VN")})
                </span>
              ) : null}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-white/90 px-2 py-1 text-[10px] font-semibold text-[#5A5263] shadow-sm">
              Mới
            </span>
          )}
        </div>
      </div>

      {/* 2. Nội dung gọn, địa chỉ 1 dòng cố định */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-1 text-[15px] font-bold text-[#1F1A24]">
          {title}
        </h3>

        <p className="mt-1 flex items-center gap-1.5 text-sm text-[#5A5263]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C84662]" />
          <span className="truncate">{address}</span>
        </p>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddToTrip?.(id);
          }}
          className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E3919F] bg-[#FDF2F4] py-2 text-sm font-semibold text-[#C84662] transition-all hover:border-[#C84662] hover:bg-[#C84662] hover:text-white active:scale-[0.98] cursor-pointer"
        >
          <Plus className="h-4 w-4 stroke-[2.2]" />
          <span>Thêm vào chuyến đi</span>
        </button>
      </div>
    </article>
  );
};
