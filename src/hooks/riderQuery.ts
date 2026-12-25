import type { RiderActivity, RiderQuery, RiderSort, RiderView } from "../api/riderListApi";
import type { CustomerStatus } from "../pages/Customers";
import { RIDER_ISSUE_CODES, type RiderIssueCode } from "../utils/riderIssues";

export const RIDER_STATUSES: CustomerStatus[] = [
  "active",
  "inactive",
  "suspended",
  "blocked",
  "pending_verification",
];
export const RIDER_ACTIVITIES: RiderActivity[] = ["new", "recent", "lapsed"];
export const RIDER_PAGE_SIZES = [10, 15, 20, 50, 100];

const VIEWS: RiderView[] = ["all", "active", "on_trip", "inactive", "restricted", "attention"];
const SORTS: RiderSort[] = [
  "name",
  "status",
  "trips",
  "spent",
  "cancel_rate",
  "rating",
  "wallet",
  "last_ride",
  "last_booking",
  "joined",
];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_RIDER_QUERY: RiderQuery = {
  page: 1,
  limit: 15,
  view: "all",
  search: "",
  status: [],
  activity: null,
  rating: [0, 5],
  joinedFrom: null,
  joinedTo: null,
  sort: "joined",
  order: "desc",
  issue: [],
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

/** Reads the Riders page query from the URL, ignoring anything unknown. */
export function readRiderQuery(sp: URLSearchParams): RiderQuery {
  const d = DEFAULT_RIDER_QUERY;
  const view = sp.get("view") as RiderView;
  const sort = sp.get("sort") as RiderSort;
  const activity = sp.get("activity") as RiderActivity;
  const size = num(sp.get("size"), d.limit);
  const date = (key: string) => {
    const v = sp.get(key);
    return v && DATE_RE.test(v) ? v : null;
  };
  const clampRating = (v: number) => Math.min(5, Math.max(0, v));
  return {
    page: Math.max(1, Math.floor(num(sp.get("page"), 1))),
    limit: RIDER_PAGE_SIZES.includes(size) ? size : d.limit,
    view: VIEWS.includes(view) ? view : d.view,
    search: sp.get("q") ?? "",
    status: list(sp.get("status")).filter((s): s is CustomerStatus =>
      RIDER_STATUSES.includes(s as CustomerStatus),
    ),
    activity: RIDER_ACTIVITIES.includes(activity) ? activity : null,
    rating: [clampRating(num(sp.get("rmin"), 0)), clampRating(num(sp.get("rmax"), 5))],
    joinedFrom: date("from"),
    joinedTo: date("to"),
    sort: SORTS.includes(sort) ? sort : d.sort,
    order: sp.get("order") === "asc" ? "asc" : sp.get("order") === "desc" ? "desc" : d.order,
    issue: list(sp.get("issue")).filter((c): c is RiderIssueCode =>
      (RIDER_ISSUE_CODES as readonly string[]).includes(c),
    ),
  };
}

/** Writes a query to the URL, leaving defaults out so links stay short. */
export function writeRiderQuery(q: RiderQuery): URLSearchParams {
  const d = DEFAULT_RIDER_QUERY;
  const sp = new URLSearchParams();
  if (q.view !== d.view) sp.set("view", q.view);
  if (q.search.trim()) sp.set("q", q.search);
  if (q.status.length) sp.set("status", q.status.join(","));
  if (q.activity) sp.set("activity", q.activity);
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
export function hasRiderFilters(q: RiderQuery): boolean {
  return Boolean(
    q.search.trim() ||
    q.status.length ||
    q.activity ||
    q.rating[0] > 0 ||
    q.rating[1] < 5 ||
    q.joinedFrom ||
    q.joinedTo ||
    (q.view === "attention" && q.issue.length),
  );
}
