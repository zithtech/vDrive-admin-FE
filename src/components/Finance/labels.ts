import dayjs from "dayjs";
import type { CancellationStage } from "../../api/financeApi";

/** Paise -> ₹1,234.50 */
export const rs = (paise: number | string | null | undefined) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const when = (v?: string | null) => (v ? dayjs(v).format("DD MMM YYYY, hh:mm A") : "—");
export const titleCase = (v?: string | null) =>
  v ? v.replace(/[_-]+/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : "—";

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `fin-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

export const STAGE_LABEL: Record<CancellationStage, string> = {
  BEFORE_ACCEPT: "Before a driver accepted",
  AFTER_ACCEPT: "After the driver accepted",
  AFTER_ARRIVAL: "After the driver arrived",
  MID_TRIP: "During the trip",
};

export const BY_LABEL: Record<string, string> = { USER: "Customer", DRIVER: "Driver", ADMIN: "Admin", SYSTEM: "System" };

/** Why the policy decided what it did, in plain words. */
export const RULE_LABEL: Record<string, string> = {
  admin_cancellation: "Cancelled by an admin: never charged",
  system_cancellation: "Cancelled by the system: never charged",
  no_driver_assigned: "No driver was assigned yet",
  mid_trip_review: "Cancelled during the trip: an admin decides",
  mid_trip_no_fee: "Cancelled during the trip: no fee by policy",
  penalty_free_reason: "The reason given is fee-free",
  free_window: "Cancelled inside the free window",
  stage_free: "No fee at this stage",
  review_required: "The reason needs an admin to look (or automatic charging is off)",
  stage_fee: "Charged automatically by policy",
};
