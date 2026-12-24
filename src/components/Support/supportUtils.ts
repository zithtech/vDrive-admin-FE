import dayjs from "dayjs";
import type { Tone } from "../ui";

export type Side = "drivers" | "customers";
export type TicketStatus = "open" | "resolved" | "closed";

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
  category?: string;
  status: TicketStatus;
  priority: "low" | "medium" | "high";
  admin_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_type: string; // driver | user | customer | admin | bot | system
  message: string;
  created_at: string;
  pending?: boolean;
}

export const sideOf = (t: Pick<SupportTicket, "user_id">): Side => (t.user_id ? "customers" : "drivers");
export const personOf = (t: SupportTicket) =>
  sideOf(t) === "customers"
    ? { name: t.user_name || "Unknown rider", phone: t.user_phone, id: t.user_id, code: undefined as string | undefined, role: "Rider" }
    : { name: t.driver_name || "Unknown driver", phone: t.driver_phone, id: t.driver_id, code: t.t2driver, role: "Driver" };

export const isOpen = (t: Pick<SupportTicket, "status">) => t.status === "open";

export const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "amber" },
  resolved: { label: "Resolved", tone: "green" },
  closed: { label: "Closed by user", tone: "gray" },
};

export const PRIORITY_META: Record<string, { label: string; tone: Tone }> = {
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

export const CLOSING_MESSAGE = "This support chat has been closed. Thank you for contacting T2Drive Support — have a great day!";
