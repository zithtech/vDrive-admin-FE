/**
 * Mirrors the admin API's password rule (auth.validator.ts):
 * 5–18 characters, at least one capital letter, one number and one of these symbols: !@#$%^&*(),.?":{}|<>
 */
export const PASSWORD_SYMBOLS = `!@#$%^&*(),.?":{}|<>`;

export const PASSWORD_RULES: { key: string; label: string; test: (p: string) => boolean }[] = [
  { key: "length", label: "5 to 18 characters", test: (p) => p.length >= 5 && p.length <= 18 },
  { key: "upper", label: "A capital letter (A–Z)", test: (p) => /[A-Z]/.test(p) },
  { key: "number", label: "A number (0–9)", test: (p) => /\d/.test(p) },
  { key: "symbol", label: "A symbol like ! @ # $ % & *", test: (p) => /[!@#$%^&*(),.?":{}|<>]/.test(p) },
];

export const passwordOk = (p: string) => PASSWORD_RULES.every((r) => r.test(p));

/** Rough strength for the meter: rules met plus a bonus for length. */
export const passwordStrength = (p: string): { score: 0 | 1 | 2 | 3; label: string } => {
  if (!p) return { score: 0, label: "" };
  const met = PASSWORD_RULES.filter((r) => r.test(p)).length;
  if (met < PASSWORD_RULES.length) return { score: 1, label: "Too weak" };
  if (p.length >= 12 && /[a-z]/.test(p)) return { score: 3, label: "Strong" };
  return { score: 2, label: "Good" };
};

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** "ka****@gmail.com" so the screen confirms where the code went without showing all of it. */
export const maskEmail = (email: string) => {
  const [name, domain] = email.split("@");
  if (!domain) return email;
  const shown = name.slice(0, Math.min(2, name.length));
  return `${shown}${"•".repeat(Math.max(1, name.length - shown.length))}@${domain}`;
};

/** Error text from an API failure. */
export const apiError = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
export const apiErrorCode = (err: unknown) => (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
