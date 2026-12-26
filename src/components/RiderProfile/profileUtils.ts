import dayjs from "dayjs";
import type { Customer } from "../../pages/Customers";

export const RIDER_PROFILE_TABS = ["overview", "trips", "wallet", "coupons", "ratings", "sos", "calls", "history", "activity"] as const;
export type RiderProfileTab = (typeof RIDER_PROFILE_TABS)[number];
export const isRiderProfileTab = (v: string | null): v is RiderProfileTab => !!v && (RIDER_PROFILE_TABS as readonly string[]).includes(v);

/** The tabs the drawer shows; the rest live on the full page. */
export const DRAWER_TABS: readonly RiderProfileTab[] = ["overview", "trips", "wallet", "calls", "history"];

export const inr = (n: number | string | null | undefined, digits = 0) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;
export const inrPaise = (paise: number | string | null | undefined) => inr(Number(paise || 0) / 100);

export const formatDate = (d?: string | null, fmt = "DD MMM YYYY") => (d ? dayjs(d).format(fmt) : undefined);
export const formatDateTime = (d?: string | null) => formatDate(d, "DD MMM YYYY, h:mm A");

/** /riders/<code or id>: the code reads better in a link; both resolve. */
export const riderPath = (r: Pick<Customer, "id" | "user_code">, tab?: RiderProfileTab) =>
  `/riders/${encodeURIComponent(r.user_code || r.id)}${tab && tab !== "overview" ? `?tab=${tab}` : ""}`;

export const tripPath = (tripId: string) => `/TripDetails?selected=${encodeURIComponent(tripId)}`;
export const driverPath = (driverCode: string | null, driverId: string | null) =>
  driverCode || driverId ? `/drivers/${encodeURIComponent(String(driverCode || driverId))}` : null;

export const riderName = (r: Pick<Customer, "full_name"> | null | undefined) => r?.full_name?.trim() || "Unnamed rider";

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
