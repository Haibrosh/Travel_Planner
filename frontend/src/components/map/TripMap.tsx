"use client";

import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { OnlineMember } from "@/types/trip";
import type { Place } from "@/types/place";
import { useMapStore } from "@/store/useMapStore";
import { useMapHoverStore } from "@/store/useMapHoverStore";
import { useItineraryStore, useSelectedDayItems } from "@/store/useItineraryStore";
import { getCategoryLabel } from "@/utils/placeCategory";
import { isRoutePoint } from "@/utils/osrmRoute";
import TripRoute, { type MapRouteGroup } from "./TripRoute";

const DEFAULT_CENTER: L.LatLngTuple = [10.346, 107.084]; // Vũng Tàu
const DEFAULT_ZOOM = 13;
const DEFAULT_COLOR = "#14b8a6";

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

function RouteAttribution() {
  const map = useMap();
  useEffect(() => {
    const attribution = 'Lộ trình © <a href="https://project-osrm.org/">OSRM</a>';
    map.attributionControl.addAttribution(attribution);
    return () => { map.attributionControl.removeAttribution(attribution); };
  }, [map]);
  return null;
}

function FitBoundsController({ places, tripCoordinates, dayKey, ready, reset, visible }: {
  places: Place[];
  tripCoordinates?: L.LatLngTuple[];
  dayKey: string;
  ready: boolean;
  reset: number;
  visible?: boolean;
}) {
  const map = useMap();
  const lastFit = useRef<{ dayKey: string; reset: number; count: number } | null>(null);
  const wasZeroSizeRef = useRef(false);
  const pointsRef = useRef<L.LatLngTuple[]>([]);

  const currentPoints = useMemo<L.LatLngTuple[]>(
    () => places.map<L.LatLngTuple>((place) => [place.lat, place.lng]),
    [places]
  );

  useEffect(() => {
    pointsRef.current = currentPoints;
  }, [currentPoints]);

  const applyView = useCallback((points: L.LatLngTuple[]) => {
    if (points.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    } else if (points.length === 1) {
      map.setView(points[0], 15);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 16 });
    }
  }, [map]);

  // Theo dõi khi khung bản đồ chuyển từ ẩn (hidden trên mobile: 0x0) sang hiển thị
  useEffect(() => {
    const container = map.getContainer();
    if (!container || typeof ResizeObserver === 'undefined') return;

    const initialRect = container.getBoundingClientRect();
    wasZeroSizeRef.current = initialRect.width === 0 || initialRect.height === 0;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width === 0 || height === 0) {
        wasZeroSizeRef.current = true;
        return;
      }
      map.invalidateSize({ animate: false });
      if (wasZeroSizeRef.current) {
        wasZeroSizeRef.current = false;
        if (pointsRef.current.length > 0) {
          applyView(pointsRef.current);
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [map, applyView]);

  useEffect(() => {
    if (!visible) return;
    const frameId = requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
      if (pointsRef.current.length > 0) {
        applyView(pointsRef.current);
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [visible, map, applyView]);

  useEffect(() => {
    if (!ready) return;
    const container = map.getContainer();
    if (container) {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        wasZeroSizeRef.current = true;
        return;
      }
    }

    const previous = lastFit.current;
    const manualReset = previous !== null && previous.reset !== reset;
    const dayChanged = previous === null || previous.dayKey !== dayKey;
    const countChanged = previous !== null && previous.count !== currentPoints.length;

    // Không giật khung nhìn khi chỉ kéo thả đổi thứ tự (cùng số điểm & cùng ngày)
    if (!manualReset && !dayChanged) {
      if (!countChanged || currentPoints.length === 0) {
        return;
      }
      // Nếu đã có điểm trước đó và tất cả điểm hiện tại đã nằm gọn trong khung nhìn -> giữ nguyên zoom
      if (previous.count > 0) {
        const bounds = map.getBounds();
        const allInView = currentPoints.every((pt) => bounds.contains(pt));
        if (allInView) {
          lastFit.current = { dayKey, reset, count: currentPoints.length };
          return;
        }
      }
    }

    const points = manualReset && tripCoordinates?.length
      ? tripCoordinates
      : currentPoints;
    lastFit.current = { dayKey, reset, count: currentPoints.length };
    map.invalidateSize({ animate: false });
    applyView(points);
  }, [currentPoints, tripCoordinates, dayKey, ready, reset, map, applyView]);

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

    const target = places.find((place) => place.id === selectedId);
    const key = target?.stopKey ?? target?.id;
    if (key === undefined || lastPannedId.current === key) return;

    const marker = markerRefs.current.get(key);
    if (!marker) return;
    if (!marker.isPopupOpen()) marker.openPopup();
    lastPannedId.current = key;

    const latLng = marker.getLatLng();
    if (!map.getBounds().pad(-0.1).contains(latLng)) {
      map.panTo(latLng);
    }
  }, [selectedId, places, markerRefs, map]);

  return null;
}

