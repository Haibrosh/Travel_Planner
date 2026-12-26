import axiosClient from './axiosClient';

export type WeatherConditionType =
  | 'CLEAR'
  | 'PARTLY_CLOUDY'
  | 'CLOUDY'
  | 'FOG'
  | 'DRIZZLE'
  | 'RAIN'
  | 'STORM'
  | 'SNOW';

export type WeatherUnavailableReason =
  | 'OK'
  | 'OUT_OF_RANGE_FUTURE'
  | 'PAST_DATE'
  | 'UPSTREAM_UNAVAILABLE';

export interface DailyWeatherSummary {
  weatherCode: number;
  conditionType: WeatherConditionType;
  conditionLabel: string;
  tempMinC: number | null;
  tempMaxC: number | null;
  maxPrecipitationProbability: number | null;
}

export interface HourlyWeatherPoint {
  hour: number;
  time: string;
  tempC: number | null;
  precipitationProbability: number | null;
  weatherCode: number;
  conditionType: WeatherConditionType;
  conditionLabel: string;
  windSpeedKmh: number | null;
}

export interface WeatherForecastResponse {
  available: boolean;
  reason: WeatherUnavailableReason | string;
  message: string;
  date: string;
  latitude: number;
  longitude: number;
  daily: DailyWeatherSummary | null;
  hourly: HourlyWeatherPoint[];
}

export interface StopWeatherSnapshot {
  isHourlyMatch: boolean;
  timeLabel: string;
  tempLabel: string;
  conditionType: WeatherConditionType;
  conditionLabel: string;
  precipitationProbability: number | null;
  isRainWarning: boolean;
}

const MAX_FORECAST_DAYS_AHEAD = 15;

export function roundWeatherCoord(val: number): number {
  return Math.round(val * 100) / 100;
}

export function buildWeatherGridKey(lat: number, lng: number): string {
  return `${roundWeatherCoord(lat).toFixed(2)},${roundWeatherCoord(lng).toFixed(2)}`;
}

export function describeWmoCodeClient(code: number): {
  conditionType: WeatherConditionType;
  conditionLabel: string;
} {
  if (code === 0) {
    return { conditionType: 'CLEAR', conditionLabel: 'Trời quang, nắng đẹp' };
  }
  if (code === 1 || code === 2) {
    return { conditionType: 'PARTLY_CLOUDY', conditionLabel: 'Nắng nhẹ, ít mây' };
  }
  if (code === 3) {
    return { conditionType: 'CLOUDY', conditionLabel: 'Trời nhiều mây' };
  }
  if (code === 45 || code === 48) {
    return { conditionType: 'FOG', conditionLabel: 'Có sương mù' };
  }
  if (code >= 51 && code <= 57) {
    return { conditionType: 'DRIZZLE', conditionLabel: 'Mưa phùn nhẹ' };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      conditionType: 'RAIN',
      conditionLabel: code >= 65 || code === 82 ? 'Mưa to' : 'Có mưa rào',
    };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { conditionType: 'SNOW', conditionLabel: 'Lạnh giá' };
  }
  if (code >= 95) {
    return { conditionType: 'STORM', conditionLabel: 'Có giông bão' };
  }
  return { conditionType: 'PARTLY_CLOUDY', conditionLabel: 'Thời tiết ôn hòa' };
}

function getVietnamTodayString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function diffDaysIso(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const utc1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const utc2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.round((utc2 - utc1) / 86_400_000);
}

/**
 * Fallback trực tiếp sang Open-Meteo nếu Backend chưa deploy bản mới hoặc đang cold-start.
 */
