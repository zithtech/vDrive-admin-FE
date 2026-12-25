import axios from "./axios";

/**
 * Finance: cancellation penalties, refunds (always into a wallet), cancellations,
 * settings and the cancellation policy. Admin-BE /api/finance.
 * Every amount is integer paise.
 */

export type PartyType = "CUSTOMER" | "DRIVER";
export type PenaltyStatus = "PENDING_REVIEW" | "APPROVED" | "PARTIALLY_PAID" | "PAID" | "WAIVED" | "REJECTED" | "REVERSED";
export type RefundStatus = "PENDING" | "CREDITED" | "REJECTED" | "FAILED";
export type CancellationStage = "BEFORE_ACCEPT" | "AFTER_ACCEPT" | "AFTER_ARRIVAL" | "MID_TRIP";
export type Decision = "NO_FEE" | "AUTO_APPROVED" | "NEEDS_REVIEW";
export type EnforcementMode = "OFF" | "SHADOW" | "ENFORCE";

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

interface PartyCols {
  party_type: PartyType;
  party_id: string;
  party_name?: string | null;
  party_phone?: string | null;
  party_code?: string | null;
}

export interface FinanceSummary {
  customer_outstanding_paise: number | string;
  driver_outstanding_paise: number | string;
  penalties_pending_review: number;
  customers_blocked: number;
  drivers_blocked: number;
  refunds_pending: number;
  refunds_pending_paise: number | string;
  refunded_this_month_paise: number | string;
  penalties_collected_this_month_paise: number | string;
  penalties_waived_this_month_paise: number | string;
  driver_compensation_this_month_paise: number | string;
  cancellations_today: number;
}

export interface PenaltyRow extends PartyCols {
  id: string;
  trip_id: string;
  trip_code?: string | null;
  reason: string;
  amount_paise: number | string;
  outstanding_paise: number | string;
  status: PenaltyStatus;
  compensation_driver_id?: string | null;
  compensation_paise: number | string;
  compensation_status: "NONE" | "PENDING" | "CREDITED" | "CANCELLED";
  reviewed_at?: string | null;
  review_note?: string | null;
  created_at: string;
  stage?: CancellationStage | null;
  cancelled_by?: string | null;
  cancel_reason?: string | null;
}

export interface AuditEntry {
  id: string;
  action: string;
  entity_type?: string;
  entity_id?: string | null;
  reason?: string | null;
  before_state?: unknown;
  after_state?: unknown;
  created_at: string;
  admin_id?: string | null;
  admin_name?: string | null;
}

export interface Settlement {
  id: string;
  source: "WALLET" | "WAIVER" | "REVERSAL";
  amount_paise: number | string;
  note?: string | null;
  admin_name?: string | null;
  created_at: string;
}

export interface CancellationRow {
  id: string;
  trip_id: string;
  trip_code?: string | null;
  user_id?: string | null;
  customer_name?: string | null;
  driver_id?: string | null;
  driver_name?: string | null;
  cancelled_by: "USER" | "DRIVER" | "ADMIN" | "SYSTEM";
  cancel_reason?: string | null;
  stage: CancellationStage;
  trip_cancelled: boolean;
  policy_version: number;
  fee_party?: PartyType | null;
  computed_fee_paise: number | string;
  decision: Decision;
  enforcement_mode: EnforcementMode;
  evaluation?: { rule?: string; seconds_since_accept?: number | null; driver_compensation_paise?: number } | null;
  created_at: string;
  penalty_id?: string | null;
  penalty_status?: PenaltyStatus | null;
}

export interface PenaltyDetail extends PenaltyRow {
  cancellation_id: string;
  reviewed_by_name?: string | null;
  cancellation: CancellationRow | null;
  settlements: Settlement[];
  audit: AuditEntry[];
}

export interface RefundRow extends PartyCols {
  id: string;
  trip_id?: string | null;
  trip_code?: string | null;
  cancellation_id?: string | null;
  paid_paise: number | string;
  charge_paise: number | string;
  refund_paise: number | string;
  reason?: string | null;
  status: RefundStatus;
  failure_reason?: string | null;
  wallet_txn_id?: string | null;
  approved_at?: string | null;
  approved_by_name?: string | null;
  created_at: string;
}

export interface PersonHit {
  id: string;
  name?: string | null;
  phone?: string | null;
  code?: string | null;
  wallet_balance: number | string;
  blocked: boolean;
}

export interface PartyTrip {
  trip_id: string;
  trip_code?: string | null;
  trip_status: string;
  payment_status?: string | null;
  paid_amount: number | string;
  created_at: string;
  refund_id?: string | null;
  refund_status?: RefundStatus | null;
  refund_paise?: number | string | null;
}

export interface FinanceConfig {
  enforcement_mode: EnforcementMode;
  driver_min_balance_enabled: boolean;
  driver_min_wallet_balance_paise: number;
  customer_topup_required: boolean;
  admin_review_enabled: boolean;
}

