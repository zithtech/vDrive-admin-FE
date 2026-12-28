import axiosIns from "./axios";
import type { Driver, DriverStatus } from "../store/slices/driverSlice";
import type { IssueCode } from "../utils/compliance";

export type FleetView = "all" | "active" | "online" | "restricted" | "attention";
export type FleetSort =
  | "name"
  | "status"
  | "rating"
  | "earnings"
  | "trips"
  | "wallet"
  | "plan_expiry"
  | "city"
  | "last_active"
  | "joined";
export type FleetSource = "app" | "web" | "offline";

export interface FleetQuery {
  page: number;
  limit: number;
  view: FleetView;
  search: string;
  status: DriverStatus[];
  plan: string[];
  source: FleetSource[];
  city: string[];
  rating: [number, number];
  /** YYYY-MM-DD, inclusive. */
  joinedFrom: string | null;
  joinedTo: string | null;
  /** Narrows the Needs attention view to these issues. */
  issue: IssueCode[];
  sort: FleetSort;
  order: "asc" | "desc";
}

export interface FleetPage {
  drivers: Driver[];
  counts: Record<FleetView, number>;
  /** Drivers with each issue, under the same filters. */
  issueCounts: Record<IssueCode, number>;
  pagination: { page: number; limit: number; total: number };
  /** False when the server couldn't read who is online; the Online count then means nothing. */
  liveAvailable: boolean;
}

export interface FleetStats {
  total: number;
  active: number;
  restricted: number;
  newThisWeek: number;
  /** Drivers with a critical or warning compliance issue. */
  attention: number;
  /** Null when the server couldn't read who is online. */
  online: number | null;
  plans: string[];
  cities: string[];
}

/** Query-string form of a FleetQuery; empty filters are left out. */
export function fleetQueryParams(q: FleetQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {
    page: q.page,
    limit: q.limit,
    view: q.view,
    sort: q.sort,
    order: q.order,
  };
  if (q.search.trim()) params.search = q.search.trim();
  if (q.status.length) params.status = q.status.join(",");
  if (q.plan.length) params.plan = q.plan.join(",");
  if (q.source.length) params.source = q.source.join(",");
  if (q.city.length) params.city = q.city.join(",");
  if (q.rating[0] > 0) params.rating_min = q.rating[0];
  if (q.rating[1] < 5) params.rating_max = q.rating[1];
  if (q.joinedFrom) params.joined_from = q.joinedFrom;
  if (q.joinedTo) params.joined_to = q.joinedTo;
  if (q.view === "attention" && q.issue.length) params.issue = q.issue.join(",");
  return params;
}

export async function getFleetDrivers(q: FleetQuery, signal?: AbortSignal): Promise<FleetPage> {
  const res = await axiosIns.get("/api/drivers/fleet", { params: fleetQueryParams(q), signal });
  return res.data.data as FleetPage;
}

export async function getFleetStats(signal?: AbortSignal): Promise<FleetStats> {
  const res = await axiosIns.get("/api/drivers/fleet/stats", { signal });
  return res.data.data as FleetStats;
}

export interface FleetExport {
  rows: number;
  /** The row cap when the file was cut short, else null. */
  truncatedAt: number | null;
}

/** Downloads the filtered fleet (current view, filters and sort; every page) as a CSV file. */
export async function exportFleetCsv(q: FleetQuery): Promise<FleetExport> {
  // The export holds every page, so paging is left out.
  const params = fleetQueryParams(q);
  delete params.page;
  delete params.limit;
  const res = await axiosIns.get("/api/drivers/fleet/export", { params, responseType: "blob" });
  const name =
    /filename="([^"]+)"/.exec(String(res.headers["content-disposition"] ?? ""))?.[1] ??
    `drivers-${new Date().toISOString().slice(0, 10)}.csv`;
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
