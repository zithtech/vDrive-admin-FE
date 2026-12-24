import type { RideRechargePaymentRow } from "../../api/rideWalletApi";
import type { Tone } from "../ui";

export const num = (v: number | string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export const inr = (v: number | string | null | undefined) =>
  `₹${num(v).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export type PayOutcome = "credited" | "stuck" | "pending" | "opened" | "failed" | "cancelled";

/** One plain answer to "what happened to this recharge?". */
export const outcomeOf = (p: Pick<RideRechargePaymentRow, "payment_status" | "wallet_credit_status">): PayOutcome => {
  if (p.payment_status === "PAID") return p.wallet_credit_status === "CREDITED" ? "credited" : "stuck";
  if (p.payment_status === "PENDING") return "pending";
  if (p.payment_status === "CREATED") return "opened";
  if (p.payment_status === "CANCELLED") return "cancelled";
  return "failed";
};

export const OUTCOME: Record<PayOutcome, { label: string; tone: Tone; hint: string }> = {
  credited: { label: "Credited", tone: "green", hint: "Paid and added to the ride wallet" },
  stuck: { label: "Paid, not credited", tone: "red", hint: "The money was taken but the wallet wasn't topped up" },
  pending: { label: "Confirming", tone: "amber", hint: "Waiting for Razorpay to confirm the payment" },
  opened: { label: "Not paid", tone: "gray", hint: "Checkout was opened but the driver didn't pay" },
  failed: { label: "Failed", tone: "red", hint: "The payment didn't go through" },
  cancelled: { label: "Cancelled", tone: "gray", hint: "The driver cancelled checkout" },
};

export const totalCredited = (p: RideRechargePaymentRow) => num(p.ride_value) + num(p.bonus_ride_value);
