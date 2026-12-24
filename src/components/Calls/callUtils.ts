import dayjs from "dayjs";
import type { Tone } from "../ui";

export type PartyType = "driver" | "user" | "unknown";
export type Direction = "inbound" | "outbound";
/** A result the agent picks. */
export type FinalOutcome = "resolved" | "follow_up" | "no_answer" | "busy" | "wrong_number" | "escalated";
/** in_progress: placed / answered through Exotel, result not written yet. */
export type CallOutcome = FinalOutcome | "in_progress";
export type Priority = "low" | "medium" | "high";

interface PersonColumns {
  party_type: PartyType;
  driver_id: string | null;
  user_id: string | null;
  phone_number: string;
  caller_name: string | null;
  driver_name?: string | null;
  t2driver?: string | null;
  user_name?: string | null;
  user_code?: string | null;
}

export interface SupportCall extends PersonColumns {
  id: string;
  direction: Direction;
  reason: string;
  outcome: CallOutcome;
  duration_seconds: number | null;
  notes: string | null;
  trip_code: string | null;
  ticket_id: string | null;
  callback_id: string | null;
  handled_by: string | null;
  handled_by_name: string | null;
  started_at: string;
  provider: string | null;
  recording_url: string | null;
  provider_status: string | null;
  agent_phone: string | null;
}

export interface Callback extends PersonColumns {
  id: string;
  reason: string;
  notes: string | null;
  priority: Priority;
  due_at: string;
  status: "pending" | "done" | "cancelled";
  attempts: number;
  last_attempt_at: string | null;
  assigned_to: string | null;
  assigned_name: string | null;
  created_by_name: string | null;
  completed_at: string | null;
  completed_by_name: string | null;
  cancel_reason: string | null;
  created_at: string;
}

export interface LookupPerson {
  party_type: "driver" | "user";
  id: string;
  name: string | null;
  phone_number: string | null;
  code: string | null;
  status: string | null;
}

export interface CallSummary {
  callbacks_due: number;
  callbacks_open: number;
  callbacks_mine: number;
  callbacks_unassigned: number;
  oldest_due_at: string | null;
  calls_today: number;
  resolved_today: number;
  missed_today: number;
  avg_duration_7d: number | null;
  needs_result: number;
}

export interface ProviderInfo {
  provider: "exotel";
  /** Keys are set on the server. */
  configured: boolean;
  callerId: string | null;
  /** Status webhook URL can be built (public URL + token). */
  statusUpdates: boolean;
  /** Webhook token set, so the support line flow can report calls. */
  inboundReady: boolean;
  /** The admin's own phone (Exotel rings it first). */
  myPhone: string | null;
}

/** The number drivers reach from "Call support" in the driver app. */
export const SUPPORT_LINE = "+91 90435 22612";

export const REASONS: { value: string; label: string }[] = [
  { value: "trip", label: "Trip problem" },
  { value: "payment", label: "Payment or fare" },
  { value: "wallet", label: "Wallet or recharge" },
  { value: "documents", label: "Documents or KYC" },
  { value: "onboarding", label: "Joining as a driver" },
  { value: "account", label: "Account or login" },
  { value: "app", label: "App not working" },
  { value: "safety", label: "Safety concern" },
  { value: "complaint", label: "Complaint" },
  { value: "general", label: "Other" },
];
export const reasonLabel = (v: string) => REASONS.find((r) => r.value === v)?.label || v;

export const OUTCOME_META: Record<CallOutcome, { label: string; hint: string; tone: Tone; reached: boolean }> = {
  in_progress: { label: "Needs result", hint: "Write down how it went", tone: "amber", reached: true },
  resolved: { label: "Sorted", hint: "Their problem is handled", tone: "green", reached: true },
  follow_up: { label: "Needs follow-up", hint: "We owe them an answer", tone: "amber", reached: true },
  escalated: { label: "Passed on", hint: "Handed to another team", tone: "sky", reached: true },
  no_answer: { label: "No answer", hint: "Didn't pick up", tone: "red", reached: false },
  busy: { label: "Busy / cut off", hint: "Line busy or call dropped", tone: "red", reached: false },
  wrong_number: { label: "Wrong number", hint: "Not the right person", tone: "gray", reached: false },
};
export const OUTCOME_ORDER: FinalOutcome[] = ["resolved", "follow_up", "escalated", "no_answer", "busy", "wrong_number"];

