import { useState, type ReactNode } from "react";
import { Button, Tooltip } from "antd";
import { Check, Copy, Crosshair, ExternalLink, UserRound, X } from "lucide-react";
import type { LiveDriver } from "../../api/liveTrackingApi";
import { Badge } from "../ui";
import { DriverAvatar } from "./LiveDriverList";
import { displayStatusOf, formatPhone, GPS_REASON, RIDE_LABEL, STATUS_META, timeAgo, TRIP_STATUS_LABEL } from "./liveStatus";

interface LiveDriverPanelProps {
  driver: LiveDriver;
  now: number;
  onClose: () => void;
  onZoom: () => void;
  onViewProfile: () => void;
  onViewRide: () => void;
  profileLoading?: boolean;
  /** false when the map isn't available (no key / rejected). */
  canZoom?: boolean;
}

const fmtTime = (ms: number | null) =>
  ms === null ? "—" : new Date(ms).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[112px_1fr] gap-3 py-2 border-0 border-b border-solid border-gray-100 dark:border-white/5 last:border-b-0">
    <dt className="text-[12px] text-gray-500 dark:text-gray-400">{label}</dt>
    <dd className="m-0 text-[12px] text-gray-900 dark:text-gray-100 min-w-0 break-words">{children}</dd>
  </div>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="px-4 pt-3">
    <h3 className="!m-0 !mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">{title}</h3>
    <dl className="m-0!">{children}</dl>
  </section>
);

const CopyText = ({ text, display, label = "Copy" }: { text: string; display?: string; label?: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
      <span className="font-mono truncate" title={text}>
        {display ?? text}
      </span>
      <Tooltip title={copied ? "Copied" : label}>
        <button
          type="button"
          aria-label={label}
          onClick={() => {
            navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          className="shrink-0 w-5 h-5 rounded border-0 bg-transparent hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400! hover:text-gray-700! dark:hover:text-gray-200! cursor-pointer inline-flex items-center justify-center"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
      </Tooltip>
    </span>
  );
};

const LiveDriverPanel = ({ driver: d, now, onClose, onZoom, onViewProfile, onViewRide, profileLoading, canZoom = true }: LiveDriverPanelProps) => {
  const status = displayStatusOf(d);
  const meta = STATUS_META[status];
  const hasPos = d.lat !== null && d.lng !== null;
  const tripText = d.tripStatus ? TRIP_STATUS_LABEL[d.tripStatus] || d.tripStatus.replace(/_/g, " ").toLowerCase() : null;

  return (
    <aside aria-label={`${d.name} details`} className="vd-card w-full max-h-full flex flex-col min-h-0 shadow-lg overflow-hidden">
      {/* Pinned: identity + actions stay visible however short the map is. */}
      <div className="shrink-0 border-0 border-b border-solid border-gray-100 dark:border-white/5">
        <div className="flex items-start gap-3 p-4 pb-3">
          <DriverAvatar name={d.name} url={d.photoUrl} size={44} />
          <div className="min-w-0 flex-1">
            <h2 className="!m-0 text-[15px] leading-5 font-semibold text-gray-900 dark:text-gray-50 break-words">{d.name}</h2>
            <div className="mt-1 flex items-center gap-2 flex-wrap">
              <Badge tone={meta.tone} dot>
                {meta.label}
              </Badge>
              {d.t2dId && <span className="text-[11px] text-gray-400 font-mono">{d.t2dId}</span>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close driver details"
            className="shrink-0 w-7 h-7 -mr-1 rounded-md border-0 bg-transparent hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500! cursor-pointer flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </div>
        <div className="px-4 pb-3 flex gap-2">
          <Button size="small" icon={<UserRound size={13} />} onClick={onViewProfile} loading={profileLoading} className="flex-1">
            Profile
          </Button>
          <Tooltip title={!hasPos ? "No location yet" : !canZoom ? "Map unavailable" : ""}>
            <Button size="small" icon={<Crosshair size={13} />} onClick={onZoom} disabled={!hasPos || !canZoom} className="flex-1">
              Zoom to
            </Button>
          </Tooltip>
          <Tooltip title={d.rideId ? "" : "No active ride"}>
            <Button size="small" icon={<ExternalLink size={13} />} onClick={onViewRide} disabled={!d.rideId} className="flex-1">
              Ride
            </Button>
          </Tooltip>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-3">
        {(status === "STALE" || status === "UNAVAILABLE") && (
          <div className="mx-4 mt-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[12px] leading-5 px-3 py-2">
            {status === "UNAVAILABLE"
              ? `${GPS_REASON[d.gpsUnavailableReason || "UNKNOWN"] || GPS_REASON.UNKNOWN}. Showing the last known position.`
              : `No update for ${timeAgo(d.lastLocationUpdate, now).replace(" ago", "")}. This position may be out of date.`}
          </div>
        )}

        <Section title="Driver">
          <Row label="Phone">{d.phone ? <a href={`tel:${d.phone}`}>{formatPhone(d.phone)}</a> : "—"}</Row>
          <Row label="Status">
            {RIDE_LABEL[d.rideStatus]}
            {tripText && <span className="block text-gray-500 dark:text-gray-400">{tripText}</span>}
          </Row>
          {d.city && <Row label="City">{d.city}</Row>}
          <Row label="Battery">
            <Tooltip title="The driver app doesn't report battery level yet">
              <span className="text-gray-400">Not reported</span>
            </Tooltip>
          </Row>
        </Section>

        <Section title="Current ride">
          <Row label="Ride ID">{d.rideId ? <CopyText text={d.rideId} display={`${d.rideId.slice(0, 8)}…${d.rideId.slice(-4)}`} label="Copy ride ID" /> : "None"}</Row>
          <Row label="Customer's car">
            {d.vehicle?.number || d.vehicle?.model ? (
              <>
                {d.vehicle?.number && <span className="font-mono tracking-wide">{d.vehicle.number}</span>}
                {d.vehicle?.model && <span className="block text-gray-500 dark:text-gray-400">{d.vehicle.model}</span>}
              </>
            ) : d.rideId ? (
              <span className="text-gray-400">Not recorded on the trip</span>
            ) : (
              "—"
            )}
          </Row>
        </Section>

        <Section title="Location">
          <Row label="Last updated">
            <span title={fmtTime(d.lastLocationUpdate)} className={status === "STALE" ? "text-amber-700 dark:text-amber-400 font-medium" : ""}>
              {d.lastLocationUpdate === null ? "Never" : timeAgo(d.lastLocationUpdate, now)}
            </span>
          </Row>
          <Row label="Latitude">{hasPos ? <span className="tabular-nums">{d.lat!.toFixed(6)}</span> : "—"}</Row>
          <Row label="Longitude">
            {hasPos ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="tabular-nums">{d.lng!.toFixed(6)}</span>
                <CopyText text={`${d.lat!.toFixed(6)}, ${d.lng!.toFixed(6)}`} display="" label="Copy coordinates" />
              </span>
            ) : (
              "—"
            )}
          </Row>
          <Row label="Accuracy">{d.accuracy !== null ? `± ${Math.round(d.accuracy)} m` : "—"}</Row>
          <Row label="Speed">{d.speed !== null ? `${Math.round(d.speed * 3.6)} km/h` : "—"}</Row>
          <Row label="GPS fix time">{fmtTime(d.fixTimestamp)}</Row>
        </Section>
      </div>
    </aside>
  );
};

export default LiveDriverPanel;
