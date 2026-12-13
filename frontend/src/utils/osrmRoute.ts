export type RoutePoint = [latitude: number, longitude: number];

export interface RoadLeg {
  positions: RoutePoint[];
  distanceMeters: number;
  durationSeconds: number;
}

export const MAX_ROUTE_POINTS = 50;

export function isRoutePoint(value: unknown): value is RoutePoint {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const [lat, lng] = value;
  return Number.isFinite(lat) && Math.abs(lat) <= 90
    && Number.isFinite(lng) && Math.abs(lng) <= 180;
}

interface OsrmLeg {
  distance: number;
  duration: number;
  steps?: { geometry?: { coordinates?: unknown } }[];
}

export function parseOsrmLegs(payload: unknown, legCount: number): (RoadLeg | null)[] | null {
  const response = payload as { code?: string; routes?: { legs?: OsrmLeg[] }[] } | null;
  const legs = response?.routes?.[0]?.legs;
  if (response?.code !== 'Ok' || !Array.isArray(legs) || legs.length !== legCount) return null;

  return legs.map((leg) => {
    if (!leg || !Number.isFinite(leg.distance) || leg.distance < 0
      || !Number.isFinite(leg.duration) || leg.duration < 0
      || !Array.isArray(leg.steps)) return null;

    const positions: RoutePoint[] = [];
    for (const step of leg.steps) {
      const coordinates = step?.geometry?.coordinates;
      if (!Array.isArray(coordinates)) return null;
      for (const coordinate of coordinates) {
        if (!Array.isArray(coordinate)) return null;
        const point: unknown = [coordinate[1], coordinate[0]];
        if (!isRoutePoint(point)) return null;
        const previous = positions.at(-1);
        if (!previous || previous[0] !== point[0] || previous[1] !== point[1]) positions.push(point);
      }
    }
    if (positions.length < 2) return null;

    return {
      positions,
      distanceMeters: leg.distance,
      durationSeconds: leg.duration,
    };
  });
}
