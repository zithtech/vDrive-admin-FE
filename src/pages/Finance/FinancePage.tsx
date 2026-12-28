import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Tooltip } from "antd";
import { AlertTriangle, BadgeIndianRupee, Ban, CarFront, Plus, RefreshCw, ShieldAlert, Undo2, UserX, Wallet } from "lucide-react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { PageHeader, StatCard } from "../../components/ui";
import { financeApi, type FinanceConfig, type FinanceSummary } from "../../api/financeApi";
import { useAppSelector } from "../../store/hooks";
import { rs } from "../../components/Finance/labels";
import PenaltyDrawer from "../../components/Finance/PenaltyDrawer";
import RefundModal from "../../components/Finance/RefundModal";
import PenaltiesPanel from "./PenaltiesPanel";
import RefundsPanel from "./RefundsPanel";
import CancellationsPanel from "./CancellationsPanel";
import AuditPanel from "./AuditPanel";
import SettingsPanel from "./SettingsPanel";

const FINANCE_TABS = [
  { key: "review", label: "Review queue" },
  { key: "penalties", label: "Penalties" },
  { key: "refunds", label: "Refunds" },
  { key: "cancellations", label: "Cancellations" },
  { key: "settings", label: "Settings & policy" },
  { key: "audit", label: "Audit log" },
] as const;
type TabKey = (typeof FINANCE_TABS)[number]["key"];

/** finance.read / update / manage / configure for the signed-in admin (super admin: all). */
const useFinancePerms = () => {
  const user = useAppSelector((s) => s.auth.currentUser);
  const p = (user?.permissions as Record<string, Record<string, boolean>> | undefined)?.finance || {};
  const all = user?.role === "super_admin";
  return { update: all || !!p.update, manage: all || !!p.manage, configure: all || !!p.configure };
};

const MODE_NOTE: Record<FinanceConfig["enforcement_mode"], { type: "info" | "warning"; text: string } | null> = {
  OFF: { type: "warning", text: "Cancellation charges are off: cancellations are not looked at and nobody is charged." },
  SHADOW: { type: "info", text: "Record-only mode: fees are worked out under Cancellations, but nobody is charged or blocked yet." },
  ENFORCE: null,
};

/**
 * Finance: cancellation penalties (review, waive, reverse), refunds into wallets,
 * every cancellation with the policy's decision, settings and the audit log.
 */
