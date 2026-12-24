import dayjs from "dayjs";
import type { Tone } from "../ui";

export interface Offer {
  id: number;
  code: string;
  description: string | null;
  discount_type: "percentage" | "fixed";
  discount_value: number | string;
  target_type: "global" | "specific_driver" | "ride_count_based";
  target_driver_id?: string | null;
  min_rides_required: number | null;
  max_uses?: number | null;
  max_uses_per_driver: number | null;
  start_date: string;
  expiry_date?: string | null;
  is_active: boolean;
  usage_count: number | string | null;
  total_discount: number | string | null;
  created_at: string;
}

export type OfferState = "live" | "scheduled" | "expired" | "used_up" | "off";

export const num = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export const inr = (v: number | string | null | undefined) =>
  `₹${num(v).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** Mirrors the driver API: a code only works when on, started, not expired and under its total limit. */
export const offerState = (o: Offer, now = dayjs()): OfferState => {
  if (!o.is_active) return "off";
  if (o.expiry_date && dayjs(o.expiry_date).isBefore(now)) return "expired";
  if (o.max_uses != null && num(o.max_uses) > 0 && num(o.usage_count) >= num(o.max_uses)) return "used_up";
  if (dayjs(o.start_date).isAfter(now)) return "scheduled";
  return "live";
};

export const STATE_META: Record<OfferState, { label: string; tone: Tone; hint: string }> = {
  live: { label: "Live", tone: "green", hint: "Drivers can use it now" },
  scheduled: { label: "Scheduled", tone: "sky", hint: "Starts later" },
  expired: { label: "Expired", tone: "gray", hint: "End date has passed" },
  used_up: { label: "Used up", tone: "amber", hint: "Total limit reached" },
  off: { label: "Off", tone: "gray", hint: "Turned off by an admin" },
};

/** The bonus a code adds on top of a plan's ride value (same maths as the driver API). */
export const bonusFor = (type: Offer["discount_type"], value: number, rideValue: number) =>
  type === "percentage" ? Math.round(((rideValue * value) / 100) * 100) / 100 : Math.min(value, rideValue);

export const bonusLabel = (o: Pick<Offer, "discount_type" | "discount_value">) =>
  o.discount_type === "percentage" ? `+${num(o.discount_value)}% ride value` : `+${inr(o.discount_value)} ride value`;

export const audienceLabel = (o: Pick<Offer, "target_type" | "min_rides_required">, driverName?: string | null) => {
  if (o.target_type === "specific_driver") return driverName ? `Only ${driverName}` : "One driver";
  if (o.target_type === "ride_count_based") return `Drivers with ${num(o.min_rides_required)}+ completed rides`;
  return "All drivers";
};

export const validityLabel = (o: Offer, now = dayjs()) => {
  const start = dayjs(o.start_date);
  if (start.isAfter(now)) return `Starts ${start.format("D MMM YYYY")}`;
  if (!o.expiry_date) return "No end date";
  const end = dayjs(o.expiry_date);
  if (end.isBefore(now)) return `Ended ${end.format("D MMM YYYY")}`;
  const days = end.diff(now, "day");
  if (days < 1) return `Ends today, ${end.format("h:mm A")}`;
  return `Ends ${end.format("D MMM")} · ${days} day${days === 1 ? "" : "s"} left`;
};

export const endingSoon = (o: Offer, now = dayjs()) =>
  offerState(o, now) === "live" && !!o.expiry_date && dayjs(o.expiry_date).diff(now, "day", true) <= 7;

export const makeCode = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `T2D${s}`;
};
