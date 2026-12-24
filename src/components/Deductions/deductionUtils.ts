import dayjs from "dayjs";
import type { RideWalletConfig, RideWalletTransactionRow } from "../../api/rideWalletApi";
import type { Tone } from "../ui";

/** Which slice of the ride-wallet ledger the page is looking at. */
export type DeductionView = "rides" | "manual";

/** Server filters for each view (the ledger endpoint filters by type / source). */
export const VIEW_QUERY: Record<DeductionView, { type: string; source: string }> = {
  rides: { type: "DEBIT", source: "COMPLETED_RIDE" },
  manual: { type: "ALL", source: "ADMIN_ADJUSTMENT" },
};

export const num = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export const inr = (v: number | string | null | undefined, digits = 2) =>
  `₹${num(v).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const when = (iso?: string | null) => (iso ? dayjs(iso).format("D MMM YYYY, h:mm A") : "—");
export const whenShort = (iso?: string | null) => {
  if (!iso) return "—";
  const d = dayjs(iso);
  return d.isSame(dayjs(), "day") ? `Today, ${d.format("h:mm A")}` : d.format("D MMM, h:mm A");
};

/** A manual adjustment can go either way; the balance tells us which. */
export const isDecrease = (t: RideWalletTransactionRow) => {
  if (t.transaction_type === "DEBIT") return true;
  if (t.metadata?.adjustment_type) return t.metadata.adjustment_type === "DEBIT";
  return num(t.balance_after) < num(t.balance_before);
};

/** For ride charges: what the rule asked for vs what the wallet could cover. */
export const rideCharge = (t: RideWalletTransactionRow) => {
  const m = t.metadata || {};
  const deducted = num(m.deducted_amount ?? t.amount);
  const requested = m.requested_charge != null ? num(m.requested_charge) : deducted;
  const shortfall = num(m.shortfall_amount);
  return {
    deducted,
    requested,
    shortfall,
    fare: m.total_fare != null ? num(m.total_fare) : null,
    mode: (m.deduction_mode as RideWalletConfig["deduction_mode"] | undefined) ?? null,
    pct: m.commission_percentage != null ? num(m.commission_percentage) : null,
    tripCode: (t.trip_code || m.trip_code || null) as string | null,
  };
};

export const adjustmentReason = (t: RideWalletTransactionRow) => {
  const r = t.metadata?.reason;
  if (typeof r === "string" && r.trim()) return r.trim();
  return (t.description || "").replace(/^(CREDIT|DEBIT) adjustment:\s*/i, "") || "—";
};

/** Plain-English summary of a deduction rule, e.g. "10% of trip fare · min ₹20". */
export const ruleLabel = (mode: RideWalletConfig["deduction_mode"] | null, pct?: number | null, flat?: number | null) => {
  switch (mode) {
    case "FLAT":
      return `Flat ${inr(flat ?? 0, 0)} per ride`;
    case "PLATFORM_FEE":
      return "The trip's platform fee";
    case "TOTAL_FARE":
      return "The full trip fare";
    case "PERCENTAGE":
      return `${pct ?? 10}% of trip fare`;
    default:
      return "—";
  }
};

export const configRule = (cfg: RideWalletConfig) => {
  const parts = [
    cfg.deduction_mode === "PERCENTAGE" && cfg.use_trip_platform_fee
      ? `${cfg.commission_percentage}% of trip fare (or the platform fee, if the trip has one)`
      : ruleLabel(cfg.deduction_mode, cfg.commission_percentage, cfg.flat_ride_charge),
  ];
  if (num(cfg.min_ride_charge) > 0) parts.push(`min ${inr(cfg.min_ride_charge, 0)}`);
  if (cfg.max_ride_charge != null && num(cfg.max_ride_charge) > 0) parts.push(`max ${inr(cfg.max_ride_charge, 0)}`);
  return parts.join(" · ");
};

export const STATUS_TONE: Record<string, Tone> = { COMPLETED: "green", PENDING: "amber", FAILED: "red" };
export const statusLabel = (s: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : "—");
