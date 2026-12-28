import axiosIns from "./axios";

const base = "/api/activity-log";

export interface ActivityItem {
  id: string;
  created_at: string;
  action: string;
  action_label: string;
  module: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  summary: string;
  reason: string | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  metadata: {
    method?: string;
    path?: string;
    route?: string | null;
    status?: number;
    requestId?: string | null;
    request?: unknown;
    result?: string;
    bulk?: { requested: number; changed: number };
  } | null;
  ip: string | null;
  user_agent: string | null;
  admin_id: string | null;
  admin_name: string | null;
  admin_email: string | null;
  admin_role: string | null;
  sensitive: boolean;
}

export interface ActivityMeta {
  modules: { value: string; label: string; count: number }[];
  actions: { value: string; label: string; module?: string; count: number; sensitive: boolean }[];
  admins: { id: string; name: string; count: number }[];
  stats: { today: number; admins_today: number; sensitive_7d: number; week: number };
}

export interface ActivityQuery {
  page?: number;
  limit?: number;
  search?: string;
  module?: string;
  action?: string;
  adminId?: string;
  entityType?: string;
  entityId?: string;
  /** The record or anything that belongs to it (a driver's documents, tests, ...). */
  relatedTo?: string;
  from?: string;
  to?: string;
  sensitive?: boolean;
}

export interface ActivityPage {
  items: ActivityItem[];
  pagination: { page: number; limit: number; total: number };
}

/** Drops empty values so the URL stays clean. */
const params = (q: ActivityQuery) =>
  Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== "" && v !== false && v !== null));

export const activityApi = {
  list: (q: ActivityQuery) => axiosIns.get(base, { params: params(q) }).then((r) => r.data.data as ActivityPage),

  meta: () => axiosIns.get(`${base}/meta`, { silent: true }).then((r) => r.data.data as ActivityMeta),

  /** Downloads the filtered log as CSV (needs audit.manage). */
  async exportCsv(q: ActivityQuery) {
    const r = await axiosIns.get(`${base}/export`, { params: params({ ...q, page: undefined, limit: undefined }), responseType: "blob" });
    const disposition = String(r.headers["content-disposition"] || "");
    const name = /filename="([^"]+)"/.exec(disposition)?.[1] || "activity-log.csv";
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
