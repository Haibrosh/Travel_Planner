'use client';

import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  MapPin,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  X,
} from 'lucide-react';

type ActiveModalTest =
  | 'delete'
  | 'invite'
  | 'add-expense'
  | 'add-to-trip'
  | 'place-detail'
  | 'explore-detail';

export default function UiTestPage() {
  const [activeModal, setActiveModal] = useState<ActiveModalTest>('add-to-trip');
  const [isOpen, setIsOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState('Đà Lạt Săn Mây & Cà Phê Đồi Thông');
  const [selectedDay, setSelectedDay] = useState('Ngày 1 (14/11)');
  const [expenseTitle, setExpenseTitle] = useState('Lẩu Gà Lá É Tao Ngộ');
  const [expenseAmount, setExpenseAmount] = useState('900000');

  const openModal = (m: ActiveModalTest) => {
    setActiveModal(m);
    setIsOpen(true);
  };

  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      className="min-h-screen bg-[#F8FAFC] text-[#0F172A] p-3 sm:p-6 space-y-4"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
        <p className="text-xs font-extrabold text-[#0F766E]">
          UI TEST • CỤM D (Modal & Popup — dữ liệu mẫu độc lập)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'add-to-trip', label: 'Thêm vào chuyến đi' },
              { id: 'add-expense', label: 'Thêm khoản chi' },
              { id: 'invite', label: 'Chia sẻ & Mời' },
              { id: 'delete', label: 'Xác nhận xóa' },
              { id: 'place-detail', label: 'Chi tiết địa điểm' },
              { id: 'explore-detail', label: 'Chi tiết khám phá' },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => openModal(btn.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeModal === btn.id && isOpen
                  ? 'bg-[#14B8A6] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. AddToTripModal */}
      {isOpen && activeModal === 'add-to-trip' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-[420px] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 sm:px-6 pt-5 pb-4 border-b border-[#E2E8F0]">
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Thêm vào chuyến đi
              </h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#64748B] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 sm:space-y-5">
              <div className="flex items-center gap-2 rounded-xl bg-teal-50/70 border border-teal-200/70 px-3.5 py-2.5 text-xs font-bold text-teal-900">
                <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                <span className="truncate">KDL Sinh Thái Cao Nguyên Hoa Đà Lạt</span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4">
                <span className="text-xs font-bold text-[#0F172A] whitespace-nowrap">
                  Chọn chuyến đi
                </span>
                <div className="relative w-full sm:w-[220px]">
                  <select
                    value={selectedTrip}
                    onChange={(e) => setSelectedTrip(e.target.value)}
                    className="w-full h-[40px] px-3.5 pr-8 bg-white border border-[#CBD5E1] rounded-xl text-xs font-bold text-[#0F172A] appearance-none cursor-pointer"
                  >
                    <option>Đà Lạt Săn Mây & Cà Phê Đồi Thông</option>
                    <option>Khám phá Vũng Tàu cuối tuần</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4">
                <span className="text-xs font-bold text-[#0F172A] whitespace-nowrap">
                  Chọn ngày trong lịch trình
                </span>
                <div className="relative w-full sm:w-[170px]">
                  <select
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(e.target.value)}
                    className="w-full h-[40px] px-3.5 pr-8 bg-white border border-[#CBD5E1] rounded-xl text-xs font-bold text-[#0F172A] appearance-none cursor-pointer"
                  >
                    <option>Ngày 1 (14/11)</option>
                    <option>Ngày 2 (15/11)</option>
                    <option>Ngày 3 (16/11)</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 pb-6 pt-2">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full h-[44px] rounded-full bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-bold shadow-md shadow-teal-500/20 cursor-pointer"
              >
                Lưu vào lịch trình
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. AddExpenseModal */}
      {isOpen && activeModal === 'add-expense' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Thêm khoản chi mới
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Chọn người trả, cách chia tiền và đính kèm ảnh hóa đơn
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Tên khoản chi
                </label>
                <input
                  type="text"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Tổng số tiền (VND)
                </label>
                <input
                  type="number"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 space-y-2">
              <span className="text-xs font-extrabold text-slate-800 block">
                Chia đều cho nhóm
              </span>
              {['ohlavienn', 'minhanh', 'quocdat'].map((u) => (
                <div
                  key={u}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#14B8A6] bg-teal-50/40 px-3 py-2 text-xs"
                >
                  <span className="font-bold text-slate-800">@{u}</span>
                  <span className="font-extrabold text-[#0F766E] tabular-nums">
                    {Math.round((Number(expenseAmount) || 0) / 3).toLocaleString('vi-VN')}đ
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Lưu khoản chi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. InviteCollaboratorModal */}
      {isOpen && activeModal === 'invite' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start sm:items-center justify-between gap-2.5 border-b border-slate-100 px-4 sm:px-6 py-3.5 sm:py-4">
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900">
                  Chia sẻ chuyến đi
                </h2>
                <p className="text-xs text-slate-500">
                  Mời bạn bè cùng lên lịch trình, quản lý chi phí và hành lý
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 min-w-0">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="text-[11px] sm:text-xs font-extrabold text-slate-700 leading-snug min-w-0">
                    Link mời (hiệu lực 7 ngày)
                  </span>
                  <button
                    type="button"
                    className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-[11px] font-bold text-[#0F766E] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3 shrink-0" />
                    <span>Tạo mới link</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value="https://travelsync.app/trips/join?token=dalat-demo-2026"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#14B8A6] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Đã copy' : 'Copy link'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. DeleteConfirmModal */}
      {isOpen && activeModal === 'delete' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-[500px] rounded-[20px] shadow-2xl overflow-hidden border border-slate-200/80 p-4 sm:p-6 relative min-w-0">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-200/70">
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A] tracking-wide uppercase">
                XÁC NHẬN XÓA CHUYẾN ĐI
              </h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-medium text-[#0F172A]">
                Bạn có chắc muốn xóa chuyến đi này?
              </p>
              <p className="text-[#64748B] text-xs leading-relaxed">
                Toàn bộ lịch trình, chi phí và dữ liệu bạn đồng hành của chuyến đi sẽ bị xóa.
              </p>
              <p className="text-red-600 text-xs font-medium pt-1">
                Hành động này không thể hoàn tác.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 mt-6 pt-3">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-red-600 rounded-xl cursor-pointer"
              >
                Xóa chuyến đi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. PlaceDetailModal */}
      {isOpen && activeModal === 'place-detail' && (
        <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:bottom-6 sm:right-6 z-40 w-auto sm:w-full max-w-[420px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
          <div className="relative w-full h-[170px] bg-slate-100">
            <img
              src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80"
              alt="Đà Lạt"
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/40 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="absolute bottom-3 left-4 right-4 text-white">
              <span className="text-[10px] font-extrabold bg-teal-600 px-2 py-0.5 rounded-md uppercase">
                Điểm tham quan
              </span>
              <h3 className="text-base font-extrabold mt-1 truncate">
                KDL Sinh Thái Cao Nguyên Hoa Đà Lạt
              </h3>
            </div>
          </div>
          <div className="p-4 space-y-3 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>4.5</span>
              <span className="text-slate-400 font-medium">(420 đánh giá)</span>
            </div>
            <div className="flex items-start gap-2 text-slate-600">
              <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>Đường Cam Ly, Phường 5, Đà Lạt, Lâm Đồng</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => openModal('add-to-trip')}
                className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm vào lịch</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. ExploreDetailModal */}
      {isOpen && activeModal === 'explore-detail' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[500px] bg-[#F8FAFC] rounded-[16px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] overflow-y-auto border border-slate-200/60 min-w-0">
            <div className="relative w-full h-[220px] sm:h-[260px] bg-slate-100 shrink-0">
              <img
                src="https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80"
                alt="Tràng An"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/95 shadow-md flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <h2 className="text-lg sm:text-[22px] font-extrabold text-[#0F172A]">
                Quần thể danh thắng Tràng An
              </h2>
              <div className="flex items-start gap-2 text-xs bg-white p-3 rounded-xl border border-slate-200/60">
                <MapPin className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" />
                <span className="text-[#64748B]">Trường Yên, Hoa Lư, Ninh Bình</span>
              </div>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="flex-1 h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-bold cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => openModal('add-to-trip')}
                  className="flex-[2] h-[44px] rounded-xl bg-[#14B8A6] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm vào chuyến đi</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
