import dayjs from "dayjs";
import type { Tone } from "../ui";
import type { Coupon } from "../../store/slices/couponSlice";

export type CouponState = "live" | "scheduled" | "expired" | "off";

export const num = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export const inr = (v: number | string | null | undefined) =>
  `₹${num(v).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** Mirrors the rider API: a coupon works when on, started and not past its end date. */
export const couponState = (c: Coupon, now = dayjs()): CouponState => {
  if (!c.is_active) return "off";
  if (c.valid_until && dayjs(c.valid_until).isBefore(now)) return "expired";
  if (c.valid_from && dayjs(c.valid_from).isAfter(now)) return "scheduled";
  return "live";
};

export const STATE_META: Record<CouponState, { label: string; tone: Tone; hint: string }> = {
  live: { label: "Live", tone: "green", hint: "Riders can use it now" },
  scheduled: { label: "Scheduled", tone: "sky", hint: "Starts later" },
  expired: { label: "Expired", tone: "gray", hint: "End date has passed" },
  off: { label: "Off", tone: "gray", hint: "Turned off by an admin" },
};

export const endingSoon = (c: Coupon, now = dayjs()) =>
  couponState(c, now) === "live" && !!c.valid_until && dayjs(c.valid_until).diff(now, "day", true) <= 7;

/**
 * The rider app only shows a coupon when user_eligibility is "ALL" or the rider's own id.
 * NEW_USERS / EXISTING_USERS are accepted by the admin API but no rider ever matches them.
 */
export const eligibilityOf = (c: Pick<Coupon, "user_eligibility">): "all" | "one" | "nobody" => {
  const e = (c.user_eligibility || "ALL").trim();
  if (e === "ALL") return "all";
  if (e === "NEW_USERS" || e === "EXISTING_USERS") return "nobody";
  return "one";
};

/** Same maths as the rider API's calculateDiscount (free-ride coupons get nothing there). */
export const discountFor = (c: Pick<Coupon, "discount_type" | "discount_value" | "max_discount_amount">, fare: number) => {
  let d = 0;
  if (c.discount_type === "PERCENTAGE") {
    d = (fare * num(c.discount_value)) / 100;
    if (num(c.max_discount_amount) > 0) d = Math.min(d, num(c.max_discount_amount));
  } else if (c.discount_type === "FIXED") {
    d = num(c.discount_value);
  }
  return Math.round(Math.min(d, fare) * 100) / 100;
};

export const discountLabel = (c: Pick<Coupon, "discount_type" | "discount_value" | "max_discount_amount">) => {
  if (c.discount_type === "PERCENTAGE") {
    const cap = num(c.max_discount_amount);
    return `${num(c.discount_value)}% off${cap > 0 ? ` · up to ${inr(cap)}` : ""}`;
  }
  if (c.discount_type === "FIXED") return `${inr(c.discount_value)} off`;
  return "Free ride";
};

export const validityLabel = (c: Coupon, now = dayjs()) => {
  const start = dayjs(c.valid_from);
  if (start.isAfter(now)) return `Starts ${start.format("D MMM YYYY")}`;
  const end = dayjs(c.valid_until);
  if (end.isBefore(now)) return `Ended ${end.format("D MMM YYYY")}`;
  const days = end.diff(now, "day");
  if (days < 1) return `Ends today, ${end.format("h:mm A")}`;
  return `Ends ${end.format("D MMM")} · ${days} day${days === 1 ? "" : "s"} left`;
};

export const NOTIFY_META: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "Email queued", tone: "sky" },
  PROCESSING: { label: "Emailing…", tone: "sky" },
  COMPLETED: { label: "Emailed", tone: "green" },
  FAILED: { label: "Email failed", tone: "red" },
};

export const makeCode = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `RIDE${s}`;
};
