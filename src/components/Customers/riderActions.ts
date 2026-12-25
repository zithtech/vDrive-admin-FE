import type { RiderManagedStatus } from "../../api/riderAdminApi";

export type RiderAction = "activate" | "deactivate" | "suspend" | "block";

export interface TargetRider {
  id: string;
  name: string;
}

export const RIDER_ACTIONS: Record<
  RiderAction,
  {
    status: RiderManagedStatus;
    title: string;
    verb: string;
    done: string;
    ok: string;
    danger: boolean;
    needsReason: boolean;
    presets: string[];
  }
> = {
  activate: {
    status: "active",
    title: "Activate",
    verb: "activate",
    done: "activated",
    ok: "Activate",
    danger: false,
    needsReason: false,
    presets: [
      "Appeal reviewed and accepted.",
      "Investigation closed, no issue found.",
      "Suspension period over.",
    ],
  },
  deactivate: {
    status: "inactive",
    title: "Deactivate",
    verb: "deactivate",
    done: "deactivated",
    ok: "Deactivate",
    danger: false,
    needsReason: true,
    presets: [
      "Rider asked to pause their account.",
      "Duplicate account.",
      "Phone number no longer theirs.",
    ],
  },
  suspend: {
    status: "suspended",
    title: "Suspend",
    verb: "temporarily suspend",
    done: "suspended",
    ok: "Suspend",
    danger: true,
    needsReason: true,
    presets: [
      "Repeated late cancellations.",
      "Repeated no-shows at pickup.",
      "Pending investigation of a driver's complaint.",
      "Unpaid dues under review.",
    ],
  },
  block: {
    status: "blocked",
    title: "Block",
    verb: "permanently block",
    done: "blocked",
    ok: "Block",
    danger: true,
    needsReason: true,
    presets: [
      "Abusive or threatening behaviour towards a driver.",
      "Damage to a driver's property.",
      "Fraudulent payments or chargebacks.",
      "Repeat offences after a suspension.",
    ],
  },
};

/** The actions that make sense from a rider's current status, in menu order. */
export function actionsFor(status: string): RiderAction[] {
  switch (status) {
    case "active":
      return ["deactivate", "suspend", "block"];
    case "inactive":
      return ["activate", "suspend", "block"];
    case "suspended":
      return ["activate", "block"];
    case "blocked":
      return ["activate"];
    default:
      // pending_verification and anything new: the admin can still restrict or activate.
      return ["activate", "suspend", "block"];
  }
}
