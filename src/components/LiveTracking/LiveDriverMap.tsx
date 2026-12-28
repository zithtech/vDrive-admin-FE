import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { GoogleMap } from "@react-google-maps/api";
import { MarkerClusterer, SuperClusterAlgorithm } from "@googlemaps/markerclusterer";
import type { LiveDriver } from "../../api/liveTrackingApi";
import { DEFAULT_MAP_CENTER } from "../../config/maps";
import { mapStyles } from "../../utils/mapStyles";
import { displayStatusOf, STATUS_META } from "./liveStatus";

export interface LiveDriverMapHandle {
  zoomTo: (driverId: string) => void;
  fitAll: () => void;
  recenter: () => void;
}

interface LiveDriverMapProps {
  /** Drivers to show (already filtered). Drivers without a position are skipped. */
  drivers: LiveDriver[];
  selectedId?: string | null;
  onSelect?: (driverId: string) => void;
  dark: boolean;
  /** Dashboard preview: no controls, cooperative gestures. */
  compact?: boolean;
}

const ANIMATE_MS = 1000;
const JUMP_METERS = 2000; // farther than this: teleport (no slide across the city)
const CLUSTER_MAX_ZOOM = 14; // at street level every driver is shown individually
const CLUSTER_REFRESH_MS = 4000;

type Entry = {
  marker: google.maps.Marker;
  from: google.maps.LatLngLiteral;
  to: google.maps.LatLngLiteral;
  start: number;
  iconKey: string;
};

const metersBetween = (a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral) => {
  const x = ((b.lng - a.lng) * Math.PI) / 180 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * 6_371_000;
};

const iconFor = (d: LiveDriver, selected: boolean): { key: string; icon: google.maps.Symbol } => {
  const status = displayStatusOf(d);
  const color = STATUS_META[status].color;
  // Arrow pointing along the heading while the car is actually moving with a live fix.
  const moving = status !== "STALE" && status !== "UNAVAILABLE" && (d.speed ?? 0) > 1 && d.heading !== null;
  const scale = moving ? (selected ? 7 : 5.5) : selected ? 10 : 7.5;
  const key = `${status}|${moving ? Math.round((d.heading ?? 0) / 10) : "-"}|${selected}`;
  return {
    key,
    icon: {
      path: moving ? google.maps.SymbolPath.FORWARD_CLOSED_ARROW : google.maps.SymbolPath.CIRCLE,
      rotation: moving ? d.heading ?? 0 : 0,
      scale,
      fillColor: color,
      fillOpacity: status === "UNAVAILABLE" ? 0.55 : 1,
      strokeColor: selected ? "#111827" : "#ffffff",
      strokeWeight: selected ? 3 : 2,
    },
  };
};