function TripPlaceMarker({ place, order, color, isSelected, isHovered, markerRefs, onSelect }: {
  place: Place;
  order: number;
  color: string;
  isSelected: boolean;
  isHovered: boolean;
  markerRefs: RefObject<Map<string, L.Marker>>;
  onSelect: (id: string | null) => void;
}) {
  const { id, stopKey, lat, lng } = place;
  const position = useMemo<L.LatLngTuple>(() => [lat, lng], [lat, lng]);
  const markerKey = stopKey ?? id;
  const setRef = (marker: L.Marker | null) => {
    if (marker) markerRefs.current.set(markerKey, marker);
    else markerRefs.current.delete(markerKey);
  };
  const eventHandlers = useMemo(() => ({
    click: () => onSelect(id),
    popupclose: () => {
      const current = useMapStore.getState().selectedPlaceId
        ?? useItineraryStore.getState().selectedPlaceId;
      if (String(current) === id) onSelect(null);
    },
  }), [id, onSelect]);

  return (
    <Marker
      position={position}
      icon={getMarkerIcon(order, getMarkerState(isSelected, isHovered), color)}
      zIndexOffset={isSelected ? 1000 : isHovered ? 500 : 0}
      ref={setRef}
      eventHandlers={eventHandlers}
    >
      <Popup autoPan={false}>
        <div className="text-xs">
          <div className="font-semibold text-slate-900">{place.name}</div>
          {place.category && (
            <div className="text-slate-500">{getCategoryLabel(place.category)}</div>
          )}
        </div>
      </Popup>
    </Marker>
  );
}

export interface TripMapProps {
  tripCoordinates?: L.LatLngTuple[];
  routeGroups?: MapRouteGroup[];
  ready?: boolean;
  visible?: boolean;
  members?: OnlineMember[];
  places?: Place[];
  dayKey?: string; // truyền từ tab lịch trình; không truyền thì lấy từ useItineraryStore (prototype)
  dayColor?: string; // màu marker + Polyline của ngày đang chọn
}

export default function TripMap({ places, tripCoordinates, routeGroups, dayKey: dayKeyProp, dayColor, ready = true, visible, members = [] }: TripMapProps) {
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
    const stops = places ?? itineraryItems.map((item) => item.place);
    return stops.filter((place) => isRoutePoint([place.lat, place.lng]));
  }, [places, itineraryItems]);

  // Standalone maps have no trip/day key. Preserve their auto-fit when the set of places changes.
  const fitKey = dayKeyProp ?? JSON.stringify([
    dayKey,
    displayPlaces.map(p => [p.id, p.lat, p.lng].join(':')).sort(),
  ]);

  const activeSelectedId =
    mapSelectedPlaceId != null ? String(mapSelectedPlaceId) : itinerarySelectedPlaceId;

  const markerRefs = useRef<Map<string, L.Marker>>(new Map());

  const groups = useMemo(
    () => routeGroups ?? [{ id: 'route', places: displayPlaces, color }],
    [routeGroups, displayPlaces, color]
  );
  const categories = [...new Set(displayPlaces.map((place) => place.category))];
  const visiblePlaces = useMemo(
    () => displayPlaces.filter((place) => !hidden.includes(place.category)),
    [displayPlaces, hidden]
  );
  const handleSelectPlace = useCallback((placeId: string | null) => {
    setMapSelectedPlaceId(placeId);
    setItinerarySelectedPlaceId(placeId);
  }, [setMapSelectedPlaceId, setItinerarySelectedPlaceId]);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={center ?? DEFAULT_CENTER}
        zoom={zoom ?? DEFAULT_ZOOM}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitBoundsController places={visiblePlaces} tripCoordinates={tripCoordinates} dayKey={fitKey} ready={ready} reset={reset} visible={visible} />
        <SelectedMarkerSync places={visiblePlaces} selectedId={activeSelectedId} markerRefs={markerRefs} />

        {showRoute && groups.some((group) => group.places.length > 1) && <RouteAttribution />}
        {showRoute && groups.map((group) => <TripRoute key={group.id} group={group} />)}

        {displayPlaces.map((place, index) => !hidden.includes(place.category) && (
          <TripPlaceMarker
            key={place.stopKey ?? place.id}
            place={place}
            order={place.order ?? index + 1}
            color={color}
            isSelected={activeSelectedId === place.id}
            isHovered={hoveredPlaceId != null && String(hoveredPlaceId) === place.id}
            markerRefs={markerRefs}
            onSelect={handleSelectPlace}
          />
        ))}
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
      <div className="absolute bottom-7 left-3 z-[500] flex max-w-[calc(100%-24px)] flex-wrap items-end gap-1 rounded-lg bg-white/95 p-1.5 text-xs font-semibold text-slate-800 shadow backdrop-blur-xs">
        <button type="button" className="rounded px-2 py-1 hover:bg-slate-100" aria-pressed={showRoute}
          onClick={() => setShowRoute(v => !v)}>{showRoute ? 'Ẩn lộ trình' : 'Hiện lộ trình'}</button>
        <button type="button" className="rounded px-2 py-1 hover:bg-slate-100"
          disabled={!ready} onClick={() => setReset(v => v + 1)}>Căn lại bản đồ</button>
        {categories.length > 0 && <details className="relative">
          <summary className="cursor-pointer px-2 py-1">Loại địa điểm</summary>
          <div className="absolute bottom-full left-0 mb-2 grid w-max gap-2 rounded-lg bg-white p-3 shadow">
            {categories.map(category => (
              <label key={category} className="flex items-center gap-2">
                <input type="checkbox" checked={!hidden.includes(category)}
                  onChange={() => setHidden(prev => prev.includes(category)
                    ? prev.filter(c => c !== category) : [...prev, category])} />
                {getCategoryLabel(category) || 'Khác'}
              </label>
            ))}
          </div>
        </details>}
      </div>
    </div>
  );
}
