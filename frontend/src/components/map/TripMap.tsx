"use client";

import "leaflet/dist/leaflet.css";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { OnlineMember } from "@/types/trip";
import type { Place } from "@/types/place";
import { useMapStore } from "@/store/useMapStore";
import { useMapHoverStore } from "@/store/useMapHoverStore";
import { useItineraryStore, useSelectedDayItems } from "@/store/useItineraryStore";
import { getCategoryLabel } from "@/utils/placeCategory";

const DEFAULT_CENTER: L.LatLngTuple = [10.346, 107.084]; // Vũng Tàu
const DEFAULT_ZOOM = 13;
const DEFAULT_COLOR = "#14b8a6";
const EMPTY_MEMBERS: OnlineMember[] = [];
const FIT_OPTIONS: L.FitBoundsOptions = { padding: [48, 48], maxZoom: 16 };

type MarkerState = "default" | "hover" | "selected";

const MARKER_BASE =
  "flex h-full w-full items-center justify-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-lg transition-transform";

const MARKER_SCALE: Record<MarkerState, string> = {
  default: "",
  hover: "scale-110",
  selected: "scale-110",
};

const iconCache = new Map<string, L.DivIcon>();

// Màu nền lấy theo ngày (hex 6 ký tự nên có thể nối thêm alpha cho vòng sáng)
function getMarkerIcon(order: number, state: MarkerState, color: string): L.DivIcon {
  const key = `${order}-${state}-${color}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const size = state === "selected" ? 36 : 30;
  const ring = state === "selected" ? `box-shadow:0 0 0 4px ${color}59;` : "";
  const icon = L.divIcon({
    className: "",
    html: `<div class="${MARKER_BASE} ${MARKER_SCALE[state]}" style="background-color:${color};${ring}">${order}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
  iconCache.set(key, icon);
  return icon;
}

function getMarkerState(isSelected: boolean, isHovered: boolean): MarkerState {
  if (isSelected) return "selected";
  if (isHovered) return "hover";
  return "default";
}

function MapViewport({ positions, tripCoordinates, dayKey, ready, reset, layout }: {
  tripCoordinates?: L.LatLngTuple[];
  positions: L.LatLngTuple[];
  dayKey: string;
  ready: boolean;
  reset: number;
  layout?: TripMapProps['layout'];
}) {
  const map = useMap();
  const lastFit = useRef<{ dayKey: string; reset: number } | null>(null);
  const dayBounds = useMemo(() => L.latLngBounds(positions), [positions]);
  const tripBounds = useMemo(() => tripCoordinates && L.latLngBounds(tripCoordinates), [tripCoordinates]);

  useEffect(() => {
    const container = map.getContainer();
    let frame: number;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!container.clientWidth || !container.clientHeight) return;
        map.invalidateSize({ debounceMoveend: true });
        if (!ready || (lastFit.current?.dayKey === dayKey && lastFit.current.reset === reset)) return;

        const manualReset = lastFit.current != null && lastFit.current.reset !== reset;
        const bounds = manualReset && tripBounds ? tripBounds : dayBounds;
        const count = manualReset && tripCoordinates ? tripCoordinates.length : positions.length;
        lastFit.current = { dayKey, reset };
        if (count === 0) {
          map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
        } else if (count === 1) {
          map.setView(bounds.getCenter(), 15);
        } else {
          map.fitBounds(bounds, FIT_OPTIONS);
        }
      });
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(container);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [positions.length, tripCoordinates, dayBounds, tripBounds, dayKey, ready, reset, map, layout]);

  return null;
}

// Chọn thẻ -> dịch bản đồ tới marker và tự động mở Popup
function SelectedMarkerSync({
  places,
  selectedId,
  markerRefs,
}: {
  places: Place[];
  selectedId: string | null;
  markerRefs: RefObject<Map<string, L.Marker>>;
}) {
  const map = useMap();
  const lastPannedId = useRef<string | null>(null);

  useEffect(() => {
    if (selectedId == null) {
      lastPannedId.current = null;
      map.closePopup();
      return;
    }

    if (lastPannedId.current === selectedId) return;
    const marker = markerRefs.current.get(String(selectedId));
    if (marker && !marker.isPopupOpen()) {
      marker.openPopup();
    }

    const target = places.find((p) => String(p.id) === String(selectedId));
    if (!target) return;
    lastPannedId.current = selectedId;

    const latLng = L.latLng(target.lat, target.lng);
    if (!map.getBounds().pad(-0.1).contains(latLng)) {
      map.panTo(latLng);
    }
  }, [selectedId, places, markerRefs, map]);

  return null;
}

