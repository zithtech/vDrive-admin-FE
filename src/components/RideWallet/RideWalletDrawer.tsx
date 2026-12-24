import React, { useCallback, useEffect, useState } from "react";
import { Avatar, Button, Drawer, Spin, Tooltip } from "antd";
import { ArrowDownRight, ArrowUpRight, RefreshCw, Route, SlidersHorizontal, UserRound, X } from "lucide-react";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import { rideWalletApi, type DriverRideWalletRow, type RideRechargePaymentRow, type RideWalletConfig, type RideWalletTransactionRow } from "../../api/rideWalletApi";
import { useHasPermission } from "../../hooks/usePermission";
import { getMediaUrl } from "../DriverDetails/DriverDetails";
import { Badge, MiniStat, SegmentedTabs } from "../ui";
import RechargePaymentList from "../RechargePlans/RechargePaymentList";
import { walletState, WALLET_STATE, inr, num } from "./rideWalletUtils";

const SOURCE_LABEL: Record<string, string> = {
  RECHARGE: "Recharge",
  COMPLETED_RIDE: "Ride charge",
  ADMIN_ADJUSTMENT: "Admin adjustment",
  REFERRAL_REWARD: "Referral reward",
  PROMO_BONUS: "Offer bonus",
};

const isDown = (t: RideWalletTransactionRow) =>
  t.transaction_type === "DEBIT" ||
  (t.metadata?.adjustment_type ? t.metadata.adjustment_type === "DEBIT" : t.transaction_type === "ADJUSTMENT" && num(t.balance_after) < num(t.balance_before));

interface Props {
  driver: DriverRideWalletRow | null;
  config: RideWalletConfig | null;
  reloadKey: number;
  onClose: () => void;
  onAdjust: (driver: DriverRideWalletRow) => void;
}

