import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Select, Tooltip } from "antd";
import { CarFront, LocateFixed, MapPinned, Maximize2, RefreshCw, Route, SatelliteDish, UserCheck, WifiOff } from "lucide-react";
import { PageHeader, SearchInput, StatCard } from "../components/ui";
import { useTheme } from "../contexts/ThemeContext";
import { isMapsConfigured, MAPS_AUTH_FAILED_TEXT, MAPS_ENV_VAR, useGoogleMaps, useMapsAuthFailed } from "../config/maps";
import { useLiveDrivers, type LiveConnection } from "../hooks/useLiveDrivers";
import { getDriverProfile, type LiveDriver } from "../api/liveTrackingApi";
import type { Driver } from "../store/slices/driverSlice";
import LiveDriverMap, { type LiveDriverMapHandle } from "../components/LiveTracking/LiveDriverMap";
import LiveDriverList from "../components/LiveTracking/LiveDriverList";
import LiveDriverPanel from "../components/LiveTracking/LiveDriverPanel";
import DriverDetails from "../components/DriverDetails/DriverDetails";
import MapNotice from "../components/MapNotice";
import { FILTERS, matchesSearch, STATUS_META, summarize, timeAgo, type LiveFilter } from "../components/LiveTracking/liveStatus";
import { messageApi } from "../utilities/antdStaticHolder";

const ALL_AREAS = "__all__";

/** Filter chips: short labels + the marker colour they correspond to. */
const FILTER_CHIPS: { key: LiveFilter; label: string; color?: string }[] = [
  { key: "ALL", label: "All" },
  { key: "AVAILABLE", label: "Available", color: STATUS_META.AVAILABLE.color },
  { key: "ON_RIDE", label: "On ride", color: STATUS_META.ON_RIDE.color },
  { key: "ARRIVING_PICKUP", label: "Arriving", color: STATUS_META.ARRIVING_PICKUP.color },
  { key: "STALE", label: "Stale GPS", color: STATUS_META.STALE.color },
];

const LEGEND = [
  { label: "Available", color: STATUS_META.AVAILABLE.color },
  { label: "On ride", color: STATUS_META.ON_RIDE.color },
  { label: "Arriving", color: STATUS_META.ARRIVING_PICKUP.color },
  { label: "Stale", color: STATUS_META.STALE.color },
  { label: "No GPS", color: STATUS_META.UNAVAILABLE.color },
];

const ConnectionPill = ({ connection, lastSync, now }: { connection: LiveConnection; lastSync: number | null; now: number }) => {
  if (connection === "live")
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <span className="relative flex w-2 h-2">
          <span className="absolute inline-flex w-full h-full rounded-full bg-emerald-400 opacity-60 animate-ping" />
          <span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-500" />
        </span>
        Live
        {lastSync && <span className="hidden sm:inline font-normal text-gray-500 dark:text-gray-400">· synced {timeAgo(lastSync, now)}</span>}
      </span>
    );
  if (connection === "loading") return <span className="text-[12px] text-gray-500 whitespace-nowrap">Connecting…</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
      <WifiOff size={13} />
      {connection === "reconnecting" ? "Reconnecting…" : connection === "forbidden" ? "No access" : "Couldn't load"}
    </span>
  );
};

const FilterChips = ({ value, onChange, counts }: { value: LiveFilter; onChange: (k: LiveFilter) => void; counts: Record<LiveFilter, number> }) => (
  <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
    {FILTER_CHIPS.map((c) => {
      const active = c.key === value;
      return (
        <button
          key={c.key}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(c.key)}
          // `!` on text utilities: antd's unlayered reset (button { color/font: inherit }) beats Tailwind layers.
          className={`h-7 pl-2.5 pr-2 rounded-full text-[12px]! leading-none! font-medium inline-flex items-center gap-1.5 cursor-pointer border border-solid transition-colors whitespace-nowrap ${
            active
              ? "bg-gray-900 border-gray-900 text-white! dark:bg-gray-100 dark:border-gray-100 dark:text-gray-900!"
              : "bg-white border-gray-200 text-gray-600! hover:border-gray-300 hover:text-gray-900! dark:bg-transparent dark:border-white/10 dark:text-gray-300! dark:hover:border-white/25 dark:hover:text-white!"
          }`}
        >
          {c.color && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.color }} />}
          {c.label}
          <span
            className={`tabular-nums text-[11px] min-w-[18px] px-1 rounded-full ${
              active ? "bg-white/20 dark:bg-gray-900/15" : "bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-gray-400"
            }`}
          >
            {counts[c.key]}
          </span>
        </button>
      );
    })}
  </div>
);

export interface LiveTrackingViewProps {
  drivers: LiveDriver[];
  connection: LiveConnection;
  lastSync: number | null;
  refresh: () => void;
  serverNow: () => number;
}

