import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Pagination, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Download, Lock, MinusCircle, ReceiptText, RefreshCw, Settings2, Wallet, WalletCards, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import axiosIns from "../api/axios";
import type { RideWalletConfig, RideWalletKpis, RideWalletTransactionRow } from "../api/rideWalletApi";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { initialsOf } from "../utils/initials";
import { Badge, EmptyState, PageHeader, SearchInput, StatCard } from "../components/ui";
import DeductionDetail from "../components/Deductions/DeductionDetail";
import ManualDeductionModal from "../components/Deductions/ManualDeductionModal";
import {
  STATUS_TONE,
  VIEW_QUERY,
  adjustmentReason,
  configRule,
  inr,
  isDecrease,
  num,
  rideCharge,
  statusLabel,
  when,
  whenShort,
  type DeductionView,
} from "../components/Deductions/deductionUtils";

const PAGE_MAX = 100; // the ledger endpoint caps each page at 100 rows

type Ledger = { data: RideWalletTransactionRow[]; total: number };

const fetchLedger = async (view: DeductionView, page: number, limit: number, search: string): Promise<Ledger> => {
  const res = await axiosIns.get("/api/ride-wallet/transactions", {
    params: { page, limit, search: search || undefined, ...VIEW_QUERY[view] },
    silent: true,
  } as Parameters<typeof axiosIns.get>[1]);
  return { data: res.data?.data?.data || [], total: res.data?.data?.total || 0 };
};

const DriverCell = ({ r }: { r: RideWalletTransactionRow }) => (
  <div className="flex min-w-0 items-center gap-2.5">
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-semibold text-gray-600 dark:bg-white/5 dark:text-gray-300">
      {initialsOf(r.driver_name || "?")}
    </div>
    <div className="min-w-0">
      <p className="truncate text-[13px] font-medium text-gray-900 dark:text-gray-100">{r.driver_name || "Unknown driver"}</p>
      <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">{r.t2d_id || r.driver_phone || "—"}</p>
    </div>
  </div>
);

const BalanceCell = ({ r }: { r: RideWalletTransactionRow }) => {
  const empty = num(r.balance_after) <= 0;
  return (
    <div className="text-right">
      <p className={`text-[13px] font-medium tabular-nums ${empty ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-gray-100"}`}>{inr(r.balance_after)}</p>
      <p className="text-[11px] tabular-nums text-gray-400">from {inr(r.balance_before)}</p>
    </div>
  );
};

