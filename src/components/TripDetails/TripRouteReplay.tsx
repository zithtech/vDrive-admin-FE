import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Modal, Segmented, Skeleton, Slider } from "antd";
import { GoogleMap } from "@react-google-maps/api";
import { Pause, Play, RefreshCw, Route } from "lucide-react";
import { tripsApi, type TripRoutePoint } from "../../api/tripsApi";
import { errorText } from "../../utils/apiError";
import { DEFAULT_MAP_CENTER, isMapsConfigured, MAPS_AUTH_FAILED_TEXT, MAPS_ENV_VAR, useGoogleMaps, useMapsAuthFailed } from "../../config/maps";
import { mapStyles } from "../../utils/mapStyles";
import { useTheme } from "../../contexts/ThemeContext";
import MapNotice from "../MapNotice";

interface Props {
  open: boolean;
  tripId: string;
  tripCode: string;
  /** How many points the trip has in all; the replay gets at most a few thousand of them. */
  total?: number;
  onClose: () => void;
}

const SPEEDS = [1, 4, 16] as const;
/** One step of the replay every this many ms, at 1×. */
const TICK_MS = 250;

const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) : "—");

/** Straight-line metres between two GPS points (haversine). */
const metres = (a: TripRoutePoint, b: TripRoutePoint) => {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** The path the driver's app reported during the trip, drawn and played back on a map. */
const TripRouteReplay = ({ open, tripId, tripCode, total, onClose }: Props) => {
  const dark = useTheme().theme === "dark";
  const { isLoaded, loadError } = useGoogleMaps();
  const authFailed = useMapsAuthFailed();
  const [points, setPoints] = useState<TripRoutePoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(4);

  const mapRef = useRef<google.maps.Map | null>(null);
  const shapes = useRef<{ full?: google.maps.Polyline; done?: google.maps.Polyline; car?: google.maps.Marker; ends: google.maps.Marker[] }>({ ends: [] });

  useEffect(() => {
    if (!open) return;
    const ctl = new AbortController();
    setPoints(null);
    setError(null);
    setAt(0);
    setPlaying(false);
    tripsApi
      .route(tripId, ctl.signal)
      .then((r) => !ctl.signal.aborted && setPoints(r.points))
      .catch((e) => !ctl.signal.aborted && setError(errorText(e, "Could not load the route")));
    return () => ctl.abort();
  }, [open, tripId, retry]);

  const path = useMemo(() => (points ?? []).map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) })), [points]);
  const distanceKm = useMemo(() => {
    if (!points || points.length < 2) return 0;
    let m = 0;
    for (let i = 1; i < points.length; i++) m += metres(points[i - 1], points[i]);
    return m / 1000;
  }, [points]);

  const clear = () => {
    const s = shapes.current;
    s.full?.setMap(null);
    s.done?.setMap(null);
    s.car?.setMap(null);
    s.ends.forEach((m) => m.setMap(null));
    shapes.current = { ends: [] };
  };

  // Draw the route once the map and the points are both there.
  const draw = useCallback(() => {
    const map = mapRef.current;
    if (!map || path.length === 0) return;
    clear();
    const dot = (color: string, scale = 7): google.maps.Symbol => ({
      path: google.maps.SymbolPath.CIRCLE,
      scale,
      fillColor: color,
      fillOpacity: 1,
      strokeColor: "#ffffff",
      strokeWeight: 2,
    });
    shapes.current.full = new google.maps.Polyline({ map, path, strokeColor: dark ? "#64748b" : "#94a3b8", strokeOpacity: 0.9, strokeWeight: 4 });
    shapes.current.done = new google.maps.Polyline({ map, path: path.slice(0, 1), strokeColor: "#2563eb", strokeOpacity: 1, strokeWeight: 5 });
    shapes.current.ends = [
      new google.maps.Marker({ map, position: path[0], icon: dot("#10b981"), title: "First GPS point", zIndex: 2 }),
      new google.maps.Marker({ map, position: path[path.length - 1], icon: dot("#f43f5e"), title: "Last GPS point", zIndex: 2 }),
    ];
    shapes.current.car = new google.maps.Marker({ map, position: path[0], icon: dot("#2563eb", 8), title: "Driver", zIndex: 3 });
    const bounds = new google.maps.LatLngBounds();
    path.forEach((p) => bounds.extend(p));
    if (path.length === 1) {
      map.setCenter(path[0]);
      map.setZoom(15);
    } else {
      map.fitBounds(bounds, 48);
    }
  }, [path, dark]);

  useEffect(() => {
    draw();
  }, [draw]);
  useEffect(() => () => clear(), []);
  useEffect(() => {
    mapRef.current?.setOptions({ styles: mapStyles(dark) });
  }, [dark]);

  // Move the driver along the route.
  useEffect(() => {
    const s = shapes.current;
    if (!path.length || !s.car) return;
    s.car.setPosition(path[at]);
    s.done?.setPath(path.slice(0, at + 1));
  }, [at, path]);

  useEffect(() => {
    if (!playing || path.length < 2) return;
    const step = Math.max(1, Math.round(path.length / 400)) * speed;
    const id = window.setInterval(() => setAt((i) => Math.min(path.length - 1, i + step)), TICK_MS);
    return () => window.clearInterval(id);
  }, [playing, speed, path.length]);

  // The end of the route stops the replay.
  useEffect(() => {
    if (playing && path.length > 0 && at >= path.length - 1) setPlaying(false);
  }, [playing, at, path.length]);

  const current = points?.[at];
  const togglePlay = () => {
    if (!playing && at >= path.length - 1) setAt(0);
    setPlaying((p) => !p);
  };

  const notice = !isMapsConfigured
    ? `Maps are not set up for this console. Set ${MAPS_ENV_VAR} and rebuild to see the route.`
    : authFailed
      ? MAPS_AUTH_FAILED_TEXT()
      : loadError
        ? "Google Maps could not be loaded. Check the connection and try again."
        : null;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width="min(920px, 96vw)"
      destroyOnClose
      className="vd-modal"
      title={
        <span className="inline-flex items-center gap-2">
          <Route size={16} className="text-brand-600 dark:text-brand-300" />
          Route replay <span className="font-mono text-[12.5px] font-normal text-gray-500">· {tripCode}</span>
        </span>
      }
    >
      <div className="space-y-3">
        <div className="h-[420px] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-white/[0.03]">
          {error ? (
            <div role="alert" className="h-full flex flex-col items-center justify-center gap-3 text-center px-6">
              <p className="m-0 text-[13px] text-rose-700 dark:text-rose-300">{error}</p>
              <Button size="small" icon={<RefreshCw size={13} />} onClick={() => setRetry((n) => n + 1)}>
                Try again
              </Button>
            </div>
          ) : notice ? (
            <MapNotice text={notice} />
          ) : !points || !isLoaded ? (
            <div className="p-5">
              <Skeleton active paragraph={{ rows: 8 }} />
            </div>
          ) : points.length === 0 ? (
            <MapNotice title="No GPS for this trip" text="The driver's app sent no location while this trip was running, so there is no route to replay." />
          ) : (
            <GoogleMap
              mapContainerStyle={{ width: "100%", height: "100%" }}
              center={DEFAULT_MAP_CENTER}
              zoom={12}
              onLoad={(m) => {
                mapRef.current = m;
                draw();
              }}
              onUnmount={() => {
                clear();
                mapRef.current = null;
              }}
              options={{ styles: mapStyles(dark), disableDefaultUI: true, zoomControl: true, fullscreenControl: true, clickableIcons: false, gestureHandling: "greedy" }}
            />
          )}
        </div>

        {points && points.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="primary" icon={playing ? <Pause size={14} /> : <Play size={14} />} onClick={togglePlay} disabled={points.length < 2}>
                {playing ? "Pause" : at > 0 && at < path.length - 1 ? "Resume" : "Play"}
              </Button>
              <Segmented size="small" value={speed} onChange={(v) => setSpeed(v as (typeof SPEEDS)[number])} options={SPEEDS.map((s) => ({ label: `${s}×`, value: s }))} aria-label="Replay speed" />
              <div className="flex-1 min-w-[200px]">
                <Slider
                  min={0}
                  max={Math.max(0, path.length - 1)}
                  value={at}
                  onChange={(v) => {
                    setPlaying(false);
                    setAt(v as number);
                  }}
                  tooltip={{ formatter: (v) => clock(points[v ?? 0]?.recorded_at) }}
                  aria-label="Replay position"
                />
              </div>
            </div>
            <dl className="m-0 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12.5px]">
              <div>
                <dt className="text-gray-400">At</dt>
                <dd className="m-0 tabular-nums text-gray-900 dark:text-gray-100">{clock(current?.recorded_at)}</dd>
              </div>
              <div>
                <dt className="text-gray-400">Speed then</dt>
                <dd className="m-0 tabular-nums text-gray-900 dark:text-gray-100">{current?.speed != null && current.speed >= 0 ? `${Math.round(current.speed * 3.6)} km/h` : "—"}</dd>
              </div>
              <div>
                <dt className="text-gray-400">GPS covers</dt>
                <dd className="m-0 tabular-nums text-gray-900 dark:text-gray-100">
                  {clock(points[0].recorded_at)} – {clock(points[points.length - 1].recorded_at)}
                </dd>
              </div>
              <div>
                <dt className="text-gray-400">Path length</dt>
                <dd className="m-0 tabular-nums text-gray-900 dark:text-gray-100">{distanceKm ? `${distanceKm.toFixed(1)} km` : "—"}</dd>
              </div>
            </dl>
            <p className="m-0 text-[11.5px] text-gray-400">
              Drawn from {total && total > points.length ? `${points.length.toLocaleString("en-IN")} of the ${total.toLocaleString("en-IN")}` : `the ${points.length.toLocaleString("en-IN")}`} GPS points the driver's app sent. Gaps mean the phone sent nothing for a while; the path length is measured point to point.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
};

export default TripRouteReplay;
