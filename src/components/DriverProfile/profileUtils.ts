import dayjs from "dayjs";
import type { Driver } from "../../store/slices/driverSlice";

export type Period = "Today" | "Week" | "Month";
export const PERIOD_OPTIONS: Period[] = ["Today", "Week", "Month"];

export const driverIdOf = (d: Driver | null | undefined) => String(d?.driverId || d?.driver_id || d?.id || "");

export const fullNameOf = (d: Driver | null | undefined) =>
  d?.first_name || d?.last_name ? `${d.first_name || ""} ${d.last_name || ""}`.trim() : d?.full_name || "Unnamed driver";

export const inr = (n: number | string | undefined | null, digits = 0) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;

export const formatDate = (d?: string | null, fmt = "DD MMM YYYY") => (d ? dayjs(d).format(fmt) : undefined);

export const datesForPeriod = (p: Period) => {
  const to = new Date();
  const from = new Date();
  if (p === "Today") from.setHours(0, 0, 0, 0);
  else if (p === "Week") from.setDate(to.getDate() - 7);
  else from.setDate(to.getDate() - 30);
  return { from: from.toISOString().split("T")[0], to: to.toISOString().split("T")[0] };
};

export const PROFILE_TABS = ["overview", "documents", "performance", "trips", "wallet", "ratings", "sos", "calls", "history", "activity"] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];
export const isProfileTab = (v: string | null): v is ProfileTab => !!v && (PROFILE_TABS as readonly string[]).includes(v);

export const pendingDocCountOf = (driver: Driver | null) =>
  ((driver?.documents || []) as { license_status?: string }[]).filter((d) => d.license_status !== "verified").length;

/** Message for a failed request: thunks reject with a string, axios errors carry response.data.message. */
export const errText = (err: unknown, fallback: string) =>
  (typeof err === "string" && err) || (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
