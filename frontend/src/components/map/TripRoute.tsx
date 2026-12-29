import L from 'leaflet';
import { useMemo } from 'react';
import { Polyline, Tooltip } from 'react-leaflet';
import type { Place } from '@/types/place';
import { MAX_ROUTE_POINTS, type RoutePoint } from '@/utils/osrmRoute';
import {
  buildRoadLegKey,
  FALLBACK_SPEED_KMH,
  formatCoordKey,
  useOsrmRoadLegs,
} from '@/hooks/useRoadLegs';

export interface MapRouteGroup {
  id: string;
  color: string;
  places: Place[];
}

const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

function RouteSection({ places, color }: Omit<MapRouteGroup, 'id'>) {
  const coords = useMemo<RoutePoint[]>(
    () => places.map(({ lat, lng }) => [lat, lng]),
    [places]
  );
  const { data } = useOsrmRoadLegs(coords);

  return places.slice(1).map((end, index) => {
    const start = places[index];
    const startKey = formatCoordKey(start.lat, start.lng);
    const endKey = formatCoordKey(end.lat, end.lng);
    const roadLeg = data?.[buildRoadLegKey(startKey, endKey)];
    const straight: RoutePoint[] = [[start.lat, start.lng], [end.lat, end.lng]];
    const positions = roadLeg?.positions ?? straight;
    const km = (roadLeg?.distanceMeters ?? L.latLng(straight[0]).distanceTo(straight[1])) / 1000;
    const time = roadLeg ? roadLeg.durationSeconds / 60 : km * 60 / FALLBACK_SPEED_KMH;
    const minutes = time > 0 ? Math.max(1, Math.round(time)) : 0;
    const label = roadLeg ? 'Lộ trình ô tô từ OSRM' : 'Đường chim bay, ước tính 30 km/h';
    const key = JSON.stringify([start.stopKey ?? start.id, end.stopKey ?? end.id]);

    return (
      <Polyline
        key={key}
        positions={positions}
        pathOptions={{ color, weight: 4, opacity: 0.85, dashArray: roadLeg ? '' : '6 8' }}
      >
        <Tooltip sticky direction="top">
          <span title={label} aria-label={label + `, ${numberFormat.format(km)} km, ${minutes} phút`}>
            {roadLeg ? '' : '≈ '}{numberFormat.format(km)} km · {minutes} phút
          </span>
        </Tooltip>
      </Polyline>
    );
  });
}

export default function TripRoute({ group }: { group: MapRouteGroup }) {
  const sections: Place[][] = [];
  for (let start = 0; start + 1 < group.places.length; start += MAX_ROUTE_POINTS - 1) {
    sections.push(group.places.slice(start, start + MAX_ROUTE_POINTS));
  }
  return sections.map((places, index) => (
    <RouteSection key={index} places={places} color={group.color} />
  ));
}
