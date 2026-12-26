'use client';

import React from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Snowflake,
  Sun,
  Umbrella,
} from 'lucide-react';
import type {
  StopWeatherSnapshot,
  WeatherConditionType,
  WeatherForecastResponse,
} from '@/services/weather.service';

export function WeatherConditionIcon({
  type,
  className = 'w-3.5 h-3.5 shrink-0',
}: {
  type: WeatherConditionType;
  className?: string;
}) {
  switch (type) {
    case 'CLEAR':
      return <Sun className={`${className} text-amber-500`} />;
    case 'PARTLY_CLOUDY':
      return <CloudSun className={`${className} text-amber-500`} />;
    case 'CLOUDY':
      return <Cloud className={`${className} text-slate-500`} />;
    case 'FOG':
      return <CloudFog className={`${className} text-slate-500`} />;
    case 'DRIZZLE':
      return <CloudDrizzle className={`${className} text-sky-600`} />;
    case 'RAIN':
      return <CloudRain className={`${className} text-sky-600`} />;
    case 'STORM':
      return <CloudLightning className={`${className} text-indigo-600`} />;
    case 'SNOW':
      return <Snowflake className={`${className} text-cyan-600`} />;
    default:
      return <CloudSun className={`${className} text-amber-500`} />;
  }
}

export function DayWeatherSummaryBadge({
  forecast,
  isLoading = false,
}: {
  forecast: WeatherForecastResponse | null;
  isLoading?: boolean;
}) {
  if (isLoading && !forecast) {
    return (
      <span className="inline-flex h-6 w-28 animate-pulse rounded-full bg-slate-100" />
    );
  }

  if (!forecast) return null;

  if (!forecast.available) {
    if (forecast.reason === 'OUT_OF_RANGE_FUTURE') {
      return (
        <span
          title={forecast.message}
          className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-500"
        >
          <CloudSun className="w-3 h-3 text-zinc-400 shrink-0" />
          <span>Thời tiết mở trước 16 ngày</span>
        </span>
      );
    }
    return null;
  }

  const daily = forecast.daily;
  if (!daily) return null;

  const tempRange =
    daily.tempMinC !== null && daily.tempMaxC !== null
      ? `${Math.round(daily.tempMinC)}–${Math.round(daily.tempMaxC)}°C`
      : daily.tempMaxC !== null
        ? `${Math.round(daily.tempMaxC)}°C`
        : null;

  const precip = daily.maxPrecipitationProbability;
  const isRainy =
    (precip !== null && precip >= 55) ||
    daily.conditionType === 'RAIN' ||
    daily.conditionType === 'STORM';

  return (
    <span
      title={`Dự báo ngày ${forecast.date}: ${daily.conditionLabel}${
        precip !== null ? ` · Xác suất mưa cao nhất ${precip}%` : ''
      }`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums ${
        isRainy
          ? 'border-sky-200 bg-sky-50 text-sky-800'
          : 'border-amber-200/80 bg-amber-50/60 text-zinc-800'
      }`}
    >
      <WeatherConditionIcon type={daily.conditionType} className="w-3.5 h-3.5 shrink-0" />
      {tempRange && <span>{tempRange}</span>}
      <span className="hidden sm:inline font-semibold opacity-90">
        · {daily.conditionLabel}
      </span>
      {precip !== null && precip >= 40 && (
        <span className="inline-flex items-center gap-0.5 text-sky-700 font-extrabold">
          · <Umbrella className="w-2.5 h-2.5" />
          {precip}%
        </span>
      )}
    </span>
  );
}

export function StopWeatherBadge({
  snapshot,
}: {
  snapshot: StopWeatherSnapshot | null;
}) {
  if (!snapshot) return null;

  const precip = snapshot.precipitationProbability;
  const tooltip = snapshot.isHourlyMatch
    ? `Dự báo lúc ${snapshot.timeLabel} tại tọa độ địa điểm này: ${snapshot.conditionLabel} (${snapshot.tempLabel}${
        precip !== null ? `, khả năng mưa ${precip}%` : ''
      })${
        snapshot.isRainWarning
          ? ' — Nên chuẩn bị ô/áo mưa hoặc cân nhắc điều chỉnh khung giờ.'
          : ''
      }`
    : `Dự báo cả ngày tại tọa độ này: ${snapshot.conditionLabel} (${snapshot.tempLabel}). Đặt Giờ tham quan để xem chính xác theo khung giờ.`;

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
        snapshot.isRainWarning
          ? 'border-sky-200 bg-sky-50 text-sky-800'
          : 'border-zinc-200/90 bg-zinc-50 text-zinc-700'
      }`}
    >
      <WeatherConditionIcon
        type={snapshot.conditionType}
        className="w-3 h-3 shrink-0"
      />
      <span>{snapshot.tempLabel}</span>
      {snapshot.isHourlyMatch && precip !== null && precip >= 35 ? (
        <span className="text-sky-700 font-extrabold">· {precip}% mưa</span>
      ) : (
        <span className="font-medium opacity-85 truncate max-w-[115px]">
          · {snapshot.conditionLabel}
        </span>
      )}
    </span>
  );
}
