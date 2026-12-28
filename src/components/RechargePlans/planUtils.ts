import type { RideRechargePlan } from "../../api/rideWalletApi";

export const num = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** Same rounding the driver app uses on its recharge screen (no paise). */
export const inr0 = (v: number | string | null | undefined) => `₹${Math.round(num(v)).toLocaleString("en-IN")}`;

export const inr = (v: number | string | null | undefined) =>
  `₹${num(v).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const multiplierLabel = (v: number | string) => `${Number(num(v).toFixed(2))}x`;

/** True when the wallet value was typed in by hand instead of amount × multiplier. */
export const isCustomValue = (p: Pick<RideRechargePlan, "recharge_amount" | "conversion_multiplier" | "ride_value">) =>
  Math.abs(num(p.ride_value) - num(p.recharge_amount) * num(p.conversion_multiplier)) > 0.01;

/** The order the backend (and so the driver app) lists plans in. */
export const byAppOrder = (a: RideRechargePlan, b: RideRechargePlan) =>
  num(a.display_order) - num(b.display_order) || num(a.recharge_amount) - num(b.recharge_amount) || a.id - b.id;

/** The driver app pre-selects the ₹100 plan, otherwise the first one. */
export const appDefaultPlanId = (activeInOrder: RideRechargePlan[]) =>
  (activeInOrder.find((p) => num(p.recharge_amount) === 100) || activeInOrder[0])?.id ?? null;

/** Things worth flagging about the live line-up. */
export const lineupWarnings = (active: RideRechargePlan[]) => {
  const out: string[] = [];
  if (!active.length) out.push("No plan is live — drivers can't recharge from the app.");
  const seen = new Map<number, string>();
  for (const p of active) {
    const amt = num(p.recharge_amount);
    if (seen.has(amt)) out.push(`“${seen.get(amt)}” and “${p.plan_name}” both cost ${inr(amt)}.`);
    else seen.set(amt, p.plan_name);
  }
  return out;
};
