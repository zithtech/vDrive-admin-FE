import React from "react";
import { useNavigate } from "react-router-dom";
import { GoogleMap } from "@react-google-maps/api";
import { useMemo } from "react";
import { MapPinOff } from "lucide-react";
import { SectionCard } from "../ui";
import { useTheme } from "../../contexts/ThemeContext";
import { mapStyles } from "../../utils/mapStyles";
import { DEFAULT_MAP_CENTER, MAPS_AUTH_FAILED_TEXT, MAPS_ENV_VAR, isMapsConfigured, useGoogleMaps, useMapsAuthFailed } from "../../config/maps";
import { useHasPermission } from "../../hooks/usePermission";
import { useLiveDrivers } from "../../hooks/useLiveDrivers";
import LiveDriverMap from "../LiveTracking/LiveDriverMap";
import { summarize } from "../LiveTracking/liveStatus";
import type { LiveDriver } from "../../api/liveTrackingApi";


interface DashboardLiveMapProps {
  ongoingRides?: number;
}

/** live = online drivers to plot (null when the user can't see driver locations). */
const MapCanvas: React.FC<{ dark: boolean; live: LiveDriver[] | null; onSelect?: (id: string) => void }> = ({ dark, live, onSelect }) => {
  const { isLoaded, loadError } = useGoogleMaps();
  const authFailed = useMapsAuthFailed();
  if (authFailed) return <MapUnavailable text={MAPS_AUTH_FAILED_TEXT()} />;
  if (loadError) return <MapUnavailable text="The map couldn't load. Check the Google Maps key." />;
  if (!isLoaded) return <div className="w-full h-full bg-gray-100 dark:bg-white/5 animate-pulse" />;
  if (live) return <LiveDriverMap drivers={live} dark={dark} compact onSelect={onSelect} />;
  return (
    <GoogleMap
      mapContainerStyle={{ width: "100%", height: "100%" }}
      zoom={11}
      center={DEFAULT_MAP_CENTER}
      options={{ disableDefaultUI: true, clickableIcons: false, styles: mapStyles(dark) }}
    />
  );
};

const MapUnavailable = ({ text }: { text: string }) => (
  <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gray-50 dark:bg-white/[0.03] text-center px-6">
    <MapPinOff size={20} className="text-gray-400" />
    <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{text}</p>
  </div>
);

const DashboardLiveMap: React.FC<DashboardLiveMapProps> = ({ ongoingRides }) => {
  const navigate = useNavigate();
  const dark = useTheme().theme === "dark";
  // Driver locations need drivers.read; the dashboard itself only needs dashboard.read.
  const canSeeDrivers = useHasPermission("drivers", "read");
  const { drivers, connection } = useLiveDrivers(canSeeDrivers);
  const summary = useMemo(() => summarize(drivers), [drivers]);
  const onlineDrivers = canSeeDrivers && connection !== "loading" && connection !== "forbidden" ? summary.totalOnline : undefined;
  const fmt = (n?: number) => (n === undefined || n === null ? "—" : Number(n).toLocaleString("en-IN"));

  return (
    <SectionCard
      title="Service area"
      description="Chennai"
      className="flex-1 min-h-0 flex flex-col"
      bodyClassName="flex-1 flex flex-col p-3"
      action={
        <button
          type="button"
          onClick={() => navigate(canSeeDrivers ? "/live-tracking" : "/drivers")}
          className="text-[12px] font-medium text-brand-600 dark:text-brand-300 hover:underline bg-transparent border-0 cursor-pointer"
        >
          Open drivers
        </button>
      }
    >
      <div className="relative flex-1 min-h-[260px] rounded-lg overflow-hidden border border-gray-100 dark:border-white/10">
        <div className="absolute inset-0">
          {isMapsConfigured ? <MapCanvas dark={dark} live={canSeeDrivers ? drivers : null} onSelect={(id) => navigate(`/live-tracking?driver=${encodeURIComponent(id)}`)} /> : <MapUnavailable text={`Map key not configured (${MAPS_ENV_VAR}).`} />}
        </div>

        <div className="absolute top-3 right-3 z-10 rounded-lg border border-gray-200 dark:border-white/10 bg-white/95 dark:bg-gray-900/95 backdrop-blur px-3 py-2 shadow-sm space-y-1.5 min-w-[130px]">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Drivers online
            </span>
            <span className="text-[13px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{fmt(onlineDrivers)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
              Rides ongoing
            </span>
            <span className="text-[13px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{fmt(ongoingRides)}</span>
          </div>
        </div>
      </div>
    </SectionCard>
  );
};

export default DashboardLiveMap;
