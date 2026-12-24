import React, { useCallback, useEffect, useState } from "react";
import { Alert, Avatar, Button, Drawer, Empty, Spin, Tooltip } from "antd";
import dayjs from "dayjs";
import { ArrowDownRight, ArrowUpRight, Minus, Plus, RefreshCw, ShieldCheck, X } from "lucide-react";
import { Badge, MiniStat, SegmentedTabs } from "../ui";
import { useHasPermission } from "../../hooks/usePermission";
import { getMediaUrl } from "../DriverDetails/DriverDetails";
import { mainWalletApi, type AdjustmentType, type DriverMainWallet } from "../../api/mainWalletApi";
import AdjustWalletModal from "./AdjustWalletModal";
import { inr } from "./walletFormat";

const when = (v?: string | null) => (v ? dayjs(v).format("DD MMM YYYY, hh:mm A") : "—");
const REASON_LABEL: Record<string, string> = {
  COMPENSATION: "Compensation",
  REFUND: "Refund",
  PAYMENT_ISSUE: "Payment issue",
  PROMOTION: "Bonus / promotion",
  CORRECTION: "Correction",
  OTHER: "Other",
};

interface Props {
  driverId: string | null;
  onClose: () => void;
  /** Lets the page refresh its list/KPIs after money moved. */
  onChanged: () => void;
  /** Opens the page's Transactions tab filtered to this driver. */
  onShowAllTransactions?: (driverId: string, name: string) => void;
}

