import dayjs from "dayjs";
import type { Tone } from "../ui";
import type { RidePricingStatus } from "../../api/ridePricingApi";

/** Display only — fares themselves are always calculated by the backend. */
export const rupees = (paise: number | null | undefined) =>
  `₹${((paise ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Admin types rupees (up to 2 decimals); the API takes integer paise. */
export const toPaise = (rupeeValue: number | null | undefined) => Math.round((rupeeValue ?? 0) * 100);
export const toRupees = (paise: number | null | undefined) => (paise ?? 0) / 100;

export const formatDate = (iso: string | null | undefined) => (iso ? dayjs(iso).format("DD MMM YYYY, h:mm A") : "—");

export const STATUS_LABEL: Record<RidePricingStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "Live", tone: "green" },
  DRAFT: { label: "Draft", tone: "amber" },
  INACTIVE: { label: "Inactive", tone: "gray" },
};

export const AUDIT_LABEL: Record<string, string> = {
  CREATED: "Draft created",
  UPDATED: "Draft edited",
  DRAFT_DELETED: "Draft deleted",
  ACTIVATED: "Made live",
  DEACTIVATED: "Taken off",
  LEGACY_DISABLED: "Legacy pricing switched off",
  LEGACY_ENABLED: "Legacy pricing switched back on",
};
