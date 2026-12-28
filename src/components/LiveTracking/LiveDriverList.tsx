import { memo, useEffect, useRef, useState } from "react";
import { Phone, Route } from "lucide-react";
import type { LiveDriver } from "../../api/liveTrackingApi";
import { Badge } from "../ui";
import { displayStatusOf, formatPhone, shortId, STATUS_META, timeAgo } from "./liveStatus";

export const DriverAvatar = ({ name, url, size = 36 }: { name: string; url: string | null; size?: number }) => {
  const [broken, setBroken] = useState(false);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return url && !broken ? (
    <img
      src={url}
      alt=""
      onError={() => setBroken(true)}
      style={{ width: size, height: size }}
      className="rounded-full object-cover shrink-0 bg-gray-100 dark:bg-gray-800"
    />
  ) : (
    <div
      style={{ width: size, height: size }}
      className="rounded-full shrink-0 flex items-center justify-center bg-gray-100 dark:bg-gray-800 text-[12px] font-semibold text-gray-600 dark:text-gray-300"
    >
      {initials || "?"}
    </div>
  );
};

const Row = memo(
  ({ d, selected, now, onSelect }: { d: LiveDriver; selected: boolean; now: number; onSelect: (id: string) => void }) => {
    const status = displayStatusOf(d);
    const meta = STATUS_META[status];
    const ref = useRef<HTMLButtonElement>(null);

    // Selected from the map or a link: bring the row into view — inside the list only,
    // never by scrolling the page (on small screens the list isn't its own scroll area).
    useEffect(() => {
      const el = ref.current;
      const box = el?.closest<HTMLElement>("[data-list-scroll]");
      if (!selected || !el || !box || box.scrollHeight <= box.clientHeight) return;
      const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: "smooth" });
      }
    }, [selected]);

    return (
      <button
        ref={ref}
        type="button"
        onClick={() => onSelect(d.driverId)}
        aria-pressed={selected}
        className={`w-full text-left flex items-start gap-3 px-3 py-2.5 border-0 border-b border-solid border-gray-100 dark:border-white/5 cursor-pointer transition-colors ${
          selected ? "bg-brand-50/70 dark:bg-brand-500/10" : "bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.03]"
        }`}
      >
        <div className="relative">
          <DriverAvatar name={d.name} url={d.photoUrl} />
          <span
            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-gray-900"
            style={{ background: meta.color }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{d.name}</span>
            <span className={`text-[11px] tabular-nums shrink-0 ${status === "STALE" ? "text-amber-600 dark:text-amber-400 font-medium" : "text-gray-400"}`}>
              {timeAgo(d.lastLocationUpdate, now)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[12px] text-gray-500 dark:text-gray-400 min-w-0">
            {d.phone && (
              <span className="inline-flex items-center gap-1 shrink-0">
                <Phone size={11} />
                {formatPhone(d.phone)}
              </span>
            )}
            {d.vehicle?.number && <span className="font-mono tracking-wide truncate">{d.vehicle.number}</span>}
          </div>
          <div className="mt-1.5 flex items-center gap-2 flex-wrap">
            <Badge tone={meta.tone} dot>
              {meta.label}
            </Badge>
            {(status === "STALE" || status === "UNAVAILABLE") && d.rideStatus !== "AVAILABLE" && (
              <Badge tone={d.rideStatus === "ON_RIDE" ? "sky" : "amber"}>{d.rideStatus === "ON_RIDE" ? "On ride" : "Arriving"}</Badge>
            )}
            {d.rideId && (
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 font-mono" title={d.rideId}>
                <Route size={11} />
                {shortId(d.rideId)}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  },
);
Row.displayName = "LiveDriverRow";

interface LiveDriverListProps {
  drivers: LiveDriver[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  now: number;
  emptyText: string;
}

const LiveDriverList = ({ drivers, selectedId, onSelect, now, emptyText }: LiveDriverListProps) =>
  drivers.length === 0 ? (
    <p className="m-0 px-4 py-10 text-center text-[13px] text-gray-500 dark:text-gray-400">{emptyText}</p>
  ) : (
    <div>
      {drivers.map((d) => (
        <Row key={d.driverId} d={d} selected={d.driverId === selectedId} now={now} onSelect={onSelect} />
      ))}
    </div>
  );

export default LiveDriverList;