const RideWalletDrawer: React.FC<Props> = ({ driver, config, reloadKey, onClose, onAdjust }) => {
  const navigate = useNavigate();
  const canAdjust = useHasPermission("recharge", "update");
  const canSeeDrivers = useHasPermission("drivers", "read");
  const canSeeTripLog = useHasPermission("trip_transaction", "read");
  const [tab, setTab] = useState<"ledger" | "payments">("ledger");
  const [loading, setLoading] = useState(false);
  const [wallet, setWallet] = useState<DriverRideWalletRow | null>(null);
  const [txns, setTxns] = useState<RideWalletTransactionRow[]>([]);
  const [payments, setPayments] = useState<RideRechargePaymentRow[]>([]);

  const load = useCallback(async () => {
    if (!driver) return;
    setLoading(true);
    try {
      const d = await rideWalletApi.getDriverWallet(driver.driver_id, { limit: 50, offset: 0 });
      setTxns(d.transactions || []);
      setPayments(d.recharge_payments || []);
      setWallet(
        d.wallet
          ? {
              ...driver,
              available_balance: d.wallet.available_balance,
              total_credited: d.wallet.total_credited,
              total_deducted: d.wallet.total_deducted,
              last_recharge_at: d.wallet.last_recharge_at,
            }
          : driver,
      );
    } catch {
      // the API error toast explains what went wrong
    } finally {
      setLoading(false);
    }
  }, [driver]);

  useEffect(() => {
    setWallet(driver);
    setTxns([]);
    setPayments([]);
    setTab("ledger");
    load();
  }, [driver, load, reloadKey]);

  const w = wallet;
  const state = w ? walletState(w, config) : null;
  const meta = state ? WALLET_STATE[state] : null;
  const stuck = payments.filter((p) => p.payment_status === "PAID" && p.wallet_credit_status !== "CREDITED").length;

  return (
    <Drawer open={!!driver} onClose={onClose} width="min(600px, 100vw)" closable={false} destroyOnHidden styles={{ header: { display: "none" }, body: { padding: 0 } }}>
      {w && meta && (
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <Avatar size={44} src={w.profile_pic_url ? getMediaUrl(w.profile_pic_url) : undefined}>
              {(w.full_name || "D").charAt(0).toUpperCase()}
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[15px] font-semibold text-gray-900 dark:text-white">{w.full_name || "Unnamed driver"}</p>
              <p className="m-0 truncate text-xs text-gray-500 dark:text-gray-400">{[w.t2d_id, w.phone_number].filter(Boolean).join(" · ") || w.driver_id}</p>
            </div>
            <Tooltip title="Refresh">
              <Button type="text" size="small" aria-label="Refresh" icon={<RefreshCw size={14} className={loading ? "animate-spin" : ""} />} onClick={load} />
            </Tooltip>
            <Button type="text" size="small" aria-label="Close" icon={<X size={16} />} onClick={onClose} />
          </div>

          <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
            <div className="vd-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="m-0 text-xs text-gray-500 dark:text-gray-400">Ride value available</p>
                  <p className={`m-0 text-[28px] font-semibold leading-tight tabular-nums ${state === "empty" ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"}`}>
                    {inr(w.available_balance)}
                  </p>
                  <p className="m-0 mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">{meta.explain(config)}</p>
                </div>
                <Badge tone={meta.tone} dot>
                  {meta.label}
                </Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {canAdjust && (
                  <Button type="primary" icon={<SlidersHorizontal size={14} />} onClick={() => onAdjust(w)}>
                    Adjust balance
                  </Button>
                )}
                {canSeeDrivers && (
                  <Button icon={<UserRound size={14} />} onClick={() => navigate("/drivers", { state: { openDriverDrawer: w.driver_id } })}>
                    Driver profile
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <MiniStat label="Credited" value={inr(w.total_credited)} tone="green" />
              <MiniStat label="Used" value={inr(w.total_deducted)} tone="gray" />
              <MiniStat label="Last recharge" value={w.last_recharge_at ? dayjs(w.last_recharge_at).format("D MMM YYYY") : "Never"} tone="gray" />
            </div>

            <SegmentedTabs<"ledger" | "payments">
              items={[
                { key: "ledger", label: "Wallet history", count: txns.length },
                { key: "payments", label: stuck ? `Recharges · ${stuck} not credited` : "Recharges", count: payments.length },
              ]}
              value={tab}
              onChange={setTab}
            />

            {loading && !txns.length && !payments.length ? (
              <div className="flex justify-center py-10">
                <Spin />
              </div>
            ) : tab === "ledger" ? (
              txns.length === 0 ? (
                <p className="rounded-xl border border-dashed border-gray-200 py-6 text-center text-[13px] text-gray-500 dark:border-gray-700 dark:text-gray-400">No wallet activity yet</p>
              ) : (
                <ul className="m-0 list-none divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100 p-0 dark:divide-gray-800 dark:border-gray-800">
                  {txns.map((t) => {
                    const down = isDown(t);
                    const reason = t.source === "ADMIN_ADJUSTMENT" ? String(t.metadata?.reason || "") : "";
                    const tripCode = t.trip_code || t.metadata?.trip_code;
                    return (
                      <li key={t.id} className="flex items-start gap-3 px-3 py-2.5">
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                            down ? "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-300" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                          }`}
                        >
                          {down ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">
                            {SOURCE_LABEL[t.source] || t.source}
                            {tripCode && (
                              <>
                                {" · "}
                                {canSeeTripLog ? (
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/trip-transactions?trip=${encodeURIComponent(tripCode)}`)}
                                    className="inline-flex items-center gap-0.5 border-0 bg-transparent p-0 font-mono text-[12px] text-brand-600 hover:underline dark:text-brand-300"
                                  >
                                    <Route size={11} /> {tripCode}
                                  </button>
                                ) : (
                                  <span className="font-mono text-[12px]">{tripCode}</span>
                                )}
                              </>
                            )}
                          </p>
                          {reason && <p className="m-0 text-[12px] text-gray-600 dark:text-gray-300">{reason}</p>}
                          <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">
                            {dayjs(t.created_at).format("D MMM YYYY, h:mm A")}
                            {t.actual_payment_amount != null && t.source === "RECHARGE" ? ` · paid ${inr(t.actual_payment_amount)}` : ""}
                            {t.status !== "COMPLETED" ? ` · ${t.status.toLowerCase()}` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className={`m-0 text-[13px] font-semibold tabular-nums ${down ? "text-gray-900 dark:text-white" : "text-emerald-600 dark:text-emerald-400"}`}>
                            {down ? "−" : "+"}
                            {inr(t.amount)}
                          </p>
                          <p className="m-0 text-[11px] tabular-nums text-gray-400">bal {inr(t.balance_after)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              <RechargePaymentList
                payments={payments}
                driver={{ name: w.full_name, t2dId: w.t2d_id, phone: w.phone_number }}
                searchKey={w.t2d_id || w.phone_number || null}
              />
            )}
            {tab === "ledger" && txns.length >= 50 && <p className="m-0 text-center text-[11px] text-gray-400">Showing the latest 50 entries</p>}
          </div>
        </div>
      )}
    </Drawer>
  );
};

export default RideWalletDrawer;
