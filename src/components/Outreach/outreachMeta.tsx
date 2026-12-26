import type { ReactNode } from "react";
import dayjs from "dayjs";
import {
  Ban,
  CalendarClock,
  CircleCheck,
  CircleDot,
  MessageCircle,
  MessageSquare,
  Phone,
  PhoneMissed,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { Tone } from "../ui";
import type { ContactChannel, Lead, OutreachStatus, SignupStage } from "../../api/outreachApi";

export const STATUS_META: Record<OutreachStatus, { label: string; tone: Tone; icon: ReactNode; hint: string }> = {
  new: { label: "New", tone: "brand", icon: <Sparkles size={13} />, hint: "Not contacted yet" },
  contacted: { label: "Contacted", tone: "sky", icon: <CircleDot size={13} />, hint: "Spoke, not decided" },
  interested: { label: "Interested", tone: "green", icon: <ThumbsUp size={13} />, hint: "Wants to join" },
  follow_up: { label: "Follow-up", tone: "amber", icon: <CalendarClock size={13} />, hint: "Call back at a set time" },
  not_reachable: { label: "Not reachable", tone: "gray", icon: <PhoneMissed size={13} />, hint: "No answer yet" },
  not_interested: { label: "Not interested", tone: "red", icon: <ThumbsDown size={13} />, hint: "Closed with a reason" },
  invalid: { label: "Invalid", tone: "red", icon: <Ban size={13} />, hint: "Wrong number or duplicate" },
  converted: { label: "Onboarded", tone: "green", icon: <CircleCheck size={13} />, hint: "Finished driver signup" },
};

/** Statuses an admin can pick (Onboarded is set by signup itself). */
export const PICKABLE_STATUSES: OutreachStatus[] = ["contacted", "interested", "follow_up", "not_reachable", "not_interested", "invalid"];
export const CLOSED: OutreachStatus[] = ["not_interested", "invalid"];
export const OPEN: OutreachStatus[] = ["new", "contacted", "interested", "follow_up", "not_reachable"];

export const STAGE_META: Record<SignupStage, { label: string; tone: Tone }> = {
  not_registered: { label: "Not registered", tone: "gray" },
  in_progress: { label: "Signing up", tone: "sky" },
  onboarded: { label: "Onboarded", tone: "green" },
};

/** Driver app onboarding steps, in order. */
export const ONBOARDING_STEPS: { key: string; label: string }[] = [
  { key: "PHONE_VERIFIED", label: "Phone verified" },
  { key: "PROFILE_COMPLETED", label: "Profile" },
  { key: "ADDRESS_COMPLETED", label: "Address" },
  { key: "DOCS_SUBMITTED", label: "Documents" },
  { key: "ONBOARDING_COMPLETED", label: "Done" },
];

const STEP_LABEL: Record<string, string> = {
  PHONE_VERIFIED: "Phone verified",
  PROFILE_COMPLETED: "Profile done",
  ADDRESS_COMPLETED: "Address done",
  DOCS_UPLOADING: "Uploading documents",
  DOCS_SUBMITTED: "Documents submitted",
  DOCS_REJECTED: "Documents rejected",
  DOCUMENTS_APPROVED: "Documents approved",
  VIDEO_KYC_WAITING: "Waiting for video KYC",
  DRIVING_TEST_PENDING_APPROVAL: "Driving test in review",
  ONBOARDING_COMPLETED: "Onboarded",
  SUBSCRIPTION_ACTIVE: "Onboarded",
  ACTIVE: "Onboarded",
};
export const stepLabel = (s?: string | null) =>
  s ? STEP_LABEL[s.toUpperCase()] || s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : "";

/** How far along the steps above the driver is (index), or -1. */
export const stepIndex = (s?: string | null) => {
  const v = String(s || "").toUpperCase();
  if (["ONBOARDING_COMPLETED", "SUBSCRIPTION_ACTIVE", "ACTIVE"].includes(v)) return ONBOARDING_STEPS.length - 1;
  if (["DOCS_SUBMITTED", "DOCS_REJECTED", "DOCUMENTS_APPROVED", "VIDEO_KYC_WAITING", "DRIVING_TEST_PENDING_APPROVAL"].includes(v)) return 3;
  if (v === "DOCS_UPLOADING" || v === "ADDRESS_COMPLETED") return 2;
  if (v === "PROFILE_COMPLETED") return 1;
  if (v === "PHONE_VERIFIED") return 0;
  return -1;
};

export const CHANNELS: Record<ContactChannel, { label: string; icon: ReactNode; outcomes: { value: string; label: string }[] }> = {
  call: {
    label: "Call",
    icon: <Phone size={14} />,
    outcomes: [
      { value: "connected", label: "Spoke to them" },
      { value: "no_answer", label: "No answer" },
      { value: "busy", label: "Busy / cut the call" },
      { value: "switched_off", label: "Switched off" },
      { value: "wrong_number", label: "Wrong number" },
    ],
  },
  whatsapp: {
    label: "WhatsApp",
    icon: <MessageCircle size={14} />,
    outcomes: [
      { value: "message_sent", label: "Message sent" },
      { value: "replied", label: "They replied" },
      { value: "not_on_whatsapp", label: "Not on WhatsApp" },
    ],
  },
  sms: {
    label: "SMS",
    icon: <MessageSquare size={14} />,
    outcomes: [
      { value: "message_sent", label: "Message sent" },
      { value: "replied", label: "They replied" },
    ],
  },
};

export const outcomeLabel = (channel: string, outcome?: string | null) =>
  CHANNELS[channel as ContactChannel]?.outcomes.find((o) => o.value === outcome)?.label || (outcome ?? "");

/** What the status usually becomes after a contact; the admin can change it. */
export function suggestedStatus(channel: ContactChannel, outcome: string, current: OutreachStatus): OutreachStatus | null {
  if (current === "converted") return null;
  if (outcome === "wrong_number") return "invalid";
  if (["no_answer", "busy", "switched_off", "not_on_whatsapp"].includes(outcome)) {
    return current === "new" ? "not_reachable" : null;
  }
  if (outcome === "connected" || outcome === "replied") return ["new", "not_reachable"].includes(current) ? "contacted" : null;
  if (outcome === "message_sent" && channel !== "call") return current === "new" ? "contacted" : null;
  return null;
}

export function followUpInfo(iso: string | null | undefined): { label: string; tone: Tone; overdue: boolean } | null {
  if (!iso) return null;
  const d = dayjs(iso);
  const now = dayjs();
  if (d.isBefore(now)) {
    const mins = now.diff(d, "minute");
    const ago = mins < 60 ? `${mins}m` : mins < 60 * 24 ? `${Math.floor(mins / 60)}h` : `${Math.floor(mins / 1440)}d`;
    return { label: `Overdue · ${ago}`, tone: "red", overdue: true };
  }
  if (d.isSame(now, "day")) return { label: `Today ${d.format("h:mm A")}`, tone: "amber", overdue: false };
  if (d.isSame(now.add(1, "day"), "day")) return { label: `Tomorrow ${d.format("h:mm A")}`, tone: "sky", overdue: false };
  return { label: d.format(d.year() === now.year() ? "D MMM, h:mm A" : "D MMM YYYY"), tone: "gray", overdue: false };
}

export const leadName = (l: Pick<Lead, "driver_name" | "phone">) => l.driver_name?.trim() || (l.phone ? `+91 ${l.phone}` : "Unnamed lead");

export const waLink = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length === 10 ? "91" : ""}${digits}`;
};

export const CLOSE_REASONS: Record<"not_interested" | "invalid", string[]> = {
  not_interested: ["Has another job", "Pay is too low", "No vehicle licence", "Moved away", "Not driving any more"],
  invalid: ["Wrong number", "Duplicate lead", "Number not in use", "Not a driver"],
};
