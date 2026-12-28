import axiosIns from "./axios";

/** Mirrors vdrive-admin-BE riderInsights.repository.ts */

export type RiderTripGroup = "all" | "active" | "completed" | "cancelled";

export interface RiderTrip {
  trip_id: string;
  trip_code: string | null;
  trip_status: string;
  ride_type: string | null;
  service_type: string | null;
  booking_type: string | null;
  pickup_address: string | null;
  drop_address: string | null;
  scheduled_start_time: string | null;
  created_at: string;
  ended_at: string | null;
  distance_km: number | null;
  fare: number;
  discount: number;
  coupon_code: string | null;
  payment_status: string | null;
  cancel_by: string | null;
  cancel_reason: string | null;
  driver_id: string | null;
  driver_code: string | null;
  driver_name: string | null;
  /** The driver's rating of the rider. */
  rating_received: number | null;
  /** The rider's rating of the driver. */
  rating_given: number | null;
}

export interface RiderTripPage {
  trips: RiderTrip[];
  counts: Record<RiderTripGroup, number>;
  summary: { spent: number; discounts: number; cancelled_by_rider: number; unpaid_completed: number; average_fare: number };
  pagination: { page: number; limit: number; total: number };
}

export interface RiderWalletTxn {
  id: string;
  transaction_type: string;
  source: string | null;
  amount: number;
  direction: "credit" | "debit";
  description: string | null;
  reference_id: string | null;
  ride_id: string | null;
  trip_code: string | null;
  balance_after: number | null;
  status: string | null;
  created_at: string;
}

export interface RiderRefund {
  id: string;
  trip_id: string | null;
  trip_code: string | null;
  paid_paise: number;
  charge_paise: number;
  refund_paise: number;
  status: string;
  reason: string | null;
  failure_reason: string | null;
  created_at: string;
  approved_at: string | null;
}

export interface RiderPenalty {
  id: string;
  trip_id: string | null;
  trip_code: string | null;
  amount_paise: number;
  outstanding_paise: number;
  status: string;
  reason: string | null;
  created_at: string;
}

export interface RiderWallet {
  balance: number;
  currency: string;
  has_unpaid_penalty: boolean;
  totals: { topped_up: number; refunded: number; spent: number };
  transactions: RiderWalletTxn[];
  pagination: { page: number; limit: number; total: number };
  refunds: RiderRefund[];
  penalties: RiderPenalty[];
  outstanding_paise: number;
  auto_reload: { enabled: boolean; threshold_amount: number | null; reload_amount: number | null } | null;
}

export interface RiderReferral {
  id: string;
  user_id: string | null;
  user_code: string | null;
  name: string | null;
  referral_code: string | null;
  status: string | null;
  first_ride_date: string | null;
  reward_earned: boolean | null;
  reward_amount: number | null;
  created_at: string;
}

export interface RiderCoupons {
  referral_code: string | null;
  referral_count: number;
  coupons_used: number;
  total_discount: number;
  usages: {
    id: string;
    coupon_id: string | null;
    code: string | null;
    discount_type: string | null;
    discount_value: number | null;
    discount_applied: number;
    trip_id: string | null;
    trip_code: string | null;
    used_at: string | null;
    is_referral_code: boolean;
  }[];
  referred_by: RiderReferral | null;
  referred: RiderReferral[];
  rewards: {
    id: string;
    reward_type: string | null;
    reward_amount: number | null;
    reward_status: string | null;
    expires_at: string | null;
    credited_at: string | null;
    used_at: string | null;
    created_at: string;
  }[];
  targeted_coupons: {
    id: string;
    code: string;
    discount_type: string | null;
    discount_value: number | null;
    is_active: boolean;
    valid_until: string | null;
    notify_sent_at: string | null;
  }[];
}

export interface RiderTicket {
  id: string;
  subject: string | null;
  description: string | null;
  category: string | null;
  status: string | null;
  priority: string | null;
  created_at: string;
  resolved_at: string | null;
  messages: number;
}

export interface RiderRatings {
  average: number | null;
  rated_trips: number;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
  low_rated: number;
  reviews: {
    trip_id: string;
    trip_code: string | null;
    rating: number | null;
    feedback: string | null;
    driver_id: string | null;
    driver_code: string | null;
    driver_name: string | null;
    created_at: string;
  }[];
  given: { average: number | null; count: number; low: number };
  tickets: RiderTicket[];
}

export interface RiderSosEvent {
  id: string;
  status: string;
  raised_by: "rider" | "driver";
  trip_id: string | null;
  trip_code: string | null;
  driver_id: string | null;
  driver_code: string | null;
  driver_name: string | null;
  created_at: string;
  resolved_at: string | null;
  resolution_reason: string | null;
  resolution_notes: string | null;
}

export interface RiderOverview {
  open_tickets: number;
  open_sos: number;
  outstanding_paise: number;
  last_active_at: string | null;
  active_sessions: number;
  deletion_request: { status: string; reason: string | null; requested_at: string | null; scheduled_deletion_date: string | null } | null;
  favourite_places: number;
}

const enc = encodeURIComponent;
const base = (id: string) => `/api/users/riders/${enc(id)}`;
const get = async <T>(url: string, params?: Record<string, unknown>, signal?: AbortSignal): Promise<T> =>
  (await axiosIns.get(url, { params, signal })).data.data;

export const getRiderOverview = (id: string, signal?: AbortSignal) => get<RiderOverview>(`${base(id)}/overview`, undefined, signal);
export const getRiderTrips = (id: string, q: { group: RiderTripGroup; page: number; limit: number }, signal?: AbortSignal) =>
  get<RiderTripPage>(`${base(id)}/trips`, q, signal);
export const getRiderWallet = (id: string, q: { page: number; limit: number }, signal?: AbortSignal) =>
  get<RiderWallet>(`${base(id)}/wallet`, q, signal);
export const getRiderCoupons = (id: string, signal?: AbortSignal) => get<RiderCoupons>(`${base(id)}/coupons`, undefined, signal);
export const getRiderRatings = (id: string, signal?: AbortSignal) => get<RiderRatings>(`${base(id)}/ratings`, undefined, signal);
export const getRiderSos = async (id: string, signal?: AbortSignal) =>
  (await get<RiderSosEvent[]>(`${base(id)}/sos`, undefined, signal)) || [];
