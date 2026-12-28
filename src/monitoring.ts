/**
 * Error tracking (Sentry). Off unless VITE_SENTRY_DSN is set at build time: without it the
 * SDK is never downloaded and every function here does nothing.
 *
 * Privacy: only the admin's id is attached. No emails, names, headers, cookies, request or
 * response bodies, and no query strings (the reset screens carry ?email=), so a report
 * says *what* broke and *where*, never whose data was on screen.
 */
type SentryModule = typeof import("@sentry/react");
type ErrorEvent = import("@sentry/react").ErrorEvent;
type Breadcrumb = import("@sentry/react").Breadcrumb;

let sentry: SentryModule | null = null;
const queued: Array<(s: SentryModule) => void> = [];

const dsn = import.meta.env.VITE_SENTRY_DSN;

/** Removes the query string and fragment from a URL. */
export const stripQuery = (url: string) => url.split(/[?#]/)[0];

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.headers;
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.url) event.request.url = stripQuery(event.request.url);
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined;
  return event;
}

export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  // Console output can contain API payloads (the dev logger prints them).
  if (crumb.category === "console") return null;
  if (crumb.data) {
    const data = { ...crumb.data };
    for (const key of ["url", "from", "to"]) {
      if (typeof data[key] === "string") data[key] = stripQuery(data[key] as string);
    }
    delete data.request_body;
    delete data.response_body;
    crumb.data = data;
  }
  return crumb;
}

/** Call once at start-up. */
export function initMonitoring() {
  if (!dsn) return;
  void import("@sentry/react").then((mod) => {
    mod.init({
      dsn,
      environment: import.meta.env.VITE_SENTRY_ENV || import.meta.env.MODE,
      release: import.meta.env.VITE_APP_VERSION,
      // Collect nothing about people or requests; scrubEvent/scrubBreadcrumb below are a second net.
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        stackFrameVariables: false,
      },
      tracesSampleRate: 0,
      beforeSend: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
    });
    sentry = mod;
    queued.splice(0).forEach((fn) => fn(mod));
  });
}

const withSentry = (fn: (s: SentryModule) => void) => {
  if (!dsn) return;
  if (sentry) fn(sentry);
  else queued.push(fn);
};

/** Report an error that was caught (by an error boundary, a failed request, …). */
export function reportError(error: unknown, context?: Record<string, unknown>) {
  withSentry((s) => s.captureException(error, context ? { extra: context } : undefined));
}

/** Tag reports with the signed-in admin's id, or clear it on sign-out. */
export function setMonitoringUser(id: string | null | undefined) {
  withSentry((s) => s.setUser(id ? { id: String(id) } : null));
}
