import type { Tone } from "../ui";
import type { TripDetailsType } from "../../store/slices/tripSlice";

/* ───────── Status ───────── */

export const STATUS_META: Record<string, { label: string; tone: Tone; hint: string }> = {
  REQUESTED: { label: "Requested", tone: "amber", hint: "Waiting for a driver" },
  ASSIGNED: { label: "Assigned", tone: "sky", hint: "Driver hasn't accepted yet" },
  ACCEPTED: { label: "Accepted", tone: "sky", hint: "Driver is on the way" },
  UPCOMING: { label: "Upcoming", tone: "sky", hint: "Scheduled for later" },
  LIVE: { label: "On trip", tone: "brand", hint: "Trip in progress" },
  COMPLETED: { label: "Completed", tone: "green", hint: "Trip finished" },
  CANCELLED: { label: "Cancelled", tone: "gray", hint: "Cancelled before it started" },
  MID_CANCELLED: { label: "Stopped mid-trip", tone: "red", hint: "Cancelled after it started" },
};
export const statusMeta = (s?: string) => STATUS_META[String(s || "").toUpperCase()] ?? { label: titleCase(s) || "Unknown", tone: "gray" as Tone, hint: "" };

export const PAYMENT_TONE: Record<string, Tone> = { PAID: "green", PENDING: "amber", FAILED: "red" };

/** Trips that are finished — no more actions allowed. */
export const isClosed = (t?: TripDetailsType | null) => ["COMPLETED", "CANCELLED", "MID_CANCELLED"].includes(String(t?.trip_status || "").toUpperCase());
export const hasDriver = (t?: TripDetailsType | null) => Boolean(t?.driver_id && t?.driver_name?.trim());

/* ───────── Views (tabs) ───────── */

export type TripView = "ALL" | "NEEDS_DRIVER" | "SCHEDULED" | "ASSIGNED" | "ACCEPTED" | "LIVE" | "COMPLETED" | "CANCELLED" | "MID_CANCELLED";

const st = (t: TripDetailsType) => String(t.trip_status || "").toLowerCase();

export const VIEWS: { key: TripView; label: string; match: (t: TripDetailsType) => boolean }[] = [
  { key: "ALL", label: "All", match: () => true },
  { key: "NEEDS_DRIVER", label: "Needs a driver", match: (t) => st(t) === "requested" && !hasDriver(t) },
  { key: "SCHEDULED", label: "Upcoming", match: (t) => String(t.booking_type || "").toLowerCase() === "scheduled" && st(t) === "requested" },
  { key: "ASSIGNED", label: "Assigned", match: (t) => st(t) === "assigned" },
  { key: "ACCEPTED", label: "Accepted", match: (t) => st(t) === "accepted" },
  { key: "LIVE", label: "On trip", match: (t) => st(t) === "live" },
  { key: "COMPLETED", label: "Completed", match: (t) => st(t) === "completed" },
  { key: "CANCELLED", label: "Cancelled", match: (t) => st(t) === "cancelled" },
  { key: "MID_CANCELLED", label: "Stopped mid-trip", match: (t) => st(t) === "mid_cancelled" },
];

/* ───────── Formatting ───────── */

export function titleCase(v?: string | null) {
  return v ? String(v).replace(/[_+]/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : "";
}

export const RIDE_TYPE_LABEL: Record<string, string> = {
  ONE_WAY: "One way",
  ROUND_TRIP: "Round trip",
  DAILY: "Hourly / daily",
  OUTSTATION: "Outstation",
};
export const SERVICE_LABEL: Record<string, string> = {
  DRIVER_ONLY: "Driver only",
  "CAB+DRIVER": "Cab + driver",
};
export const rideTypeLabel = (v?: string | null) => (v ? RIDE_TYPE_LABEL[v] ?? titleCase(v) : "—");
export const serviceLabel = (v?: string | null) => (v ? SERVICE_LABEL[v] ?? titleCase(v) : "—");

export const money = (v?: number | string | null) => {
  const n = Number(v || 0);
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 })}`;
};

const valid = (iso?: string | null) => (iso && !isNaN(new Date(iso).getTime()) ? new Date(iso) : null);

export const dateTime = (iso?: string | null) => {
  const d = valid(iso);
  return d ? d.toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
};
export const shortDateTime = (iso?: string | null) => {
  const d = valid(iso);
  if (!d) return "—";
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? `Today, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
    : d.toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

export const minutes = (m?: number | null) => {
  const n = Math.round(Number(m || 0));
  if (!n) return "—";
  return n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${n % 60 ? `${n % 60} min` : ""}`.trim();
};

export const km = (v?: number | null) => (v || v === 0 ? `${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 1 })} km` : "—");

/* ───────── Cancel reasons (admin) ───────── */

export const ADMIN_CANCEL_REASONS = [
  { value: "NO_SHOW", label: "Rider didn't show up" },
  { value: "TECHNICAL_ISSUE", label: "Technical issue" },
  { value: "PAYMENT_ISSUE", label: "Payment issue" },
  { value: "ACCIDENT", label: "Accident or emergency" },
  { value: "ADMIN_CANCELLED", label: "Cancelled by operations" },
  { value: "OTHER", label: "Other" },
];

/* ───────── Activity (trip_transactions) ───────── */

export const EVENT_LABEL: Record<string, string> = {
  trip_requested: "Trip requested",
  trip_accepted: "Driver accepted",
  trip_started: "Trip started",
  trip_completed: "Trip completed",
  trip_cancelled: "Trip cancelled",
  status_changed: "Status changed",
  driver_assigned: "Driver assigned",
  driver_reassigned: "Driver reassigned",
  fare_updated: "Fare changed",
  trip_rescheduled: "Rescheduled",
  scheduled_time_updated: "Pickup time changed",
  pickup_location_updated: "Pickup changed",
  dropoff_location_updated: "Drop changed",
  payment_status_changed: "Payment status changed",
  rating_submitted: "Rating submitted",
  note_added: "Note added",
};
export const eventLabel = (e: string) => EVENT_LABEL[e] ?? titleCase(e);

export const ACTOR_TONE: Record<string, Tone> = { user: "amber", customer: "amber", driver: "green", admin: "brand", system: "gray" };
export const actorLabel = (a?: string) => (a === "user" || a === "customer" ? "Rider" : a === "driver" ? "Driver" : a === "admin" ? "Admin" : "System");
