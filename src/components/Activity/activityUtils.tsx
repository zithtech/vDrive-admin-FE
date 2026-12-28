import type { ReactNode } from "react";
import dayjs from "dayjs";
import {
  BadgePercent,
  Banknote,
  Car,
  CircleUser,
  Headset,
  IndianRupee,
  KeyRound,
  Map,
  Megaphone,
  PhoneOutgoing,
  Receipt,
  Route,
  Settings,
  ShieldCheck,
  Tag,
  UserCog,
  UsersRound,
  Wallet,
} from "lucide-react";
import type { Tone } from "../ui";

export const MODULE_META: Record<string, { label: string; icon: ReactNode; tone: Tone }> = {
  drivers: { label: "Drivers", icon: <Car size={14} />, tone: "brand" },
  customers: { label: "Riders", icon: <UsersRound size={14} />, tone: "sky" },
  drivers_outreach: { label: "Driver outreach", icon: <PhoneOutgoing size={14} />, tone: "brand" },
  roles: { label: "Roles", icon: <KeyRound size={14} />, tone: "red" },
  admins: { label: "Admins", icon: <UserCog size={14} />, tone: "red" },
  pricing: { label: "Pricing", icon: <IndianRupee size={14} />, tone: "amber" },
  taxes: { label: "Taxes", icon: <Receipt size={14} />, tone: "amber" },
  recharge: { label: "Plans & wallets", icon: <Wallet size={14} />, tone: "green" },
  finance: { label: "Finance", icon: <Banknote size={14} />, tone: "green" },
  coupons: { label: "Coupons", icon: <Tag size={14} />, tone: "sky" },
  promos: { label: "Promos", icon: <BadgePercent size={14} />, tone: "sky" },
  trips: { label: "Trips", icon: <Route size={14} />, tone: "brand" },
  support_tickets: { label: "Support", icon: <Headset size={14} />, tone: "gray" },
  notifications: { label: "Notifications", icon: <Megaphone size={14} />, tone: "gray" },
  locations: { label: "Locations", icon: <Map size={14} />, tone: "gray" },
  settings: { label: "Settings", icon: <Settings size={14} />, tone: "gray" },
  account: { label: "Own account", icon: <CircleUser size={14} />, tone: "gray" },
};

export const moduleMeta = (m: string) =>
  MODULE_META[m] || { label: humanize(m), icon: <ShieldCheck size={14} />, tone: "gray" as Tone };

export function humanize(code: string) {
  const s = (code || "").toLowerCase().replace(/[_.-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const FIELD_LABELS: Record<string, string> = {
  status: "Status",
  status_reason: "Status reason",
  kyc_status: "KYC",
  onboarding_status: "Onboarding",
  full_name: "Name",
  first_name: "First name",
  last_name: "Last name",
  phone_number: "Phone",
  alternate_contact: "Alternate phone",
  email: "Email",
  date_of_birth: "Date of birth",
  t2d_id: "T2D ID",
  user_code: "Rider code",
  is_trip_verified: "Trip verified",
  has_unpaid_penalty: "Unpaid penalty",
  subscription_eligibility: "Plan eligibility",
  permissions: "Permissions",
  role_type: "Role type",
  role_name: "Role",
  role_id: "Role id",
  is_active: "Active",
  is_default: "Default",
  rejection_reason: "Rejection reason",
  document_type: "Document",
  document_number: "Document number",
  expiry_date: "Expiry",
  verified_at: "Verified at",
  admin_decision: "Decision",
  admin_notes: "Reviewer notes",
  drive_score: "Drive score",
};

export const fieldLabel = (key: string) => FIELD_LABELS[key] || humanize(key);

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** A stored value as text a person can read. */
export function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number" && /_paise($|_)/.test(key)) return money(value);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) return dayjs(value).format("D MMM YYYY, h:mm A");
  if (Array.isArray(value)) return value.length ? value.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))).join(", ") : "None";
  if (typeof value === "object") return JSON.stringify(value);
  if (key === "status" || key.endsWith("_status") || key === "role_type") return humanize(String(value));
  return String(value);
}

