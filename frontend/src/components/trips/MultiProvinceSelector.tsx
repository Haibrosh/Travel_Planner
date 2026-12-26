'use client';

import React from 'react';
import { ArrowLeft, MapPin, Plus, X } from 'lucide-react';

export interface ProvinceOption {
  provinceCode: string;
  name: string;
}

export interface MultiProvinceSelectorProps {
  selectedCodes: string[];
  options: ProvinceOption[];
  onChange: (nextCodes: string[]) => void;
}

export default function MultiProvinceSelector({
  selectedCodes,
  options,
  onChange,
}: MultiProvinceSelectorProps) {
  const effectiveCodes =
    selectedCodes.length > 0
      ? selectedCodes
      : [options[0]?.provinceCode ?? '68'];

  const primaryCode = effectiveCodes[0];
  const remainingOptions = options.filter(
    (opt) => !effectiveCodes.includes(opt.provinceCode)
  );

  const resolveName = (code: string) =>
    options.find((o) => o.provinceCode === code)?.name ?? `Mã tỉnh #${code}`;

  const handlePrimaryChange = (nextPrimary: string) => {
    const rest = effectiveCodes
      .slice(1)
      .filter((code) => code !== nextPrimary);
    onChange([nextPrimary, ...rest]);
  };

  const handleAddProvince = (nextCode: string) => {
    if (!nextCode || effectiveCodes.includes(nextCode)) return;
    onChange([...effectiveCodes, nextCode]);
  };

  const handleRemoveProvince = (codeToRemove: string) => {
    if (effectiveCodes.length <= 1) return;
    onChange(effectiveCodes.filter((code) => code !== codeToRemove));
  };

  const handleMoveLeft = (index: number) => {
    if (index <= 0 || index >= effectiveCodes.length) return;
    const copy = [...effectiveCodes];
    const tmp = copy[index - 1];
    copy[index - 1] = copy[index];
    copy[index] = tmp;
    onChange(copy);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold text-[#1F1A24]">
          Hành trình tỉnh / thành phố <span className="text-rose-500">*</span>
        </label>
        {effectiveCodes.length > 1 && (
          <span className="rounded-full bg-[#FDF2F4] border border-[#F5D0D6] px-2 py-0.5 text-[10px] font-extrabold text-[#C84662]">
            Liên tỉnh · {effectiveCodes.length} chặng
          </span>
        )}
      </div>

      {/* Dropdown chọn nhanh chặng đầu tiên (1 chạm cho chuyến đi 1 tỉnh) */}
      <div className="relative">
        <MapPin className="w-4 h-4 text-[#C84662] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <select
          aria-label="Điểm đến chính (chặng đầu)"
          value={primaryCode}
          onChange={(e) => handlePrimaryChange(e.target.value)}
          className="w-full rounded-xl border border-[#EFE7E9] bg-slate-50/70 pl-10 pr-3.5 py-2.5 text-sm text-[#1F1A24] focus:border-[#C84662] focus:bg-white focus:ring-2 focus:ring-[#C84662]/20 focus:outline-none transition-all cursor-pointer"
        >
          {options.map((d) => (
            <option key={d.provinceCode} value={d.provinceCode}>
              {effectiveCodes.length > 1 ? `Chặng 1: ${d.name}` : d.name}
            </option>
          ))}
        </select>
      </div>

      {/* Dải chip thứ tự hành trình liên tỉnh khi có từ 2 tỉnh trở lên */}
      {effectiveCodes.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] p-2.5">
          {effectiveCodes.map((code, idx) => (
            <span
              key={code}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                idx === 0
                  ? 'border-[#F5D0D6] bg-[#FDF2F4] text-[#C84662]'
                  : 'border-[#EFE7E9] bg-white text-[#1F1A24]'
              }`}
            >
              {idx > 0 && (
                <button
                  type="button"
                  onClick={() => handleMoveLeft(idx)}
                  title="Đưa lên chặng trước"
                  aria-label={`Đưa ${resolveName(code)} lên chặng trước`}
                  className="text-slate-400 hover:text-[#C84662] cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
              )}
              <span className="tabular-nums text-[10px] opacity-70">
                {idx + 1}.
              </span>
              <span>{resolveName(code)}</span>
              <button
                type="button"
                onClick={() => handleRemoveProvince(code)}
                title={`Gỡ ${resolveName(code)} khỏi hành trình`}
                aria-label={`Gỡ ${resolveName(code)}`}
                className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Dropdown thêm chặng tỉnh/thành tiếp theo */}
      {remainingOptions.length > 0 && (
        <div className="relative">
          <Plus className="w-3.5 h-3.5 text-[#5A5263] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            aria-label="Thêm tỉnh hoặc thành phố đi liên tỉnh"
            value=""
            onChange={(e) => {
              handleAddProvince(e.target.value);
            }}
            className="w-full rounded-xl border border-dashed border-[#D8CDD1] bg-white pl-9 pr-3.5 py-2 text-xs font-semibold text-[#5A5263] hover:border-[#C84662] hover:text-[#1F1A24] focus:border-[#C84662] focus:outline-none transition-colors cursor-pointer"
          >
            <option value="">
              + Thêm tỉnh / thành phố tiếp theo (đi liên tỉnh)...
            </option>
            {remainingOptions.map((d) => (
              <option key={d.provinceCode} value={d.provinceCode}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