type StageFees = { BEFORE_ACCEPT: number; AFTER_ACCEPT: number; AFTER_ARRIVAL: number };
export interface PolicyRules {
  customer: { free_window_seconds: number; fees_paise: StageFees; mid_trip: "REVIEW" | "NO_FEE" };
  driver: { fees_paise: StageFees; mid_trip: "REVIEW" | "NO_FEE" };
  driver_compensation: {
    enabled: boolean;
    percent: number;
    stages: ("AFTER_ACCEPT" | "AFTER_ARRIVAL")[];
    credit_timing: "ON_APPROVAL";
    keep_on_waiver: true;
  };
  penalty_free_reasons: { customer: string[]; driver: string[] };
  review_required_reasons: { customer: string[]; driver: string[] };
  auto_approve: boolean;
}

export interface Policy {
  id: string;
  version: number;
  rules: PolicyRules;
  is_active: boolean;
  effective_from: string;
  change_note?: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface PartyFinance {
  party_type: PartyType;
  party_id: string;
  wallet_balance_paise: number;
  blocked: boolean;
  outstanding_paise: number;
  open_penalties: number;
  penalties: PenaltyRow[];
  refunds: RefundRow[];
}

export interface ReconciliationIssue {
  check: "wallet_vs_ledger" | "ledger_row_math" | "penalty_outstanding" | "blocked_flag" | "refund_credit";
  party_type?: PartyType;
  party_id?: string;
  entity_id?: string;
  expected: string | number | boolean | null;
  actual: string | number | boolean | null;
  detail?: string;
}
export interface ReconciliationReport {
  ran_at: string;
  ok: boolean;
  counts: Record<string, number>;
  issues: ReconciliationIssue[];
  truncated: boolean;
}

type ListParams = { page: number; limit: number; search?: string };
const get = async <T,>(url: string, params?: object) => (await axios.get(url, { params })).data.data as T;
const post = async <T,>(url: string, body?: object) => (await axios.post(url, body ?? {})).data.data as T;

export const financeApi = {
  summary: () => get<FinanceSummary>("/api/finance/summary"),
  penalties: (p: ListParams & { status?: string; party_type?: PartyType; party_id?: string }) =>
    get<Paged<PenaltyRow>>("/api/finance/penalties", p),
  penalty: (id: string) => get<PenaltyDetail>(`/api/finance/penalties/${id}`),
  refunds: (p: ListParams & { status?: string; party_type?: PartyType; party_id?: string }) =>
    get<Paged<RefundRow>>("/api/finance/refunds", p),
  refund: (id: string) => get<RefundRow & { audit: AuditEntry[] }>(`/api/finance/refunds/${id}`),
  cancellations: (p: ListParams & { decision?: string; stage?: string; cancelled_by?: string; from?: string; to?: string }) =>
    get<Paged<CancellationRow>>("/api/finance/cancellations", p),
  audit: (p: { page: number; limit: number; entity_type?: string; action?: string }) =>
    get<Paged<AuditEntry>>("/api/finance/audit", p),
  party: (type: PartyType, id: string) => get<PartyFinance>(`/api/finance/party/${type.toLowerCase()}/${id}`),
  partyTrips: (type: PartyType, id: string) => get<PartyTrip[]>(`/api/finance/party/${type.toLowerCase()}/${id}/trips`),
  people: (party_type: PartyType, search: string) => get<PersonHit[]>("/api/finance/people", { party_type, search }),
  config: () => get<{ config: FinanceConfig; updated_at: string | null }>("/api/finance/config"),
  policies: () => get<Policy[]>("/api/finance/policies"),
  /** Read-only checks; the same run happens nightly at 3 AM. */
  reconciliation: () => get<ReconciliationReport>("/api/finance/reconciliation"),

  // Actions: the booking API moves the money; every one is audited under the signed-in admin.
  approvePenalty: (id: string, note?: string) => post<PenaltyRow>(`/api/finance/penalties/${id}/approve`, note ? { note } : {}),
  rejectPenalty: (id: string, reason: string) => post<PenaltyRow>(`/api/finance/penalties/${id}/reject`, { reason }),
  waivePenalty: (id: string, reason: string) => post<PenaltyRow>(`/api/finance/penalties/${id}/waive`, { reason }),
  reversePenalty: (id: string, reason: string) => post<PenaltyRow>(`/api/finance/penalties/${id}/reverse`, { reason }),
  createRefund: (body: {
    party_type: PartyType;
    party_id: string;
    trip_id?: string | null;
    refund_paise: number;
    reason: string;
    idempotency_key: string;
    approve_now?: boolean;
  }) => post<RefundRow>("/api/finance/refunds", body),
  approveRefund: (id: string, note?: string) => post<RefundRow>(`/api/finance/refunds/${id}/approve`, note ? { note } : {}),
  rejectRefund: (id: string, reason: string) => post<RefundRow>(`/api/finance/refunds/${id}/reject`, { reason }),
  updateConfig: async (body: Partial<Omit<FinanceConfig, "customer_topup_required">> & { reason: string }) =>
    (await axios.put("/api/finance/config", body)).data.data as FinanceConfig,
  publishPolicy: (rules: PolicyRules, change_note: string) => post<Policy>("/api/finance/policies", { rules, change_note }),
};
