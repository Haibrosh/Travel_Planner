'use client';

import React from 'react';

export type CategoryType = 'all' | 'attraction' | 'restaurant' | 'cafe' | 'hotel';

export interface CategoryItem {
  id: CategoryType;
  label: string;
}

interface ExploreCategoryFilterProps {
  categories?: CategoryItem[];
  activeCategory: CategoryType;
  onSelectCategory: (id: CategoryType) => void;
}

const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'attraction', label: 'Điểm tham quan' },
  { id: 'restaurant', label: 'Nhà hàng' },
  { id: 'cafe', label: 'Quán cà phê' },
  { id: 'hotel', label: 'Khách sạn & Lưu trú' },
];

export const ExploreCategoryFilter: React.FC<ExploreCategoryFilterProps> = ({
  categories = DEFAULT_CATEGORIES,
  activeCategory,
  onSelectCategory,
}) => {
  return (
    <div className="flex w-full items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
      {categories.map((cat) => {
        const isActive = activeCategory === cat.id;
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition-all duration-200 cursor-pointer ${
              isActive
                ? 'bg-[#C84662] text-white shadow-sm'
                : 'border border-[#EFE7E9] bg-white/90 text-[#1F1A24] hover:border-[#E3919F] hover:bg-[#FDF2F4] hover:text-[#C84662]'
            }`}
          >
            {cat.label}
          </button>
        );
      })}
    </div>
  );
};
