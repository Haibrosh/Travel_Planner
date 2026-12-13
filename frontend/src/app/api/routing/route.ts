import { setTimeout } from 'node:timers/promises';
import { isRoutePoint, MAX_ROUTE_POINTS, parseOsrmLegs, type RoutePoint } from '@/utils/osrmRoute';

const DEMO_OSRM = 'https://router.project-osrm.org';
const DEMO_SPACING_MS = 1050;
const REQUEST_TIMEOUT_MS = 5000;
let nextDemoRequest = 0;

export async function GET(request: Request) {
  const input = new URL(request.url).searchParams.get('points');
  const pairs = input?.split(';') ?? [];
  if (pairs.length < 2 || pairs.length > MAX_ROUTE_POINTS) {
    return Response.json({ error: 'Invalid route points' }, { status: 400 });
  }

  const points: RoutePoint[] = [];
  for (const pair of pairs) {
    const parts = pair.split(',');
    if (parts.some((part) => part.trim() === '')) {
      return Response.json({ error: 'Invalid route points' }, { status: 400 });
    }
    const point = parts.map(Number);
    if (!isRoutePoint(point)) {
      return Response.json({ error: 'Invalid route points' }, { status: 400 });
    }
    points.push(point);
  }

  const base = (process.env.OSRM_BASE_URL?.trim() || DEMO_OSRM).replace(/\/+$/, '');
  const coordinates = points.map(([lat, lng]) => `${lng},${lat}`).join(';');
  const query = 'steps=true&geometries=geojson&overview=false&continue_straight=false&generate_hints=false';

  try {
    if (base === DEMO_OSRM) {
      const now = Date.now();
      const slot = Math.max(now, nextDemoRequest);
      if (slot - now > REQUEST_TIMEOUT_MS) {
        return Response.json({ error: 'Routing server busy' }, { status: 429 });
      }
      nextDemoRequest = slot + DEMO_SPACING_MS;
      if (slot > now) await setTimeout(slot - now, undefined, { signal: request.signal });
    }

    const response = await fetch(`${base}/route/v1/driving/${coordinates}?${query}`, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
      next: { revalidate: 3600 },
    });
    const legs = parseOsrmLegs(await response.json(), points.length - 1);
    if (!response.ok || !legs) {
      return Response.json({ error: 'Road route unavailable' }, { status: 502 });
    }
    return Response.json({ legs });
  } catch (error) {
    const status = error instanceof Error && error.name === 'TimeoutError' ? 504 : 502;
    return Response.json({ error: 'Routing server unavailable' }, { status });
  }
}
