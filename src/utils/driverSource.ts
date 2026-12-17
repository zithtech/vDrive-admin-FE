export type NormalizedSignupSource = "app" | "web" | "offline";

export interface SignupSourceBadgeMeta {
  source: NormalizedSignupSource;
  label: string;
  tagColor: string;
  badgeClassName: string;
}

const SOURCE_BADGE_MAP: Record<NormalizedSignupSource, SignupSourceBadgeMeta> = {
  app: {
    source: "app",
    label: "📱 App Signup",
    tagColor: "cyan",
    badgeClassName:
      "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400 border border-sky-100 dark:border-sky-500/20",
  },
  web: {
    source: "web",
    label: "🌐 Web Signup",
    tagColor: "purple",
    badgeClassName:
      "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-500/20",
  },
  offline: {
    source: "offline",
    label: "🏢 Offline",
    tagColor: "gold",
    badgeClassName:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-100 dark:border-amber-500/20",
  },
};

/**
 * Resolves display metadata for a driver's signup_source ('app', 'web', or 'offline').
 * Returns null when signup_source is absent or unrecognized so the UI does not mislabel sources.
 */
export function getSignupSourceBadge(signupSource?: string | null): SignupSourceBadgeMeta | null {
  const normalized = signupSource?.trim().toLowerCase();
  if (!normalized) return null;

  if (normalized === "app" || normalized === "mobile" || normalized === "mobile_app") {
    return SOURCE_BADGE_MAP.app;
  }
  if (normalized === "web") {
    return SOURCE_BADGE_MAP.web;
  }
  if (normalized === "offline") {
    return SOURCE_BADGE_MAP.offline;
  }
  return null;
}
