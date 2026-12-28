import axiosIns from "./axios";

const base = "/api/driver-reconciliation";

export type OutreachStatus =
  | "new"
  | "contacted"
  | "interested"
  | "follow_up"
  | "not_reachable"
  | "not_interested"
  | "invalid"
  | "converted";
export type SignupStage = "not_registered" | "in_progress" | "onboarded";
export type ContactChannel = "call" | "whatsapp" | "sms";
export type FollowUpFilter = "due" | "overdue" | "upcoming" | "none";
export type LeadSort = "recent" | "follow_up" | "name" | "joined" | "attempts";

export interface Lead {
  id: number;
  upload_id: number | null;
  driver_name: string | null;
  phone: string | null;
  mail: string | null;
  pincode: string | null;
  dob: string | null;
  area: string | null;
  street: string | null;
  address: string | null;
  district: string | null;
  state: string | null;
  country: string | null;
  /** From the sheet, or the driver account's status once matched. */
  status: string | null;
  onboarding_status: string | null;
  has_account: boolean;
  is_onboarded: boolean;
  whatsapp_sent: boolean;
  joined_date: string | null;
  created_at: string;
  updated_at: string;
  outreach_status: OutreachStatus;
  assigned_to: string | null;
  assigned_name: string | null;
  next_follow_up_at: string | null;
  last_contacted_at: string | null;
  contact_attempts: number;
  closed_reason: string | null;
  status_changed_at: string | null;
  driver_id: string | null;
  driver_code: string | null;
  source: "import" | "manual";
  stage: SignupStage;
}

export interface LeadEvent {
  id: number;
  kind: "created" | "edited" | "call" | "whatsapp" | "sms" | "note" | "status" | "assignment" | "follow_up" | "signup";
  outcome: string | null;
  from_status: string | null;
  to_status: string | null;
  body: string | null;
  meta: Record<string, unknown> | null;
  admin_id: string | null;
  admin_name: string | null;
  created_at: string;
}

export interface LeadDetail {
  lead: Lead;
  events: LeadEvent[];
  driver: {
    id: string;
    t2d_id: string | null;
    name: string | null;
    phone_number: string | null;
    status: string | null;
    onboarding_status: string | null;
    kyc_status: string | null;
    created_at: string | null;
  } | null;
  upload: { id: number; filename: string; created_at: string } | null;
}

export interface OutreachSummary {
  total: number;
  not_registered: number;
  in_progress: number;
  onboarded: number;
  open: number;
  due: number;
  overdue: number;
  mine_open: number;
  mine_due: number;
  unassigned_open: number;
  contacted_today: number;
  last_updated_at: string | null;
}

export interface LeadListResult {
  leads: Lead[];
  counts: Partial<Record<OutreachStatus, number>>;
  summary: OutreachSummary;
  pagination: { page: number; limit: number; total: number };
}

export interface LeadQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: OutreachStatus[];
  stage?: SignupStage;
  owner?: string;
  followUp?: FollowUpFilter;
  state?: string[];
  joinedFrom?: string;
  joinedTo?: string;
  sort?: LeadSort;
}

export interface LeadInput {
  driver_name?: string | null;
  phone?: string;
  mail?: string | null;
  pincode?: string | null;
  dob?: string | null;
  area?: string | null;
  street?: string | null;
  address?: string | null;
  district?: string | null;
  state?: string | null;
  country?: string | null;
}

export interface StatusInput {
  status: OutreachStatus;
  followUpAt?: string | null;
  reason?: string | null;
  note?: string | null;
}

export interface ContactInput {
  channel: ContactChannel;
  outcome: string;
  note?: string | null;
  status?: OutreachStatus | null;
  followUpAt?: string | null;
  reason?: string | null;
}

export interface BulkResult {
  results: { id: string; ok: boolean; error?: string }[];
  changed: number;
  failed: number;
}

const params = (q: LeadQuery) => {
  const p: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (v.length) p[k] = v.join(",");
    } else p[k] = v as string | number;
  }
  return p;
};

type Envelope<T> = { success: boolean; message?: string; data: T };
const data = <T>(r: { data: Envelope<T> }) => r.data.data;
const withMessage = <T>(r: { data: Envelope<T> }) => ({ data: r.data.data, message: r.data.message || "" });

export const outreachApi = {
  // The page shows load errors itself, so no global error toast.
  list: (q: LeadQuery) => axiosIns.get<Envelope<LeadListResult>>(`${base}/leads`, { params: params(q), silent: true }).then(data),
  meta: () =>
    axiosIns.get<Envelope<{ states: string[]; admins: { id: string; name: string }[] }>>(`${base}/leads/meta`).then(data),
  detail: (id: number) => axiosIns.get<Envelope<LeadDetail>>(`${base}/leads/${id}`, { silent: true }).then(data),
  create: (input: LeadInput & { assign_to_me?: boolean }) => axiosIns.post<Envelope<Lead>>(`${base}/leads`, input).then(data),
  update: (id: number, input: LeadInput) => axiosIns.patch<Envelope<Lead>>(`${base}/leads/${id}`, input).then(data),
  remove: (id: number) => axiosIns.delete(`${base}/leads/${id}`),
  setStatus: (id: number, input: StatusInput) => axiosIns.post<Envelope<Lead>>(`${base}/leads/${id}/status`, input).then(data),
  logContact: (id: number, input: ContactInput) => axiosIns.post<Envelope<Lead>>(`${base}/leads/${id}/contacts`, input).then(data),
  addNote: (id: number, body: string) => axiosIns.post<Envelope<Lead>>(`${base}/leads/${id}/notes`, { body }).then(data),
  assign: (id: number, adminId: string | null) => axiosIns.post<Envelope<Lead>>(`${base}/leads/${id}/assign`, { adminId }).then(data),
  refresh: (id: number) =>
    axiosIns
      .post<Envelope<{ lead: Lead; found: boolean; linked: boolean; converted: boolean }>>(`${base}/leads/${id}/refresh`)
      .then(withMessage),
  bulk: (body: { ids: number[]; action: "status" | "assign" | "whatsapp_sent" } & Partial<StatusInput> & { adminId?: string | null }) =>
    axiosIns.post<Envelope<BulkResult>>(`${base}/leads/bulk`, body).then(withMessage),
  bulkDelete: (ids: number[]) => axiosIns.post<Envelope<BulkResult>>(`${base}/leads/bulk-delete`, { ids }).then(withMessage),
  sync: () => axiosIns.post<{ success: boolean; message: string }>(`${base}/sync`).then((r) => r.data),
  importRows: (filename: string, rows: Record<string, unknown>[]) =>
    axiosIns
      .post<{ success: boolean; message: string; processed_rows?: number; errors?: { row_index: number; error_message: string }[] }>(
        `${base}/process`,
        { filename, data: rows },
      )
      .then((r) => r.data),
};
