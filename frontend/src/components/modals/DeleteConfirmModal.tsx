'use client';

import React from 'react';
import { X } from 'lucide-react';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title?: string;
  description?: string;
  warningText?: string;
  confirmLabel?: string;
  isLoading?: boolean;
}

export default function DeleteConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'XÁC NHẬN XÓA CHUYẾN ĐI',
  description = 'Toàn bộ lịch trình, chi phí và dữ liệu bạn đồng hành của chuyến đi sẽ bị xóa.',
  warningText = 'Hành động này không thể hoàn tác.',
  confirmLabel = 'Xóa chuyến đi',
  isLoading = false,
}: DeleteConfirmModalProps) {

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fadeIn">
      <div 
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
        className="bg-white w-full max-w-[500px] rounded-[20px] shadow-2xl overflow-hidden border border-slate-200/80 p-4 sm:p-6 relative min-w-0"
      >
        
        {/* Header Modal */}
      <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200/70">
        <h2 className="text-sm sm:text-base font-bold text-[#0F172A] tracking-wide uppercase">
          {title}
        </h2>
        <button
          type="button"
          disabled={isLoading}
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          <X className="w-5 h-5 stroke-[2]" />
        </button>
      </div>

      <div className="space-y-2 text-sm">
        <p className="font-medium text-[#0F172A]">
          {description}
        </p>
        <p className="text-red-600 text-xs font-medium pt-1">
          {warningText}
        </p>
      </div>

      <div className="flex items-center justify-end gap-2.5 sm:gap-3 mt-7 pt-4">
        <button
          type="button"
          disabled={isLoading}
          onClick={onClose}
          className="px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
        >
          Hủy
        </button>
        <button
          type="button"
          disabled={isLoading}
          onClick={async () => {
            await onConfirm();
            onClose();
          }}
          className="px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-red-600 rounded-xl hover:bg-red-700 shadow-md shadow-red-600/20 transition-all cursor-pointer disabled:opacity-60"
        >
          {isLoading ? 'Đang xử lý...' : confirmLabel}
        </button>
      </div>


      </div>
    </div>
  );
}