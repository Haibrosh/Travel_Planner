import {
  formatCompactVnd,
  type TripWrappedStats,
} from '@/utils/tripWrappedStats';

export type WrappedAspectRatio = 'story' | 'square';
export type WrappedThemeId = 'editorial-ivory' | 'midnight-noir' | 'jade-voyage';

export interface WrappedRenderOptions {
  aspect: WrappedAspectRatio;
  theme: WrappedThemeId;
  showExpenseStat: boolean;
}

interface ThemePalette {
  bg: string;
  surface: string;
  surfaceBorder: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  secondary: string;
  pillBg: string;
  pillText: string;
}

export const WRAPPED_THEMES: Record<
  WrappedThemeId,
  { name: string; swatch: string; palette: ThemePalette }
> = {
  'editorial-ivory': {
    name: 'Ấn phẩm Kem Đá',
    swatch: '#F5F3F2',
    palette: {
      bg: '#F4F1EE',
      surface: '#FFFFFF',
      surfaceBorder: '#E4DCDA',
      ink: '#1F1A24',
      muted: '#5D5466',
      accent: '#C84662',
      accentSoft: '#FDF2F4',
      secondary: '#1F7A63',
      pillBg: '#1F1A24',
      pillText: '#FFFFFF',
    },
  },
  'midnight-noir': {
    name: 'Đêm Đô Thị',
    swatch: '#16131C',
    palette: {
      bg: '#16131C',
      surface: '#221E2B',
      surfaceBorder: '#342E42',
      ink: '#FAF8F6',
      muted: '#BDB5C9',
      accent: '#EC5E7B',
      accentSoft: '#2E1D26',
      secondary: '#6FC2A0',
      pillBg: '#EC5E7B',
      pillText: '#FFFFFF',
    },
  },
  'jade-voyage': {
    name: 'Hành Trình Xanh Ngọc',
    swatch: '#123A30',
    palette: {
      bg: '#123A30',
      surface: '#194B3F',
      surfaceBorder: '#2A6657',
      ink: '#F7F4EC',
      muted: '#C3DDD5',
      accent: '#F3B363',
      accentSoft: '#22594B',
      secondary: '#8CE0C2',
      pillBg: '#F3B363',
      pillText: '#142E27',
    },
  },
};

export function getWrappedCanvasDimensions(aspect: WrappedAspectRatio): {
  width: number;
  height: number;
} {
  return aspect === 'story'
    ? { width: 1080, height: 1920 }
    : { width: 1080, height: 1080 };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);

  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Gom các từ còn lại vào dòng cuối cùng và cắt gọn bằng dấu …
        const remaining = [current, ...words.slice(i + 1)].join(' ');
        lines.push(truncateSingleLine(ctx, remaining, maxWidth));
        return lines;
      }
    }
  }

  lines.push(truncateSingleLine(ctx, current, maxWidth));
  return lines.slice(0, maxLines);
}

function truncateSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1).trimEnd();
  }
  return `${trimmed}…`;
}

function drawBrandPinEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  accentColor: string,
  secondaryColor: string
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, size * 0.27);
  ctx.fillStyle = accentColor;
  ctx.fill();

  const cx = x + size / 2;
  const cy = y + size * 0.43;
  const r = size * 0.24;

  // Thân ghim trắng đơn giản sắc nét
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.85, Math.PI * 0.15, false);
  ctx.lineTo(cx, y + size * 0.83);
  ctx.closePath();
  ctx.fill();

  // Tâm la bàn xanh ngọc
  ctx.fillStyle = secondaryColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || !src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Vẽ poster Trip Wrapped sắc nét ở độ phân giải gốc (1080×1920 hoặc 1080×1080) trực tiếp trên HTML5 Canvas.
 */
