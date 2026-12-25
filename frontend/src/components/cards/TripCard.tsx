'use client';

import React from 'react';
import { Pencil, Archive, Trash2, Plus } from 'lucide-react';

export interface TripCardProps {
  id: string;
  title: string;
  imageUrl?: string;
  memberCount: number;
  dayCount: number;
  placeCount: number;
  isArchived?: boolean; // <-- Thêm prop trạng thái lưu trữ
  onEdit?: (id: string) => void;
  onArchive?: (id: string) => void;
  onDelete?: (id: string) => void;
  onClick?: (id: string) => void;
}

export const TripCard: React.FC<TripCardProps> = ({
  id,
  title,
  imageUrl = 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=600&q=80',
  memberCount,
  dayCount,
  placeCount,
  isArchived = false, // Mặc định là chưa lưu trữ
  onEdit,
  onArchive,
  onDelete,
  onClick,
}) => {
  return (
    <div
      onClick={() => onClick?.(id)}
      style={{
        boxShadow: '0px 10px 20px rgba(0, 0, 0, 0.06)',
        fontFamily: "'Be Vietnam Pro', system-ui, sans-serif",
      }}
      className={`relative w-full rounded-[22px] border border-[#EFE7E9] bg-white overflow-hidden group cursor-pointer transition-all hover:-translate-y-1 hover:shadow-lg ${
        isArchived ? 'opacity-80 saturate-75' : ''
      }`}
    >
      {/* 1. Phần ảnh bìa phía trên */}
      <div className="relative w-full h-[175px] overflow-hidden">
        <img
          src={imageUrl}
          alt={title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />

        {/* Lớp phủ gradient chuẩn từ SVG */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: isArchived
              ? 'linear-gradient(180deg, rgba(100, 116, 139, 0) 45%, #5A5263 100%)'
              : 'linear-gradient(180deg, rgba(100, 116, 139, 0) 45%, #C84662 100%)',
          }}
        />

        {/* Huy hiệu hiển thị khi đã lưu trữ */}
        {isArchived && (
          <div className="absolute top-3.5 left-3.5 z-10 px-2.5 py-1 rounded-md bg-slate-800/80 backdrop-blur-sm text-white text-[10px] font-extrabold tracking-wider uppercase">
            ĐÃ LƯU TRỮ
          </div>
        )}

        {/* Cụm 3 nút icon góc trên phải — ẩn khi nghỉ, hiện mượt khi hover */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:-translate-y-1 [@media(hover:hover)]:pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:translate-y-0 group-focus-within:pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit?.(id);
            }}
            className="w-7 h-7 rounded-full bg-white/95 text-[#1F1A24] hover:bg-[#1F1A24] hover:text-white flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer"
            title="Sửa"
          >
            <Pencil className="w-3 h-3 stroke-[2.2]" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onArchive?.(id);
            }}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer ${
              isArchived
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'bg-white/95 text-[#1F1A24] hover:bg-[#1F1A24] hover:text-white'
            }`}
            title={isArchived ? 'Bỏ lưu trữ' : 'Lưu trữ'}
          >
            <Archive className="w-3 h-3 stroke-[2.2]" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete?.(id);
            }}
            className="w-7 h-7 rounded-full bg-white/95 text-[#5A5263] hover:bg-rose-600 hover:text-white flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer"
            title="Xóa"
          >
            <Trash2 className="w-3 h-3 stroke-[2.2]" />
          </button>
        </div>

        {/* Tiêu đề chuyến đi */}
        <div className="absolute bottom-3 left-4 right-4 z-10">
          <h3 className="text-[20px] font-extrabold text-white tracking-wide uppercase drop-shadow-sm truncate">
            {title}
          </h3>
        </div>
      </div>

      {/* 2. Phần thông số 3 cột phía dưới */}
      <div className="h-[80px] bg-[#FCFBF9] flex items-center justify-around px-2 text-center">
        {/* Cột Thành viên */}
        <div className="flex flex-col items-center justify-center flex-1">
          <span className="text-[17px] font-extrabold text-[#1F1A24] leading-tight">
            {memberCount}
          </span>
          <span className="text-[11px] font-medium text-[#5A5263] mt-0.5">
            thành viên
          </span>
        </div>

        <div className="h-7 w-[1px] bg-[#EFE7E9]" />

        {/* Cột Ngày */}
        <div className="flex flex-col items-center justify-center flex-1">
          <span className="text-[17px] font-extrabold text-[#1F1A24] leading-tight">
            {dayCount}
          </span>
          <span className="text-[11px] font-medium text-[#5A5263] mt-0.5">
            Ngày
          </span>
        </div>

        <div className="h-7 w-[1px] bg-[#EFE7E9]" />

        {/* Cột Địa điểm */}
        <div className="flex flex-col items-center justify-center flex-1">
          <span className="text-[17px] font-extrabold text-[#1F1A24] leading-tight">
            {placeCount}
          </span>
          <span className="text-[11px] font-medium text-[#5A5263] mt-0.5">
            Địa điểm
          </span>
        </div>
      </div>
    </div>
  );
};

/* Thẻ tạo chuyến đi mới (Dashed Card) */
export interface CreateTripDashedCardProps {
  onClick?: () => void;
}

export const CreateTripDashedCard: React.FC<CreateTripDashedCardProps> = ({
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="w-full min-h-[246px] h-full rounded-2xl border border-dashed border-[#D6C7CC] bg-white/70 flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all duration-200 hover:bg-white hover:border-[#C84662] group"
    >
      <div className="w-10 h-10 rounded-full bg-[#FDF2F4] text-[#C84662] group-hover:bg-[#C84662] group-hover:text-white flex items-center justify-center mb-3 transition-colors duration-200">
        <Plus className="w-5 h-5 stroke-[2.3]" />
      </div>

      <span className="text-[16px] font-bold text-[#1F1A24] tracking-tight">
        Chuyến đi mới
      </span>
      <span className="text-[12px] font-normal text-[#5A5263] mt-1">
        Lên kế hoạch cho 1 chuyến đi mới
      </span>
    </div>
  );
};