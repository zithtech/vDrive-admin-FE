import axios from "./axios";
import type { Paged, PartyType } from "./financeApi";

/**
 * Revenue: money T2Drive received through Razorpay. Admin-BE /api/revenue (read-only).
 * Revenue = driver ride-wallet recharges + driver main-wallet top-ups + customer wallet top-ups.
 * Trip fares are not revenue. Every amount is integer paise; dates are India-time days (YYYY-MM-DD).
 */

export type RevenueSource = "RIDE_RECHARGE" | "DRIVER_TOPUP" | "CUSTOMER_TOPUP";
export type Group = "day" | "week" | "month";
export interface DayRange {
  from: string;
  to: string;
}

export interface SourceTotals {
  count: number;
  amount_paise: number;
  payers: number;
}
export interface RevenueSummary {
  range: DayRange;
  by_source: Record<RevenueSource, SourceTotals>;
  total: { count: number; amount_paise: number };
  previous: { range: DayRange; by_source: Record<RevenueSource, SourceTotals>; total: { count: number; amount_paise: number } };
  /** Wallet credits with no money in (refunds, compensation, referral and promo). Not revenue. */
  credits_given: Record<"CASH" | "RIDE_VALUE", { count: number; amount_paise: number }>;
}

export interface SeriesPoint {
  period: string;
  ride_recharge_paise: number;
  driver_topup_paise: number;
  customer_topup_paise: number;
  total_paise: number;
  count: number;
}
export interface RevenueSeries {
  range: DayRange;
  group: Group;
  points: SeriesPoint[];
}

export interface PaymentRow {
  source: RevenueSource;
  id: string;
  party_type: PartyType;
  party_id: string;
  party_name?: string | null;
  party_phone?: string | null;
  party_code?: string | null;
  amount_paise: number;
  paid_at: string;
  /** Razorpay payment id (ride recharges). */
  payment_ref?: string | null;
  /** Razorpay order id. */
  order_ref?: string | null;
  plan_name?: string | null;
  ride_value_paise?: number | null;
  bonus_ride_value_paise?: number | null;
  promo_code?: string | null;
}
export type PaymentPage = Paged<PaymentRow> & { amount_paise: number };

export interface TopPayer {
  party_type: PartyType;
  party_id: string;
  party_name?: string | null;
  party_phone?: string | null;
  party_code?: string | null;
  count: number;
  amount_paise: number;
  last_paid_at: string;
}

export interface PaymentChecks {
  ok: boolean;
  duplicate_orders: { order_ref: string; count: number; sources: RevenueSource[]; amount_paise: number }[];
  paid_without_payment_id: { id: string; driver_id: string; amount_paise: number; gateway_order_id: string | null; paid_at: string }[];
  stale_unpaid_orders: { id: string; driver_id: string; payment_status: string; amount_paise: number; gateway_order_id: string | null; created_at: string }[];
}

export type CreditUnit = "CASH" | "RIDE_VALUE";
export interface CreditRow {
  /** REFUND_CREDIT, CANCELLATION_COMPENSATION, ADMIN_CREDIT, PENALTY_REVERSAL, REFERRAL_REWARD, RIDE_PROMO_BONUS, … */
  type: string;
  /** CASH = wallet rupees; RIDE_VALUE = driver ride-wallet value. */
  unit: CreditUnit;
  id: string;
  party_type: PartyType;
  party_id: string;
  party_name?: string | null;
  party_phone?: string | null;
  party_code?: string | null;
  amount_paise: number;
  credited_at: string;
  description?: string | null;
}
export type CreditPage = Paged<CreditRow> & { by_type: { type: string; unit: CreditUnit; count: number; amount_paise: number }[] };
export type CreditParams = DayRange & { page: number; limit: number; type?: string; unit?: CreditUnit; party_type?: PartyType; search?: string };

export interface StatementMonth extends SeriesPoint {
  cash_credits_paise: number;
  ride_value_credits_paise: number;
}
export interface Statement {
  year: number;
  months: StatementMonth[];
  totals: Omit<StatementMonth, "period">;
}

export type PaymentParams = DayRange & {
  page: number;
  limit: number;
  /** One source or a comma list, e.g. "DRIVER_TOPUP,CUSTOMER_TOPUP". */
  source?: string;
  party_type?: PartyType;
  search?: string;
};

const get = async <T,>(url: string, params?: object) => (await axios.get(url, { params })).data.data as T;

export const revenueApi = {
  summary: (r: DayRange) => get<RevenueSummary>("/api/revenue/summary", r),
  timeseries: (r: DayRange, group: Group) => get<RevenueSeries>("/api/revenue/timeseries", { ...r, group }),
  payments: (p: PaymentParams) => get<PaymentPage>("/api/revenue/payments", p),
  /** Up to 10,000 rows in one go; needs revenue.export. */
  exportPayments: (p: Omit<PaymentParams, "page" | "limit">) => get<PaymentPage>("/api/revenue/payments/export", p),
  topPayers: (r: DayRange, party_type: PartyType, limit = 5) => get<TopPayer[]>("/api/revenue/top-payers", { ...r, party_type, limit }),
  checks: () => get<PaymentChecks>("/api/revenue/checks"),
  credits: (p: CreditParams) => get<CreditPage>("/api/revenue/credits", p),
  /** Up to 10,000 rows; needs revenue.export. */
  exportCredits: (p: Omit<CreditParams, "page" | "limit">) => get<CreditPage>("/api/revenue/credits/export", p),
  statement: (year: number) => get<Statement>("/api/revenue/statement", { year }),
};
