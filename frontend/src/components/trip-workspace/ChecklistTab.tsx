"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ListChecks,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";

export interface ChecklistItem {
  id: string | number;
  name: string;
  checked: boolean;
  category?: string;
}

export interface ChecklistTabProps {
  items?: ChecklistItem[];
  isLoading?: boolean;
  isSeeding?: boolean;
  errorMessage?: string | null;
  onDismissError?: () => void;
  onToggleItem?: (
    id: string | number,
    nextChecked: boolean,
  ) => void | Promise<void>;
  onAddItem?: (name: string) => void | Promise<void>;
  onEditItem?: (id: string | number, nextName: string) => void | Promise<void>;
  onDeleteItem?: (id: string | number) => void | Promise<void>;
  onSeedDefaults?: (names: string[]) => void | Promise<void>;
  onOpenAiPacking?: () => void;
}

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: 1, name: "CCCD / Giấy tờ tùy thân", checked: true },
  { id: 2, name: "Sạc điện thoại & Pin dự phòng", checked: true },
  { id: 3, name: "Áo khoác & Trang phục phù hợp thời tiết", checked: false },
  { id: 4, name: "Kem chống nắng & Đồ dùng cá nhân", checked: false },
];

export const STARTER_CHECKLIST_NAMES = DEFAULT_CHECKLIST.map(
  (item) => item.name,
);

const QUICK_ADD_SUGGESTIONS = [
  "Đồ bơi",
  "Thuốc đau bụng",
  "Sạc dự phòng",
  "Kính râm",
  "Bảo hiểm du lịch",
  "Kem chống nắng",
];

type ChecklistFilter = "all" | "todo" | "done";