const Deductions: React.FC = () => {
  const navigate = useNavigate();
  const canRead = useHasPermission("recharge", "read");
  const canAdjust = useHasPermission("recharge", "update");

  const [view, setView] = useState<DeductionView>("rides");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [rows, setRows] = useState<RideWalletTransactionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<DeductionView, number | null>>({ rides: null, manual: null });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<"forbidden" | "error" | null>(null);

  const [kpis, setKpis] = useState<RideWalletKpis | null>(null);
  const [config, setConfig] = useState<RideWalletConfig | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  const [selected, setSelected] = useState<RideWalletTransactionRow | null>(null);
  const [deductOpen, setDeductOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  // Wallet totals + the current charging rule.
  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await axiosIns.get("/api/ride-wallet/wallets", { params: { page: 1, limit: 1 }, silent: true } as Parameters<typeof axiosIns.get>[1]);
      setKpis(res.data?.data?.kpis || null);
      setConfig(res.data?.data?.config || null);
    } catch {
      setKpis(null);
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  // Count for the tab we're not looking at (the open tab's count comes with its rows).
  const loadOtherCount = useCallback(async (other: DeductionView, q: string) => {
    try {
      const res = await fetchLedger(other, 1, 1, q);
      setCounts((c) => ({ ...c, [other]: res.total }));
    } catch {
      setCounts((c) => ({ ...c, [other]: null }));
    }
  }, []);

  useEffect(() => {
    if (!canRead) return;
    loadSummary();
  }, [canRead, loadSummary, reloadKey]);

  useEffect(() => {
    if (!canRead) return;
    let cancelled = false;
    setLoading(true);
    fetchLedger(view, page, pageSize, debounced)
      .then((res) => {
        if (cancelled) return;
        setRows(res.data);
        setTotal(res.total);
        setCounts((c) => ({ ...c, [view]: res.total }));
        setFailed(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setRows([]);
        setTotal(0);
        setFailed(err?.response?.status === 403 ? "forbidden" : "error");
      })
      .finally(() => !cancelled && setLoading(false));
    loadOtherCount(view === "rides" ? "manual" : "rides", debounced);
    return () => {
      cancelled = true;
    };
  }, [canRead, view, page, pageSize, debounced, reloadKey, loadOtherCount]);

  const refresh = () => setReloadKey((k) => k + 1);

  // Shortfalls on the page being viewed (the server doesn't total these).
  const pageShortfall = useMemo(
    () => (view === "rides" ? rows.reduce((s, r) => s + rideCharge(r).shortfall, 0) : 0),
    [rows, view],
  );

  const exportExcel = async () => {
    setExporting(true);
    try {
      const all: RideWalletTransactionRow[] = [];
      const pages = Math.min(Math.ceil(total / PAGE_MAX), 50);
      for (let p = 1; p <= pages; p++) {
        const res = await fetchLedger(view, p, PAGE_MAX, debounced);
        all.push(...res.data);
        if (res.data.length < PAGE_MAX) break;
      }
      const sheet = all.map((t) => {
        const base = {
          Date: dayjs(t.created_at).format("YYYY-MM-DD HH:mm"),
          Driver: t.driver_name || t.driver_id,
          "T2D ID": t.t2d_id || "",
          Phone: t.driver_phone || "",
        };
        if (view === "rides") {
          const c = rideCharge(t);
          return {
            ...base,
            Trip: c.tripCode || "",
            "Trip fare": c.fare ?? "",
            "Charge due": c.requested,
            Deducted: c.deducted,
            "Not collected": c.shortfall,
            "Balance before": num(t.balance_before),
            "Balance after": num(t.balance_after),
            Status: statusLabel(t.status),
            Reference: t.transaction_reference,
          };
        }
        return {
          ...base,
          Direction: isDecrease(t) ? "Deducted" : "Added",
          Amount: num(t.amount) * (isDecrease(t) ? -1 : 1),
          Reason: adjustmentReason(t),
          "Balance before": num(t.balance_before),
          "Balance after": num(t.balance_after),
          Reference: t.transaction_reference,
        };
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet), view === "rides" ? "Ride charges" : "Manual adjustments");
      XLSX.writeFile(wb, `Deductions_${view === "rides" ? "rides" : "manual"}_${dayjs().format("YYYY-MM-DD")}.xlsx`);
      messageApi.success(`Downloaded ${all.length} ${all.length === 1 ? "entry" : "entries"}${total > all.length ? ` (first ${all.length} of ${total})` : ""}`);
    } catch {
      messageApi.error("Couldn't build the download. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const rideColumns: ColumnsType<RideWalletTransactionRow> = [
    {
      title: "When",
      key: "when",
      width: 150,
      render: (_, r) => (
        <Tooltip title={when(r.created_at)}>
          <span className="text-[13px] text-gray-700 dark:text-gray-300">{whenShort(r.created_at)}</span>
        </Tooltip>
      ),
    },
    { title: "Driver", key: "driver", width: 230, render: (_, r) => <DriverCell r={r} /> },
    {
      title: "Trip",
      key: "trip",
      width: 150,
      render: (_, r) => {
        const c = rideCharge(r);
        return (
          <div className="min-w-0">
            <p className="truncate font-mono text-[12px] text-gray-800 dark:text-gray-200">{c.tripCode || "—"}</p>
            <p className="text-[11px] tabular-nums text-gray-500 dark:text-gray-400">{c.fare != null ? `${inr(c.fare)} fare` : ""}</p>
          </div>
        );
      },
    },
    {
      title: "Charged",
      key: "charged",
      width: 190,
      render: (_, r) => {
        const c = rideCharge(r);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] font-semibold tabular-nums text-gray-900 dark:text-white">{inr(c.deducted)}</span>
            {c.shortfall > 0 && (
              <Tooltip title={`Charge due was ${inr(c.requested)} — the wallet only had ${inr(c.deducted)}`}>
                <span>
                  <Badge tone="amber">{inr(c.shortfall)} short</Badge>
                </span>
              </Tooltip>
            )}
            {r.status !== "COMPLETED" && <Badge tone={STATUS_TONE[r.status] || "gray"}>{statusLabel(r.status)}</Badge>}
          </div>
        );
      },
    },
    { title: <span className="block text-right">Wallet after</span>, key: "bal", width: 140, render: (_, r) => <BalanceCell r={r} /> },
  ];

  const manualColumns: ColumnsType<RideWalletTransactionRow> = [
    rideColumns[0],
    rideColumns[1],
    {
      title: "Change",
      key: "change",
      width: 140,
      render: (_, r) => {
        const down = isDecrease(r);
        return (
          <span className={`inline-flex items-center gap-1 text-[13px] font-semibold tabular-nums ${down ? "text-gray-900 dark:text-white" : "text-emerald-600 dark:text-emerald-400"}`}>
            {down ? <ArrowDownRight size={14} className="text-red-500" /> : <ArrowUpRight size={14} />}
            {down ? "−" : "+"}
            {inr(r.amount)}
          </span>
        );
      },
    },
    {
      title: "Reason",
      key: "reason",
      render: (_, r) => <p className="line-clamp-2 text-[13px] text-gray-700 dark:text-gray-300">{adjustmentReason(r)}</p>,
    },
    { title: <span className="block text-right">Wallet after</span>, key: "bal", width: 140, render: (_, r) => <BalanceCell r={r} /> },
  ];

  if (!canRead || failed === "forbidden") {
    return (
      <div className="vd-page">
        <PageHeader title="Deductions" description="Money taken from drivers' ride wallets" icon={<MinusCircle size={20} />} />
        <div className="flex flex-1 items-center justify-center px-4 pb-6">
          <EmptyState
            icon={<Lock size={20} />}
            title="You can't see wallet records"
            description="Deductions come from the drivers' ride wallets. Ask a super admin to give your role read access to “Ride wallet & plans”."
          />
        </div>
      </div>
    );
  }

  const tabs: { key: DeductionView; label: string; hint: string }[] = [
    { key: "rides", label: "Ride charges", hint: "Taken automatically when a ride finishes" },
    { key: "manual", label: "Manual adjustments", hint: "Made by admins, in either direction" },
  ];

  const lowCount = kpis?.low_balance_drivers_count ?? 0;
  const zeroCount = kpis?.zero_balance_drivers_count ?? 0;

  return (
    <div className="vd-page">
      <PageHeader
        title="Deductions"
        description="Money taken from drivers' ride wallets — per ride and by admins"
        icon={<MinusCircle size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={refresh} />
            </Tooltip>
            <Tooltip title={total ? `Download the ${total > 5000 ? "first 5,000" : total} entries in this list` : "Nothing to export"}>
              <Button icon={<Download size={15} />} disabled={!total} loading={exporting} onClick={exportExcel}>
                Export
              </Button>
            </Tooltip>
            {canAdjust && (
              <Button type="primary" icon={<MinusCircle size={15} />} onClick={() => setDeductOpen(true)}>
                Deduct from a driver
              </Button>
            )}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        {/* Stats */}
        <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard
            label="Deducted so far"
            value={kpis ? inr(kpis.total_ride_value_deducted, 0) : "—"}
            icon={<ReceiptText size={18} />}
            tone="brand"
            hint="All ride wallets, all time"
            loading={summaryLoading && !kpis}
          />
          <StatCard
            label="Ride charges"
            value={counts.rides != null ? counts.rides.toLocaleString("en-IN") : "—"}
            icon={<WalletCards size={18} />}
            tone="gray"
            hint={debounced ? "Matching your search" : "Completed rides charged"}
            loading={counts.rides == null && loading}
          />
          <StatCard
            label="Low on balance"
            value={kpis ? lowCount : "—"}
            icon={<AlertTriangle size={18} />}
            tone={lowCount ? "amber" : "gray"}
            hint={config ? `Drivers at or below ${inr(config.low_balance_threshold, 0)}` : "Drivers near the limit"}
            loading={summaryLoading && !kpis}
          />
          <StatCard
            label="Empty wallets"
            value={kpis ? zeroCount : "—"}
            icon={<Wallet size={18} />}
            tone={zeroCount ? "red" : "gray"}
            hint={zeroCount ? "Can't take rides until they recharge" : "Every driver has balance"}
            loading={summaryLoading && !kpis}
          />
        </div>

        {/* Current rule */}
        {config && (
          <div className="vd-card flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                <Settings2 size={16} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Each completed ride is charged</p>
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{configRule(config)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {(lowCount > 0 || zeroCount > 0) && (
                <Button size="small" onClick={() => navigate(`/ride-wallet/wallets?filter=${zeroCount > 0 ? "ZERO" : "LOW"}`)}>
                  See low wallets
                </Button>
              )}
              {canAdjust && (
                <Button size="small" type="link" onClick={() => navigate("/ride-wallet/settings")}>
                  Change rule
                </Button>
              )}
            </div>
          </div>
        )}

        <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
          {/* Tabs */}
          <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Kind of deduction">
            {tabs.map((t) => {
              const on = view === t.key;
              return (
                <Tooltip key={t.key} title={t.hint} mouseEnterDelay={0.5}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => {
                      setView(t.key);
                      setPage(1);
                    }}
                    className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                      on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {t.label}
                    {counts[t.key] != null && (
                      <span
                        className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                          on ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200" : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                        }`}
                      >
                        {counts[t.key]!.toLocaleString("en-IN")}
                      </span>
                    )}
                    {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                  </button>
                </Tooltip>
              );
            })}
          </div>

          {/* Toolbar */}
          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <SearchInput value={search} onChange={setSearch} placeholder="Search driver, phone, T2D ID, reference…" className="w-full sm:w-[340px]" />
            {search && (
              <Button type="text" icon={<X size={14} />} onClick={() => setSearch("")}>
                Clear
              </Button>
            )}
            {pageShortfall > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[12px] text-amber-700 dark:text-amber-300">
                <AlertTriangle size={13} /> {inr(pageShortfall)} not collected on this page — those wallets ran dry mid-charge
              </span>
            )}
          </div>

          <div className="min-h-0 flex-1">
            <Table
              columns={view === "rides" ? rideColumns : manualColumns}
              dataSource={rows}
              rowKey="id"
              loading={loading}
              pagination={false}
              tableLayout="fixed"
              className="vd-table"
              scroll={{ x: 860, y: "calc(100vh - 520px)" }}
              onRow={(r) => ({
                onClick: () => setSelected(r),
                onKeyDown: (e) => {
                  if (e.key === "Enter") setSelected(r);
                },
                tabIndex: 0,
                className: "cursor-pointer",
              })}
              locale={{
                emptyText:
                  failed === "error" ? (
                    <EmptyState
                      icon={<AlertTriangle size={20} />}
                      title="Couldn't load deductions"
                      description="The wallet service didn't respond."
                      action={<Button onClick={refresh}>Try again</Button>}
                    />
                  ) : debounced ? (
                    <EmptyState
                      icon={<MinusCircle size={20} />}
                      title="Nothing matches"
                      description={`No ${view === "rides" ? "ride charges" : "manual adjustments"} for “${debounced}”.`}
                      action={<Button onClick={() => setSearch("")}>Clear search</Button>}
                    />
                  ) : view === "rides" ? (
                    <EmptyState icon={<WalletCards size={20} />} title="No ride charges yet" description="A charge appears here each time a driver completes a ride." />
                  ) : (
                    <EmptyState
                      icon={<MinusCircle size={20} />}
                      title="No manual adjustments"
                      description="Deductions or top-ups made by admins will be listed here."
                      action={canAdjust ? <Button onClick={() => setDeductOpen(true)}>Deduct from a driver</Button> : undefined}
                    />
                  ),
              }}
            />
          </div>

          {total > 0 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
              <span className="text-[12px] text-gray-500 dark:text-gray-400">
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total.toLocaleString("en-IN")}
              </span>
              <Pagination
                current={page}
                pageSize={pageSize}
                total={total}
                size="small"
                showSizeChanger
                pageSizeOptions={[10, 20, 50, 100]}
                onChange={(p, ps) => {
                  setPage(ps !== pageSize ? 1 : p);
                  setPageSize(ps);
                }}
              />
            </div>
          )}
        </section>
      </div>

      <DeductionDetail row={selected} onClose={() => setSelected(null)} />
      <ManualDeductionModal
        open={deductOpen}
        onClose={() => setDeductOpen(false)}
        onDone={() => {
          if (view !== "manual") setView("manual");
          setPage(1);
          refresh();
        }}
      />
    </div>
  );
};

export default Deductions;
