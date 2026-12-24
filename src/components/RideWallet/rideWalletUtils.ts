import type { DriverRideWalletRow, RideWalletConfig } from "../../api/rideWalletApi";
import type { Tone } from "../ui";

export const num = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export const inr = (v: number | string | null | undefined) =>
  `₹${num(v).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export type WalletState = "ok" | "low" | "below_min" | "empty";

/** Same rules as the backend: empty ≤ 0, below the minimum can't ride, low ≤ threshold. */
export const walletState = (w: Pick<DriverRideWalletRow, "available_balance" | "is_low_balance" | "is_eligible">, cfg?: RideWalletConfig | null): WalletState => {
  const bal = num(w.available_balance);
  if (bal <= 0) return "empty";
  const min = cfg ? num(cfg.min_required_balance) : null;
  if (!w.is_eligible || (min != null && bal < min)) return "below_min";
  if (w.is_low_balance) return "low";
  return "ok";
};

export const WALLET_STATE: Record<WalletState, { label: string; tone: Tone; explain: (cfg?: RideWalletConfig | null) => string }> = {
  ok: { label: "Can take rides", tone: "green", explain: () => "Enough ride value to take rides" },
  low: {
    label: "Running low",
    tone: "amber",
    explain: (cfg) => (cfg ? `At or below the ${inr(cfg.low_balance_threshold)} low-balance mark — still able to ride` : "Close to running out"),
  },
  below_min: {
    label: "Can't take rides",
    tone: "red",
    explain: (cfg) => (cfg ? `Needs at least ${inr(cfg.min_required_balance)} to take rides` : "Below the minimum needed to ride"),
  },
  empty: { label: "Empty", tone: "red", explain: () => "No ride value left — the driver must recharge to take rides" },
};
