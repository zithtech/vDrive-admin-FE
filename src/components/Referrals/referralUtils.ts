import type { ReferralConfig } from "../../store/slices/referralSlice";

export type Audience = ReferralConfig["user_type"];
export type RewardType = ReferralConfig["referrer_reward_type"];

const n = (v: number | string | null | undefined) => {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? x : 0;
};

const inr = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const AUDIENCE_LABEL: Record<Audience, string> = { CUSTOMER: "Riders", DRIVER: "Drivers" };

/**
 * What each side actually receives, as the user/driver API pays it out:
 * - Drivers: a fixed reward is credited to the ride wallet; a percentage reward arrives as a recharge bonus code.
 * - Riders: the friend's reward is a discount on their ride; the referrer's percentage is worked out on that ride's fare.
 */
export const rewardText = (audience: Audience, side: "referrer" | "referee", type: RewardType, value: number | string) => {
  const v = n(value);
  if (v <= 0) return "Nothing";
  if (audience === "DRIVER") return type === "PERCENTAGE" ? `${v}% recharge bonus code` : `${inr(v)} ride value in their wallet`;
  if (side === "referee") return type === "PERCENTAGE" ? `${v}% off their first ride` : `${inr(v)} off their first ride`;
  return type === "PERCENTAGE" ? `${v}% of the friend's first ride fare` : inr(v);
};

export const shortReward = (type: RewardType, value: number | string) => (type === "PERCENTAGE" ? `${n(value)}%` : inr(n(value)));

export const TRIGGER_TEXT: Record<Audience, string> = {
  DRIVER: "Paid once the referred driver completes their first trip.",
  CUSTOMER: "Applied when the referred rider takes their first ride.",
};

/** What happens when no rule is on for an audience (checked in the user/driver API). */
export const NO_RULE_TEXT: Record<Audience, string> = {
  DRIVER: "No driver rule is on, so referrals still count but nobody is rewarded.",
  CUSTOMER: "No rider rule is on, so the rider app falls back to its built-in defaults (50% off for the friend).",
};
