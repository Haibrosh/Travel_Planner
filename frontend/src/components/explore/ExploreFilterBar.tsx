'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Search, MapPin, ChevronDown, X } from 'lucide-react';

export interface ExploreFilterBarProps {
  selectedProvince: string;
  onSelectProvince: (province: string) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  provincesList: string[];
}

export const ExploreFilterBar: React.FC<ExploreFilterBarProps> = ({
  selectedProvince,
  onSelectProvince,
  searchQuery,
  onSearchChange,
  provincesList,
}) => {
  const [provinceInput, setProvinceInput] = useState<string>(
    selectedProvince === '' ? '' : selectedProvince
  );
  const [isProvinceOpen, setIsProvinceOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [prevSelectedProvince, setPrevSelectedProvince] = useState(selectedProvince);
  if (selectedProvince !== prevSelectedProvince) {
    setPrevSelectedProvince(selectedProvince);
    setProvinceInput(selectedProvince === '' ? '' : selectedProvince);
  }

  const filteredProvinces = provincesList.filter((p: string) =>
    p.toLowerCase().includes(provinceInput.toLowerCase())
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProvinceOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative flex w-full max-w-3xl min-w-0 mx-auto flex-col rounded-xl border border-[#EFE7E9] bg-white/95 p-1.5 shadow-sm transition focus-within:border-[#E3919F] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#C84662]/15 md:flex-row md:items-center md:gap-1">
      {/* 1. Phần chọn/tìm Tỉnh Thành */}
      <div
        className="relative flex h-11 w-full min-w-0 items-center justify-between px-3 md:w-[38%]"
        ref={dropdownRef}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <MapPin className="w-4 h-4 text-[#C84662] shrink-0 stroke-[2]" />
          <input
            type="text"
            value={provinceInput}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              setProvinceInput(e.target.value);
              setIsProvinceOpen(true);
            }}
            onClick={() => setIsProvinceOpen(true)}
            placeholder="Chọn tỉnh thành"
            className="w-full min-w-0 text-sm font-medium text-[#1F1A24] bg-transparent outline-none truncate placeholder:text-[#5A5263] cursor-pointer"
          />
        </div>
        <div className="ml-1 flex shrink-0 items-center gap-1 text-[#5A5263]">
          {provinceInput && (
            <button
              type="button"
              aria-label="Xóa tỉnh thành"
              onClick={(e: React.MouseEvent) => {
                e.stopPropagation();
                setProvinceInput('');
                onSelectProvince('');
              }}
              className="rounded p-0.5 hover:bg-[#FDF2F4] hover:text-[#C84662] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Mở danh sách tỉnh thành"
            onClick={() => setIsProvinceOpen(!isProvinceOpen)}
            className="rounded p-0.5 hover:text-[#1F1A24] cursor-pointer"
          >
            <ChevronDown className="w-4 h-4 stroke-[2]" />
          </button>
        </div>

        {/* Dropdown danh sách tỉnh thành xổ xuống */}
        {isProvinceOpen && (
          <div className="custom-scrollbar absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-[#EFE7E9] max-h-60 overflow-y-auto z-50 p-1.5">
            {filteredProvinces.length > 0 ? (
              filteredProvinces.map((prov: string, idx: number) => {
                const isAll = prov === 'Tất cả tỉnh thành';
                const active = isAll
                  ? selectedProvince === ''
                  : selectedProvince.toLowerCase() === prov.toLowerCase();
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      const val = isAll ? '' : prov;
                      setProvinceInput(val);
                      onSelectProvince(val);
                      setIsProvinceOpen(false);
                    }}
                    className={`px-3 py-2 text-sm rounded-lg cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FDF2F4] font-semibold text-[#C84662]'
                        : 'text-[#1F1A24] hover:bg-[#F2C0BD]/25'
                    }`}
                  >
                    {prov}
                  </div>
                );
              })
            ) : (
              <div className="px-3 py-3 text-sm text-[#5A5263] text-center font-medium">
                Không tìm thấy tỉnh thành phù hợp
              </div>
            )}
          </div>
        )}
      </div>

      {/* Đường phân cách giữa 2 phần */}
      <div className="hidden md:block w-px h-6 bg-[#EFE7E9] my-auto" />

      {/* 2. Phần tìm kiếm từ khóa địa điểm (~62%) */}
      <div className="relative flex h-11 w-full min-w-0 items-center px-3 md:w-[62%]">
        <Search className="w-4 h-4 text-[#5A5263] shrink-0 mr-2.5 stroke-[2]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => onSearchChange(e.target.value)}
          placeholder="Tìm kiếm địa điểm, quán ăn, khách sạn..."
          className="w-full min-w-0 text-sm text-[#1F1A24] bg-transparent outline-none truncate placeholder:text-[#5A5263]"
        />
      </div>
    </div>
  );
};
