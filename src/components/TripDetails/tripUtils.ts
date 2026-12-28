import type { Tone } from "../ui";
import type { TripActionKey } from "../../api/tripsApi";

/* ───────── Status ───────── */

/** Every trip status the booking system uses (trip_status_enum). */
export const STATUS_META: Record<string, { label: string; tone: Tone; hint: string }> = {
  REQUESTED: { label: "Finding driver", tone: "amber", hint: "Waiting for a driver to accept" },
  ASSIGNED: { label: "Assigned", tone: "sky", hint: "Sent to a driver, not accepted yet" },
  ACCEPTED: { label: "Accepted", tone: "sky", hint: "Driver accepted the trip" },
  ARRIVING: { label: "Driver on the way", tone: "sky", hint: "Driver is heading to the pickup" },
  ARRIVED: { label: "Driver arrived", tone: "sky", hint: "Driver is at the pickup" },
  VERIFICATION_PENDING: { label: "Checking driver", tone: "amber", hint: "Waiting for the driver's selfie check" },
  LIVE: { label: "On trip", tone: "brand", hint: "Trip in progress" },
  DESTINATION_REACHED: { label: "At destination", tone: "brand", hint: "Driver reached the drop" },
  WAITING: { label: "Waiting", tone: "brand", hint: "Driver is waiting at the destination" },
  DAY_HALT: { label: "Day halt", tone: "brand", hint: "Paused overnight on an outstation trip" },
  RETURN_STARTED: { label: "Returning", tone: "brand", hint: "On the return leg" },
  RETURN_REACHED: { label: "Return reached", tone: "brand", hint: "Back at the start of the return" },
  COMPLETED: { label: "Completed", tone: "green", hint: "Trip finished" },
  CANCELLED: { label: "Cancelled", tone: "gray", hint: "Cancelled before it started" },
  MID_CANCELLED: { label: "Stopped mid-trip", tone: "red", hint: "Cancelled after it started" },
  // Older rows.
  UPCOMING: { label: "Upcoming", tone: "sky", hint: "Scheduled for later" },
};
export const statusMeta = (s?: string) => STATUS_META[String(s || "").toUpperCase()] ?? { label: titleCase(s) || "Unknown", tone: "gray" as Tone, hint: "" };

export const PRE_START = ["ASSIGNED", "ACCEPTED", "ARRIVING", "ARRIVED", "VERIFICATION_PENDING"];
export const STARTED = ["LIVE", "DESTINATION_REACHED", "WAITING", "DAY_HALT", "RETURN_STARTED", "RETURN_REACHED"];
export const CLOSED = ["COMPLETED", "CANCELLED", "MID_CANCELLED"];

export const PAYMENT_TONE: Record<string, Tone> = { PAID: "green", PENDING: "amber", FAILED: "red", REFUNDED: "sky" };

/** What a trip's payment means, as the admin list works it out. */
export const PAYMENT_STATE_META: Record<string, { label: string; tone: Tone; hint: string }> = {
  paid: { label: "Paid", tone: "green", hint: "Payment received" },
  due: { label: "Unpaid", tone: "red", hint: "Trip finished, nothing collected yet" },
  pending: { label: "Not yet due", tone: "gray", hint: "Paid when the trip ends" },
  failed: { label: "Payment failed", tone: "red", hint: "The last payment attempt failed" },
  refunded: { label: "Refunded", tone: "sky", hint: "Money went back to the rider" },
  none: { label: "No payment", tone: "gray", hint: "Cancelled with nothing collected" },
};
export const paymentStateMeta = (s?: string | null) => PAYMENT_STATE_META[String(s || "")] ?? { label: titleCase(s) || "—", tone: "gray" as Tone, hint: "" };

/** Trips that are finished: no more actions allowed. */
export const isClosed = (t?: { trip_status?: string | null } | null) => CLOSED.includes(String(t?.trip_status || "").toUpperCase());
export const isStarted = (t?: { trip_status?: string | null } | null) => STARTED.includes(String(t?.trip_status || "").toUpperCase());
export const hasDriver = (t?: { driver_id?: string | null; driver_name?: string | null } | null) => Boolean(t?.driver_id && t?.driver_name?.trim());

/* ───────── Views (tabs) ───────── */

export type TripView = "all" | "attention" | "finding_driver" | "upcoming" | "driver_on_way" | "on_trip" | "completed" | "cancelled" | "mid_cancelled";

export const VIEWS: { key: TripView; label: string; hint: string }[] = [
  { key: "all", label: "All", hint: "Every trip" },
  { key: "attention", label: "Needs attention", hint: "Stuck, unpaid, an open SOS, or no driver close to pickup" },
  { key: "finding_driver", label: "Finding driver", hint: "No driver has accepted yet" },
  { key: "upcoming", label: "Upcoming", hint: "Scheduled pickups still ahead" },
  { key: "driver_on_way", label: "Driver on the way", hint: "Accepted, heading to or at the pickup" },
  { key: "on_trip", label: "On trip", hint: "Rider picked up, trip under way" },
  { key: "completed", label: "Completed", hint: "Finished trips" },
  { key: "cancelled", label: "Cancelled", hint: "Cancelled before the trip started" },
  { key: "mid_cancelled", label: "Stopped mid-trip", hint: "Cancelled after the trip started" },
];
export const isView = (v: unknown): v is TripView => VIEWS.some((x) => x.key === v);

/* ───────── Needs attention ───────── */