async function fetchOpenMeteoDirectFallback(
  roundedLat: number,
  roundedLng: number,
  date: string
): Promise<WeatherForecastResponse> {
  const todayStr = getVietnamTodayString();
  const offset = diffDaysIso(todayStr, date);

  if (offset < -1) {
    return {
      available: false,
      reason: 'PAST_DATE',
      message: 'Ngày này đã qua nên không còn dữ liệu dự báo thời tiết.',
      date,
      latitude: roundedLat,
      longitude: roundedLng,
      daily: null,
      hourly: [],
    };
  }

  if (offset > MAX_FORECAST_DAYS_AHEAD) {
    return {
      available: false,
      reason: 'OUT_OF_RANGE_FUTURE',
      message: 'Dự báo thời tiết chi tiết khả dụng trong vòng 16 ngày trước ngày đi.',
      date,
      latitude: roundedLat,
      longitude: roundedLng,
      daily: null,
      hourly: [],
    };
  }

  const params = new URLSearchParams({
    latitude: roundedLat.toFixed(2),
    longitude: roundedLng.toFixed(2),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m',
    timezone: 'Asia/Ho_Chi_Minh',
    start_date: date,
    end_date: date,
  });

  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Open-Meteo unavailable');
  }

  const raw = (await res.json()) as {
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: (number | null)[];
      temperature_2m_min?: (number | null)[];
      precipitation_probability_max?: (number | null)[];
    };
    hourly?: {
      time?: string[];
      temperature_2m?: (number | null)[];
      precipitation_probability?: (number | null)[];
      weather_code?: number[];
      wind_speed_10m?: (number | null)[];
    };
  };

  const dailyCode = raw.daily?.weather_code?.[0] ?? 1;
  const dailyDesc = describeWmoCodeClient(dailyCode);
  const daily: DailyWeatherSummary = {
    weatherCode: dailyCode,
    conditionType: dailyDesc.conditionType,
    conditionLabel: dailyDesc.conditionLabel,
    tempMaxC:
      raw.daily?.temperature_2m_max?.[0] !== undefined &&
      raw.daily?.temperature_2m_max?.[0] !== null
        ? Math.round(Number(raw.daily.temperature_2m_max[0]) * 10) / 10
        : null,
    tempMinC:
      raw.daily?.temperature_2m_min?.[0] !== undefined &&
      raw.daily?.temperature_2m_min?.[0] !== null
        ? Math.round(Number(raw.daily.temperature_2m_min[0]) * 10) / 10
        : null,
    maxPrecipitationProbability:
      raw.daily?.precipitation_probability_max?.[0] ?? null,
  };

  const hourlyTimes = raw.hourly?.time ?? [];
  const hourly: HourlyWeatherPoint[] = hourlyTimes.map((iso, idx) => {
    const tPart = iso.length >= 16 ? iso.slice(11, 16) : '00:00';
    const hourNum = Number.parseInt(tPart.slice(0, 2), 10) || 0;
    const code = raw.hourly?.weather_code?.[idx] ?? dailyCode;
    const desc = describeWmoCodeClient(code);
    const tVal = raw.hourly?.temperature_2m?.[idx];
    const wVal = raw.hourly?.wind_speed_10m?.[idx];
    return {
      hour: hourNum,
      time: tPart,
      tempC:
        tVal !== undefined && tVal !== null
          ? Math.round(Number(tVal) * 10) / 10
          : null,
      precipitationProbability:
        raw.hourly?.precipitation_probability?.[idx] ?? null,
      weatherCode: code,
      conditionType: desc.conditionType,
      conditionLabel: desc.conditionLabel,
      windSpeedKmh:
        wVal !== undefined && wVal !== null
          ? Math.round(Number(wVal) * 10) / 10
          : null,
    };
  });

  return {
    available: true,
    reason: 'OK',
    message: 'Dự báo thời tiết từ Open-Meteo (múi giờ Việt Nam).',
    date,
    latitude: roundedLat,
    longitude: roundedLng,
    daily,
    hourly,
  };
}

function parseHourNearest(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const rounded = m >= 30 ? Math.min(23, h + 1) : h;
  return Math.max(0, Math.min(23, rounded));
}

const SEVERITY_RANK: Record<WeatherConditionType, number> = {
  CLEAR: 1,
  PARTLY_CLOUDY: 2,
  CLOUDY: 3,
  FOG: 4,
  DRIZZLE: 5,
  SNOW: 6,
  RAIN: 7,
  STORM: 8,
};

/**
 * Rút trích thông tin thời tiết sát nhất với khung giờ tham quan của 1 địa điểm.
 * Nếu người dùng đã đặt startTime..endTime, ưu tiên cảnh báo mưa lớn nhất trong khoảng giờ đó.
 */
