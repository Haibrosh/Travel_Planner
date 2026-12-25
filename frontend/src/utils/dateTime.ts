/**
 * Tiện ích chuẩn hóa ngày giờ giữa Backend (UTC) và trình duyệt người dùng (VD: Asia/Ho_Chi_Minh UTC+7).
 */

const ISO_NO_OFFSET_REGEX =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

/**
 * Parse chuỗi thời gian từ API.
 * Nếu backend trả chuỗi ISO không có hậu tố múi giờ ('Z' hoặc '+/-HH:mm'),
 * mặc định hiểu là UTC để trình duyệt tự quy đổi đúng sang múi giờ địa phương.
 */
export function parseServerTimestamp(isoStr?: string | null): Date | null {
  if (!isoStr) return null;
  const trimmed = isoStr.trim();
  if (!trimmed) return null;

  const normalized = ISO_NO_OFFSET_REGEX.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  return parsed;
}

/**
 * Trả về chuỗi 'YYYY-MM-DD' theo múi giờ ĐỊA PHƯƠNG của người dùng
 * (tránh lỗi `toISOString().split('T')[0]` bị lùi 1 ngày từ 00:00 đến 06:59 sáng giờ VN).
 */
export function getLocalDateInputValue(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse chuỗi 'YYYY-MM-DD' thành Date theo múi giờ địa phương (không bị lệch ngày UTC).
 */
export function parseLocalDateString(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date(dateStr);
}
