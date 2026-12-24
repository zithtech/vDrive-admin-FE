import dayjs from "dayjs";
import type { Tone } from "../ui";

export type Side = "drivers" | "customers";
export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";

export interface SupportTicket {
  id: string;
  driver_id?: string;
  driver_name?: string;
  driver_phone?: string;
  t2driver?: string;
  user_id?: string;
  user_name?: string;
  user_phone?: string;
  subject: string;
  description?: string | null;
  category?: string;
  status: TicketStatus;
  priority: "low" | "medium" | "high" | "urgent";
  admin_notes?: string | null;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
  // Inbox fields (admin backend /inbox)
  assigned_to?: string | null;
  assigned_name?: string | null;
  assigned_at?: string | null;
  needs_info_at?: string | null;
  resolved_by?: string | null;
  resolved_by_name?: string | null;
  last_sender_type?: string | null;
  last_message?: string | null;
  last_message_at?: string | null;
  last_person_message_at?: string | null;
  first_response_at?: string | null;
  unread_count?: number;
}

export interface ChatMessage {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_type: string; // driver | user | customer | admin | bot | system
  message: string;
  created_at: string;
  is_read?: boolean;
  pending?: boolean;
  failed?: boolean;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  open_count: number;
}

export const sideOf = (t: Pick<SupportTicket, "user_id">): Side => (t.user_id ? "customers" : "drivers");
export const personOf = (t: SupportTicket) =>
  sideOf(t) === "customers"
    ? { name: t.user_name || "Unknown rider", phone: t.user_phone, id: t.user_id, code: undefined as string | undefined, role: "Rider" }
    : { name: t.driver_name || "Unknown driver", phone: t.driver_phone, id: t.driver_id, code: t.t2driver, role: "Driver" };

/** The admin API names the two ticket tables "driver" and "user". */
export const apiSide = (t: Pick<SupportTicket, "user_id">) => (sideOf(t) === "customers" ? "user" : "driver");

/** Open or being worked on — the chat is still live in the app. */
export const isOpen = (t: Pick<SupportTicket, "status">) => t.status === "open" || t.status === "in_progress";

const PERSON_SENDERS = new Set(["driver", "user", "customer"]);
export const isPersonSender = (type?: string | null) => !!type && PERSON_SENDERS.has(type);

/** "Asked for more info" stays on until they write back. */
export const waitingForInfo = (t: SupportTicket) =>
  isOpen(t) && !!t.needs_info_at && !(t.last_person_message_at && new Date(t.last_person_message_at) > new Date(t.needs_info_at));

/** Their message is the latest one (or nobody from the team has answered yet). */
export const needsReply = (t: SupportTicket) => isOpen(t) && (isPersonSender(t.last_sender_type) || !t.first_response_at);

/** One short, honest line about where the conversation stands. */
export const ticketStage = (t: SupportTicket): { label: string; cls: string } => {
  if (!isOpen(t)) {
    const m = STATUS_META[t.status];
    return { label: m?.label ?? t.status, cls: t.status === "resolved" ? "text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/10" : "text-gray-600 bg-gray-100 dark:text-gray-300 dark:bg-white/5" };
  }
  if (waitingForInfo(t)) return { label: "Asked for more info", cls: "text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-500/10" };
  if (needsReply(t)) return { label: t.first_response_at ? "Needs reply" : "No reply yet", cls: "text-amber-800 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/10" };
  return { label: "Waiting on them", cls: "text-gray-600 bg-gray-100 dark:text-gray-300 dark:bg-white/5" };
};

export const minutesLabel = (mins: number) => {
  if (mins < 1) return "under a minute";
  if (mins < 60) return `${Math.round(mins)} min`;
  const h = mins / 60;
  if (h < 24) return `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)} h`;
  return `${Math.round(h / 24)} d`;
};

export const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  open: { label: "New", tone: "amber" },
  in_progress: { label: "In progress", tone: "sky" },
  resolved: { label: "Resolved", tone: "green" },
  closed: { label: "Closed by user", tone: "gray" },
};

export const PRIORITY_META: Record<string, { label: string; tone: Tone }> = {
  urgent: { label: "Urgent", tone: "red" },
  high: { label: "High", tone: "red" },
  medium: { label: "Medium", tone: "amber" },
  low: { label: "Low", tone: "gray" },
};

export const CATEGORY_LABEL: Record<string, string> = {
  payment: "Payment",
  documents: "Documents",
  app_crash: "App issue",
  account: "Account",
  subscription: "Subscription",
  rides: "Rides",
  general: "General",
};
export const categoryLabel = (c?: string) => (c ? CATEGORY_LABEL[c] ?? c.replace(/_/g, " ").replace(/^\w/, (x) => x.toUpperCase()) : "General");

export const shortId = (id: string) => `#${id.split("-")[0].toUpperCase()}`;

export const ago = (iso: string) => {
  const d = dayjs(iso);
  const m = dayjs().diff(d, "minute");
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = dayjs().diff(d, "hour");
  if (h < 24) return `${h}h`;
  const days = dayjs().diff(d, "day");
  if (days < 7) return `${days}d`;
  return d.format("D MMM");
};

export const dayLabel = (iso: string) => {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return "Today";
  if (d.isSame(dayjs().subtract(1, "day"), "day")) return "Yesterday";
  return d.format("ddd, D MMM YYYY");
};

export const quickReplies = (side: Side, agent: string) => {
  const name = agent?.trim() || "the support team";
  const greet = { label: "Greeting", text: `Hello! I'm ${name} from T2Drive Support. How can I help you today?` };
  const close = { label: "Anything else?", text: "Is there anything else I can help you with today?" };
  return side === "drivers"
    ? [
        greet,
        { label: "Subscription", text: 'You can see your current plan and renewal options in the "Subscription" section of the Driver app.' },
        { label: "Documents", text: "Your documents are being reviewed. This usually takes 24–48 hours, and we'll notify you as soon as it's done." },
        { label: "Payment", text: "If the amount was deducted but not credited to your wallet, it will be credited within 24 hours. Please make sure your payment method is active." },
        { label: "App issue", text: "Please try logging out and back in, or restarting the app. If it still happens, let me know and I'll look into it." },
        close,
        { label: "Goodbye", text: "Thanks for reaching out to T2Drive Support. Have a great and safe drive!" },
      ]
    : [
        greet,
        { label: "Ride issue", text: "Sorry for the trouble on your ride. We're looking into it and will get back to you shortly." },
        { label: "Overcharged", text: "We'll check the trip details and, if you were overcharged, start a refund within 24–48 hours." },
        { label: "Lost item", text: "Please share details of the lost item. We'll contact the driver and update you shortly." },
        { label: "App issue", text: "Please try restarting the app and make sure you have the latest version installed. If it continues, let me know." },
        close,
        { label: "Goodbye", text: "Thanks for reaching out to T2Drive Support. Have a great day!" },
      ];
};

export const MORE_INFO_MESSAGE =
  "I want to make sure I fix this properly. Could you share a few more details — what happened, when it happened, and the trip ID or a screenshot if you have one?";

export const CLOSING_MESSAGE = "This support chat has been closed. Thank you for contacting T2Drive Support — have a great day!";
