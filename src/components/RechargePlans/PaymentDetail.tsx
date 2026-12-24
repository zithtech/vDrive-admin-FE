import React from "react";
import { Button, Drawer, Tooltip } from "antd";
import { AlertTriangle, CheckCircle2, Copy, ShieldAlert, ShieldCheck, UserRound, X } from "lucide-react";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import type { RideRechargePaymentRow } from "../../api/rideWalletApi";
import { useHasPermission } from "../../hooks/usePermission";
import { messageApi } from "../../utilities/antdStaticHolder";
import { initialsOf } from "../../utils/initials";
import { Badge, SectionCard } from "../ui";
import { OUTCOME, inr, num, outcomeOf, totalCredited } from "./paymentUtils";

const when = (iso?: string | null) => (iso ? dayjs(iso).format("D MMM YYYY, h:mm:ss A") : "—");

const Ref = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="flex items-center justify-between gap-2">
    <div className="min-w-0">
      <p className="text-[11px] text-gray-500 dark:text-gray-400">{label}</p>
      <p className="truncate font-mono text-xs text-gray-900 dark:text-gray-100">{value || "—"}</p>
    </div>
    {value && (
      <Tooltip title="Copy">
        <Button
          type="text"
          size="small"
          aria-label={`Copy ${label}`}
          icon={<Copy size={13} />}
          onClick={() => navigator.clipboard?.writeText(value).then(() => messageApi.success("Copied"))}
        />
      </Tooltip>
    )}
  </div>
);

