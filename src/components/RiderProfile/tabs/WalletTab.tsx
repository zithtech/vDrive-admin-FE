import { useState } from "react";
import { Link } from "react-router-dom";
import { Pagination, Spin } from "antd";
import { ArrowDownLeft, ArrowUpRight, ArrowRight, Wallet } from "lucide-react";
import { getRiderWallet, type RiderPenalty, type RiderRefund } from "../../../api/riderProfileApi";
import { useHasPermission } from "../../../hooks/usePermission";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { Badge, EmptyState, MiniStat, SectionCard, type Tone } from "../../ui";
import InsightState from "../InsightState";
import { useInsight } from "../useInsight";
import { formatDateTime, inr, inrPaise, tripPath } from "../profileUtils";

const PAGE_SIZE = 15;

const REFUND_TONE: Record<string, Tone> = { PENDING: "amber", APPROVED: "sky", CREDITED: "green", FAILED: "red", REJECTED: "gray" };
const PENALTY_TONE: Record<string, Tone> = { APPROVED: "red", PARTIALLY_PAID: "amber", PAID: "green", WAIVED: "gray" };

const FinanceLink = ({ to, label }: { to: string; label: string }) => (
  <Link to={to} className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-600 dark:text-brand-300">
    {label} <ArrowRight size={12} />
  </Link>
);

const TripCode = ({ id, code, canSeeTrips }: { id: string | null; code: string | null; canSeeTrips: boolean }) =>
  code ? (
    canSeeTrips && id ? (
      <Link to={tripPath(id)} className="font-mono text-brand-600 dark:text-brand-300 hover:underline">
        {code}
      </Link>
    ) : (
      <span className="font-mono">{code}</span>
    )
  ) : null;

const PenaltyList = ({ rows, canSeeTrips }: { rows: RiderPenalty[]; canSeeTrips: boolean }) => (
  <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
    {rows.map((p) => (
      <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone={PENALTY_TONE[p.status] || "gray"}>{formatStatusLabel(p.status)}</Badge>
            <span className="text-[12px] text-gray-500 dark:text-gray-400">
              <TripCode id={p.trip_id} code={p.trip_code} canSeeTrips={canSeeTrips} /> · {formatDateTime(p.created_at)}
            </span>
          </div>
          {p.reason && <p className="m-0 mt-0.5 text-[12px] text-gray-500 dark:text-gray-400 truncate">{p.reason}</p>}
        </div>
        <div className="text-right shrink-0">
          <p className="m-0 font-semibold tabular-nums text-gray-900 dark:text-gray-50">{inrPaise(p.amount_paise)}</p>
          {p.outstanding_paise > 0 && p.outstanding_paise !== p.amount_paise && (
            <p className="m-0 text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">{inrPaise(p.outstanding_paise)} left</p>
          )}
        </div>
      </li>
    ))}
  </ul>
);

