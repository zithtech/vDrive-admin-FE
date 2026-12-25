import { useCallback, useEffect, useState } from "react";
import { rideWalletApi, type RideRechargePaymentRow, type RideWalletTransactionRow } from "../../api/rideWalletApi";
import type { Driver } from "../../store/slices/driverSlice";
import { driverIdOf } from "./profileUtils";

export interface RideWalletSummary {
  available_balance: number;
  total_credited: number;
  total_deducted: number;
  last_recharge_at: string | null;
}

const summaryFrom = (w: Partial<Record<keyof RideWalletSummary, unknown>> | null | undefined): RideWalletSummary => ({
  available_balance: Number(w?.available_balance || 0),
  total_credited: Number(w?.total_credited || 0),
  total_deducted: Number(w?.total_deducted || 0),
  last_recharge_at: (w?.last_recharge_at as string | null) || null,
});

/** The driver's 10x ride wallet: summary (seeded from the driver row), ledger and recharge payments. */
export const useDriverRideWallet = (driver: Driver | null, enabled = true) => {
  const id = driverIdOf(driver);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<RideWalletSummary>(() => summaryFrom(driver?.ride_wallet));
  const [transactions, setTransactions] = useState<RideWalletTransactionRow[]>([]);
  const [payments, setPayments] = useState<RideRechargePaymentRow[]>([]);

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await rideWalletApi.getDriverWallet(id, { limit: 25, offset: 0 });
      if (data?.wallet) setSummary(summaryFrom(data.wallet));
      setTransactions(data?.transactions || []);
      setPayments(data?.recharge_payments || []);
    } catch {
      // keep the values from the driver row
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  return { loading, summary, transactions, payments, reload };
};

export type DriverRideWallet = ReturnType<typeof useDriverRideWallet>;