export const ISSUE_META: Record<string, { label: string; short: string; tone: Tone }> = {
  OPEN_SOS: { label: "An SOS alert on this trip is still open.", short: "Open SOS", tone: "red" },
  STUCK: { label: "No progress for too long. Check with the driver, then resolve it.", short: "Stuck", tone: "red" },
  NO_DRIVER_SOON: { label: "Pickup is within 2 hours and no driver has taken it.", short: "No driver yet", tone: "amber" },
  UNPAID: { label: "Finished, but the payment wasn't collected.", short: "Unpaid", tone: "amber" },
};
export const issueMeta = (code: string) => ISSUE_META[code] ?? { label: titleCase(code), short: titleCase(code), tone: "gray" as Tone };

/* ───────── Formatting ───────── */

export function titleCase(v?: string | null) {
  return v ? String(v).replace(/[_+]/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : "";
}

export const RIDE_TYPE_LABEL: Record<string, string> = {
  ONE_WAY: "One way",
  ROUND_TRIP: "Round trip",
  DAILY: "Hourly / daily",
  OUTSTATION: "Outstation",
  OUTSTATION_ONE_WAY: "Outstation, one way",
  OUTSTATION_ROUND_TRIP: "Outstation, round trip",
  SCHEDULED: "Scheduled",
};
export const SERVICE_LABEL: Record<string, string> = {
  DRIVER_ONLY: "Driver only",
  "CAB+DRIVER": "Cab + driver",
  CAB_WITH_DRIVER: "Cab + driver",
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

/* ───────── Admin actions ───────── */

export type TripAction = "ASSIGN_DRIVER" | "TRIGGER_DRIVER" | "ADJUST_FARE" | "CANCEL_TRIP" | "COMPLETE_TRIP";

/** Which server action each modal runs. */
export const ACTION_KEY: Record<TripAction, TripActionKey> = {
  ASSIGN_DRIVER: "assign",
  TRIGGER_DRIVER: "notify",
  ADJUST_FARE: "fare",
  CANCEL_TRIP: "cancel",
  COMPLETE_TRIP: "complete",
};

/* ───────── Cancel reasons (admin) ───────── */

export const ADMIN_CANCEL_REASONS = [
  { value: "NO_SHOW", label: "Rider didn't show up" },
  { value: "TECHNICAL_ISSUE", label: "Technical issue" },
  { value: "PAYMENT_ISSUE", label: "Payment issue" },
  { value: "ACCIDENT", label: "Accident or emergency" },
  { value: "ADMIN_CANCELLED", label: "Cancelled by operations" },
  { value: "OTHER", label: "Other" },
];

/** Every cancel reason the apps and the console send, in words. */
const CANCEL_REASON_LABEL: Record<string, string> = {
  ...Object.fromEntries(ADMIN_CANCEL_REASONS.map((r) => [r.value, r.label])),
  CHANGED_MY_MIND: "Changed their mind",
  WAIT_TIME_TOO_LONG: "Waited too long",
  DRIVER_TOO_FAR: "Driver too far away",
  FOUND_ANOTHER_RIDE: "Found another ride",
  FOUND_ALTERNATIVE: "Found another ride",
  MISTAKE_IN_ADDRESS: "Wrong address entered",
  VEHICLE_CONDITION: "Vehicle condition",
  DRIVER_BEHAVIOR: "Driver behaviour",
  UNSAFE_DRIVING: "Unsafe driving",
  WRONG_ROUTE: "Wrong route",
  PERSONAL_EMERGENCY: "Personal emergency",
};
export const cancelReasonLabel = (code?: string | null) => (code ? CANCEL_REASON_LABEL[code.toUpperCase()] ?? titleCase(code) : null);

/** "by the rider", "automatically" ... for "Cancelled …". */
export const cancelByText = (by?: string | null) => {
  const b = String(by || "").toUpperCase();
  if (b === "USER" || b === "CUSTOMER") return "by the rider";
  if (b === "DRIVER") return "by the driver";
  if (b === "ADMIN") return "by an admin";
  if (b === "SYSTEM") return "automatically";
  return "";
};

/* ───────── Money after the ride (payments, refunds, penalties) ───────── */

export const paise = (v?: number | string | null) => Number(v || 0) / 100;

export const PARTY_LABEL: Record<string, string> = { CUSTOMER: "Rider", USER: "Rider", DRIVER: "Driver" };
export const partyLabel = (p?: string | null) => PARTY_LABEL[String(p || "").toUpperCase()] ?? titleCase(p);

const REFUND_META: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "Waiting for approval", tone: "amber" },
  APPROVED: { label: "Approved", tone: "sky" },
  CREDITED: { label: "Refunded", tone: "green" },
  FAILED: { label: "Failed", tone: "red" },
  REJECTED: { label: "Rejected", tone: "gray" },
};
export const refundMeta = (s?: string | null) => REFUND_META[String(s || "").toUpperCase()] ?? { label: titleCase(s) || "Unknown", tone: "gray" as Tone };

const PENALTY_META: Record<string, { label: string; tone: Tone }> = {
  PENDING_REVIEW: { label: "Waiting for review", tone: "amber" },
  APPROVED: { label: "Due", tone: "amber" },
  PARTIALLY_PAID: { label: "Partly paid", tone: "amber" },
  PAID: { label: "Paid", tone: "green" },
  WAIVED: { label: "Waived", tone: "gray" },
  REJECTED: { label: "Rejected", tone: "gray" },
  REVERSED: { label: "Reversed", tone: "gray" },
};
export const penaltyMeta = (s?: string | null) => PENALTY_META[String(s || "").toUpperCase()] ?? { label: titleCase(s) || "Unknown", tone: "gray" as Tone };

const ONLINE_PAYMENT_TONE: Record<string, Tone> = { CAPTURED: "green", PAID: "green", SUCCESS: "green", CREATED: "amber", PENDING: "amber", FAILED: "red", REFUNDED: "sky" };
export const onlinePaymentTone = (s?: string | null): Tone => ONLINE_PAYMENT_TONE[String(s || "").toUpperCase()] ?? "gray";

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