const RefundList = ({ rows, canSeeTrips }: { rows: RiderRefund[]; canSeeTrips: boolean }) => (
  <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
    {rows.map((r) => (
      <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone={REFUND_TONE[r.status] || "gray"}>{formatStatusLabel(r.status)}</Badge>
            <span className="text-[12px] text-gray-500 dark:text-gray-400">
              <TripCode id={r.trip_id} code={r.trip_code} canSeeTrips={canSeeTrips} /> · {formatDateTime(r.created_at)}
            </span>
          </div>
          {(r.failure_reason || r.reason) && (
            <p className={`m-0 mt-0.5 text-[12px] truncate ${r.failure_reason ? "text-rose-600 dark:text-rose-400" : "text-gray-500 dark:text-gray-400"}`}>
              {r.failure_reason || r.reason}
            </p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="m-0 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{inrPaise(r.refund_paise)}</p>
          {r.charge_paise > 0 && <p className="m-0 text-[11px] text-gray-400 tabular-nums">{inrPaise(r.charge_paise)} kept</p>}
        </div>
      </li>
    ))}
  </ul>
);

const WalletTab = ({ riderId }: { riderId: string }) => {
  const canSeeTrips = useHasPermission("trips", "read");
  const canSeeFinance = useHasPermission("finance", "read");
  const [page, setPage] = useState(1);
  const { data, loading, failed, retry } = useInsight(`${riderId}:${page}`, (signal) =>
    getRiderWallet(riderId, { page, limit: PAGE_SIZE }, signal),
  );

  return (
    <InsightState loading={loading} failed={failed} hasData={!!data} icon={<Wallet size={20} />} what="the wallet" onRetry={retry}>
      {() => {
        const w = data!;
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MiniStat label="Balance" value={inr(w.balance, 2)} tone={w.balance < 0 ? "red" : "brand"} />
              <MiniStat label="Topped up" value={inr(w.totals.topped_up)} tone="green" />
              <MiniStat label="Paid from wallet" value={inr(w.totals.spent)} />
              <MiniStat label="Refunded" value={inr(w.totals.refunded)} />
            </div>

            {(w.outstanding_paise > 0 || w.has_unpaid_penalty) && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-500/10 dark:border-rose-500/25 px-4 py-3 flex items-center justify-between gap-3">
                <p className="m-0 text-[13px] text-rose-800 dark:text-rose-300">
                  {w.outstanding_paise > 0 ? (
                    <>
                      Owes <strong>{inrPaise(w.outstanding_paise)}</strong> in cancellation penalties.
                    </>
                  ) : (
                    "Marked as having an unpaid penalty."
                  )}{" "}
                  They can't book until it's paid or waived.
                </p>
                {canSeeFinance && <FinanceLink to="/finance/penalties" label="Penalties" />}
              </div>
            )}

            {w.auto_reload && (
              <p className="m-0 text-[13px] text-gray-500 dark:text-gray-400">
                Auto top-up is <strong className="text-gray-800 dark:text-gray-200">{w.auto_reload.enabled ? "on" : "off"}</strong>
                {w.auto_reload.enabled && w.auto_reload.reload_amount
                  ? `: adds ${inr(w.auto_reload.reload_amount)} when the balance falls below ${inr(w.auto_reload.threshold_amount)}.`
                  : "."}
              </p>
            )}

            {w.penalties.length > 0 && (
              <SectionCard title="Penalties" description="Latest 25" bodyClassName="" action={canSeeFinance && <FinanceLink to="/finance/penalties" label="Open in Finance" />}>
                <PenaltyList rows={w.penalties} canSeeTrips={canSeeTrips} />
              </SectionCard>
            )}
            {w.refunds.length > 0 && (
              <SectionCard title="Refunds" description="Latest 25" bodyClassName="" action={canSeeFinance && <FinanceLink to="/finance/refunds" label="Open in Finance" />}>
                <RefundList rows={w.refunds} canSeeTrips={canSeeTrips} />
              </SectionCard>
            )}

            <SectionCard title="Wallet transactions" description="Newest first" bodyClassName="">
              <div className={`relative ${loading ? "opacity-60" : ""}`}>
                {loading && (
                  <div className="absolute inset-0 flex items-center justify-center z-10">
                    <Spin />
                  </div>
                )}
                {w.transactions.length === 0 ? (
                  <EmptyState icon={<Wallet size={20} />} title="No wallet activity" description="This rider hasn't topped up or paid from the wallet." />
                ) : (
                  <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                    {w.transactions.map((t) => {
                      const credit = t.direction === "credit";
                      const failedTxn = t.status && !["COMPLETED", "SUCCESS", "CREDITED"].includes(t.status.toUpperCase());
                      return (
                        <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center ${credit ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"}`}
                            >
                              {credit ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                            </span>
                            <div className="min-w-0">
                              <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">
                                {t.description || formatStatusLabel(t.transaction_type)}
                              </p>
                              <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
                                {formatDateTime(t.created_at)}
                                {t.trip_code && (
                                  <>
                                    {" · "}
                                    <TripCode id={t.ride_id} code={t.trip_code} canSeeTrips={canSeeTrips} />
                                  </>
                                )}
                                {failedTxn && <span className="text-rose-600 dark:text-rose-400"> · {formatStatusLabel(t.status!)}</span>}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className={`m-0 text-[14px] font-semibold tabular-nums ${failedTxn ? "text-gray-400 line-through" : credit ? "text-emerald-600 dark:text-emerald-400" : "text-gray-900 dark:text-gray-50"}`}>
                              {credit ? "+" : "−"}
                              {inr(t.amount, 2)}
                            </p>
                            {t.balance_after !== null && <p className="m-0 text-[11px] text-gray-400 tabular-nums">Balance {inr(t.balance_after, 2)}</p>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              {w.pagination.total > PAGE_SIZE && (
                <div className="flex justify-end px-4 py-3 border-t border-gray-100 dark:border-gray-800">
                  <Pagination size="small" current={page} pageSize={PAGE_SIZE} total={w.pagination.total} onChange={setPage} showSizeChanger={false} />
                </div>
              )}
            </SectionCard>
          </div>
        );
      }}
    </InsightState>
  );
};

export default WalletTab;