const PaymentDetail: React.FC<{ row: RideRechargePaymentRow | null; onClose: () => void }> = ({ row, onClose }) => {
  const navigate = useNavigate();
  const canSeeDrivers = useHasPermission("drivers", "read");
  const canAdjust = useHasPermission("recharge", "update");
  const outcome = row ? outcomeOf(row) : null;
  const meta = outcome ? OUTCOME[outcome] : null;
  const bonus = row ? num(row.bonus_ride_value) : 0;

  return (
    <Drawer open={!!row} onClose={onClose} width="min(460px, 100vw)" closable={false} destroyOnHidden styles={{ header: { display: "none" }, body: { padding: 0 } }}>
      {row && meta && (
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <div>
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{row.plan_name || "Recharge"}</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">{inr(row.actual_payment_amount)}</p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{when(row.created_at)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={meta.tone} dot>
                {meta.label}
              </Badge>
              <Button type="text" size="small" icon={<X size={16} />} onClick={onClose} aria-label="Close" />
            </div>
          </div>

          <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
            {outcome === "stuck" && (
              <div className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">The driver paid but their wallet wasn't topped up.</p>
                  <p className="mt-0.5">
                    Check the payment ID in Razorpay first. If it was captured, add {inr(totalCredited(row))} to their ride wallet on the Driver ride wallets page, with the order ID as the reason so it can be traced.
                  </p>
                  {canAdjust && (
                    <Button size="small" className="mt-2" onClick={() =>
                        navigate(
                          `/ride-wallet/wallets?${new URLSearchParams({
                            search: row.t2d_id || row.driver_phone || row.driver_name || "",
                            credit: String(totalCredited(row)),
                            reason: `Paid recharge not credited — Razorpay order ${row.gateway_order_id}`,
                          }).toString()}`,
                        )
                      }
                    >
                      Credit it from the ride wallet
                    </Button>
                  )}
                </div>
              </div>
            )}
            {row.failure_reason && outcome !== "stuck" && (
              <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-700 dark:bg-white/5 dark:text-gray-200">
                <span className="font-semibold">Reason: </span>
                {row.failure_reason}
              </div>
            )}

            <div className="vd-card flex items-center gap-3 p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                {initialsOf(row.driver_name || "?")}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{row.driver_name || "Unknown driver"}</p>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">{[row.t2d_id, row.driver_phone].filter(Boolean).join(" · ") || row.driver_id}</p>
              </div>
              {canSeeDrivers && (
                <Button size="small" icon={<UserRound size={14} />} onClick={() => navigate("/drivers", { state: { openDriverDrawer: row.driver_id } })}>
                  Profile
                </Button>
              )}
            </div>

            <SectionCard title="Money" bodyClassName="p-4">
              <dl className="space-y-2 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-gray-500 dark:text-gray-400">Driver paid</dt>
                  <dd className="font-semibold tabular-nums text-gray-900 dark:text-white">
                    {inr(row.actual_payment_amount)} <span className="font-normal text-gray-400">{row.currency}</span>
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500 dark:text-gray-400">Plan ride value · {Number(num(row.conversion_multiplier).toFixed(2))}x</dt>
                  <dd className="tabular-nums text-gray-900 dark:text-white">{inr(row.ride_value)}</dd>
                </div>
                {bonus > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-gray-500 dark:text-gray-400">
                      Offer bonus <span className="font-mono text-[11px]">{row.promo_code}</span>
                    </dt>
                    <dd className="tabular-nums text-emerald-600 dark:text-emerald-400">+{inr(bonus)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-gray-100 pt-2 dark:border-gray-800">
                  <dt className="font-medium text-gray-700 dark:text-gray-200">{outcome === "credited" ? "Added to wallet" : "Would be added"}</dt>
                  <dd className="font-semibold tabular-nums text-gray-900 dark:text-white">{inr(totalCredited(row))}</dd>
                </div>
              </dl>
            </SectionCard>

            <SectionCard title="Timeline" bodyClassName="p-4">
              <ol className="space-y-2.5 text-[13px]">
                <li className="flex gap-2.5">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-gray-400" />
                  <div>
                    <p className="text-gray-900 dark:text-white">Checkout opened</p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">{when(row.created_at)}</p>
                  </div>
                </li>
                <li className="flex gap-2.5">
                  <CheckCircle2 size={15} className={`mt-0.5 shrink-0 ${row.payment_status === "PAID" ? "text-emerald-500" : "text-gray-300 dark:text-gray-600"}`} />
                  <p className={row.payment_status === "PAID" ? "text-gray-900 dark:text-white" : "text-gray-400"}>
                    {row.payment_status === "PAID" ? "Payment received" : `Payment ${OUTCOME[outcome!].label.toLowerCase()}`}
                  </p>
                </li>
                <li className="flex gap-2.5">
                  <CheckCircle2 size={15} className={`mt-0.5 shrink-0 ${row.wallet_credit_status === "CREDITED" ? "text-emerald-500" : "text-gray-300 dark:text-gray-600"}`} />
                  <div>
                    <p className={row.wallet_credit_status === "CREDITED" ? "text-gray-900 dark:text-white" : "text-gray-400"}>
                      {row.wallet_credit_status === "CREDITED" ? "Wallet topped up" : row.wallet_credit_status === "FAILED" ? "Wallet credit failed" : "Wallet not topped up yet"}
                    </p>
                    {row.credited_at && <p className="text-[11px] text-gray-500 dark:text-gray-400">{when(row.credited_at)}</p>}
                  </div>
                </li>
              </ol>
            </SectionCard>

            <SectionCard title="Razorpay" bodyClassName="p-4 space-y-3">
              <Ref label="Order ID" value={row.gateway_order_id} />
              <Ref label="Payment ID" value={row.gateway_payment_id} />
              <div className="flex items-center gap-2 text-xs">
                {row.gateway_signature_verified ? (
                  <>
                    <ShieldCheck size={14} className="text-emerald-500" /> <span className="text-gray-700 dark:text-gray-200">Signature verified</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert size={14} className="text-gray-400" /> <span className="text-gray-500 dark:text-gray-400">Signature not verified</span>
                  </>
                )}
              </div>
            </SectionCard>
          </div>
        </div>
      )}
    </Drawer>
  );
};

export default PaymentDetail;
