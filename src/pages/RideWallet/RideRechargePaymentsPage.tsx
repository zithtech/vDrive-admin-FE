import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Pagination, Segmented, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";
import { AlertTriangle, Archive, CheckCircle2, CreditCard, Download, IndianRupee, RefreshCw, Wallet, X, XCircle } from "lucide-react";
import axiosIns from "../../api/axios";
import type { RideRechargePaymentRow } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { initialsOf } from "../../utils/initials";
import { Badge, EmptyState, PageHeader, SearchInput, StatCard } from "../../components/ui";
import PaymentDetail from "../../components/RechargePlans/PaymentDetail";
import { OUTCOME, inr, num, outcomeOf, totalCredited } from "../../components/RechargePlans/paymentUtils";

type Source = "wallet" | "legacy";
/** Server-side status filters, plus "stuck" which is worked out from loaded PAID rows. */
type View = "ALL" | "PAID" | "stuck" | "PENDING" | "CREATED" | "FAILED" | "CANCELLED";

const VIEWS: { key: View; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "PAID", label: "Paid" },
  { key: "stuck", label: "Paid, not credited" },
  { key: "PENDING", label: "Confirming" },
  { key: "CREATED", label: "Not paid" },
  { key: "FAILED", label: "Failed" },
  { key: "CANCELLED", label: "Cancelled" },
];

const STUCK_SCAN = 500; // newest paid recharges checked for a missing wallet credit
const EXPORT_MAX = 5000;

type Stats = { total_actual_collected: number; total_ride_value_credited: number; paid_count: number; pending_count: number; failed_count: number };

interface LegacyRow {
  id: string | number;
  driver_name?: string;
  driver_phone?: string;
  plan_name?: string;
  amount?: number | string;
  payment_status?: string;
  razorpay_order_id?: string;
  created_at: string;
}

const getPayments = async (params: Record<string, unknown>) => {
  const res = await axiosIns.get("/api/ride-wallet/payments", { params, silent: true } as Parameters<typeof axiosIns.get>[1]);
  return res.data?.data as { data: RideRechargePaymentRow[]; total: number; stats: Stats };
};