export interface ChangeRow {
  key: string;
  label: string;
  before: unknown;
  after: unknown;
  /** For lists (permissions): what was added and removed. */
  added?: string[];
  removed?: string[];
}

/** before/after as rows, in a stable order (status first). */
export function changeRows(before: Record<string, unknown> | null, after: Record<string, unknown> | null): ChangeRow[] {
  const keys = Array.from(new Set([...Object.keys(before || {}), ...Object.keys(after || {})])).filter((k) => k !== "id");
  const rank = (k: string) => (k === "status" ? 0 : k.endsWith("status") ? 1 : k === "permissions" ? 2 : 3);
  keys.sort((a, b) => rank(a) - rank(b) || fieldLabel(a).localeCompare(fieldLabel(b)));
  return keys.map((key) => {
    const b = before?.[key];
    const a = after?.[key];
    const row: ChangeRow = { key, label: fieldLabel(key), before: b, after: a };
    if (Array.isArray(a) || Array.isArray(b)) {
      const bs = new Set(((b as unknown[]) || []).map(String));
      const as = new Set(((a as unknown[]) || []).map(String));
      row.added = [...as].filter((x) => !bs.has(x));
      row.removed = [...bs].filter((x) => !as.has(x));
    }
    return row;
  });
}

/** Where a record lives in the admin panel, when it has a page. */
export function entityLink(type: string, id: string | null): string | null {
  if (!id) return null;
  switch (type) {
    case "driver":
      return `/drivers/${id}`;
    case "rider":
      return `/riders/${id}`;
    case "admin":
    case "role":
      return "/admins";
    case "penalty":
    case "refund":
      return "/finance";
    case "tax":
      return "/taxes";
    case "coupon":
      return "/coupons";
    case "outreach_lead":
      return `/driver-reconciliation?lead=${id}`;
    default:
      return null;
  }
}

export const RECORD_TYPES: Record<string, string> = {
  driver: "Driver",
  rider: "Rider",
  driver_document: "Driver document",
  outreach_lead: "Outreach lead",
  outreach_upload: "Outreach import",
  driving_test: "Driving test",
  kyc_session: "Video KYC",
  role: "Role",
  admin: "Admin",
  ride_pricing: "Ride pricing",
  price_matrix: "Price matrix",
  fare_rule: "Fare rule",
  time_slot: "Time slot",
  price_setting: "Location price",
  package: "Package",
  hotspot: "Hotspot",
  tax: "Tax",
  recharge_plan: "Plan",
  coupon: "Coupon",
  promo: "Promo",
  trip: "Trip",
  penalty: "Penalty",
  refund: "Refund",
  policy: "Policy",
  config: "Finance settings",
};

export const recordType = (t: string) => RECORD_TYPES[t] || humanize(t);

export function dayLabel(iso: string) {
  const d = dayjs(iso);
  if (d.isSame(dayjs(), "day")) return "Today";
  if (d.isSame(dayjs().subtract(1, "day"), "day")) return "Yesterday";
  return d.format(d.isSame(dayjs(), "year") ? "ddd, D MMM" : "ddd, D MMM YYYY");
}

/** "Chrome on macOS" from a user agent; enough to tell devices apart. */
export function deviceOf(ua: string | null): string | null {
  if (!ua) return null;
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : null;
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : null;
  if (!browser && !os) return ua.slice(0, 60);
  return [browser, os].filter(Boolean).join(" on ");
}

/** How many fields changed, for the list row. */
export function changeCount(item: { before_state: Record<string, unknown> | null; after_state: Record<string, unknown> | null }) {
  return new Set([...Object.keys(item.before_state || {}), ...Object.keys(item.after_state || {})]).size;
}
