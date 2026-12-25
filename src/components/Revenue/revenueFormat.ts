import dayjs from "dayjs";
import type { DayRange, Group, RevenueSource, SeriesPoint } from "../../api/revenueApi";

export const SOURCE_LABEL: Record<RevenueSource, string> = {
  RIDE_RECHARGE: "Ride recharges",
  DRIVER_TOPUP: "Driver top-ups",
  CUSTOMER_TOPUP: "Customer top-ups",
};
export const SOURCE_ORDER: RevenueSource[] = ["RIDE_RECHARGE", "DRIVER_TOPUP", "CUSTOMER_TOPUP"];
export const SOURCE_KEY: Record<RevenueSource, keyof SeriesPoint> = {
  RIDE_RECHARGE: "ride_recharge_paise",
  DRIVER_TOPUP: "driver_topup_paise",
  CUSTOMER_TOPUP: "customer_topup_paise",
};

/**
 * One fixed colour per source (dataviz default slots 1–3, validated for colour-vision
 * deficiency on #ffffff and #111827). Light-mode orange/aqua sit under 3:1 on white,
 * so the chart always ships with a legend and a table view.
 */
export const sourceColors = (dark: boolean): Record<RevenueSource, string> =>
  dark
    ? { RIDE_RECHARGE: "#338ced", DRIVER_TOPUP: "#e76624", CUSTOMER_TOPUP: "#00a888" }
    : { RIDE_RECHARGE: "#257de0", DRIVER_TOPUP: "#f47230", CUSTOMER_TOPUP: "#00b894" };

/** Paise -> compact rupees for axes: ₹950, ₹1.2K, ₹3.4L, ₹1.1Cr. */
export const rsShort = (paise: number) => {
  const r = paise / 100;
  const a = Math.abs(r);
  if (a >= 1e7) return `₹${+(r / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `₹${+(r / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `₹${+(r / 1e3).toFixed(1)}K`;
  return `₹${Math.round(r)}`;
};

export const periodLabel = (period: string, group: Group, long = false) => {
  const d = dayjs(period);
  if (group === "month") return d.format(long ? "MMMM YYYY" : "MMM YY");
  if (group === "week") return long ? `Week of ${d.format("D MMM YYYY")}` : d.format("D MMM");
  return d.format(long ? "ddd, D MMM YYYY" : "D MMM");
};

export const rangeLabel = (r: DayRange) => {
  const a = dayjs(r.from);
  const b = dayjs(r.to);
  if (r.from === r.to) return a.format("D MMM YYYY");
  return a.year() === b.year() ? `${a.format("D MMM")} – ${b.format("D MMM YYYY")}` : `${a.format("D MMM YYYY")} – ${b.format("D MMM YYYY")}`;
};

export const daysIn = (r: DayRange) => dayjs(r.to).diff(dayjs(r.from), "day") + 1;

/** Sensible bucket for a range: daily up to ~2 months, weekly up to ~6, then monthly. */
export const defaultGroup = (r: DayRange): Group => {
  const n = daysIn(r);
  return n <= 62 ? "day" : n <= 190 ? "week" : "month";
};

/** % change vs the previous period; null when there is nothing to compare with. */
export const changePct = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);

/** Credit types in plain words. RIDE_* are ride-wallet value, not cash. */
export const CREDIT_LABEL: Record<string, string> = {
  REFUND_CREDIT: "Refund to wallet",
  CANCELLATION_COMPENSATION: "Cancellation pay to driver",
  ADMIN_CREDIT: "Admin credit",
  PENALTY_REVERSAL: "Penalty reversed",
  REFERRAL_REWARD: "Referral reward",
  RIDE_PROMO_BONUS: "Promo bonus",
  RIDE_REFERRAL_REWARD: "Referral bonus",
  RIDE_ADMIN_CREDIT: "Admin credit",
};
export const creditLabel = (type: string) => CREDIT_LABEL[type] ?? type.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