const Amount = ({ value }: { value: number | string }) => {
  const credit = Number(value) >= 0;
  return (
    <span
      className={`tabular-nums font-semibold inline-flex items-center gap-0.5 ${
        credit ? "text-emerald-600 dark:text-emerald-400" : "text-gray-900 dark:text-gray-100"
      }`}
    >
      {credit ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {credit ? "+" : "−"}
      {inr(Math.abs(Number(value)))}
    </span>
  );
};

/** One driver's main wallet: balance, totals, history, admin adjustments, and Add money / Deduct. */
const DriverWalletDrawer: React.FC<Props> = ({ driverId, onClose, onChanged, onShowAllTransactions }) => {
  const canManage = useHasPermission("recharge", "manage");
  const [data, setData] = useState<DriverMainWallet | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"history" | "adjustments">("history");
  const [adjust, setAdjust] = useState<AdjustmentType | null>(null);

  const load = useCallback(async () => {
    if (!driverId) return;
    setLoading(true);
    try {
      setData(await mainWalletApi.driver(driverId));
    } catch {
      // interceptor shows the error
    } finally {
      setLoading(false);
    }
  }, [driverId]);

  useEffect(() => {
    setData(null);
    setTab("history");
    load();
  }, [load]);

  const d = data?.driver;
  const t = data?.totals;
  const balance = Number(d?.balance ?? 0);

  return (
    <Drawer
      open={!!driverId}
      onClose={onClose}
      width="min(560px, 100vw)"
      closable={false}
      styles={{ header: { display: "none" }, body: { padding: 0 } }}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-gray-100 bg-white px-5 py-3.5 dark:border-gray-800 dark:bg-[#111827]">
        <p className="m-0 text-[15px] font-semibold text-gray-900 dark:text-white">Main wallet</p>
        <div className="flex items-center gap-1">
          <Tooltip title="Refresh">
            <Button size="small" type="text" aria-label="Refresh" icon={<RefreshCw size={14} className={loading ? "animate-spin" : ""} />} onClick={load} />
          </Tooltip>
          <Button size="small" type="text" aria-label="Close" icon={<X size={16} />} onClick={onClose} />
        </div>
      </div>
      {!data ? (
        <div className="flex justify-center py-16">
          <Spin />
        </div>
      ) : (
        <div className="space-y-4 p-5">
          {/* Driver + balance */}
          <div className="flex items-center gap-3">
            <Avatar size={44} src={d?.profile_pic_url ? getMediaUrl(d.profile_pic_url) : undefined}>
              {(d?.full_name || "D").charAt(0).toUpperCase()}
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50 truncate">{d?.full_name || "Driver"}</p>
              <p className="m-0 text-[12px] text-gray-500 truncate">{[d?.t2d_id, d?.phone_number, d?.email].filter(Boolean).join(" · ")}</p>
            </div>
            {d?.driver_status && <Badge tone="gray">{d.driver_status.replace(/[_-]+/g, " ").toLowerCase()}</Badge>}
          </div>

          <div className="rounded-xl bg-gradient-to-br from-brand-600 to-brand-700 text-white p-4">
            <p className="m-0 text-[12px] opacity-80">Available balance</p>
            <p className="m-0 text-[28px] font-semibold tabular-nums leading-tight">{inr(balance)}</p>
            <p className="m-0 text-[11.5px] opacity-70">Last activity {when(d?.last_activity_at)}</p>
            {canManage && (
              <div className="flex gap-2 mt-3">
                <Button icon={<Plus size={14} />} onClick={() => setAdjust("CREDIT")}>
                  Add money
                </Button>
                <Button ghost icon={<Minus size={14} />} disabled={balance <= 0} onClick={() => setAdjust("DEBIT")}>
                  Deduct
                </Button>
              </div>
            )}
          </div>

          {!canManage && (
            <p className="m-0 text-[12px] text-gray-500 flex items-center gap-1.5">
              <ShieldCheck size={13} /> Adding or deducting money needs “Ride wallet &amp; plans → Manage” on your role.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Total added" value={inr(t?.total_added)} tone="green" />
            <MiniStat label="Total spent" value={inr(t?.total_spent)} tone="gray" />
            <MiniStat label="Added by admins" value={inr(t?.admin_added)} tone="sky" />
            <MiniStat label="Deducted by admins" value={inr(t?.admin_deducted)} tone="gray" />
          </div>

          <SegmentedTabs<"history" | "adjustments">
            items={[
              { key: "history", label: "Wallet history", count: t?.transaction_count },
              { key: "adjustments", label: "Admin adjustments", count: data.adjustments.length },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === "history" ? (
            data.transactions.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No wallet activity yet" />
            ) : (
              <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                {data.transactions.map((x) => (
                  <li key={x.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100 truncate">{x.description || x.transaction_type || "Transaction"}</p>
                      <p className="m-0 text-[11.5px] text-gray-500">
                        {when(x.created_at)}
                        {x.reference_id ? ` · ${x.reference_id}` : ""}
                      </p>
                    </div>
                    <Amount value={x.amount} />
                  </li>
                ))}
                {onShowAllTransactions && d && (t?.transaction_count ?? 0) > data.transactions.length && (
                  <li className="pt-2.5">
                    <Button size="small" type="link" className="!px-0" onClick={() => onShowAllTransactions(d.driver_id, d.full_name || "Driver")}>
                      See all {t?.transaction_count} transactions
                    </Button>
                  </li>
                )}
              </ul>
            )
          ) : !data.adjustments_available ? (
            <Alert
              type="info"
              showIcon
              message="Admin top-ups aren't switched on yet"
              description="A developer needs to finish the wallet set-up (migration 20261223000003_main_wallet_adjustments.sql) before money can be added or deducted here."
            />
          ) : data.adjustments.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No admin adjustments for this driver" />
          ) : (
            <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
              {data.adjustments.map((a) => (
                <li key={a.id} className="py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">
                        <Badge tone={a.adjustment_type === "CREDIT" ? "green" : "gray"}>{a.adjustment_type === "CREDIT" ? "Added" : "Deducted"}</Badge>{" "}
                        {REASON_LABEL[a.reason_code] ?? a.reason_code}
                      </p>
                      <p className="m-0 mt-1 text-[12.5px] text-gray-600 dark:text-gray-300 whitespace-pre-wrap break-words">{a.note}</p>
                      <p className="m-0 mt-0.5 text-[11.5px] text-gray-500">
                        {a.admin_name || "Admin"} · {when(a.created_at)} · {inr(a.balance_before)} → {inr(a.balance_after)} · {a.reference_id}
                      </p>
                    </div>
                    <Amount value={a.adjustment_type === "CREDIT" ? a.amount : -Number(a.amount)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <AdjustWalletModal
        open={!!adjust}
        initialType={adjust ?? "CREDIT"}
        driver={d ? { id: d.driver_id, name: d.full_name || "Driver", t2dId: d.t2d_id, balance } : null}
        onClose={() => setAdjust(null)}
        onDone={() => {
          setAdjust(null);
          setTab("adjustments");
          load();
          onChanged();
        }}
      />
    </Drawer>
  );
};

export default DriverWalletDrawer;