export function resolveStopWeather(
  forecast: WeatherForecastResponse | null | undefined,
  startTime?: string | null,
  endTime?: string | null
): StopWeatherSnapshot | null {
  if (!forecast || !forecast.available) return null;

  const startHour = parseHourNearest(startTime);
  const endHour = parseHourNearest(endTime);

  if (startHour !== null && forecast.hourly.length > 0) {
    const finalEndHour =
      endHour !== null && endHour >= startHour ? endHour : startHour;

    const windowPoints = forecast.hourly.filter(
      (pt) => pt.hour >= startHour && pt.hour <= finalEndHour
    );
    const candidates =
      windowPoints.length > 0
        ? windowPoints
        : [
            forecast.hourly.reduce((best, cur) =>
              Math.abs(cur.hour - startHour) < Math.abs(best.hour - startHour)
                ? cur
                : best
            ),
          ];

    const startPoint = candidates[0];
    const worstPoint = candidates.reduce((worst, cur) => {
      const curPrecip = cur.precipitationProbability ?? 0;
      const worstPrecip = worst.precipitationProbability ?? 0;
      if (curPrecip !== worstPrecip) {
        return curPrecip > worstPrecip ? cur : worst;
      }
      return (SEVERITY_RANK[cur.conditionType] ?? 0) >
        (SEVERITY_RANK[worst.conditionType] ?? 0)
        ? cur
        : worst;
    }, startPoint);

    const tempVal = startPoint.tempC ?? worstPoint.tempC;
    const maxPrecip = worstPoint.precipitationProbability;
    const isRainyType =
      worstPoint.conditionType === 'RAIN' ||
      worstPoint.conditionType === 'STORM' ||
      worstPoint.conditionType === 'DRIZZLE';
    const isRainWarning = Boolean(
      (maxPrecip !== null && maxPrecip >= 55) ||
        worstPoint.conditionType === 'RAIN' ||
        worstPoint.conditionType === 'STORM'
    );

    return {
      isHourlyMatch: true,
      timeLabel: startTime?.slice(0, 5) ?? startPoint.time,
      tempLabel: tempVal !== null ? `${Math.round(tempVal)}°C` : '--°C',
      conditionType: isRainyType
        ? worstPoint.conditionType
        : startPoint.conditionType,
      conditionLabel: isRainyType
        ? worstPoint.conditionLabel
        : startPoint.conditionLabel,
      precipitationProbability: maxPrecip,
      isRainWarning,
    };
  }

  if (forecast.daily) {
    const { tempMinC, tempMaxC, conditionType, conditionLabel, maxPrecipitationProbability } =
      forecast.daily;
    const tempLabel =
      tempMinC !== null && tempMaxC !== null
        ? `${Math.round(tempMinC)}–${Math.round(tempMaxC)}°C`
        : tempMaxC !== null
          ? `${Math.round(tempMaxC)}°C`
          : '--°C';
    const isRainWarning = Boolean(
      (maxPrecipitationProbability !== null && maxPrecipitationProbability >= 60) ||
        conditionType === 'RAIN' ||
        conditionType === 'STORM'
    );
    return {
      isHourlyMatch: false,
      timeLabel: 'Cả ngày',
      tempLabel,
      conditionType,
      conditionLabel,
      precipitationProbability: maxPrecipitationProbability,
      isRainWarning,
    };
  }

  return null;
}

export const weatherService = {
  getForecast: async (
    latitude: number,
    longitude: number,
    date: string
  ): Promise<WeatherForecastResponse> => {
    const roundedLat = roundWeatherCoord(latitude);
    const roundedLng = roundWeatherCoord(longitude);

    // Chặn sớm ở client nếu ngoài khoảng [-1, +15] ngày để tiết kiệm request
    const todayStr = getVietnamTodayString();
    const offset = diffDaysIso(todayStr, date);
    if (offset < -1) {
      return {
        available: false,
        reason: 'PAST_DATE',
        message: 'Ngày này đã qua nên không còn dữ liệu dự báo thời tiết.',
        date,
        latitude: roundedLat,
        longitude: roundedLng,
        daily: null,
        hourly: [],
      };
    }
    if (offset > MAX_FORECAST_DAYS_AHEAD) {
      return {
        available: false,
        reason: 'OUT_OF_RANGE_FUTURE',
        message: 'Dự báo thời tiết chi tiết khả dụng trong vòng 16 ngày trước ngày đi.',
        date,
        latitude: roundedLat,
        longitude: roundedLng,
        daily: null,
        hourly: [],
      };
    }

    try {
      const response = (await axiosClient.get('/api/v1/weather/forecast', {
        params: {
          lat: roundedLat,
          lng: roundedLng,
          date,
        },
      })) as unknown as WeatherForecastResponse;

      if (
        response &&
        typeof response.available === 'boolean' &&
        response.reason !== 'UPSTREAM_UNAVAILABLE'
      ) {
        return response;
      }
    } catch {
      // Fallback sang Open-Meteo trực tiếp nếu BE chưa có endpoint hoặc gián đoạn tạm thời
    }

    try {
      return await fetchOpenMeteoDirectFallback(roundedLat, roundedLng, date);
    } catch {
      return {
        available: false,
        reason: 'UPSTREAM_UNAVAILABLE',
        message: 'Tạm thời chưa lấy được dữ liệu thời tiết.',
        date,
        latitude: roundedLat,
        longitude: roundedLng,
        daily: null,
        hourly: [],
      };
    }
  },
};
