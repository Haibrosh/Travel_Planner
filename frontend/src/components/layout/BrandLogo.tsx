import React from 'react';

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
}

const ICON_SIZES = {
  sm: 'w-8 h-8 rounded-[9px]',
  md: 'w-9 h-9 rounded-[10px]',
  lg: 'w-10 h-10 rounded-[11px]',
} as const;

const TEXT_SIZES = {
  sm: 'text-[17px]',
  md: 'text-[19px]',
  lg: 'text-[22px]',
} as const;

export const BrandMarkSvg: React.FC<{ className?: string }> = ({
  className = 'w-full h-full',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <rect width="36" height="36" rx="9.5" fill="currentColor" />
    <rect
      x="1"
      y="1"
      width="34"
      height="34"
      rx="8.5"
      stroke="#FFFFFF"
      strokeOpacity="0.22"
      strokeWidth="1"
    />
    {/* Cung đường hành trình dưới chân ghim */}
    <path
      d="M7.5 28.2C11.3 25.9 15.1 25.4 18 27.1C20.9 28.8 24.7 28.3 28.5 26"
      stroke="#FAD2DA"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {/* Thân ghim bản đồ trắng sắc nét */}
    <path
      d="M18 5.2C12.59 5.2 8.2 9.59 8.2 15C8.2 21.65 15.92 27.85 17.08 28.74C17.62 29.15 18.38 29.15 18.92 28.74C20.08 27.85 27.8 21.65 27.8 15C27.8 9.59 23.41 5.2 18 5.2Z"
      fill="#FFFFFF"
    />
    {/* Mặt la bàn định hướng 2 tông Đỏ Berry & Xanh Ngọc */}
    <circle
      cx="18"
      cy="14.8"
      r="6.1"
      fill="#FCFBF9"
      stroke="#F5D0D6"
      strokeWidth="0.9"
    />
    <path d="M21.9 10.9L19.45 16.25L16.55 13.35L21.9 10.9Z" fill="#C84662" />
    <path d="M14.1 18.7L16.55 13.35L19.45 16.25L14.1 18.7Z" fill="#1F7A63" />
    <circle cx="18" cy="14.8" r="1.35" fill="#FFFFFF" />
  </svg>
);

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showWordmark = true,
  wordmarkClassName,
  className = '',
}) => {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className={`${ICON_SIZES[size]} text-[#C84662] group-hover:text-[#AD354F] transition-colors inline-flex items-center justify-center shrink-0 overflow-hidden`}
      >
        <BrandMarkSvg />
      </span>
      {showWordmark && (
        <span
          className={
            wordmarkClassName ??
            `${TEXT_SIZES[size]} font-extrabold tracking-[-0.02em] text-[#1F1A24] whitespace-nowrap`
          }
        >
          Travel Planner
        </span>
      )}
    </span>
  );
};

export default BrandLogo;