const LiveDriverMap = forwardRef<LiveDriverMapHandle, LiveDriverMapProps>(
  ({ drivers, selectedId = null, onSelect, dark, compact = false }, ref) => {
    const mapRef = useRef<google.maps.Map | null>(null);
    const clustererRef = useRef<MarkerClusterer | null>(null);
    const entries = useRef(new Map<string, Entry>());
    const driversRef = useRef(drivers);
    const onSelectRef = useRef(onSelect);
    const rafRef = useRef<number | null>(null);
    const positionsDirty = useRef(false);
    const didFit = useRef(false);
    driversRef.current = drivers;
    onSelectRef.current = onSelect;

    const animate = useCallback(() => {
      rafRef.current = null;
      const now = performance.now();
      let running = false;
      entries.current.forEach((e) => {
        const t = Math.min(1, (now - e.start) / ANIMATE_MS);
        if (t >= 1) {
          if (e.start !== 0) {
            e.marker.setPosition(e.to);
            e.start = 0;
          }
          return;
        }
        running = true;
        const k = t * (2 - t); // ease-out
        e.marker.setPosition({ lat: e.from.lat + (e.to.lat - e.from.lat) * k, lng: e.from.lng + (e.to.lng - e.from.lng) * k });
      });
      if (running) rafRef.current = requestAnimationFrame(animate);
    }, []);

    const fitAll = useCallback(() => {
      const map = mapRef.current;
      const pts = driversRef.current.filter((d) => d.lat !== null && d.lng !== null);
      if (!map || pts.length === 0) return;
      if (pts.length === 1) {
        map.panTo({ lat: pts[0].lat!, lng: pts[0].lng! });
        map.setZoom(15);
        return;
      }
      const b = new google.maps.LatLngBounds();
      pts.forEach((d) => b.extend({ lat: d.lat!, lng: d.lng! }));
      map.fitBounds(b, 48);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        zoomTo: (id: string) => {
          const d = driversRef.current.find((x) => x.driverId === id);
          if (!mapRef.current || !d || d.lat === null || d.lng === null) return;
          mapRef.current.panTo({ lat: d.lat, lng: d.lng });
          mapRef.current.setZoom(Math.max(mapRef.current.getZoom() ?? 0, 16));
        },
        fitAll,
        recenter: () => {
          mapRef.current?.panTo(DEFAULT_MAP_CENTER);
          mapRef.current?.setZoom(11);
        },
      }),
      [fitAll],
    );

    // Sync markers with the driver list: add / remove / move / restyle only what changed.
    const sync = useCallback(() => {
      const map = mapRef.current;
      const clusterer = clustererRef.current;
      if (!map || !clusterer) return;

      const seen = new Set<string>();
      const added: google.maps.Marker[] = [];
      let moved = false;

      for (const d of driversRef.current) {
        if (d.lat === null || d.lng === null) continue;
        seen.add(d.driverId);
        const pos = { lat: d.lat, lng: d.lng };
        const { key, icon } = iconFor(d, d.driverId === selectedId);
        const title = `${d.name} · ${STATUS_META[displayStatusOf(d)].label}`;
        const e = entries.current.get(d.driverId);

        if (!e) {
          const marker = new google.maps.Marker({ position: pos, icon, title, optimized: true, zIndex: 1 });
          marker.addListener("click", () => onSelectRef.current?.(d.driverId));
          entries.current.set(d.driverId, { marker, from: pos, to: pos, start: 0, iconKey: key });
          added.push(marker);
          continue;
        }
        if (e.to.lat !== pos.lat || e.to.lng !== pos.lng) {
          const current = e.marker.getPosition()?.toJSON() ?? e.to;
          if (metersBetween(current, pos) > JUMP_METERS) {
            e.marker.setPosition(pos);
            e.from = pos;
            e.start = 0;
          } else {
            e.from = current;
            e.start = performance.now();
          }
          e.to = pos;
          moved = true;
        }
        if (e.iconKey !== key) {
          e.marker.setIcon(icon);
          e.iconKey = key;
        }
        e.marker.setTitle(title);
        e.marker.setZIndex(d.driverId === selectedId ? 1000 : 1);
      }

      const removed: google.maps.Marker[] = [];
      entries.current.forEach((e, id) => {
        if (!seen.has(id)) {
          google.maps.event.clearInstanceListeners(e.marker);
          removed.push(e.marker);
          entries.current.delete(id);
        }
      });

      if (added.length) clusterer.addMarkers(added, true);
      if (removed.length) clusterer.removeMarkers(removed, true);
      if (added.length || removed.length) clusterer.render();
      if (moved) {
        positionsDirty.current = true;
        if (rafRef.current === null) rafRef.current = requestAnimationFrame(animate);
      }

      if (!didFit.current && !compact && seen.size > 0) {
        didFit.current = true;
        fitAll();
      }
    }, [selectedId, animate, fitAll, compact]);

    useEffect(() => {
      sync();
    }, [drivers, selectedId, sync]);

    // Clusters are computed from positions; refresh them periodically while drivers move.
    useEffect(() => {
      const id = setInterval(() => {
        const c = clustererRef.current as unknown as { algorithm: unknown; render: () => void } | null;
        if (!c || !positionsDirty.current) return;
        positionsDirty.current = false;
        c.algorithm = new SuperClusterAlgorithm({ maxZoom: CLUSTER_MAX_ZOOM, radius: 60 });
        c.render();
      }, CLUSTER_REFRESH_MS);
      return () => clearInterval(id);
    }, []);

    useEffect(() => {
      mapRef.current?.setOptions({ styles: mapStyles(dark) });
    }, [dark]);

    useEffect(
      () => () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        entries.current.forEach((e) => google.maps.event.clearInstanceListeners(e.marker));
        clustererRef.current?.clearMarkers();
        entries.current.clear();
      },
      [],
    );

    const onLoad = useCallback(
      (map: google.maps.Map) => {
        mapRef.current = map;
        clustererRef.current = new MarkerClusterer({
          map,
          markers: [],
          algorithm: new SuperClusterAlgorithm({ maxZoom: CLUSTER_MAX_ZOOM, radius: 60 }),
          onClusterClick: (_e, cluster, m) => {
            if (cluster.bounds) m.fitBounds(cluster.bounds, 48);
          },
        });
        sync();
      },
      [sync],
    );

    return (
      <GoogleMap
        mapContainerStyle={{ width: "100%", height: "100%" }}
        center={DEFAULT_MAP_CENTER}
        zoom={11}
        onLoad={onLoad}
        options={{
          styles: mapStyles(dark),
          disableDefaultUI: true,
          clickableIcons: false,
          zoomControl: !compact,
          fullscreenControl: !compact,
          gestureHandling: compact ? "cooperative" : "greedy",
        }}
      />
    );
  },
);

LiveDriverMap.displayName = "LiveDriverMap";
export default LiveDriverMap;
