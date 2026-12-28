import React, { useEffect, useState } from "react";
import { GoogleMap, Marker } from "@react-google-maps/api";
import { ExternalLink, LocateFixed, MapPinOff, Navigation } from "lucide-react";
import { Button } from "antd";
import { useTheme } from "../../contexts/ThemeContext";
import { mapStyles } from "../../utils/mapStyles";
import { useGoogleMaps } from "../../config/maps";

interface SosMapProps {
  latitude?: number;
  longitude?: number;
  /** Label for the pin, e.g. the person's name. */
  label?: string;
}

const hasFix = (lat?: number, lng?: number) => typeof lat === "number" && typeof lng === "number" && !(lat === 0 && lng === 0);

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

/** Live location of the person who raised the SOS. Follows updates from the socket. */
const SosMap: React.FC<SosMapProps> = ({ latitude, longitude, label }) => {
  const { isDarkMode } = useTheme();
  // Shared app-wide loader so the script is loaded once, not per map.
  const { isLoaded, loadError } = useGoogleMaps();
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [follow, setFollow] = useState(true);
  const [lastFix, setLastFix] = useState<number | null>(null);
  const [, tick] = useState(0);

  const fix = hasFix(latitude, longitude);
  const pos = fix ? { lat: latitude as number, lng: longitude as number } : null;

  // Track when the position last changed, and keep the map on it while following.
  useEffect(() => {
    if (!pos) return;
    setLastFix(Date.now());
    if (follow && map) map.panTo(pos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latitude, longitude]);

  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, []);

  const shell = (body: React.ReactNode) => (
    <div className="relative w-full h-full min-h-[320px] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-white/[0.03]">
      {body}
    </div>
  );

  if (!fix) {
    return shell(
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-6">
        <MapPinOff size={22} className="text-gray-400" />
        <p className="m-0 text-[13px] font-medium text-gray-700 dark:text-gray-200">No location received yet</p>
        <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">The pin appears as soon as their phone shares a location.</p>
      </div>,
    );
  }
  if (loadError) {
    return shell(
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-6">
        <MapPinOff size={22} className="text-gray-400" />
        <p className="m-0 text-[13px] text-gray-600 dark:text-gray-300">The map couldn't load.</p>
        <Button size="small" icon={<ExternalLink size={13} />} href={`https://www.google.com/maps/search/?api=1&query=${pos!.lat},${pos!.lng}`} target="_blank">
          Open in Google Maps
        </Button>
      </div>,
    );
  }
  if (!isLoaded) return shell(<div className="absolute inset-0 animate-pulse bg-gray-100 dark:bg-white/5" />);

  return shell(
    <>
      <GoogleMap
        mapContainerStyle={{ width: "100%", height: "100%", position: "absolute", inset: 0 }}
        zoom={16}
        center={pos!}
        onLoad={setMap}
        onUnmount={() => setMap(null)}
        onDragStart={() => setFollow(false)}
        options={{
          disableDefaultUI: true,
          zoomControl: true,
          fullscreenControl: true,
          clickableIcons: false,
          styles: mapStyles(isDarkMode),
        }}
      >
        <Marker position={pos!} title={label} />
      </GoogleMap>

      {/* Overlay: live status + actions */}
      <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white/95 dark:bg-gray-900/95 shadow-sm ring-1 ring-black/5 dark:ring-white/10 px-2.5 py-1 text-[11.5px] font-medium text-gray-700 dark:text-gray-200">
        <span className="relative flex w-2 h-2">
          <span className="absolute inline-flex w-full h-full rounded-full bg-rose-500 opacity-60 animate-ping" />
          <span className="relative inline-flex w-2 h-2 rounded-full bg-rose-500" />
        </span>
        Live location{lastFix ? ` · updated ${ago(Date.now() - lastFix)}` : ""}
      </div>
      <div className="absolute left-3 bottom-3 flex gap-2">
        {!follow && (
          <Button
            size="small"
            icon={<LocateFixed size={13} />}
            onClick={() => {
              setFollow(true);
              map?.panTo(pos!);
            }}
          >
            Re-centre
          </Button>
        )}
        <Button size="small" icon={<Navigation size={13} />} href={`https://www.google.com/maps/dir/?api=1&destination=${pos!.lat},${pos!.lng}`} target="_blank" rel="noreferrer">
          Directions
        </Button>
      </div>
    </>,
  );
};

export default SosMap;
