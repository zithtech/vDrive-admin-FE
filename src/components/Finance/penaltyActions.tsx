import { financeApi, type PenaltyRow } from "../../api/financeApi";
import type { ReasonAction } from "./ReasonModal";
import { rs } from "./labels";

export interface FinancePerms {
  update: boolean;
  manage: boolean;
}

/** The actions an admin may take on a penalty right now, with what each one does. */
export function penaltyActions(p: PenaltyRow, perms: FinancePerms): (ReasonAction & { key: string })[] {
  const who = p.party_type === "DRIVER" ? "the driver" : "the customer";
  const owed = Number(p.outstanding_paise);
  const compensation =
    p.party_type === "CUSTOMER" && Number(p.compensation_paise) > 0
      ? ` The driver gets ${rs(p.compensation_paise)} in their main wallet straight away.`
      : "";
  const out: (ReasonAction & { key: string })[] = [];

  if (p.status === "PENDING_REVIEW" && perms.update) {
    out.push({
      key: "approve",
      title: "Approve this penalty",
      okText: `Charge ${rs(p.amount_paise)}`,
      reasonRequired: false,
      effect:
        p.party_type === "DRIVER"
          ? `The driver is charged ${rs(p.amount_paise)}. What their main wallet holds is taken now; the rest stays owed and they can't take rides until it's paid.`
          : `The customer owes ${rs(p.amount_paise)} and can't book until they pay it from their wallet.${compensation}`,
      run: (note) => financeApi.approvePenalty(p.id, note || undefined),
    });
    out.push({
      key: "reject",
      title: "Reject this penalty",
      okText: "Reject — no charge",
      reasonRequired: true,
      effect: `Nothing is charged and ${who} is not blocked.`,
      run: (reason) => financeApi.rejectPenalty(p.id, reason),
    });
  }
  if (["PENDING_REVIEW", "APPROVED", "PARTIALLY_PAID"].includes(p.status) && perms.manage) {
    out.push({
      key: "waive",
      title: "Waive this penalty",
      okText: owed > 0 ? `Waive ${rs(owed)}` : "Waive",
      reasonRequired: true,
      effect: `${who.charAt(0).toUpperCase() + who.slice(1)} no longer owes ${rs(owed)} and is unblocked. Anything already paid stays paid.${
        p.party_type === "CUSTOMER" && p.compensation_status === "CREDITED" ? " The driver keeps the compensation already credited." : ""
      }`,
      run: (reason) => financeApi.waivePenalty(p.id, reason),
    });
  }
  if (["APPROVED", "PARTIALLY_PAID", "PAID"].includes(p.status) && perms.manage) {
    const paid = Number(p.amount_paise) - owed;
    out.push({
      key: "reverse",
      title: "Reverse this penalty",
      okText: paid > 0 ? `Reverse and refund ${rs(paid)}` : "Reverse",
      danger: true,
      reasonRequired: true,
      effect: `Use this when the penalty was a mistake. ${
        paid > 0 ? `The ${rs(paid)} already paid goes back into ${who}'s wallet, ` : ""
      }nothing more is owed and ${who} is unblocked.${
        p.party_type === "CUSTOMER" && p.compensation_status === "CREDITED" ? " The driver keeps the compensation already credited." : ""
      }`,
      run: (reason) => financeApi.reversePenalty(p.id, reason),
    });
  }
  return out;
}
