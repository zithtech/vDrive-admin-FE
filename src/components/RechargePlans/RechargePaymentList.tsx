import React, { useMemo, useState } from "react";
import { Tooltip } from "antd";
import { AlertTriangle, ChevronRight, CreditCard } from "lucide-react";
import dayjs from "dayjs";
import { Link } from "react-router-dom";
import type { RideRechargePaymentRow } from "../../api/rideWalletApi";
import { Badge } from "../ui";
import PaymentDetail from "./PaymentDetail";
import { OUTCOME, inr, num, outcomeOf, totalCredited } from "./paymentUtils";

interface Props {
  payments: RideRechargePaymentRow[];
  /** Fills in who paid when the rows come from a single driver's wallet (they don't carry the name). */
  driver?: { name?: string | null; t2dId?: string | null; phone?: string | null };
  limit?: number;
  /** Search text for the "see all" link to the payments page. */
  searchKey?: string | null;
}

/** A driver's recharge attempts, with the same outcomes and details panel as the Recharge payments page. */
const RechargePaymentList: React.FC<Props> = ({ payments, driver, limit, searchKey }) => {
  const [open, setOpen] = useState<RideRechargePaymentRow | null>(null);

  const rows = useMemo(
    () =>
      payments.map((p) => ({
        ...p,
        driver_name: p.driver_name || driver?.name || undefined,
        t2d_id: p.t2d_id || driver?.t2dId || undefined,
        driver_phone: p.driver_phone || driver?.phone || undefined,
      })),
    [payments, driver],
  );
  const shown = limit ? rows.slice(0, limit) : rows;
  const stuck = rows.filter((p) => outcomeOf(p) === "stuck").length;
  const paidTotal = rows.filter((p) => p.payment_status === "PAID").reduce((s, p) => s + num(p.actual_payment_amount), 0);

  if (!rows.length) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center dark:border-gray-700">
        <CreditCard size={18} className="text-gray-300 dark:text-gray-600" />
        <p className="text-[13px] text-gray-500 dark:text-gray-400">No recharges yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {stuck > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          <AlertTriangle size={14} className="shrink-0" />
          {stuck} paid recharge{stuck === 1 ? "" : "s"} never reached the wallet — open {stuck === 1 ? "it" : "them"} to see what to do.
        </div>
      )}

      <ul className="m-0 list-none divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100 p-0 dark:divide-gray-800 dark:border-gray-800">
        {shown.map((p) => {
          const o = OUTCOME[outcomeOf(p)];
          const bonus = num(p.bonus_ride_value);
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setOpen(p)}
                className={`flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-3 py-2.5 text-left transition-colors hover:bg-gray-50 dark:hover:bg-white/[0.03] ${
                  o.tone === "red" && outcomeOf(p) === "stuck" ? "bg-red-50/50 dark:bg-red-500/[0.05]" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[13px] tabular-nums text-gray-900 dark:text-gray-100">
                    <span className="font-semibold">{inr(p.actual_payment_amount)}</span>
                    <span className="mx-1 text-gray-300 dark:text-gray-600">→</span>
                    {inr(totalCredited(p))} ride value
                    {bonus > 0 && <span className="ml-1 text-[11px] text-emerald-600 dark:text-emerald-400">(+{inr(bonus)} {p.promo_code})</span>}
                  </p>
                  <p className="m-0 truncate text-[11px] text-gray-500 dark:text-gray-400">
                    {p.plan_name ? `${p.plan_name} · ` : ""}
                    {dayjs(p.created_at).format("D MMM YYYY, h:mm A")}
                  </p>
                </div>
                <Tooltip title={p.failure_reason || o.hint}>
                  <span className="shrink-0">
                    <Badge tone={o.tone} dot>
                      {o.label}
                    </Badge>
                  </span>
                </Tooltip>
                <ChevronRight size={14} className="shrink-0 text-gray-300 dark:text-gray-600" />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between px-1 text-[11px] text-gray-500 dark:text-gray-400">
        <span>
          {rows.length} attempt{rows.length === 1 ? "" : "s"} · {inr(paidTotal)} paid
        </span>
        {(limit && rows.length > limit) || searchKey ? (
          <Link to={`/recharge-plans/payments${searchKey ? `?search=${encodeURIComponent(searchKey)}` : ""}`} className="text-brand-600 hover:underline dark:text-brand-300">
            {limit && rows.length > limit ? `See all ${rows.length}` : "Open in Recharge payments"}
          </Link>
        ) : null}
      </div>

      <PaymentDetail row={open} onClose={() => setOpen(null)} />
    </div>
  );
};

export default RechargePaymentList;