/** Outcomes where a callback is usually needed. */
export const NEEDS_CALLBACK: FinalOutcome[] = ["follow_up", "no_answer", "busy"];
/** Outcomes that close the callback being worked. */
export const CLOSES_CALLBACK: FinalOutcome[] = ["resolved", "escalated", "wrong_number"];

export const PRIORITY_META: Record<Priority, { label: string; tone: Tone }> = {
  high: { label: "High", tone: "red" },
  medium: { label: "Normal", tone: "gray" },
  low: { label: "Low", tone: "gray" },
};

export const personName = (p: PersonColumns) =>
  (p.party_type === "driver" ? p.driver_name : p.party_type === "user" ? p.user_name : null) || p.caller_name || "Unknown caller";
export const personCode = (p: PersonColumns) => (p.party_type === "driver" ? p.t2driver : p.party_type === "user" ? p.user_code : null) || null;
export const partyLabel = (t: PartyType) => (t === "driver" ? "Driver" : t === "user" ? "Rider" : "Not registered");

/** tel: link that keeps the leading + and digits only. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export const durationLabel = (s: number | null | undefined) => {
  if (s == null) return "—";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}m ${r}s` : `${m}m`;
};

/** "Overdue 2h", "in 40m", "Tomorrow 10:00". */
export const dueLabel = (iso: string) => {
  const d = dayjs(iso);
  const mins = d.diff(dayjs(), "minute");
  if (mins < 0) {
    const late = -mins;
    return late < 60 ? `${late}m overdue` : late < 1440 ? `${Math.floor(late / 60)}h overdue` : `${Math.floor(late / 1440)}d overdue`;
  }
  if (mins < 60) return `in ${Math.max(1, mins)}m`;
  if (d.isSame(dayjs(), "day")) return `today ${d.format("h:mm A")}`;
  if (d.isSame(dayjs().add(1, "day"), "day")) return `tomorrow ${d.format("h:mm A")}`;
  return d.format("D MMM, h:mm A");
};
export const isOverdue = (iso: string) => dayjs(iso).isBefore(dayjs());

/** Quick choices for when to call back. */
export const DUE_PRESETS: { key: string; label: string; at: () => dayjs.Dayjs }[] = [
  { key: "30m", label: "In 30 min", at: () => dayjs().add(30, "minute") },
  { key: "1h", label: "In 1 hour", at: () => dayjs().add(1, "hour") },
  { key: "3h", label: "In 3 hours", at: () => dayjs().add(3, "hour") },
  { key: "tomorrow", label: "Tomorrow 10 AM", at: () => dayjs().add(1, "day").hour(10).minute(0).second(0) },
];

/** Who is on the line: a driver / rider found by phone, name or ID, or an unregistered caller. */
export interface PickedPerson {
  party_type: PartyType;
  driver_id: string | null;
  user_id: string | null;
  phone_number: string;
  caller_name: string;
  name: string;
  code: string | null;
}

export const emptyPerson: PickedPerson = { party_type: "unknown", driver_id: null, user_id: null, phone_number: "", caller_name: "", name: "", code: null };

export const fromLookup = (p: LookupPerson): PickedPerson => ({
  party_type: p.party_type,
  driver_id: p.party_type === "driver" ? p.id : null,
  user_id: p.party_type === "user" ? p.id : null,
  phone_number: p.phone_number || "",
  caller_name: "",
  name: p.name || "No name",
  code: p.code,
});

/** Live line for a call placed through Exotel. */
export const providerStatusLabel = (s: string | null | undefined) => {
  switch ((s || "").toLowerCase()) {
    case "dialing":
    case "queued":
      return "Calling your phone…";
    case "ringing":
      return "Ringing…";
    case "in-progress":
      return "Connecting / on the call";
    case "completed":
      return "Call finished";
    case "agent_missed":
      return "Your phone didn't pick up";
    case "no_answer":
    case "no-answer":
      return "They didn't answer";
    case "busy":
      return "Their line was busy";
    case "failed":
      return "Call failed";
    default:
      return s || "";
  }
};

/** A call with no result yet (Exotel calls and answered support-line calls). */
export const needsResult = (c: Pick<SupportCall, "outcome">) => c.outcome === "in_progress";
