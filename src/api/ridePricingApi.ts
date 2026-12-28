import axiosIns from "./axios";

/** Time-based ride pricing (admin-BE /api/ride-pricing). All money is integer paise. */

export type RidePricingStatus = "DRAFT" | "ACTIVE" | "INACTIVE";

export interface RidePricingConfig {
  id: string;
  version: number;
  name: string;
  hourly_rate_paise: number;
  per_minute_rate_paise: number;
  pickup_rate_paise_per_min: number;
  pickup_calculation_type: "estimated";
  day_halt_enabled: boolean;
  day_halt_amount_paise: number;
  day_halt_charge_type: "per_event";
  partial_minute_policy: "exact";
  currency: string;
  status: RidePricingStatus;
  notes: string | null;
  effective_from: string | null;
  effective_until: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RidePricingInput {
  name: string;
  hourly_rate_paise: number;
  pickup_rate_paise_per_min: number;
  day_halt_enabled: boolean;
  day_halt_amount_paise: number;
  notes?: string | null;
}

export interface RidePricingOverview {
  active: RidePricingConfig | null;
  /** When the old pricing is live: the version that switching back to the new pricing restores. */
  last_live: RidePricingConfig | null;
  legacy: { enabled: boolean; updated_at: string | null; rule_count: number | null };
  live_system: "time_based" | "legacy";
}

export interface FareBreakdown {
  pickup_fare_paise: number;
  ride_fare_paise: number;
  day_halt_fare_paise: number;
  total_fare_paise: number;
}

export interface FarePreviewRequest {
  pickup_seconds: number;
  ride_seconds: number;
  day_halt_count: number;
  config_id?: string;
  rates?: Omit<RidePricingInput, "name" | "notes">;
}

export interface RidePricingAuditEntry {
  id: string;
  config_id: string | null;
  action: string;
  actor_name: string | null;
  created_at: string;
}

const silent = { silent: true } as Parameters<typeof axiosIns.get>[1];
const BASE = "/api/ride-pricing";

export const ridePricingApi = {
  overview: async () => (await axiosIns.get(`${BASE}/overview`)).data.data as RidePricingOverview,
  list: async (page = 1, limit = 50) =>
    (await axiosIns.get(`${BASE}`, { params: { page, limit } })).data.data as { data: RidePricingConfig[]; total: number },
  history: async (limit = 50) =>
    (await axiosIns.get(`${BASE}/history`, { params: { limit } })).data.data as RidePricingAuditEntry[],
  create: async (body: RidePricingInput) => (await axiosIns.post(BASE, body)).data.data as RidePricingConfig,
  update: async (id: string, body: Partial<RidePricingInput>) =>
    (await axiosIns.patch(`${BASE}/${id}`, body)).data.data as RidePricingConfig,
  remove: async (id: string) => {
    await axiosIns.delete(`${BASE}/${id}`);
  },
  activate: async (id: string) => (await axiosIns.post(`${BASE}/${id}/activate`)).data.data as RidePricingConfig,
  deactivate: async (id: string) => (await axiosIns.post(`${BASE}/${id}/deactivate`)).data.data as RidePricingConfig,
  /** The pricing switch: which system prices new bookings. */
  switchSystem: async (system: "time_based" | "legacy", configId?: string) =>
    (await axiosIns.post(`${BASE}/switch`, { system, ...(configId && { config_id: configId }) })).data.data as RidePricingOverview,
  /** Quiet: called while typing, so errors shouldn't toast. */
  preview: async (body: FarePreviewRequest) =>
    (await axiosIns.post(`${BASE}/preview`, body, silent)).data.data as { version: number | null; breakdown: FareBreakdown },
};