/** Presentational screen; data comes from useLiveDrivers (or fixtures in a preview). */
export const LiveTrackingView = ({ drivers, connection, lastSync, refresh, serverNow }: LiveTrackingViewProps) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const dark = useTheme().theme === "dark";
  const { isLoaded, loadError } = useGoogleMaps();
  const authFailed = useMapsAuthFailed();
  const mapRef = useRef<LiveDriverMapHandle>(null);

  const [filter, setFilter] = useState<LiveFilter>(() => {
    const f = params.get("filter") as LiveFilter | null;
    return f && f in FILTERS ? f : "ALL";
  });
  const [search, setSearch] = useState("");
  const [area, setArea] = useState<string>(ALL_AREAS);
  const [selectedId, setSelectedId] = useState<string | null>(params.get("driver"));
  const [profile, setProfile] = useState<Driver | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [now, setNow] = useState(() => serverNow());

  // "Updated 12s ago" labels tick without waiting for data.
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 5000);
    return () => clearInterval(id);
  }, [serverNow]);
  useEffect(() => setNow(serverNow()), [drivers, serverNow]);

  const areas = useMemo(
    () => Array.from(new Set(drivers.map((d) => d.city).filter((c): c is string => !!c))).sort(),
    [drivers],
  );

  // Search + area narrow everything; the status chip narrows the list/map further.
  const scoped = useMemo(
    () => drivers.filter((d) => (area === ALL_AREAS || d.city === area) && matchesSearch(d, search)),
    [drivers, area, search],
  );
  const visible = useMemo(() => scoped.filter(FILTERS[filter].match).sort((a, b) => a.name.localeCompare(b.name)), [scoped, filter]);
  const summary = useMemo(() => summarize(drivers), [drivers]);
  const counts = useMemo(() => {
    const s = summarize(scoped);
    return { ALL: s.totalOnline, AVAILABLE: s.available, ON_RIDE: s.onRide, ARRIVING_PICKUP: s.arrivingPickup, STALE: s.staleGps };
  }, [scoped]);
  const selected = useMemo(() => drivers.find((d) => d.driverId === selectedId) ?? null, [drivers, selectedId]);

  // Keep filter + selection in the URL so a refresh (or a shared link) restores the view.
  useEffect(() => {
    const next = new URLSearchParams();
    if (filter !== "ALL") next.set("filter", filter);
    if (selectedId) next.set("driver", selectedId);
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, selectedId]);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    mapRef.current?.zoomTo(id);
  }, []);

  const openProfile = async () => {
    if (!selected) return;
    setProfileLoading(true);
    try {
      setProfile(await getDriverProfile(selected.driverId));
    } catch {
      messageApi.error("Couldn't load the driver's profile");
    } finally {
      setProfileLoading(false);
    }
  };

  const loading = connection === "loading";
  const notOnMap = visible.filter((d) => d.lat === null).length;
  const filtersActive = filter !== "ALL" || area !== ALL_AREAS || search.trim() !== "";

  const map = !isMapsConfigured ? (
    <MapNotice title="Map key not configured" text={`Set ${MAPS_ENV_VAR} in the admin app's environment and rebuild.`} />
  ) : authFailed ? (
    <MapNotice title="Google rejected the map key" text={MAPS_AUTH_FAILED_TEXT()} />
  ) : loadError ? (
    <MapNotice title="The map couldn't load" text="Check your connection, then reload the page." />
  ) : !isLoaded ? (
    <div className="w-full h-full animate-pulse bg-gray-100 dark:bg-white/5" />
  ) : (
    <LiveDriverMap ref={mapRef} drivers={visible} selectedId={selectedId} onSelect={select} dark={dark} />
  );
  const mapReady = isMapsConfigured && !authFailed && !loadError && isLoaded;

  return (
    <div className="vd-page">
      <PageHeader
        title="Live driver tracking"
        description="Every online driver's latest GPS position, updated in real time"
        icon={<MapPinned size={20} />}
        actions={
          <div className="flex items-center gap-3">
            <ConnectionPill connection={connection} lastSync={lastSync} now={Date.now()} />
            <Tooltip title="Reload all drivers">
              <Button icon={<RefreshCw size={15} />} onClick={() => refresh()} aria-label="Reload all drivers" />
            </Tooltip>
          </div>
        }
      />

      {/* Below lg the whole page scrolls (map on top, list under it); from lg it's a fixed two-pane layout. */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden flex flex-col px-6 pb-5 gap-3">
        {connection === "reconnecting" && (
          <div role="status" className="shrink-0 flex items-center gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 px-3 py-2 text-[12px]">
            <WifiOff size={14} className="shrink-0" />
            Live updates are paused while we reconnect. Positions below may be out of date.
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
          <StatCard label="Total online" value={summary.totalOnline} icon={<CarFront size={17} />} tone="brand" loading={loading} />
          <StatCard label="Available" value={summary.available} icon={<UserCheck size={17} />} tone="green" hint="Can take a new ride now" loading={loading} />
          <StatCard label="On ride" value={summary.onRide} icon={<Route size={17} />} tone="sky" hint={summary.arrivingPickup > 0 ? `+ ${summary.arrivingPickup} arriving at pickup` : "Driving a customer now"} loading={loading} />
          <StatCard label="Stale GPS" value={summary.staleGps} icon={<SatelliteDish size={17} />} tone="amber" hint="No update in the last minute" loading={loading} />
        </div>

        {connection === "forbidden" ? (
          <div className="vd-card flex-1 min-h-[240px]">
            <MapNotice title="No access to live locations" text='Ask an admin to grant you the "Drivers: view" permission.' />
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-3 lg:flex-1 lg:min-h-0">
            {/* Map (first on small screens) */}
            <section
              aria-label="Driver map"
              className="relative order-1 lg:order-2 lg:flex-1 h-[55vh] min-h-[360px] lg:h-auto lg:min-h-0 rounded-xl overflow-hidden border border-solid border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-white/5"
            >
              {map}

              {mapReady && (
                <div className="absolute left-3 top-3 z-10 flex flex-col gap-2">
                  <Tooltip title="Fit all drivers" placement="right">
                    <Button icon={<Maximize2 size={15} />} onClick={() => mapRef.current?.fitAll()} aria-label="Fit all drivers" />
                  </Tooltip>
                  <Tooltip title="Back to Chennai" placement="right">
                    <Button icon={<LocateFixed size={15} />} onClick={() => mapRef.current?.recenter()} aria-label="Back to Chennai" />
                  </Tooltip>
                </div>
              )}

              {mapReady && (
                <div
                  className={`absolute left-3 bottom-3 z-10 flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/95 dark:bg-gray-900/95 px-2.5 py-1.5 text-[11px] text-gray-600 dark:text-gray-300 shadow-sm ${
                    selected ? "hidden xl:flex" : "hidden sm:flex"
                  }`}
                >
                  {LEGEND.map((l) => (
                    <span key={l.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span className="w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-gray-900" style={{ background: l.color }} />
                      {l.label}
                    </span>
                  ))}
                </div>
              )}

              {selected && (
                <div className="absolute z-20 inset-3 sm:left-auto flex justify-end items-start pointer-events-none">
                  <div className="pointer-events-auto w-full sm:w-[340px] max-h-full flex min-h-0">
                    <LiveDriverPanel
                      driver={selected}
                      now={now}
                      onClose={() => setSelectedId(null)}
                      onZoom={() => mapRef.current?.zoomTo(selected.driverId)}
                      onViewProfile={openProfile}
                      onViewRide={() => selected.rideId && navigate(`/TripDetails?selected=${selected.rideId}`)}
                      profileLoading={profileLoading}
                      canZoom={mapReady}
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Driver list */}
            <section
              aria-label="Online drivers"
              className="vd-card order-2 lg:order-1 lg:w-[360px] xl:w-[380px] shrink-0 flex flex-col lg:min-h-0 overflow-hidden"
            >
              <div className="p-3 space-y-2.5 border-0 border-b border-solid border-gray-100 dark:border-white/5">
                <SearchInput value={search} onChange={setSearch} placeholder="Name, phone or vehicle no." />
                <FilterChips value={filter} onChange={setFilter} counts={counts} />
                <div className="flex items-center justify-between gap-2 vd-toolbar">
                  <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
                    {visible.length} of {drivers.length} driver{drivers.length === 1 ? "" : "s"}
                    {filtersActive && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilter("ALL");
                          setArea(ALL_AREAS);
                          setSearch("");
                        }}
                        className="ml-2 border-0 bg-transparent p-0 text-brand-600! dark:text-brand-300! cursor-pointer hover:underline text-[12px]!"
                      >
                        Clear filters
                      </button>
                    )}
                  </span>
                  <Select
                    size="small"
                    value={area}
                    onChange={setArea}
                    className="w-[140px]"
                    aria-label="Service area"
                    popupMatchSelectWidth={false}
                    options={[{ value: ALL_AREAS, label: "All areas" }, ...areas.map((c) => ({ value: c, label: c }))]}
                  />
                </div>
              </div>

              <div data-list-scroll className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto custom-scrollbar">
                {loading ? (
                  <div className="p-3 space-y-3" aria-busy="true">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="h-14 rounded-lg bg-gray-100 dark:bg-white/5 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <LiveDriverList
                    drivers={visible}
                    selectedId={selectedId}
                    onSelect={select}
                    now={now}
                    emptyText={
                      drivers.length === 0
                        ? connection === "error"
                          ? "Couldn't load live drivers. Use the reload button to try again."
                          : "No drivers are online right now."
                        : "No online drivers match these filters."
                    }
                  />
                )}
              </div>

              {notOnMap > 0 && (
                <p className="m-0 px-3 py-2 text-[11px] text-gray-500 dark:text-gray-400 border-0 border-t border-solid border-gray-100 dark:border-white/5">
                  {notOnMap === 1 ? "1 driver hasn't" : `${notOnMap} drivers haven't`} sent a location yet and {notOnMap === 1 ? "isn't" : "aren't"} on the map.
                </p>
              )}
            </section>
          </div>
        )}
      </div>

      <DriverDetails driver={profile} open={!!profile} onClose={() => setProfile(null)} />
    </div>
  );
};

const LiveTracking = () => {
  const { drivers, connection, lastSync, refresh, serverNow } = useLiveDrivers(true);
  return <LiveTrackingView drivers={drivers} connection={connection} lastSync={lastSync} refresh={refresh} serverNow={serverNow} />;
};

export default LiveTracking;
