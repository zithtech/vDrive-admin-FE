import axiosIns from "./axios";
import type { TripDetailsType, TripTransaction } from "../store/slices/tripSlice";

/** The Trips page tabs. Status groups split every trip; attention and upcoming cut across them. */
export type TripView = "all" | "attention" | "finding_driver" | "upcoming" | "driver_on_way" | "on_trip" | "completed" | "cancelled" | "mid_cancelled";
export type TripIssueCode = "OPEN_SOS" | "STUCK" | "NO_DRIVER_SOON" | "UNPAID";
export type PaymentState = "paid" | "due" | "pending" | "failed" | "refunded" | "none";
export type TripSort = "booked" | "pickup" | "updated" | "fare" | "status";

export interface TripIssue {
  code: TripIssueCode;
  severity: "critical" | "warning";
  value?: number;
}

export type TripActionKey = "assign" | "notify" | "fare" | "cancel" | "complete";
export interface ActionState {
  ok: boolean;
  /** Why the action isn't available now. */
  why?: string;
}

/** What cancelling would do to money. */
export interface CancelOutcome {
  becomes: "CANCELLED" | "MID_CANCELLED";
  /** Admin cancellations never charge the rider or the driver. */
  fee: "none";
  /** none: nothing paid. manual: finance is recording only, no money moves by itself. review: a refund waits for approval. wallet: refunded to the rider's wallet. */
  refund: "none" | "manual" | "review" | "wallet";
  paidAmount: number;
}

/** A trip as the admin list sends it: the fields the screens already read, plus the computed ones. */
export interface TripListItem extends Omit<TripDetailsType, "trip_transactions" | "trip_status" | "ride_type" | "service_type" | "payment_status" | "payment_method"> {
  trip_status: string;
  ride_type: string;
  service_type: string;
  payment_status: string | null;
  payment_method?: string | null;
  /** What it costs: the locked final fare when there is one, else the quote. */
  fare: number;
  payment_state: PaymentState;
  issues: TripIssue[];
  user_code: string | null;
  driver_code: string | null;
  package_hours: number | null;
  re_dispatch_count: number | null;
  user_rating: number | null;
  driver_rating: number | null;
  coupon_code: string | null;
  arrived_at: string | null;
  pricing_model?: string | null;
  pricing_version?: number | null;
  /** What each admin action allows right now. */
  actions?: Record<TripActionKey, ActionState>;
}

export interface TripSosEvent {
  id: string;
  user_id: string | null;
  user_type: string | null;
  status: string | null;
  created_at: string;
  resolved_at: string | null;
}

/** What an admin did to the trip, from the activity log. */
export interface TripAdminAction {
  id: string;
  action: string;
  label: string;
  /** e.g. "₹300 → ₹400" or "to Ravi Kumar". */
  detail: string | null;
  reason: string | null;
  admin_name: string | null;
  created_at: string;
}

export interface TripPayment {
  id: number | string;
  payment_type: string | null;
  amount: number | string | null;
  status: string | null;
  razorpay_payment_id: string | null;
  created_at: string;
}

export interface TripRefund {
  id: string;
  party_type: string | null;
  paid_paise: number | string | null;
  charge_paise: number | string | null;
  refund_paise: number | string | null;
  reason: string | null;
  status: string | null;
  failure_reason: string | null;
  created_at: string;
  approved_at: string | null;
}

export interface TripPenalty {
  id: string;
  party_type: string | null;
  amount_paise: number | string | null;
  outstanding_paise: number | string | null;
  status: string | null;
  reason: string | null;
  review_note: string | null;
  compensation_paise: number | string | null;
  compensation_status: string | null;
  created_at: string;
}

export interface TripCall {
  id: string;
  direction: string | null;
  party_type: string | null;
  caller_name: string | null;
  phone_number: string | null;
  reason: string | null;
  outcome: string | null;
  duration_seconds: number | null;
  notes: string | null;
  started_at: string;
  handled_by_name: string | null;
}

export interface TripRouteSummary {
  points: number;
  started_at: string | null;
  ended_at: string | null;
}

export interface TripRoutePoint {
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
  recorded_at: string;
}

