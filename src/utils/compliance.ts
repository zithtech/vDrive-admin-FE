import dayjs from "dayjs";
import type { Tone } from "../components/ui";

/** Mirrors vdrive-admin-BE driverCompliance.ts */
export const ISSUE_CODES = [
  "DOC_EXPIRED",
  "DOC_EXPIRING",
  "DOC_MISSING",
  "DOC_REJECTED",
  "DOC_PENDING",
  "OPEN_SOS",
  "LOW_RATING",
  "LICENSE_EXPIRY_UNKNOWN",
  "WALLET_EMPTY",
] as const;
export type IssueCode = (typeof ISSUE_CODES)[number];
export type IssueSeverity = "critical" | "warning" | "info";

export interface ComplianceIssue {
  code: IssueCode;
  severity: IssueSeverity;
  doc_type?: string;
  /** YYYY-MM-DD */
  date?: string;
  value?: number;
}

/** Same window the server uses for "expiring soon". */
export const EXPIRY_WARNING_DAYS = 30;

export const SEVERITY_TONE: Record<IssueSeverity, Tone> = { critical: "red", warning: "amber", info: "gray" };

/** Chip labels for the Needs attention filter (info-only codes never put a driver there). */
export const ATTENTION_FILTERS: { code: IssueCode; label: string }[] = [
  { code: "DOC_EXPIRED", label: "Expired documents" },
  { code: "DOC_EXPIRING", label: "Expiring in 30 days" },
  { code: "DOC_MISSING", label: "Missing documents" },
  { code: "DOC_REJECTED", label: "Rejected documents" },
  { code: "DOC_PENDING", label: "Awaiting review" },
  { code: "OPEN_SOS", label: "Open SOS" },
  { code: "LOW_RATING", label: "Low rating" },
];

export const docLabel = (type?: string) => {
  const t = (type || "document").replace(/_/g, " ");
  if (t === "driving license") return "Driving licence";
  if (t === "pan card") return "PAN card";
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Whole days from today (local) to a YYYY-MM-DD date; negative when it has passed. */
export const daysUntil = (date: string) => dayjs(date).startOf("day").diff(dayjs().startOf("day"), "day");

const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** One line describing an issue, e.g. "Driving licence expired 3 days ago". */
export function issueText(i: ComplianceIssue): string {
  const doc = docLabel(i.doc_type);
  switch (i.code) {
    case "DOC_EXPIRED": {
      const n = i.date ? -daysUntil(i.date) : 0;
      return `${doc} expired ${n <= 0 ? "" : n === 1 ? "yesterday" : `${n} days ago`}`.trim();
    }
    case "DOC_EXPIRING":
      return `${doc} expires ${i.date ? inDays(daysUntil(i.date)) : "soon"}`;
    case "DOC_MISSING":
      return `${doc} not uploaded`;
    case "DOC_REJECTED":
      return `${doc} rejected, waiting for a new upload`;
    case "DOC_PENDING":
      return `${doc} waiting for review`;
    case "OPEN_SOS":
      return i.value && i.value > 1 ? `${i.value} open SOS alerts` : "Open SOS alert";
    case "LOW_RATING":
      return `Low rider rating (${Number(i.value || 0).toFixed(1)})`;
    case "LICENSE_EXPIRY_UNKNOWN":
      return "Licence expiry date not recorded";
    case "WALLET_EMPTY":
      return "Ride wallet is empty, so they can't take rides";
    default:
      return i.code;
  }
}

/** Issues an admin must act on (critical and warning). Works for driver and rider issues. */
export const actionable = <T extends { severity: IssueSeverity }>(issues?: T[] | null): T[] =>
  (issues || []).filter((i) => i.severity !== "info");

/** Worst severity among issues, or null when there are none. */
export const worstSeverity = (issues?: { severity: IssueSeverity }[] | null): IssueSeverity | null =>
  issues?.some((i) => i.severity === "critical")
    ? "critical"
    : issues?.some((i) => i.severity === "warning")
      ? "warning"
      : issues?.length
        ? "info"
        : null;