const RideRechargePaymentsPage: React.FC = () => {
  const [source, setSource] = useState<Source>("wallet");
  const [view, setView] = useState<View>("ALL");
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const [search, setSearch] = useState(initialSearch);
  const [debounced, setDebounced] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [rows, setRows] = useState<RideRechargePaymentRow[]>([]);
  const [legacyRows, setLegacyRows] = useState<LegacyRow[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [stuck, setStuck] = useState<RideRechargePaymentRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<RideRechargePaymentRow | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  // Paid-but-not-credited check (the server can't filter on this, so scan the newest paid rows).
  const scanStuck = useCallback(async () => {
    try {
      const res = await getPayments({ page: 1, limit: STUCK_SCAN, status: "PAID" });
      setStuck((res?.data || []).filter((p) => p.wallet_credit_status !== "CREDITED"));
    } catch {
      setStuck(null);
    }
  }, []);

  useEffect(() => {
    if (source === "wallet") scanStuck();
  }, [source, scanStuck, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const run = async () => {
      if (source === "legacy") {
        const res = await axiosIns.get("/api/recharge-plans/payments", {
          params: { page, limit: pageSize, search: debounced, status: "" },
          silent: true,
        } as Parameters<typeof axiosIns.get>[1]);
        if (cancelled) return;
        setLegacyRows(res.data?.data?.data || []);
        setTotal(res.data?.data?.total || 0);
        return;
      }
      if (view === "stuck") return; // rendered from the scan
      const res = await getPayments({ page, limit: pageSize, search: debounced || undefined, status: view });
      if (cancelled) return;
      setRows(res?.data || []);
      setTotal(res?.total || 0);
      if (res?.stats) setStats(res.stats);
    };
    run()
      .then(() => !cancelled && setFailed(false))
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        setRows([]);
        setLegacyRows([]);
        setTotal(0);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [source, view, page, pageSize, debounced, reloadKey]);

  useEffect(() => setPage(1), [view, source]);

  const refresh = () => setReloadKey((k) => k + 1);

  // The "stuck" view is client-side: search + paginate the scanned rows.
  const stuckShown = useMemo(() => {
    if (!stuck) return [];
    const q = debounced.toLowerCase();
    return q
      ? stuck.filter((p) =>
          [p.driver_name, p.driver_phone, p.t2d_id, p.gateway_order_id, p.gateway_payment_id].some((v) => (v || "").toLowerCase().includes(q)),
        )
      : stuck;
  }, [stuck, debounced]);

  const tableRows = view === "stuck" ? stuckShown.slice((page - 1) * pageSize, page * pageSize) : rows;
  const tableTotal = view === "stuck" ? stuckShown.length : total;
  const stuckCount = stuck?.length ?? 0;

  const s = stats;
  const finished = s ? s.paid_count + s.failed_count : 0;
  const successRate = s && finished ? Math.round((s.paid_count / finished) * 100) : null;

  const exportExcel = async () => {
    setExporting(true);
    try {
      const list =
        view === "stuck"
          ? stuckShown
          : (await getPayments({ page: 1, limit: EXPORT_MAX, search: debounced || undefined, status: view }))?.data || [];
      const sheet = list.map((p) => ({
        Date: dayjs(p.created_at).format("YYYY-MM-DD HH:mm"),
        Driver: p.driver_name || p.driver_id,
        "T2D ID": p.t2d_id || "",
        Phone: p.driver_phone || "",
        Plan: p.plan_name || "",
        Paid: num(p.actual_payment_amount),
        "Ride value": num(p.ride_value),
        "Offer bonus": num(p.bonus_ride_value),
        "Offer code": p.promo_code || "",
        "Total to wallet": totalCredited(p),
        Outcome: OUTCOME[outcomeOf(p)].label,
        "Payment status": p.payment_status,
        "Wallet status": p.wallet_credit_status,
        "Credited at": p.credited_at ? dayjs(p.credited_at).format("YYYY-MM-DD HH:mm") : "",
        "Order ID": p.gateway_order_id,
        "Payment ID": p.gateway_payment_id || "",
        "Signature verified": p.gateway_signature_verified ? "Yes" : "No",
        "Failure reason": p.failure_reason || "",
      }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet), "Recharge payments");
      XLSX.writeFile(wb, `Recharge_payments_${dayjs().format("YYYY-MM-DD")}.xlsx`);
      messageApi.success(`Downloaded ${sheet.length} payment${sheet.length === 1 ? "" : "s"}`);
    } catch {
      messageApi.error("Couldn't build the download. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const columns: ColumnsType<RideRechargePaymentRow> = [
    {
      title: "When",
      key: "when",
      width: 140,
      render: (_, r) => (
        <Tooltip title={dayjs(r.created_at).format("D MMM YYYY, h:mm:ss A")}>
          <span className="text-[13px] text-gray-700 dark:text-gray-300">
            {dayjs(r.created_at).isSame(dayjs(), "day") ? `Today, ${dayjs(r.created_at).format("h:mm A")}` : dayjs(r.created_at).format("D MMM, h:mm A")}
          </span>
        </Tooltip>
      ),
    },
    {
      title: "Driver",
      key: "driver",
      width: 220,
      render: (_, r) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-semibold text-gray-600 dark:bg-white/5 dark:text-gray-300">
            {initialsOf(r.driver_name || "?")}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-gray-900 dark:text-gray-100">{r.driver_name || "Unknown driver"}</p>
            <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">{r.t2d_id || r.driver_phone || "—"}</p>
          </div>
        </div>
      ),
    },
    {
      title: "Plan",
      key: "plan",
      width: 150,
      render: (_, r) => <span className="truncate text-[13px] text-gray-700 dark:text-gray-300">{r.plan_name || "—"}</span>,
    },
    {
      title: <span className="block text-right">Paid</span>,
      key: "paid",
      width: 110,
      render: (_, r) => <p className="text-right text-[13px] font-semibold tabular-nums text-gray-900 dark:text-white">{inr(r.actual_payment_amount)}</p>,
    },
    {
      title: <span className="block text-right">To wallet</span>,
      key: "wallet",
      width: 150,
      render: (_, r) => {
        const bonus = num(r.bonus_ride_value);
        return (
          <div className="text-right">
            <p className="text-[13px] font-semibold tabular-nums text-gray-900 dark:text-white">{inr(totalCredited(r))}</p>
            {bonus > 0 && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                incl. +{inr(bonus)} <span className="font-mono">{r.promo_code}</span>
              </p>
            )}
          </div>
        );
      },
    },
    {
      title: "Outcome",
      key: "outcome",
      width: 170,
      render: (_, r) => {
        const o = OUTCOME[outcomeOf(r)];
        return (
          <Tooltip title={r.failure_reason || o.hint}>
            <span>
              <Badge tone={o.tone} dot>
                {o.label}
              </Badge>
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: "Razorpay order",
      key: "order",
      width: 190,
      render: (_, r) => <span className="truncate font-mono text-[11px] text-gray-500 dark:text-gray-400">{r.gateway_order_id}</span>,
    },
  ];

  const legacyColumns: ColumnsType<LegacyRow> = [
    { title: "When", key: "when", width: 150, render: (_, r) => <span className="text-[13px]">{dayjs(r.created_at).format("D MMM YYYY, h:mm A")}</span> },
    {
      title: "Driver",
      key: "driver",
      render: (_, r) => (
        <div>
          <p className="text-[13px] font-medium text-gray-900 dark:text-gray-100">{r.driver_name || "Unknown driver"}</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">{r.driver_phone || "—"}</p>
        </div>
      ),
    },
    { title: "Subscription plan", dataIndex: "plan_name", render: (v) => v || "—" },
    { title: <span className="block text-right">Amount</span>, key: "amt", width: 120, render: (_, r) => <p className="text-right tabular-nums">{inr(r.amount)}</p> },
    { title: "Status", key: "st", width: 120, render: (_, r) => <Badge tone="gray">{(r.payment_status || "—").toLowerCase()}</Badge> },
    { title: "Order", key: "ord", render: (_, r) => <span className="font-mono text-[11px] text-gray-500">{r.razorpay_order_id || "—"}</span> },
  ];

  const hasFilters = view !== "ALL" || !!debounced;

  return (
    <div className="vd-page">
      <PageHeader
        title="Recharge payments"
        description="Every ride-wallet recharge: what the driver paid and what reached their wallet"
        icon={<CreditCard size={20} />}
        actions={
          <>
            <Segmented
              value={source}
              onChange={(v) => setSource(v as Source)}
              options={[
                { label: "Ride wallet", value: "wallet" },
                { label: <span className="inline-flex items-center gap-1"><Archive size={13} /> Old subscriptions</span>, value: "legacy" },
              ]}
            />
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={refresh} />
            </Tooltip>
            {source === "wallet" && (
              <Tooltip title={tableTotal ? `Download ${tableTotal > EXPORT_MAX ? `the newest ${EXPORT_MAX.toLocaleString("en-IN")}` : "these"} payments` : "Nothing to export"}>
                <Button icon={<Download size={15} />} disabled={!tableTotal} loading={exporting} onClick={exportExcel}>
                  Export
                </Button>
              </Tooltip>
            )}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        {source === "wallet" && (
          <>
            <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
              <StatCard label="Cash collected" value={s ? inr(s.total_actual_collected) : "—"} icon={<IndianRupee size={18} />} tone="brand" hint="Paid recharges, all time" loading={!s && loading} />
              <StatCard
                label="Ride value credited"
                value={s ? inr(s.total_ride_value_credited) : "—"}
                icon={<Wallet size={18} />}
                tone="green"
                hint="Plan value only, before offer bonuses"
                loading={!s && loading}
              />
              <StatCard
                label="Successful recharges"
                value={s ? s.paid_count.toLocaleString("en-IN") : "—"}
                icon={<CheckCircle2 size={18} />}
                tone="gray"
                hint={successRate != null ? `${successRate}% of finished payments succeed` : "All time"}
                loading={!s && loading}
              />
              <StatCard
                label="Paid, not credited"
                value={stuck ? stuckCount : "—"}
                icon={stuckCount ? <AlertTriangle size={18} /> : <XCircle size={18} />}
                tone={stuckCount ? "red" : "gray"}
                hint={stuck ? (stuckCount ? "Drivers waiting for their ride value" : `None in the newest ${STUCK_SCAN} paid`) : "Checking…"}
                loading={stuck === null && loading}
              />
            </div>

            {stuckCount > 0 && view !== "stuck" && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle size={16} /> {stuckCount} driver{stuckCount === 1 ? "" : "s"} paid but didn't get ride value in their wallet.
                </span>
                <Button size="small" danger onClick={() => setView("stuck")}>
                  Review them
                </Button>
              </div>
            )}
          </>
        )}

        <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
          {source === "wallet" && (
            <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Payment outcome">
              {VIEWS.map((v) => {
                const on = view === v.key;
                const count = v.key === "PAID" ? s?.paid_count : v.key === "stuck" ? stuck?.length : undefined;
                const alarm = v.key === "stuck" && stuckCount > 0;
                return (
                  <button
                    key={v.key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setView(v.key)}
                    className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                      on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {v.label}
                    {count != null && (
                      <span
                        className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                          alarm
                            ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                            : on
                              ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200"
                              : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                        }`}
                      >
                        {count.toLocaleString("en-IN")}
                      </span>
                    )}
                    {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <SearchInput value={search} onChange={setSearch} placeholder="Search driver, phone, T2D ID, order or payment ID…" className="w-full sm:w-[360px]" />
            {hasFilters && (
              <Button
                type="text"
                icon={<X size={14} />}
                onClick={() => {
                  setView("ALL");
                  setSearch("");
                }}
              >
                Reset
              </Button>
            )}
            {source === "legacy" && <span className="text-[12px] text-gray-500 dark:text-gray-400">Read-only archive from before ride-wallet recharges</span>}
            {view === "stuck" && source === "wallet" && <span className="text-[12px] text-gray-500 dark:text-gray-400">From the newest {STUCK_SCAN} paid recharges</span>}
          </div>

          <div className="min-h-0 flex-1">
            {source === "wallet" ? (
              <Table
                columns={columns}
                dataSource={tableRows}
                rowKey="id"
                loading={view === "stuck" ? stuck === null : loading}
                pagination={false}
                tableLayout="fixed"
                className="vd-table"
                scroll={{ x: 1130, y: "calc(100vh - 520px)" }}
                rowClassName={(r) => `cursor-pointer ${outcomeOf(r) === "stuck" ? "bg-red-50/40 dark:bg-red-500/[0.04]" : ""}`}
                onRow={(r) => ({
                  onClick: () => setSelected(r),
                  onKeyDown: (e) => {
                    if (e.key === "Enter") setSelected(r);
                  },
                  tabIndex: 0,
                })}
                locale={{
                  emptyText: failed ? (
                    <EmptyState icon={<AlertTriangle size={20} />} title="Couldn't load payments" description="The wallet service didn't respond." action={<Button onClick={refresh}>Try again</Button>} />
                  ) : view === "stuck" && !debounced ? (
                    <EmptyState icon={<CheckCircle2 size={20} />} title="Every paid recharge reached its wallet" description={`Checked the newest ${STUCK_SCAN} paid recharges.`} />
                  ) : hasFilters ? (
                    <EmptyState icon={<CreditCard size={20} />} title="Nothing matches" description="Try another tab or search." />
                  ) : (
                    <EmptyState icon={<CreditCard size={20} />} title="No recharges yet" description="Payments show up here as soon as a driver opens checkout." />
                  ),
                }}
              />
            ) : (
              <Table
                columns={legacyColumns}
                dataSource={legacyRows}
                rowKey="id"
                loading={loading}
                pagination={false}
                className="vd-table"
                scroll={{ x: 860, y: "calc(100vh - 380px)" }}
                locale={{ emptyText: <EmptyState icon={<Archive size={20} />} title={failed ? "Couldn't load the archive" : "No old subscription payments"} /> }}
              />
            )}
          </div>

          {tableTotal > 0 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
              <span className="text-[12px] text-gray-500 dark:text-gray-400">
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, tableTotal)} of {tableTotal.toLocaleString("en-IN")}
              </span>
              <Pagination
                current={page}
                pageSize={pageSize}
                total={tableTotal}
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

      <PaymentDetail row={selected} onClose={() => setSelected(null)} />
    </div>
  );
};

export default RideRechargePaymentsPage;