export interface TripDetail extends TripListItem {
  trip_transactions: TripTransaction[];
  sos_events: TripSosEvent[];
  actions: Record<TripActionKey, ActionState>;
  cancel_outcome: CancelOutcome;
  // Missing from an older server: read as empty.
  admin_actions?: TripAdminAction[];
  payments?: TripPayment[];
  refunds?: TripRefund[];
  penalties?: TripPenalty[];
  calls?: TripCall[];
  route?: TripRouteSummary;
}

export interface TripQuery {
  page?: number;
  limit?: number;
  view?: TripView;
  search?: string;
  /** YYYY-MM-DD, India time. */
  from?: string;
  to?: string;
  date_by?: "booked" | "pickup";
  ride_type?: string[];
  booking?: "LIVE" | "SCHEDULED";
  payment?: PaymentState[];
  driver?: "assigned" | "unassigned";
  cancel_by?: string[];
  issue?: TripIssueCode[];
  sort?: TripSort;
  order?: "asc" | "desc";
}

export interface TripNow {
  findingDriver: number;
  driverOnWay: number;
  onTrip: number;
  upcoming: number;
  attention: number;
  issues: Record<TripIssueCode, number>;
}

export interface TripPage {
  trips: TripListItem[];
  total: number;
  page: number;
  limit: number;
  counts: Record<TripView, number>;
  totals: { completedFare: number; completedPaid: number };
  /** Across every trip, whatever the filters. */
  now: TripNow;
}

/** Lists as comma lists; empty values dropped so the URL stays clean. */
const params = (q: TripQuery) =>
  Object.fromEntries(
    Object.entries(q)
      .map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : v])
      .filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );

const act = (id: string, action: TripActionKey, body: Record<string, unknown>) =>
  axiosIns.post(`/api/trips/${encodeURIComponent(id)}/actions/${action}`, body, { silent: true }).then((r) => ({ message: String(r.data?.message || "Done") }));

export const tripsApi = {
  list: (q: TripQuery, signal?: AbortSignal) =>
    axiosIns.get("/api/trips/list", { params: params(q), signal, silent: true }).then((r) => r.data.data as TripPage),

  /** One trip by id or trip code, with its history. */
  detail: (id: string, signal?: AbortSignal) =>
    axiosIns.get(`/api/trips/details/${encodeURIComponent(id)}`, { signal, silent: true }).then((r) => r.data.data as TripDetail),

  /** The GPS the driver's app sent during the trip, oldest first (long routes come thinned). */
  route: (id: string, signal?: AbortSignal) =>
    axiosIns.get(`/api/trips/details/${encodeURIComponent(id)}/route`, { signal, silent: true }).then((r) => r.data.data as { trip_id: string; points: TripRoutePoint[] }),

  /** Admin actions. Each answers { message }; a refusal comes back as an error with the reason. */
  assign: (id: string, driver_id: string, note?: string) => act(id, "assign", { driver_id, note: note || undefined }),
  notify: (id: string, radius: number) => act(id, "notify", { radius }),
  changeFare: (id: string, total_fare: number, reason: string) => act(id, "fare", { total_fare, reason }),
  cancel: (id: string, cancel_reason: string, reason?: string) => act(id, "cancel", { cancel_reason, reason: reason || undefined }),
  complete: (id: string, reason: string) => act(id, "complete", { reason }),

  /** Downloads the filtered trips (every page) as CSV. */
  async exportCsv(q: TripQuery): Promise<{ rows: number; truncatedAt: number | null }> {
    const res = await axiosIns.get("/api/trips/list/export", { params: params({ ...q, page: undefined, limit: undefined }), responseType: "blob" });
    const name = /filename="([^"]+)"/.exec(String(res.headers["content-disposition"] ?? ""))?.[1] ?? `trips-${new Date().toISOString().slice(0, 10)}.csv`;
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const truncated = String(res.headers["x-export-truncated"] ?? "false");
    return { rows: Number(res.headers["x-export-rows"] ?? 0), truncatedAt: truncated !== "false" ? Number(truncated) : null };
  },
};
