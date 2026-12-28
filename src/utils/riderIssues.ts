import dayjs from "dayjs";

/** Mirrors vdrive-admin-BE riderAttention.ts */
export const RIDER_ISSUE_CODES = [
  "OPEN_SOS",
  "STUCK_TRIP",
  "PENALTY_OWED",
  "OPEN_TICKETS",
  "DELETION_REQUESTED",
  "HIGH_CANCEL_RATE",
  "LOW_RATING",
  "UNPAID_FARE",
  "NEGATIVE_WALLET",
] as const;
export type RiderIssueCode = (typeof RIDER_ISSUE_CODES)[number];
export type RiderIssueSeverity = "critical" | "warning" | "info";

export interface RiderIssue {
  code: RiderIssueCode;
  severity: RiderIssueSeverity;
  /** Open alerts, open tickets, stuck or unpaid trips; the rating; the cancel share (0–1); the wallet balance. */
  value?: number;
  /** HIGH_CANCEL_RATE: cancellations in the window. */
  count?: number;
  /** DELETION_REQUESTED: scheduled deletion day, YYYY-MM-DD. */
  date?: string;
  /** STUCK_TRIP: the oldest stuck trip. */
  trip_id?: string;
  trip_code?: string;
  trip_status?: string;
  since?: string;
}

/** Same window the server uses for the cancel rate. */
export const CANCEL_WINDOW_DAYS = 30;

/** Chip labels for the Needs attention filter (info-only codes never put a rider there). */
export const RIDER_ATTENTION_FILTERS: { code: RiderIssueCode; label: string }[] = [
  { code: "OPEN_SOS", label: "Open SOS" },
  { code: "STUCK_TRIP", label: "Stuck trip" },
  { code: "PENALTY_OWED", label: "Penalty owed" },
  { code: "OPEN_TICKETS", label: "Open tickets" },
  { code: "UNPAID_FARE", label: "Unpaid fare" },
  { code: "HIGH_CANCEL_RATE", label: "Cancels a lot" },
  { code: "LOW_RATING", label: "Low rating" },
  { code: "DELETION_REQUESTED", label: "Deletion requested" },
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** "DAY_HALT" → "day halt". */
const statusWords = (s?: string) => (s || "").toLowerCase().replace(/_/g, " ");

/** One line describing an issue, e.g. "Trip T2Dtrip-0953 stuck at arrived for 45 days". */
export function riderIssueText(i: RiderIssue): string {
  const n = Number(i.value || 0);
  switch (i.code) {
    case "OPEN_SOS":
      return n > 1 ? `${n} open SOS alerts` : "Open SOS alert";
    case "STUCK_TRIP": {
      const trip = i.trip_code ? `Trip ${i.trip_code}` : "A trip";
      const status = i.trip_status ? ` at “${statusWords(i.trip_status)}”` : "";
      const since = i.since ? ` since ${dayjs(i.since).format("D MMM")}` : "";
      const more = n > 1 ? ` (+${n - 1} more)` : "";
      return `${trip} stuck${status}${since}${more}`;
    }
    case "PENALTY_OWED":
      return "Owes a penalty, so can't book";
    case "OPEN_TICKETS":
      return `${plural(n, "support ticket")} open`;
    case "DELETION_REQUESTED":
      return i.date ? `Asked to delete their account (due ${dayjs(i.date).format("D MMM YYYY")})` : "Asked to delete their account";
    case "HIGH_CANCEL_RATE":
      return `Cancelled ${plural(Number(i.count || 0), "booking")} in ${CANCEL_WINDOW_DAYS} days (${Math.round(n * 100)}%)`;
    case "LOW_RATING":
      return `Low rating from drivers (${n.toFixed(1)}★)`;
    case "UNPAID_FARE":
      return `${plural(n, "completed trip")} not paid`;
    case "NEGATIVE_WALLET":
      return "Wallet balance is negative";
    default:
      return String(i.code);
  }
}
