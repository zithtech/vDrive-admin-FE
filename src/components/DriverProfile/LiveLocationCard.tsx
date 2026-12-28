import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Spin } from "antd";
import { MapPin, MapPinOff, Navigation } from "lucide-react";
import { getLiveDriver, type LiveDriver } from "../../api/liveTrackingApi";
import { isMapsConfigured, MAPS_AUTH_FAILED_TEXT, MAPS_ENV_VAR, useGoogleMaps, useMapsAuthFailed } from "../../config/maps";
import { useTheme } from "../../contexts/ThemeContext";
import LiveDriverMap, { type LiveDriverMapHandle } from "../LiveTracking/LiveDriverMap";
import { displayStatusOf, STATUS_META, timeAgo } from "../LiveTracking/liveStatus";
import { Badge, SectionCard } from "../ui";

const POLL_MS = 15_000;

const MapNote = ({ text }: { text: string }) => (
  <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gray-50 dark:bg-white/[0.03] text-center px-6">
    <MapPinOff size={20} className="text-gray-400" />
    <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{text}</p>
  </div>
);

const MiniMap = ({ live }: { live: LiveDriver }) => {
  const dark = useTheme().theme === "dark";
  const { isLoaded, loadError } = useGoogleMaps();
  const authFailed = useMapsAuthFailed();
  const ref = useRef<LiveDriverMapHandle>(null);
  const drivers = useMemo(() => [live], [live]);

  // Follow the driver as they move (the first fit happens inside the map).
  useEffect(() => {
    ref.current?.zoomTo(live.driverId);
  }, [live.driverId, live.lat, live.lng]);

  if (!isMapsConfigured) return <MapNote text={`Set ${MAPS_ENV_VAR} to show the map.`} />;
  if (authFailed) return <MapNote text={MAPS_AUTH_FAILED_TEXT()} />;
  if (loadError) return <MapNote text="The map couldn't load. Check the Google Maps key." />;
  if (!isLoaded) return <div className="w-full h-full bg-gray-100 dark:bg-white/5 animate-pulse" />;
  return <LiveDriverMap ref={ref} drivers={drivers} selectedId={live.driverId} dark={dark} />;
};

/** Where the driver is right now. Polls the live-tracking API; shows "offline" when they aren't online. */
const LiveLocationCard = ({ driverId }: { driverId: string }) => {
  const navigate = useNavigate();
  const [live, setLive] = useState<LiveDriver | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const d = await getLiveDriver(driverId);
        if (!alive) return;
        setLive(d);
        setError(false);
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) {
          setLoading(false);
          setNow(Date.now());
        }
      }
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [driverId]);

  const status = live ? displayStatusOf(live) : null;
  const hasFix = live && live.lat !== null && live.lng !== null;

  return (
    <SectionCard
      title="Live location"
      description={live ? `Updated ${timeAgo(live.lastLocationUpdate, now)}` : "Shown while the driver is online"}
      action={
        <>
          {status && (
            <Badge tone={STATUS_META[status].tone} dot>
              {STATUS_META[status].label}
            </Badge>
          )}
          <Button size="small" icon={<Navigation size={13} />} onClick={() => navigate(`/live-tracking?driver=${encodeURIComponent(driverId)}`)}>
            Live map
          </Button>
        </>
      }
      bodyClassName=""
    >
      <div className="h-56 overflow-hidden rounded-b-xl">
        {loading ? (
          <div className="w-full h-full flex items-center justify-center">
            <Spin />
          </div>
        ) : error ? (
          <MapNote text="Couldn't reach live tracking. It retries automatically." />
        ) : !live ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gray-50 dark:bg-white/[0.03] text-center px-6">
            <MapPin size={20} className="text-gray-400" />
            <p className="m-0 text-[13px] font-medium text-gray-600 dark:text-gray-300">Driver is offline</p>
            <p className="m-0 text-[12px] text-gray-400">Their position appears here when they go online.</p>
          </div>
        ) : !hasFix ? (
          <MapNote text="Online, but the app hasn't sent a GPS position yet." />
        ) : (
          <MiniMap live={live} />
        )}
      </div>
    </SectionCard>
  );
};

export default LiveLocationCard;
