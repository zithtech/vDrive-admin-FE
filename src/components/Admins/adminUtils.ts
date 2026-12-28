import type { Tone } from "../ui";

export interface RoleRecord {
  id: number | string;
  name: string;
  description?: string;
  is_system?: boolean;
  role_type?: string;
}

/** Same rule as the backend (adminUser.validator.ts). */
export const PASSWORD_RULE = /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).{5,18}$/;
export const PHONE_RULE = /^\+?[0-9]{6,15}$/;

export const roleName = (name?: string) =>
  !name
    ? "—"
    : name === "super_admin"
      ? "Super admin"
      : name === "admin"
        ? "Admin"
        : name.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/**
 * Role badge colour. Roles are identities, not statuses, so they never use the
 * status colours (green = good, amber = warning, red = danger).
 */
export const roleTone = (name?: string): Tone => (name === "super_admin" ? "brand" : name === "admin" ? "sky" : "gray");

export const prettyModule = (m: string) => m.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const ACTION_ORDER = ["read", "create", "update", "delete", "manage", "configure", "export", "verify", "assign"] as const;
export type PermAction = (typeof ACTION_ORDER)[number];

export const ACTION_LABEL: Record<string, string> = {
  read: "View",
  create: "Create",
  update: "Edit",
  delete: "Delete",
  manage: "Manage",
  configure: "Configure",
  export: "Export",
  verify: "Verify",
  assign: "Assign",
};

export const ACTION_HINT: Record<string, string> = {
  read: "See the pages and data",
  create: "Add new records",
  update: "Change existing records",
  delete: "Remove records",
  manage: "Special operations for this module",
  configure: "Change the module's settings and rules",
  export: "Download lists and reports",
  verify: "Approve / reject documents and checks",
  assign: "Assign records to people",
};

/** Random password that always satisfies PASSWORD_RULE (14 chars). */
export const generatePassword = (): string => {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const special = "!@#$%&*?";
  const all = upper + lower + digits + special;
  const rand = (n: number) => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % n;
  };
  const pick = (set: string) => set[rand(set.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(special)];
  while (chars.length < 14) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
};

/** Which password requirements a value meets — for the live checklist. */
export const passwordChecks = (v: string) => [
  { label: "5–18 characters", ok: v.length >= 5 && v.length <= 18 },
  { label: "An uppercase letter", ok: /[A-Z]/.test(v) },
  { label: "A number", ok: /\d/.test(v) },
  { label: "A symbol", ok: /[!@#$%^&*(),.?":{}|<>]/.test(v) },
];
