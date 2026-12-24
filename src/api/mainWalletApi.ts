import axios from "./axios";

/**
 * Drivers' MAIN (cash) wallet: admin-BE /api/main-wallet (read-only).
 * Separate from the 10x Ride wallet (rideWalletApi) and from recharge plans.
 */

export interface MainWalletRow {
  driver_id: string;
  t2d_id?: string | null;
  full_name: string;
  phone_number?: string | null;
  profile_pic_url?: string | null;
  driver_status?: string | null;
  balance: number | string;
  last_activity_at?: string | null;
  transaction_count: number;
}

export interface MainWalletKpis {
  admin_added_this_month?: number | string;
  total_balance: number | string;
  wallets_with_balance: number;
  wallets_opened: number;
  credited_today: number | string;
  debited_today: number | string;
}

export interface MainWalletTransactionRow {
  id: string | number;
  driver_id: string;
  amount: number | string;
  transaction_type: string | null;
  description: string | null;
  reference_id: string | null;
  created_at: string;
  driver_name?: string | null;
  driver_phone?: string | null;
  t2d_id?: string | null;
}

export type AdjustmentType = "CREDIT" | "DEBIT";
export type AdjustmentReason = "COMPENSATION" | "REFUND" | "PAYMENT_ISSUE" | "PROMOTION" | "CORRECTION" | "OTHER";

export interface MainWalletAdjustment {
  id: string;
  driver_id: string;
  adjustment_type: AdjustmentType;
  amount: number | string;
  reason_code: AdjustmentReason;
  note: string;
  balance_before: number | string;
  balance_after: number | string;
  admin_id: string | null;
  admin_name?: string | null;
  reference_id: string;
  created_at: string;
  driver_name?: string | null;
  t2d_id?: string | null;
  driver_phone?: string | null;
}

export interface DriverMainWallet {
  driver: MainWalletRow & { email?: string | null };
  totals: {
    total_added: number | string;
    total_spent: number | string;
    admin_added: number | string;
    admin_deducted: number | string;
    transaction_count: number;
  };
  transactions: MainWalletTransactionRow[];
  adjustments: MainWalletAdjustment[];
  /** False until the booking-API migration for adjustments has been run. */
  adjustments_available: boolean;
}

export interface AdjustmentLimits {
  maxPerAdjustment: number;
  maxCreditPerDriverPerDay: number;
  reasons: Record<AdjustmentReason, string>;
}

export interface AdjustRequest {
  adjustment_type: AdjustmentType;
  amount: number;
  reason_code: AdjustmentReason;
  note: string;
  idempotency_key: string;
}

export type MainWalletBalanceFilter = "ALL" | "POSITIVE" | "ZERO";
export type MainWalletDirection = "ALL" | "CREDIT" | "DEBIT";

export const mainWalletApi = {
  wallets: async (params: { page: number; limit: number; search?: string; balance?: MainWalletBalanceFilter }) =>
    (await axios.get("/api/main-wallet/wallets", { params })).data.data as {
      data: MainWalletRow[];
      total: number;
      kpis: MainWalletKpis;
    },
  transactions: async (params: {
    page: number;
    limit: number;
    search?: string;
    type?: string;
    direction?: MainWalletDirection;
    driver_id?: string;
  }) =>
    (await axios.get("/api/main-wallet/transactions", { params })).data.data as {
      data: MainWalletTransactionRow[];
      total: number;
      types: string[];
    },
  driver: async (driverId: string) => (await axios.get(`/api/main-wallet/driver/${driverId}`)).data.data as DriverMainWallet,
  adjustments: async (params: { page: number; limit: number; search?: string; type?: "ALL" | AdjustmentType }) =>
    (await axios.get("/api/main-wallet/adjustments", { params })).data.data as {
      data: MainWalletAdjustment[];
      total: number;
      available: boolean;
    },
  limits: async () => (await axios.get("/api/main-wallet/limits")).data.data as AdjustmentLimits,
  /** Moves real money. The idempotency key makes a retry after a network error safe. */
  adjust: async (driverId: string, body: AdjustRequest) =>
    (await axios.post(`/api/main-wallet/driver/${driverId}/adjust`, body)).data.data as {
      already_processed: boolean;
      balance: string;
      adjustment: MainWalletAdjustment;
    },
};
