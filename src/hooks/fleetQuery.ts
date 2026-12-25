import type { FleetQuery, FleetSort, FleetSource, FleetView } from "../api/driverFleetApi";
import type { DriverStatus } from "../store/slices/driverSlice";
import { ISSUE_CODES, type IssueCode } from "../utils/compliance";

export const FLEET_STATUSES: DriverStatus[] = ["active", "inactive", "suspended", "blocked"];
export const FLEET_SOURCES: FleetSource[] = ["app", "web", "offline"];
export const FLEET_PAGE_SIZES = [10, 15, 20, 50, 100];

const VIEWS: FleetView[] = ["all", "active", "online", "restricted", "attention"];
const SORTS: FleetSort[] = [
  "name",
  "status",
  "rating",
  "earnings",
  "trips",
  "wallet",
  "plan_expiry",
  "city",
  "last_active",
  "joined",
];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_FLEET_QUERY: FleetQuery = {
  page: 1,
  limit: 15,
  view: "all",
  search: "",
  status: [],
  plan: [],
  source: [],
  city: [],
  rating: [0, 5],
  joinedFrom: null,
  joinedTo: null,
  issue: [],
  sort: "joined",
  order: "desc",
};

const list = (raw: string | null) =>
  raw
    ? raw
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean)
    : [];
const num = (raw: string | null, fallback: number) => {
  const n = raw === null ? NaN : Number(raw);
  return Number.isFinite(n) ? n : fallback;
};

/** Reads the Drivers page query from the URL, ignoring anything unknown. */
export function readQuery(sp: URLSearchParams): FleetQuery {
  const d = DEFAULT_FLEET_QUERY;
  const view = sp.get("view") as FleetView;
  const sort = sp.get("sort") as FleetSort;
  const size = num(sp.get("size"), d.limit);
  const date = (key: string) => {
    const v = sp.get(key);
    return v && DATE_RE.test(v) ? v : null;
  };
  const clampRating = (v: number) => Math.min(5, Math.max(0, v));
  return {
    page: Math.max(1, Math.floor(num(sp.get("page"), 1))),
    limit: FLEET_PAGE_SIZES.includes(size) ? size : d.limit,
    view: VIEWS.includes(view) ? view : d.view,
    search: sp.get("q") ?? "",
    status: list(sp.get("status")).filter((s): s is DriverStatus =>
      FLEET_STATUSES.includes(s as DriverStatus),
    ),
    plan: list(sp.get("plan")),
    source: list(sp.get("source")).filter((s): s is FleetSource =>
      FLEET_SOURCES.includes(s as FleetSource),
    ),
    city: list(sp.get("city")),
    rating: [clampRating(num(sp.get("rmin"), 0)), clampRating(num(sp.get("rmax"), 5))],
    joinedFrom: date("from"),
    joinedTo: date("to"),
    issue: list(sp.get("issue")).filter((c): c is IssueCode =>
      (ISSUE_CODES as readonly string[]).includes(c),
    ),
    sort: SORTS.includes(sort) ? sort : d.sort,
    order: sp.get("order") === "asc" ? "asc" : sp.get("order") === "desc" ? "desc" : d.order,
  };
}

/** Writes a query to the URL, leaving defaults out so links stay short. */
export function writeQuery(q: FleetQuery): URLSearchParams {
  const d = DEFAULT_FLEET_QUERY;
  const sp = new URLSearchParams();
  if (q.view !== d.view) sp.set("view", q.view);
  if (q.search.trim()) sp.set("q", q.search);
  if (q.status.length) sp.set("status", q.status.join(","));
  if (q.plan.length) sp.set("plan", q.plan.join(","));
  if (q.source.length) sp.set("source", q.source.join(","));
  if (q.city.length) sp.set("city", q.city.join(","));
  if (q.rating[0] > 0) sp.set("rmin", String(q.rating[0]));
  if (q.rating[1] < 5) sp.set("rmax", String(q.rating[1]));
  if (q.joinedFrom) sp.set("from", q.joinedFrom);
  if (q.joinedTo) sp.set("to", q.joinedTo);
  if (q.view === "attention" && q.issue.length) sp.set("issue", q.issue.join(","));
  if (q.sort !== d.sort || q.order !== d.order) {
    sp.set("sort", q.sort);
    sp.set("order", q.order);
  }
  if (q.page > 1) sp.set("page", String(q.page));
  if (q.limit !== d.limit) sp.set("size", String(q.limit));
  return sp;
}

/** True when any filter (not view, sort or paging) narrows the list. */
export function hasFleetFilters(q: FleetQuery): boolean {
  return Boolean(
    q.search.trim() ||
    q.status.length ||
    q.plan.length ||
    q.source.length ||
    q.city.length ||
    q.rating[0] > 0 ||
    q.rating[1] < 5 ||
    q.joinedFrom ||
    q.joinedTo ||
    (q.view === "attention" && q.issue.length),
  );
}