export function renderTripWrappedToCanvas(
  canvas: HTMLCanvasElement,
  stats: TripWrappedStats,
  options: WrappedRenderOptions,
  coverImage: HTMLImageElement | null
) {
  const { width, height } = getWrappedCanvasDimensions(options.aspect);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isStory = options.aspect === 'story';
  const p = WRAPPED_THEMES[options.theme].palette;
  const fontStack = "'Be Vietnam Pro', system-ui, -apple-system, sans-serif";
  const padX = isStory ? 68 : 56;
  const innerW = width - padX * 2;

  // 1. Nền phẳng sang trọng
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, height);

  // Hoạ tiết đường kinh vĩ tuyến bản đồ rất mảnh ở góc trên phải
  ctx.save();
  ctx.strokeStyle = p.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(width - 40, 40, isStory ? 280 : 210, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width - 40, 40, isStory ? 410 : 310, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 2. Hàng Header: Thương hiệu & Khoảng ngày
  let cursorY = isStory ? 70 : 48;
  const logoSize = isStory ? 46 : 40;
  drawBrandPinEmblem(ctx, padX, cursorY, logoSize, p.accent, p.secondary);

  ctx.fillStyle = p.ink;
  ctx.font = `800 ${isStory ? 24 : 21}px ${fontStack}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('Travel Planner', padX + logoSize + 14, cursorY + logoSize / 2);

  // Pill ngày tháng góc phải
  ctx.font = `700 ${isStory ? 20 : 18}px ${fontStack}`;
  const dateText = stats.dateRangeDisplay;
  const dateW = ctx.measureText(dateText).width + 36;
  drawRoundedRect(ctx, width - padX - dateW, cursorY + 3, dateW, logoSize - 6, (logoSize - 6) / 2);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = p.ink;
  ctx.textAlign = 'center';
  ctx.fillText(dateText, width - padX - dateW / 2, cursorY + logoSize / 2);
  ctx.textAlign = 'left';

  cursorY += logoSize + (isStory ? 34 : 22);

  // 3. Khung ảnh bìa điểm đến / địa điểm nổi bật
  const photoH = isStory ? 540 : 320;
  if (coverImage && coverImage.naturalWidth > 0) {
    drawImageCover(ctx, coverImage, padX, cursorY, innerW, photoH, 32);
  } else {
    drawRoundedRect(ctx, padX, cursorY, innerW, photoH, 32);
    ctx.fillStyle = p.surface;
    ctx.fill();
  }

  // Lớp phủ tối trung tính ở đáy ảnh để đặt nhãn Tỉnh/Thành sắc nét
  ctx.save();
  drawRoundedRect(ctx, padX, cursorY, innerW, photoH, 32);
  ctx.clip();
  const scrim = ctx.createLinearGradient(0, cursorY + photoH * 0.45, 0, cursorY + photoH);
  scrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
  scrim.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
  ctx.fillStyle = scrim;
  ctx.fillRect(padX, cursorY, innerW, photoH);
  ctx.restore();

  // Nhãn Tỉnh/Thành & Phong cách chuyến đi trên góc đáy ảnh
  ctx.font = `700 ${isStory ? 20 : 17}px ${fontStack}`;
  const destLabel = truncateSingleLine(ctx, stats.destinationDisplay.toUpperCase(), innerW - 60);
  const destPillW = ctx.measureText(destLabel).width + 34;
  const destPillH = isStory ? 40 : 34;
  drawRoundedRect(ctx, padX + 24, cursorY + 24, destPillW, destPillH, destPillH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();

  ctx.fillStyle = '#1F1A24';
  ctx.textBaseline = 'middle';
  ctx.fillText(destLabel, padX + 41, cursorY + 24 + destPillH / 2);

  // Dòng Phong cách chuyến đi ở góc trái dưới bức ảnh
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = `600 ${isStory ? 20 : 17}px ${fontStack}`;
  ctx.fillText('PHONG CÁCH HÀNH TRÌNH', padX + 28, cursorY + photoH - (isStory ? 66 : 56));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${isStory ? 30 : 25}px ${fontStack}`;
  ctx.fillText(
    truncateSingleLine(ctx, stats.personaTitle, innerW - 56),
    padX + 28,
    cursorY + photoH - (isStory ? 32 : 26)
  );

  cursorY += photoH + (isStory ? 42 : 24);

  // 4. Tên chuyến đi lớn (tối đa 2 dòng cân đối)
  ctx.fillStyle = p.ink;
  const titleFontSize = isStory ? 56 : 42;
  ctx.font = `800 ${titleFontSize}px ${fontStack}`;
  ctx.textBaseline = 'top';
  const titleLines = wrapTextLines(ctx, stats.tripName, innerW, 2);
  const titleLineHeight = Math.round(titleFontSize * 1.16);
  for (const line of titleLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += titleLineHeight;
  }

  cursorY += isStory ? 10 : 6;
  ctx.fillStyle = p.muted;
  ctx.font = `500 ${isStory ? 23 : 18}px ${fontStack}`;
  ctx.fillText(
    truncateSingleLine(ctx, stats.personaSubtitle, innerW),
    padX,
    cursorY
  );
  cursorY += isStory ? 48 : 34;

  // 5. Lưới 4 chỉ số nổi bật của chuyến đi
  const fourthMetric =
    options.showExpenseStat && stats.totalSpent > 0
      ? {
          value: formatCompactVnd(stats.totalSpent),
          label: 'Tổng chi tiêu',
        }
      : stats.checklistTotal > 0
        ? {
            value: `${stats.checklistCompleted}/${stats.checklistTotal}`,
            label: 'Hành lý sẵn sàng',
          }
        : {
            value: `${stats.memberCount} người`,
            label: 'Bạn đồng hành',
          };

  const metrics = [
    { value: `${stats.totalDays} ngày`, label: 'Thời lượng' },
    { value: `${stats.totalStops} điểm`, label: 'Điểm dừng chân' },
    {
      value:
        stats.estimatedDistanceKm > 0
          ? `${stats.estimatedDistanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
          : `${stats.memberCount} người`,
      label: stats.estimatedDistanceKm > 0 ? 'Quãng đường' : 'Thành viên',
    },
    fourthMetric,
  ];

  const gap = isStory ? 20 : 16;
  const cols = isStory ? 2 : 4;
  const rows = isStory ? 2 : 1;
  const cardW = (innerW - gap * (cols - 1)) / cols;
  const cardH = isStory ? 146 : 112;

  metrics.forEach((m, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const mx = padX + col * (cardW + gap);
    const my = cursorY + row * (cardH + gap);

    drawRoundedRect(ctx, mx, my, cardW, cardH, 24);
    ctx.fillStyle = p.surface;
    ctx.fill();
    ctx.strokeStyle = p.surfaceBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = index === 1 || index === 3 ? p.accent : p.ink;
    ctx.font = `800 ${isStory ? 40 : 30}px ${fontStack}`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      truncateSingleLine(ctx, m.value, cardW - 36),
      mx + 22,
      my + (isStory ? 28 : 22)
    );

    ctx.fillStyle = p.muted;
    ctx.font = `600 ${isStory ? 21 : 16}px ${fontStack}`;
    ctx.fillText(
      truncateSingleLine(ctx, m.label, cardW - 36),
      mx + 22,
      my + (isStory ? 92 : 70)
    );
  });

  cursorY += rows * cardH + (rows - 1) * gap + (isStory ? 40 : 24);

  // 6. Dấu ấn cung đường (Top Stops Timeline)
  const maxStopsShown = isStory ? 4 : 3;
  const stopsToRender = stats.highlightStops.slice(0, maxStopsShown);
  const trailBoxH = isStory ? 390 : 226;

  drawRoundedRect(ctx, padX, cursorY, innerW, trailBoxH, 28);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = p.accent;
  ctx.font = `800 ${isStory ? 20 : 16}px ${fontStack}`;
  ctx.textBaseline = 'top';
  ctx.fillText('DẤU ẤN CUNG ĐƯỜNG', padX + 28, cursorY + (isStory ? 26 : 18));

  if (stats.categoryBreakdown.length > 0) {
    const topCat = stats.categoryBreakdown[0];
    const catSummary = `${topCat.label} (${topCat.sharePercent}%)`;
    ctx.fillStyle = p.muted;
    ctx.font = `600 ${isStory ? 19 : 15}px ${fontStack}`;
    ctx.textAlign = 'right';
    ctx.fillText(catSummary, width - padX - 28, cursorY + (isStory ? 26 : 18));
    ctx.textAlign = 'left';
  }

  if (stopsToRender.length === 0) {
    ctx.fillStyle = p.muted;
    ctx.font = `500 ${isStory ? 22 : 18}px ${fontStack}`;
    ctx.fillText(
      'Thêm địa điểm vào lịch trình để in dấu các chặng dừng chân tại đây.',
      padX + 28,
      cursorY + (isStory ? 88 : 66)
    );
  } else {
    const startListY = cursorY + (isStory ? 76 : 54);
    const rowStep = isStory ? 74 : 52;
    const lineX = padX + 44;

    // Đường nối dọc giữa các điểm dừng
    if (stopsToRender.length > 1) {
      ctx.save();
      ctx.strokeStyle = p.secondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lineX, startListY + 14);
      ctx.lineTo(lineX, startListY + (stopsToRender.length - 1) * rowStep + 14);
      ctx.stroke();
      ctx.restore();
    }

    stopsToRender.forEach((stop, idx) => {
      const sy = startListY + idx * rowStep;

      // Chấm số thứ tự
      ctx.beginPath();
      ctx.arc(lineX, sy + 14, isStory ? 15 : 12, 0, Math.PI * 2);
      ctx.fillStyle = idx === 0 ? p.accent : p.secondary;
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${isStory ? 16 : 13}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(stop.order), lineX, sy + 14);
      ctx.textAlign = 'left';

      // Tên địa điểm
      ctx.fillStyle = p.ink;
      ctx.font = `700 ${isStory ? 24 : 18}px ${fontStack}`;
      ctx.fillText(
        truncateSingleLine(ctx, stop.name, innerW - 230),
        lineX + 30,
        sy + 14
      );

      // Nhãn Ngày X góc phải
      ctx.fillStyle = p.muted;
      ctx.font = `600 ${isStory ? 19 : 15}px ${fontStack}`;
      ctx.textAlign = 'right';
      ctx.fillText(
        `Ngày ${stop.dayNumber}`,
        width - padX - 28,
        sy + 14
      );
      ctx.textAlign = 'left';
    });
  }

  // 7. Chân poster: Thành viên đồng hành & dấu xác nhận
  const footerY = height - (isStory ? 64 : 38);
  const companionsText =
    stats.memberNames.length > 0
      ? `Đồng hành: ${stats.memberNames
          .slice(0, 4)
          .map((n) => `@${n}`)
          .join(', ')}${stats.memberNames.length > 4 ? ` +${stats.memberNames.length - 4}` : ''}`
      : 'Lập kế hoạch trên Travel Planner';

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${isStory ? 20 : 16}px ${fontStack}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(
    truncateSingleLine(ctx, companionsText, innerW - 220),
    padX,
    footerY
  );

  ctx.fillStyle = p.accent;
  ctx.font = `800 ${isStory ? 20 : 16}px ${fontStack}`;
  ctx.textAlign = 'right';
  ctx.fillText('TRIP WRAPPED', width - padX, footerY);
  ctx.textAlign = 'left';
}