export interface TripMapProps {
  tripCoordinates?: L.LatLngTuple[];
  ready?: boolean;
  members?: OnlineMember[];
  layout?: 'list' | 'map' | 'hidden';
  places?: Place[];
  dayKey?: string; // truyền từ tab lịch trình; không truyền thì lấy từ useItineraryStore (prototype)
  dayColor?: string; // màu marker + Polyline của ngày đang chọn
}

export default memo(function TripMap({
  places, tripCoordinates, dayKey: dayKeyProp, dayColor, ready = true, members = EMPTY_MEMBERS, layout,
}: TripMapProps) {
  const [showRoute, setShowRoute] = useState(true);
  const [reset, setReset] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const center = useMapStore((s) => s.center);
  const zoom = useMapStore((s) => s.zoom);
  const mapSelectedPlaceId = useMapStore((s) => s.selectedPlaceId);
  const setMapSelectedPlaceId = useMapStore((s) => s.setSelectedPlaceId);
  const hoveredPlaceId = useMapHoverStore((s) => s.hoveredPlaceId);

  const storeDayKey = useItineraryStore((s) => s.selectedDayKey);
  const itinerarySelectedPlaceId = useItineraryStore((s) => s.selectedPlaceId);
  const setItinerarySelectedPlaceId = useItineraryStore((s) => s.setSelectedPlaceId);
  const itineraryItems = useSelectedDayItems();

  const dayKey = dayKeyProp ?? storeDayKey;
  const color = dayColor ?? DEFAULT_COLOR;

  const displayPlaces = useMemo<Place[]>(() => {
    if (places !== undefined) return places;
    return itineraryItems.map((i) => i.place);
  }, [places, itineraryItems]);

  // Standalone maps have no trip/day key. Preserve their auto-fit when the set of places changes.
  const fitKey = useMemo(() => dayKeyProp ?? JSON.stringify([
    dayKey, displayPlaces.map(p => [p.id, p.lat, p.lng].join(':')).sort(),
  ]), [dayKeyProp, dayKey, displayPlaces]);

  const activeSelectedId =
    mapSelectedPlaceId != null ? String(mapSelectedPlaceId) : itinerarySelectedPlaceId;

  const markerRefs = useRef<Map<string, L.Marker>>(new Map());

  // Đường nối tuần tự 1 -> 2 -> 3...; đổi thứ tự thì tự vẽ lại
  const routePositions = useMemo<L.LatLngTuple[]>(
    () => displayPlaces.map((p) => [p.lat, p.lng]),
    [displayPlaces]
  );

  const categories = useMemo(() => [...new Set(displayPlaces.map(p => p.category))], [displayPlaces]);
  const routeOptions = useMemo<L.PathOptions>(
    () => ({ color, weight: 4, opacity: 0.85, dashArray: "6 8" }),
    [color]
  );
  const segments = useMemo(() => routePositions.slice(1).map((end, i) => {
    const start = routePositions[i];
    const km = L.latLng(start).distanceTo(end) / 1000;
    return {
      key: displayPlaces[i].stopKey ?? i,
      positions: [start, end],
      km: km.toLocaleString('vi-VN', { maximumFractionDigits: 2 }),
      minutes: km === 0 ? 0 : Math.max(1, Math.round(km * 60 / 30)),
    };
  }), [displayPlaces, routePositions]);

  const handleSelectPlace = useCallback((placeId: string | null) => {
    setMapSelectedPlaceId(placeId);
    setItinerarySelectedPlaceId(placeId);
  }, [setItinerarySelectedPlaceId, setMapSelectedPlaceId]);
  const toggleRoute = useCallback(() => setShowRoute(v => !v), []);
  const resetView = useCallback(() => setReset(v => v + 1), []);
  const toggleCategory = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const category = event.currentTarget.value;
    setHidden(prev => prev.includes(category) ? prev.filter(c => c !== category) : [...prev, category]);
  }, []);
  const markers = useMemo(() => displayPlaces.map((place, index) => ({
    place,
    position: routePositions[index],
    ref: (marker: L.Marker | null) => {
      if (marker) markerRefs.current.set(place.id, marker);
      else markerRefs.current.delete(place.id);
    },
    eventHandlers: {
      click: () => handleSelectPlace(place.id),
      popupclose: () => {
        if (
          String(useMapStore.getState().selectedPlaceId) === place.id ||
          String(useItineraryStore.getState().selectedPlaceId) === place.id
        ) {
          handleSelectPlace(null);
        }
      },
    },
  })), [displayPlaces, handleSelectPlace, routePositions]);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={center ?? DEFAULT_CENTER}
        zoom={zoom ?? DEFAULT_ZOOM}
        scrollWheelZoom
        trackResize={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapViewport tripCoordinates={tripCoordinates} positions={routePositions} dayKey={fitKey} ready={ready} reset={reset} layout={layout} />
        <SelectedMarkerSync
          places={displayPlaces}
          selectedId={activeSelectedId}
          markerRefs={markerRefs}
        />

        {showRoute && segments.map(({ key, positions, km, minutes }) => (
            <Polyline key={key} positions={positions} pathOptions={routeOptions}>
              <Tooltip sticky direction="top">
                <span title="Khoảng cách đường chim bay · vận tốc ước tính 30 km/h">
                  {km} km · ≈ {minutes} phút
                </span>
              </Tooltip>
            </Polyline>
        ))}

        {markers.map(({ place, position, ref, eventHandlers }, index) => {
          if (hidden.includes(place.category)) return null;
          const isSelected = activeSelectedId != null && String(activeSelectedId) === String(place.id);
          const isHovered = hoveredPlaceId != null && String(hoveredPlaceId) === String(place.id);
          // Ưu tiên order từ lịch trình để số marker luôn khớp số trên thẻ
          const order = place.order ?? index + 1;

          return (
            <Marker
              key={place.stopKey ?? place.id}
              position={position}
              icon={getMarkerIcon(order, getMarkerState(isSelected, isHovered), color)}
              zIndexOffset={isSelected ? 1000 : isHovered ? 500 : 0}
              ref={ref}
              eventHandlers={eventHandlers}
            >
              <Popup>
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">{place.name}</div>
                  {place.category && (
                    <div className="text-slate-500">{getCategoryLabel(place.category)}</div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      <div className="absolute top-3 right-3 z-[500] flex max-w-[75%] flex-wrap justify-end gap-1" aria-label="Thành viên đang online">
        {members.map(member => (
          <span key={member.userId} title={member.username + ' đang online'} aria-label={member.username + ' đang online'}
            className="relative grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-teal-700 text-xs font-bold text-white shadow">
            {member.username.slice(0, 1).toUpperCase()}
            {member.avatarUrl && (
              <img alt="" src={member.avatarUrl} onError={e => { e.currentTarget.hidden = true; }}
                className="absolute inset-0 h-full w-full rounded-full object-cover" />
            )}
            <i className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-green-400 ring-1 ring-white" />
          </span>
        ))}
      </div>
      <div className="absolute bottom-7 left-3 z-[500] flex flex-wrap items-end gap-1 rounded-lg bg-white p-1.5 text-xs font-semibold text-slate-800 shadow">
        <button type="button" className="rounded px-2 py-1 hover:bg-slate-100" aria-pressed={showRoute}
          onClick={toggleRoute}>{showRoute ? 'Ẩn đường nối' : 'Hiện đường nối'}</button>
        <button type="button" className="rounded px-2 py-1 hover:bg-slate-100"
          onClick={resetView}>Căn lại bản đồ</button>
        {categories.length > 0 && <details className="relative">
          <summary className="cursor-pointer px-2 py-1">Loại địa điểm</summary>
          <div className="absolute bottom-full right-0 mb-2 grid w-max gap-2 rounded-lg bg-white p-3 shadow">
            {categories.map(category => (
              <label key={category} className="flex items-center gap-2">
                <input type="checkbox" value={category} checked={!hidden.includes(category)} onChange={toggleCategory} />
                {getCategoryLabel(category) || 'Khác'}
              </label>
            ))}
          </div>
        </details>}
      </div>
    </div>
  );
});
