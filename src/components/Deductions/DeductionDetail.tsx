import React from "react";
import { Button, Drawer, Tooltip } from "antd";
import { ArrowRight, Copy, ExternalLink, Route, UserRound, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { RideWalletTransactionRow } from "../../api/rideWalletApi";
import { useHasPermission } from "../../hooks/usePermission";
import { initialsOf } from "../../utils/initials";
import { messageApi } from "../../utilities/antdStaticHolder";
import { Badge, Field, SectionCard } from "../ui";
import { STATUS_TONE, adjustmentReason, inr, isDecrease, rideCharge, ruleLabel, statusLabel, when } from "./deductionUtils";

interface Props {
  row: RideWalletTransactionRow | null;
  onClose: () => void;
}

const DeductionDetail: React.FC<Props> = ({ row, onClose }) => {
  const navigate = useNavigate();
  const canSeeTripLog = useHasPermission("trip_transaction", "read");
  const canSeeDrivers = useHasPermission("drivers", "read");

  const isRide = row?.source === "COMPLETED_RIDE";
  const charge = row && isRide ? rideCharge(row) : null;
  const down = row ? isDecrease(row) : true;

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).then(() => messageApi.success("Copied"));
  };

  return (
    <Drawer
      open={!!row}
      onClose={onClose}
      width="min(460px, 100vw)"
      closable={false}
      destroyOnHidden
      styles={{ header: { display: "none" }, body: { padding: 0 } }}
    >
      {row && (
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <div className="min-w-0">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                {isRide ? "Ride charge" : down ? "Manual deduction" : "Manual top-up"}
              </p>
              <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${down ? "text-gray-900 dark:text-white" : "text-emerald-600 dark:text-emerald-400"}`}>
                {down ? "−" : "+"}
                {inr(row.amount)}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{when(row.created_at)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={STATUS_TONE[row.status] || "gray"} dot>
                {statusLabel(row.status)}
              </Badge>
              <Button type="text" size="small" icon={<X size={16} />} onClick={onClose} aria-label="Close" />
            </div>
          </div>

          <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
            {/* Driver */}
            <div className="vd-card flex items-center gap-3 p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                {initialsOf(row.driver_name || "?")}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{row.driver_name || "Unknown driver"}</p>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                  {[row.t2d_id, row.driver_phone].filter(Boolean).join(" · ") || row.driver_id}
                </p>
              </div>
              {canSeeDrivers && (
                <Button size="small" icon={<UserRound size={14} />} onClick={() => navigate("/drivers", { state: { openDriverDrawer: row.driver_id } })}>
                  Profile
                </Button>
              )}
            </div>

            {/* How the ride charge was worked out */}
            {charge && (
              <SectionCard title="How this was charged" bodyClassName="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Trip fare" value={charge.fare != null ? inr(charge.fare) : "—"} />
                  <Field label="Rule at the time" value={ruleLabel(charge.mode, charge.pct)} />
                  <Field label="Charge due" value={inr(charge.requested)} />
                  <Field label="Taken from wallet" value={inr(charge.deducted)} />
                </div>
                {charge.shortfall > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    The wallet didn't have enough. <span className="font-semibold">{inr(charge.shortfall)}</span> of this charge was not collected.
                  </div>
                )}
              </SectionCard>
            )}

            {/* Manual adjustment reason */}
            {!isRide && (
              <SectionCard title="Reason" bodyClassName="p-4">
                <p className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-200">{adjustmentReason(row)}</p>
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  {row.metadata?.admin_id ? "Made by an admin from the wallet screen." : "No admin recorded on this entry."}
                </p>
              </SectionCard>
            )}

            {/* Balance */}
            <SectionCard title="Wallet balance" bodyClassName="p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Before</p>
                  <p className="text-base font-semibold tabular-nums text-gray-900 dark:text-white">{inr(row.balance_before)}</p>
                </div>
                <ArrowRight size={16} className="text-gray-400" />
                <div className="text-right">
                  <p className="text-xs text-gray-500 dark:text-gray-400">After</p>
                  <p className={`text-base font-semibold tabular-nums ${Number(row.balance_after) <= 0 ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"}`}>
                    {inr(row.balance_after)}
                  </p>
                </div>
              </div>
              {Number(row.balance_after) <= 0 && (
                <p className="mt-2 text-xs text-red-600 dark:text-red-400">The wallet is empty — the driver needs to recharge before taking rides.</p>
              )}
            </SectionCard>

            {/* References */}
            <SectionCard title="References" bodyClassName="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Field label="Transaction" value={<span className="font-mono text-xs">{row.transaction_reference}</span>} />
                <Tooltip title="Copy">
                  <Button type="text" size="small" icon={<Copy size={14} />} onClick={() => copy(row.transaction_reference)} aria-label="Copy reference" />
                </Tooltip>
              </div>
              {charge?.tripCode && (
                <div className="flex items-center justify-between gap-2">
                  <Field label="Trip" value={<span className="font-mono text-xs">{charge.tripCode}</span>} />
                  {canSeeTripLog && (
                    <Button
                      size="small"
                      icon={<Route size={14} />}
                      onClick={() => navigate(`/trip-transactions?trip=${encodeURIComponent(charge.tripCode!)}`)}
                    >
                      Trip log <ExternalLink size={12} />
                    </Button>
                  )}
                </div>
              )}
              {row.description && <Field label="System note" value={row.description} />}
            </SectionCard>
          </div>
        </div>
      )}
    </Drawer>
  );
};

export default DeductionDetail;
