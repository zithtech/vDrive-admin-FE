import type { Tone } from "../ui";
import type { Notification } from "../../store/slices/notificationSlice";

export type Target = "CUSTOMER" | "DRIVER";
export type Audience = Notification["target_audience"];

export const who = (t: Target, plural = true) => (t === "CUSTOMER" ? (plural ? "riders" : "rider") : plural ? "drivers" : "driver");

export const AUDIENCES: { value: Audience; label: (t: Target) => string; hint: (t: Target) => string }[] = [
  { value: "ALL", label: (t) => `All ${who(t)}`, hint: (t) => `Every ${who(t, false)} with the app` },
  { value: "TOP_RIDE", label: (t) => `Most active ${who(t)}`, hint: () => "Highest ride counts" },
  { value: "LOW_RIDE", label: (t) => `Least active ${who(t)}`, hint: () => "Lowest ride counts — good for win-backs" },
  { value: "SPECIFIC", label: () => "Specific people", hint: () => "Pick them by name or phone" },
];

export const audienceLabel = (n: Pick<Notification, "target_audience" | "specific_user_id">, t: Target) => {
  if (n.target_audience === "SPECIFIC") {
    const c = n.specific_user_id?.length || 0;
    return c ? `${c} ${c === 1 ? "person" : "people"}` : "Specific people";
  }
  return AUDIENCES.find((a) => a.value === n.target_audience)?.label(t) ?? "—";
};

export type DeliveryKey = "NONE" | "QUEUED" | "COMPLETED" | "FAILED";

export const deliveryOf = (n: Pick<Notification, "notify_status">): DeliveryKey => {
  const s = n.notify_status || "NONE";
  if (s === "PENDING" || s === "PROCESSING") return "QUEUED";
  if (s === "COMPLETED" || s === "FAILED") return s;
  return "NONE";
};

export const DELIVERY: Record<DeliveryKey, { label: string; tone: Tone }> = {
  NONE: { label: "Not sent", tone: "gray" },
  QUEUED: { label: "Sending…", tone: "amber" },
  COMPLETED: { label: "Sent", tone: "green" },
  FAILED: { label: "Failed", tone: "red" },
};

export const offerCode = (n: Pick<Notification, "coupon_code" | "promo_code">) => n.coupon_code || n.promo_code || null;

export const TITLE_MAX = 65;
export const BODY_MAX = 240;

export interface PersonOption {
  id: string;
  full_name?: string;
  name?: string;
  phone_number?: string;
}
export const personName = (p: PersonOption) => p.full_name || p.name || "Unnamed";
