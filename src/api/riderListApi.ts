import axiosIns from "./axios";
import type { Customer, CustomerStatus } from "../pages/Customers";
import type { RiderIssueCode } from "../utils/riderIssues";

export type RiderView = "all" | "active" | "on_trip" | "inactive" | "restricted" | "attention";
export type RiderSort =
  | "name"
  | "status"
  | "trips"
  | "spent"
  | "cancel_rate"
  | "rating"
  | "wallet"
  | "last_ride"
  | "last_booking"
  | "joined";
/** new: no completed trip yet. recent: rode in the last 30 days. lapsed: not in 90 days. */
export type RiderActivity = "new" | "recent" | "lapsed";

export interface RiderQuery {
  page: number;
  limit: number;
  view: RiderView;
  search: string;
  status: CustomerStatus[];
  activity: RiderActivity | null;
  rating: [number, number];
  /** YYYY-MM-DD, inclusive. */
  joinedFrom: string | null;
  joinedTo: string | null;
  sort: RiderSort;
  order: "asc" | "desc";
  /** Narrows the Needs attention view to these issues (any of them). */
  issue: RiderIssueCode[];
}

export interface RiderPage {
  riders: Customer[];
  counts: Record<RiderView, number>;
  /** Riders with each issue, under the same filters. */
  issueCounts?: Record<RiderIssueCode, number>;
  pagination: { page: number; limit: number; total: number };
}

export interface RiderStats {
  total: number;
  active: number;
  onTrip: number;
  restricted: number;
  newLast30Days: number;
  rodeLast30Days: number;
  /** Riders with a critical or warning issue. */
  attention?: number;
}

/** Query-string form of a RiderQuery; empty filters are left out. */
export function riderQueryParams(q: RiderQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {
    page: q.page,
    limit: q.limit,
    view: q.view,
    sort: q.sort,
    order: q.order,
  };
  if (q.search.trim()) params.search = q.search.trim();
  if (q.status.length) params.status = q.status.join(",");
  if (q.activity) params.activity = q.activity;
  if (q.rating[0] > 0) params.rating_min = q.rating[0];
  if (q.rating[1] < 5) params.rating_max = q.rating[1];
  if (q.joinedFrom) params.joined_from = q.joinedFrom;
  if (q.joinedTo) params.joined_to = q.joinedTo;
  if (q.view === "attention" && q.issue.length) params.issue = q.issue.join(",");
  return params;
}

export async function getRiders(q: RiderQuery, signal?: AbortSignal): Promise<RiderPage> {
  const res = await axiosIns.get("/api/users/riders", { params: riderQueryParams(q), signal });
  return res.data.data as RiderPage;
}

export async function getRiderStats(signal?: AbortSignal): Promise<RiderStats> {
  const res = await axiosIns.get("/api/users/riders/stats", { signal });
  return res.data.data as RiderStats;
}

/** One rider with the list's columns, or null when there is no such rider. */
export async function getRider(id: string): Promise<Customer | null> {
  try {
    const res = await axiosIns.get(`/api/users/riders/${encodeURIComponent(id)}`);
    return res.data.data as Customer;
  } catch (err) {
    if ((err as { response?: { status?: number } }).response?.status === 404) return null;
    throw err;
  }
}

export interface RiderExport {
  rows: number;
  /** The row cap when the file was cut short, else null. */
  truncatedAt: number | null;
}

/** Downloads the filtered riders (current view, filters and sort; every page) as a CSV file. */
export async function exportRidersCsv(q: RiderQuery): Promise<RiderExport> {
  const params = riderQueryParams(q);
  delete params.page;
  delete params.limit;
  const res = await axiosIns.get("/api/users/riders/export", { params, responseType: "blob" });
  const name =
    /filename="([^"]+)"/.exec(String(res.headers["content-disposition"] ?? ""))?.[1] ??
    `riders-${new Date().toISOString().slice(0, 10)}.csv`;
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  const truncated = String(res.headers["x-export-truncated"] ?? "false");
  return {
    rows: Number(res.headers["x-export-rows"] ?? 0),
    truncatedAt: truncated !== "false" ? Number(truncated) : null,
  };
}
