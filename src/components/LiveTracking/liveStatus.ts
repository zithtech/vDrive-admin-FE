import type { LiveDriver, LocationStatus } from "../../api/liveTrackingApi";
import type { Tone } from "../ui";

/**
 * What a driver's marker and badge show. Location problems win over ride status:
 * never present an old position as live.
 */
export type DisplayStatus = "AVAILABLE" | "ON_RIDE" | "ARRIVING_PICKUP" | "STALE" | "UNAVAILABLE" | "NO_LOCATION";

export const displayStatusOf = (d: LiveDriver): DisplayStatus => {
  if (d.locationStatus === "NO_LOCATION") return "NO_LOCATION";
  if (d.locationStatus === "UNAVAILABLE") return "UNAVAILABLE";
  if (d.locationStatus === "STALE") return "STALE";
  return d.rideStatus;
};

/** Marker colours (spec): green available, blue on ride, orange arriving, yellow stale, grey offline/unavailable. */
export const STATUS_META: Record<DisplayStatus, { label: string; color: string; tone: Tone }> = {
  AVAILABLE: { label: "Available", color: "#10b981", tone: "green" },
  ON_RIDE: { label: "On ride", color: "#3b82f6", tone: "sky" },
  ARRIVING_PICKUP: { label: "Arriving at pickup", color: "#f97316", tone: "amber" },
  STALE: { label: "Location stale", color: "#eab308", tone: "amber" },
  UNAVAILABLE: { label: "Location unavailable", color: "#9ca3af", tone: "gray" },
  NO_LOCATION: { label: "No location yet", color: "#9ca3af", tone: "gray" },
};

export const RIDE_LABEL: Record<LiveDriver["rideStatus"], string> = {
  AVAILABLE: "Available",
  ARRIVING_PICKUP: "Arriving at pickup",
  ON_RIDE: "On ride",
};

export type LiveFilter = "ALL" | "AVAILABLE" | "ON_RIDE" | "ARRIVING_PICKUP" | "STALE";

/** Same definitions the backend summary uses (liveTracking.service.ts `summarize`). */
export const FILTERS: Record<LiveFilter, { label: string; match: (d: LiveDriver) => boolean }> = {
  ALL: { label: "All online", match: () => true },
  AVAILABLE: { label: "Available", match: (d) => d.rideStatus === "AVAILABLE" && d.locationStatus === "LIVE" },
  ON_RIDE: { label: "On ride", match: (d) => d.rideStatus === "ON_RIDE" },
  ARRIVING_PICKUP: { label: "Arriving", match: (d) => d.rideStatus === "ARRIVING_PICKUP" },
  STALE: { label: "Location stale", match: (d) => d.locationStatus !== "LIVE" },
};

export const summarize = (drivers: LiveDriver[]) => ({
  totalOnline: drivers.length,
  available: drivers.filter(FILTERS.AVAILABLE.match).length,
  onRide: drivers.filter(FILTERS.ON_RIDE.match).length,
  arrivingPickup: drivers.filter(FILTERS.ARRIVING_PICKUP.match).length,
  staleGps: drivers.filter(FILTERS.STALE.match).length,
});

/** Recompute LIVE/STALE from the last update; UNAVAILABLE / NO_LOCATION are sticky until a new fix. */
export const locationStatusAt = (d: LiveDriver, serverNow: number, staleMs: number): LocationStatus => {
  if (d.lat === null || d.lng === null || d.lastLocationUpdate === null) return "NO_LOCATION";
  if (d.locationStatus === "UNAVAILABLE") return "UNAVAILABLE";
  return serverNow - d.lastLocationUpdate > staleMs ? "STALE" : "LIVE";
};

export const matchesSearch = (d: LiveDriver, q: string) => {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const digits = s.replace(/\D/g, "");
  return (
    d.name.toLowerCase().includes(s) ||
    (d.vehicle?.number || "").toLowerCase().replace(/\s/g, "").includes(s.replace(/\s/g, "")) ||
    (d.t2dId || "").toLowerCase().includes(s) ||
    (digits.length >= 3 && (d.phone || "").replace(/\D/g, "").includes(digits))
  );
};

export const timeAgo = (ms: number | null, now: number) => {
  if (ms === null) return "—";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min ago`;
};

export const shortId = (id: string | null) => (id ? (id.length > 10 ? `${id.slice(0, 8)}…` : id) : "—");

export const GPS_REASON: Record<string, string> = {
  GPS_DISABLED: "GPS turned off on the driver's phone",
  PERMISSION_DENIED: "Location permission denied on the driver's phone",
  TIMEOUT: "Driver's phone can't get a GPS fix",
  UNKNOWN: "Driver's phone stopped reporting location",
};

/** Human wording for the raw trip status shown next to the ride status. */
export const TRIP_STATUS_LABEL: Record<string, string> = {
  ASSIGNED: "Assigned, not yet accepted",
  ACCEPTED: "Heading to pickup",
  ARRIVING: "Heading to pickup",
  ARRIVED: "Waiting at pickup",
  VERIFICATION_PENDING: "Pickup verification pending",
  LIVE: "Trip in progress",
  DESTINATION_REACHED: "At destination",
  WAITING: "Waiting at destination",
  DAY_HALT: "Day halt",
  RETURN_STARTED: "Return trip in progress",
  RETURN_REACHED: "Return trip finished",
};

/** 98400 11507 for Indian mobiles; anything else unchanged. */
export const formatPhone = (p: string | null) => {
  if (!p) return "";
  const d = p.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p;
};
