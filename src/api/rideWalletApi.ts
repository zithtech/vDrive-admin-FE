import axios from "./axios";

export interface RideRechargePlan {
  id: number;
  plan_name: string;
  description: string | null;
  recharge_amount: number | string;
  ride_value: number | string;
  conversion_multiplier: number | string;
  is_active: boolean;
  display_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface RideWalletConfig {
  low_balance_threshold: number;
  min_required_balance: number;
  default_conversion_multiplier: number;
  deduction_mode: "PERCENTAGE" | "FLAT" | "PLATFORM_FEE" | "TOTAL_FARE";
  commission_percentage: number;
  flat_ride_charge: number;
  min_ride_charge: number;
  max_ride_charge: number | null;
  use_trip_platform_fee: boolean;
}

export interface DriverRideWalletRow {
  driver_id: string;
  t2d_id?: string | null;
  full_name: string;
  phone_number?: string | null;
  email?: string | null;
  driver_status: string;
  onboarding_status?: string | null;
  profile_pic_url?: string | null;
  available_balance: number | string;
  total_credited: number | string;
  total_deducted: number | string;
  last_recharge_at?: string | null;
  is_low_balance: boolean;
  is_eligible: boolean;
}

export interface RideWalletKpis {
  total_drivers: number;
  eligible_drivers_count: number;
  low_balance_drivers_count: number;
  zero_balance_drivers_count: number;
  total_available_ride_value: number | string;
  total_ride_value_credited: number | string;
  total_ride_value_deducted: number | string;
  total_actual_cash_collected: number | string;
}

export interface RideWalletTransactionRow {
  id: string;
  driver_id: string;
  wallet_id: string;
  transaction_reference: string;
  transaction_type: "CREDIT" | "DEBIT" | "ADJUSTMENT";
  source:
    | "RECHARGE"
    | "COMPLETED_RIDE"
    | "ADMIN_ADJUSTMENT"
    | "REFERRAL_REWARD"
    | "PROMO_BONUS";
  amount: number | string;
  actual_payment_amount?: number | string | null;
  balance_before: number | string;
  balance_after: number | string;
  payment_reference?: string | null;
  recharge_payment_id?: string | null;
  ride_id?: string | null;
  trip_code?: string | null;
  status: string;
  description: string;
  metadata?: any;
  created_at: string;
  driver_name?: string;
  driver_phone?: string;
  t2d_id?: string;
}

export interface RideRechargePaymentRow {
  id: string;
  driver_id: string;
  recharge_plan_id: number;
  plan_name?: string;
  driver_name?: string;
  driver_phone?: string;
  t2d_id?: string;
  actual_payment_amount: number | string;
  ride_value: number | string;
  bonus_ride_value?: number | string;
  promo_code?: string | null;
  conversion_multiplier: number | string;
  currency: string;
  payment_gateway: string;
  gateway_order_id: string;
  gateway_payment_id?: string | null;
  gateway_signature_verified: boolean;
  payment_status: "CREATED" | "PENDING" | "PAID" | "FAILED" | "CANCELLED";
  wallet_credit_status: "PENDING" | "CREDITED" | "FAILED";
  failure_reason?: string | null;
  credited_at?: string | null;
  created_at: string;
}

export const rideWalletApi = {
  async getPlans(includeInactive = true): Promise<RideRechargePlan[]> {
    const res = await axios.get("/api/ride-wallet/plans", {
      params: { includeInactive },
    });
    return res.data?.data?.plans || [];
  },

  async createPlan(payload: {
    plan_name: string;
    description?: string | null;
    recharge_amount: number;
    conversion_multiplier?: number;
    ride_value?: number;
    is_active?: boolean;
    display_order?: number;
  }): Promise<RideRechargePlan> {
    const res = await axios.post("/api/ride-wallet/plans", payload);
    return res.data?.data?.plan;
  },

  async updatePlan(
    id: number,
    payload: Partial<{
      plan_name: string;
      description: string | null;
      recharge_amount: number;
      conversion_multiplier: number;
      ride_value: number;
      is_active: boolean;
      display_order: number;
    }>,
  ): Promise<RideRechargePlan> {
    const res = await axios.patch(`/api/ride-wallet/plans/${id}`, payload);
    return res.data?.data?.plan;
  },

  async togglePlanStatus(id: number, is_active: boolean): Promise<RideRechargePlan> {
    const res = await axios.patch(`/api/ride-wallet/plans/${id}/status`, { is_active });
    return res.data?.data?.plan;
  },

  async getConfig(): Promise<RideWalletConfig> {
    const res = await axios.get("/api/ride-wallet/config");
    return res.data?.data?.config;
  },

  async updateConfig(payload: Partial<RideWalletConfig>): Promise<RideWalletConfig> {
    const res = await axios.patch("/api/ride-wallet/config", payload);
    return res.data?.data?.config;
  },

  async getWalletsOverview(params: {
    page?: number;
    limit?: number;
    search?: string;
    balanceFilter?: "ALL" | "LOW" | "ZERO" | "SUFFICIENT";
  }): Promise<{
    data: DriverRideWalletRow[];
    total: number;
    config: RideWalletConfig;
    kpis: RideWalletKpis;
  }> {
    const res = await axios.get("/api/ride-wallet/wallets", { params });
    return res.data?.data;
  },

  async getGlobalTransactions(params: {
    page?: number;
    limit?: number;
    search?: string;
    type?: string;
    source?: string;
    driverId?: string;
  }): Promise<{ data: RideWalletTransactionRow[]; total: number }> {
    const res = await axios.get("/api/ride-wallet/transactions", { params });
    return res.data?.data;
  },

  async getRechargePayments(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }): Promise<{
    data: RideRechargePaymentRow[];
    total: number;
    stats: {
      total_actual_collected: number | string;
      total_ride_value_credited: number | string;
      paid_count: number;
      pending_count: number;
      failed_count: number;
    };
  }> {
    const res = await axios.get("/api/ride-wallet/payments", { params });
    return res.data?.data;
  },

  async getDriverWallet(
    driverId: string,
    params?: { limit?: number; offset?: number },
  ): Promise<{
    wallet: {
      id: string;
      driver_id: string;
      available_balance: number | string;
      total_credited: number | string;
      total_deducted: number | string;
      last_recharge_at: string | null;
    } | null;
    config: RideWalletConfig;
    transactions: RideWalletTransactionRow[];
    recharge_payments: RideRechargePaymentRow[];
  }> {
    const res = await axios.get(`/api/ride-wallet/driver/${driverId}`, { params });
    return res.data?.data;
  },

  async adjustDriverWallet(
    driverId: string,
    payload: {
      adjustment_type: "CREDIT" | "DEBIT";
      amount: number;
      reason: string;
      idempotency_key?: string;
    },
  ) {
    const res = await axios.post(`/api/ride-wallet/driver/${driverId}/adjust`, payload);
    return res.data?.data;
  },
};