const FinancePage: React.FC = () => {
  const { tab } = useParams<{ tab: TabKey }>();
  const navigate = useNavigate();
  const perms = useFinancePerms();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [mode, setMode] = useState<FinanceConfig["enforcement_mode"] | null>(null);
  const [openPenalty, setOpenPenalty] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadSummary = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([financeApi.summary(), financeApi.config()]);
      setSummary(s);
      setMode(c.config.enforcement_mode);
    } catch {
      // interceptor shows the error
    }
  }, []);
  useEffect(() => {
    loadSummary();
  }, [loadSummary, refreshKey]);

  const changed = () => setRefreshKey((k) => k + 1);
  if (!FINANCE_TABS.some((t) => t.key === tab)) return <Navigate to="/finance/review" replace />;
  const note = mode ? MODE_NOTE[mode] : null;
  const counts: Partial<Record<TabKey, number>> = {
    review: summary?.penalties_pending_review,
    refunds: summary?.refunds_pending,
  };

  return (
    <div className="vd-page">
      <PageHeader
        title="Finance"
        description="Cancellation penalties, refunds to wallets, and the cancellation policy"
        icon={<BadgeIndianRupee size={20} />}
        actions={
          <>
            {perms.manage && (
              <Button type="primary" icon={<Plus size={14} />} onClick={() => setRefundOpen(true)}>
                New refund
              </Button>
            )}
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} />} onClick={changed} />
            </Tooltip>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        {note && (
          <Alert
            type={note.type}
            showIcon
            message={note.text}
            action={
              perms.configure && tab !== "settings" ? (
                <Link to="/finance/settings" className="text-[12px]">
                  Settings
                </Link>
              ) : undefined
            }
          />
        )}

        <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Needs review"
            value={summary?.penalties_pending_review ?? "—"}
            icon={<AlertTriangle size={17} />}
            tone={summary && summary.penalties_pending_review > 0 ? "amber" : "gray"}
            hint="Penalties waiting for an admin"
            loading={!summary}
          />
          <StatCard
            label="Customers owe"
            value={rs(summary?.customer_outstanding_paise)}
            icon={<UserX size={17} />}
            tone="red"
            hint={summary ? `${summary.customers_blocked} can't book` : undefined}
            loading={!summary}
          />
          <StatCard
            label="Drivers owe"
            value={rs(summary?.driver_outstanding_paise)}
            icon={<CarFront size={17} />}
            tone="red"
            hint={summary ? `${summary.drivers_blocked} can't take rides` : undefined}
            loading={!summary}
          />
          <StatCard
            label="Refunds waiting"
            value={summary?.refunds_pending ?? "—"}
            icon={<Undo2 size={17} />}
            tone={summary && summary.refunds_pending > 0 ? "amber" : "gray"}
            hint={summary ? `${rs(summary.refunds_pending_paise)} to approve` : undefined}
            loading={!summary}
          />
          <StatCard
            label="Collected this month"
            value={rs(summary?.penalties_collected_this_month_paise)}
            icon={<Wallet size={17} />}
            tone="green"
            hint={summary ? `${rs(summary.penalties_waived_this_month_paise)} waived` : undefined}
            loading={!summary}
          />
          <StatCard
            label="Paid to drivers this month"
            value={rs(summary?.driver_compensation_this_month_paise)}
            icon={<ShieldAlert size={17} />}
            tone="sky"
            hint={summary ? `Refunded ${rs(summary.refunded_this_month_paise)}` : undefined}
            loading={!summary}
          />
        </div>

        <section className="vd-card flex min-h-[460px] flex-1 flex-col overflow-hidden">
          <div className="no-scrollbar flex shrink-0 gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Finance views">
            {FINANCE_TABS.map((t) => {
              const on = tab === t.key;
              const count = counts[t.key];
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => navigate(`/finance/${t.key}`)}
                  className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                    on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  {t.label}
                  {!!count && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold tabular-nums text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      {count}
                    </span>
                  )}
                  {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                </button>
              );
            })}
          </div>

          {tab === "review" && <PenaltiesPanel key="review" initialStatus="PENDING_REVIEW" onOpen={setOpenPenalty} refreshKey={refreshKey} />}
          {tab === "penalties" && <PenaltiesPanel key="all" initialStatus="OUTSTANDING" onOpen={setOpenPenalty} refreshKey={refreshKey} />}
          {tab === "refunds" && <RefundsPanel perms={perms} refreshKey={refreshKey} onChanged={changed} />}
          {tab === "cancellations" && <CancellationsPanel onOpenPenalty={setOpenPenalty} refreshKey={refreshKey} />}
          {tab === "settings" && <SettingsPanel canConfigure={perms.configure} onChanged={changed} />}
          {tab === "audit" && <AuditPanel refreshKey={refreshKey} />}
        </section>

        <p className="m-0 -mt-1 flex shrink-0 items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400">
          <Ban size={12} /> Penalties are paid only from the wallet, and refunds only go into a wallet. Separate from the{" "}
          <Link to="/ride-wallet/wallets" className="text-brand-600 hover:underline dark:text-brand-300">
            ride wallet
          </Link>
          .
        </p>
      </div>

      <PenaltyDrawer penaltyId={openPenalty} perms={perms} onClose={() => setOpenPenalty(null)} onChanged={changed} />
      <RefundModal
        open={refundOpen}
        canApprove={perms.manage}
        onClose={() => setRefundOpen(false)}
        onDone={() => {
          setRefundOpen(false);
          changed();
        }}
      />
    </div>
  );
};

export default FinancePage;