export const ChecklistTab: React.FC<ChecklistTabProps> = ({
  items,
  isLoading = false,
  isSeeding = false,
  errorMessage = null,
  onDismissError,
  onToggleItem,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onSeedDefaults,
  onOpenAiPacking,
}) => {
  const [internalItems, setInternalItems] =
    useState<ChecklistItem[]>(DEFAULT_CHECKLIST);
  const [newName, setNewName] = useState("");
  const [filter, setFilter] = useState<ChecklistFilter>("all");
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [editingName, setEditingName] = useState("");

  const displayItems = items ?? internalItems;

  const checkedCount = useMemo(
    () => displayItems.filter((item) => item.checked).length,
    [displayItems],
  );
  const totalCount = displayItems.length;
  const undoneCount = totalCount - checkedCount;
  const progressPercent =
    totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  const filteredItems = useMemo(() => {
    if (filter === "todo") return displayItems.filter((item) => !item.checked);
    if (filter === "done") return displayItems.filter((item) => item.checked);
    return displayItems;
  }, [displayItems, filter]);

  const circumference = 263.89; // 2 * PI * 42
  const dashOffset = circumference - (circumference * progressPercent) / 100;

  const handleToggle = (item: ChecklistItem) => {
    const nextChecked = !item.checked;
    if (onToggleItem) {
      void onToggleItem(item.id, nextChecked);
    } else {
      setInternalItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, checked: nextChecked } : row,
        ),
      );
    }
  };

  const addItemByName = async (label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    if (filter === "done") setFilter("all");

    if (onAddItem) {
      await onAddItem(trimmed);
    } else {
      setInternalItems((prev) => [
        {
          id: Date.now(),
          name: trimmed,
          checked: false,
        },
        ...prev,
      ]);
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setNewName("");
    await addItemByName(trimmed);
  };

  const handleChipAdd = async (label: string) => {
    const exists = displayItems.some(
      (item) => item.name.trim().toLowerCase() === label.toLowerCase(),
    );
    if (exists) return;
    await addItemByName(label);
  };

  const startEdit = (item: ChecklistItem) => {
    setEditingId(item.id);
    setEditingName(item.name);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingName("");
  };

  const saveEdit = async (id: string | number) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      cancelEdit();
      return;
    }

    setEditingId(null);
    setEditingName("");

    if (onEditItem) {
      await onEditItem(id, trimmed);
    } else {
      setInternalItems((prev) =>
        prev.map((row) => (row.id === id ? { ...row, name: trimmed } : row)),
      );
    }
  };

  const handleDelete = (id: string | number) => {
    if (editingId === id) {
      cancelEdit();
    }
    if (onDeleteItem) {
      void onDeleteItem(id);
    } else {
      setInternalItems((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const filterButtons: { id: ChecklistFilter; label: string; count: number }[] =
    [
      { id: "all", label: "Tất cả", count: totalCount },
      { id: "todo", label: "Chưa chuẩn bị", count: undoneCount },
      { id: "done", label: "Đã xong", count: checkedCount },
    ];

  return (
    <div className="w-full space-y-5 animate-in fade-in duration-200 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-[#1F1A24]">
            Danh sách hành lý
          </h2>
          <p className="text-sm text-[#5A5263]">
            Theo dõi những vật dụng cần mang theo trước giờ khởi hành.
          </p>
        </div>
        {onOpenAiPacking ? (
          <button
            type="button"
            onClick={onOpenAiPacking}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D0D6] bg-[#FDF2F4] hover:bg-[#C84662] px-3.5 py-1.5 text-xs font-bold text-[#C84662] hover:text-white transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI gợi ý hành lý</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBDDCE] bg-[#BBDDCE]/35 px-3 py-1 text-xs font-semibold text-[#1F7A63]">
            <Sparkles className="h-3.5 w-3.5" />
            Tự động cập nhật tiến độ
          </span>
        )}
      </div>

      {errorMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E3919F]/60 bg-[#F2C0BD]/30 px-4 py-3 text-sm font-medium text-[#9F1239]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-lg p-1 text-[#BE123C] hover:bg-white/60 cursor-pointer shrink-0"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Bố cục 2 cột Bento (35% / 65%) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Cột trái (~35%) */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Thẻ tiến độ vòng tròn */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white p-5">
            <div className="flex items-center gap-4">
              <div className="relative h-24 w-24 shrink-0">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="rgba(187, 221, 206, 0.40)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="#1F7A63"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-extrabold text-[#1F7A63] tabular-nums">
                    {progressPercent}%
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#1F1A24]">
                  Tiến độ chuẩn bị
                </h3>
                <p className="mt-1 text-sm text-[#5A5263] tabular-nums">
                  {checkedCount} / {totalCount} món đã chuẩn bị
                </p>
                <span
                  className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    totalCount > 0 && progressPercent === 100
                      ? "border border-[#BBDDCE] bg-[#BBDDCE]/45 text-[#1F7A63]"
                      : "border border-[#E3919F]/40 bg-[#F2C0BD]/30 text-[#C84662]"
                  }`}
                >
                  {totalCount > 0 && progressPercent === 100
                    ? "Sẵn sàng khởi hành!"
                    : `Còn thiếu ${undoneCount} món`}
                </span>
              </div>
            </div>

            {/* Bộ lọc nhanh */}
            <div className="mt-5 border-t border-[#EFE7E9] pt-4">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#5A5263]">
                Bộ lọc nhanh
              </p>
              <div className="flex flex-col gap-1.5">
                {filterButtons.map((btn) => {
                  const active = filter === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setFilter(btn.id)}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
                        active
                          ? "bg-[#C84662] text-white shadow-sm"
                          : "text-[#5A5263] hover:bg-[#FDF2F4] hover:text-[#C84662]"
                      }`}
                    >
                      <span>{btn.label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                          active
                            ? "bg-white/25 text-white"
                            : "bg-[#F8F3F4] text-[#1F1A24]"
                        }`}
                      >
                        {btn.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Gợi ý thêm nhanh */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white p-5">
            <div className="mb-2 flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#C84662]" />
              <h3 className="text-[15px] font-bold text-[#1F1A24]">
                Gợi ý thêm nhanh
              </h3>
            </div>
            <p className="mb-3 text-sm text-[#5A5263]">
              Bấm 1 lần để đưa ngay vào danh sách.
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_ADD_SUGGESTIONS.map((label, idx) => {
                const exists = displayItems.some(
                  (item) =>
                    item.name.trim().toLowerCase() === label.toLowerCase(),
                );
                const tint =
                  idx % 2 === 0
                    ? "border-[#D5E8A8] bg-[#E9F6CE]/45 text-[#1F1A24] hover:border-[#1F7A63] hover:bg-[#BBDDCE]/45 hover:text-[#1F7A63]"
                    : "border-[#E3919F]/45 bg-[#F2C0BD]/30 text-[#1F1A24] hover:border-[#C84662] hover:bg-[#FDF2F4] hover:text-[#C84662]";
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={exists}
                    onClick={() => {
                      void handleChipAdd(label);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                      exists
                        ? "cursor-default border-[#BBDDCE] bg-[#BBDDCE]/45 text-[#1F7A63]"
                        : `${tint} cursor-pointer`
                    }`}
                  >
                    {exists ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Cột phải (~65%) */}
        <div className="lg:col-span-8">
          <div className="pastel-shadow overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white">
            {/* Ô nhập thêm món mới */}
            <form
              onSubmit={handleQuickAdd}
              className="flex items-center gap-2.5 border-b border-[#EFE7E9] bg-[#FCF8F9] p-4"
            >
              <div className="relative flex-1">
                <Plus className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A5263]" />
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Thêm món đồ mới (VD: Áo khoác mỏng, Passport...)"
                  className="w-full rounded-xl border border-[#EFE7E9] bg-white py-2.5 pl-10 pr-4 text-[15px] text-[#1F1A24] placeholder:text-[#5A5263] outline-none transition focus:border-[#C84662] focus:ring-2 focus:ring-[#C84662]/15"
                />
              </div>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm</span>
              </button>
            </form>

            {/* Danh sách hành lý */}
            {isLoading ? (
              <div className="p-10 text-center text-sm font-medium text-[#5A5263] animate-pulse">
                Đang tải danh sách hành lý...
              </div>
            ) : displayItems.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#BBDDCE]/35 text-[#1F7A63]">
                  <ListChecks className="h-5 w-5" />
                </div>
                <p className="text-[15px] font-semibold text-[#1F1A24]">
                  Chưa có món đồ nào trong danh sách hành lý
                </p>
                <p className="text-sm text-[#5A5263]">
                  Thêm vật dụng bên trên hoặc chọn nhanh từ gợi ý bên trái.
                </p>
                {onSeedDefaults && (
                  <button
                    type="button"
                    disabled={isSeeding}
                    onClick={() => {
                      void onSeedDefaults(STARTER_CHECKLIST_NAMES);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5D0D6] bg-[#FDF2F4] hover:bg-[#F5D0D6]/50 px-4 py-2 text-sm font-semibold text-[#C84662] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <ListChecks className="w-4 h-4" />
                    <span>
                      {isSeeding
                        ? "Đang tạo danh sách mẫu..."
                        : "Gợi ý nhanh 4 vật dụng cơ bản"}
                    </span>
                  </button>
                )}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#BBDDCE]/35 text-[#1F7A63]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <p className="text-[15px] font-semibold text-[#1F1A24]">
                  Không có món đồ nào trong mục này
                </p>
                <p className="mt-1 text-sm text-[#5A5263]">
                  Hãy chuyển bộ lọc hoặc thêm món đồ mới ở trên.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#EFE7E9]/80">
                {filteredItems.map((item) => {
                  const isEditingThis = editingId === item.id;

                  return (
                    <li
                      key={item.id}
                      className={`group flex items-center justify-between gap-3 px-4 py-3.5 transition ${
                        isEditingThis
                          ? "bg-[#FDF2F4]/70"
                          : item.checked
                            ? "bg-[#BBDDCE]/15 hover:bg-[#BBDDCE]/25"
                            : "hover:bg-[#FCF8F9]"
                      }`}
                    >
                      {isEditingThis ? (
                        <div className="flex flex-1 items-center gap-2.5 min-w-0">
                          <input
                            type="text"
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void saveEdit(item.id);
                              } else if (e.key === "Escape") {
                                cancelEdit();
                              }
                            }}
                            className="flex-1 rounded-lg border border-[#E3919F] bg-white px-3 py-1.5 text-[15px] text-[#1F1A24] focus:border-[#C84662] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void saveEdit(item.id);
                            }}
                            title="Lưu tên vật dụng"
                            className="rounded-lg bg-[#C84662] hover:bg-[#AD354F] px-3 py-1.5 text-sm font-semibold text-white cursor-pointer"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            title="Hủy chỉnh sửa"
                            className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-[#5A5263] hover:bg-[#F2C0BD]/30 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <>
                          <label className="flex flex-1 items-center gap-3.5 cursor-pointer min-w-0 select-none">
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={() => handleToggle(item)}
                              className="sr-only"
                            />
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                item.checked
                                  ? "border-[#1F7A63] bg-[#1F7A63] text-white"
                                  : "border-[#D9CED1] bg-white text-transparent hover:border-[#1F7A63]"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </span>
                            <span
                              className={`text-[15px] font-medium truncate transition ${
                                item.checked
                                  ? "line-through text-[#5A5263]"
                                  : "text-[#1F1A24]"
                              }`}
                            >
                              {item.name}
                            </span>
                          </label>

                          <div className="flex items-center gap-1 shrink-0 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              title="Chỉnh sửa tên món đồ"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5263] hover:bg-[#F2C0BD]/30 hover:text-[#1F1A24] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              title="Xóa món đồ"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A5263] hover:bg-[#FDF2F4] hover:text-[#BE123C] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
