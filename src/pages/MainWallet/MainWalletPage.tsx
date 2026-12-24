import React, { useCallback, useEffect, useState } from "react";
import { Avatar, Button, Pagination, Select, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { ArrowDownRight, ArrowUpRight, BadgeIndianRupee, History, Plus, RefreshCw, ShieldCheck, Users, Wallet, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, EmptyState, PageHeader, SearchInput, StatCard } from "../../components/ui";
import {
  mainWalletApi,
  type MainWalletBalanceFilter,
  type MainWalletDirection,
  type MainWalletKpis,
  type MainWalletRow,
  type MainWalletTransactionRow,
  type MainWalletAdjustment,
} from "../../api/mainWalletApi";
import { getMediaUrl } from "../../components/DriverDetails/DriverDetails";
import { useHasPermission } from "../../hooks/usePermission";
import DriverWalletDrawer from "../../components/MainWallet/DriverWalletDrawer";
import AdjustWalletModal from "../../components/MainWallet/AdjustWalletModal";

const inr = (v: number | string | null | undefined) =>
  `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (v?: string | null) => (v ? dayjs(v).format("DD MMM YYYY, hh:mm A") : "—");
const titleCase = (v?: string | null) => (v ? v.replace(/[_-]+/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : "—");

/** Debounces a value so typing in search doesn't fire a request per keystroke. */
const useDebounced = (value: string, ms = 350) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

type Tab = "balances" | "transactions" | "adjustments";

const REASON_LABEL: Record<string, string> = {
  COMPENSATION: "Compensation",
  REFUND: "Refund",
  PAYMENT_ISSUE: "Payment issue",
  PROMOTION: "Bonus / promotion",
  CORRECTION: "Correction",
  OTHER: "Other",
};

/**
 * Drivers' MAIN (cash) wallet: balances and the transaction ledger.
 * Separate from the 10x Ride wallet and from recharge plans; read-only.
 */
const MainWalletPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>("balances");
  const canManage = useHasPermission("recharge", "manage");
  const [drawerDriver, setDrawerDriver] = useState<string | null>(null);
  const [quickAdd, setQuickAdd] = useState<MainWalletRow | null>(null);

  // Admin adjustments (audit trail)
  const [adjRows, setAdjRows] = useState<MainWalletAdjustment[]>([]);
  const [adjTotal, setAdjTotal] = useState(0);
  const [adjAvailable, setAdjAvailable] = useState(true);
  const [adjPage, setAdjPage] = useState(1);
  const [adjPageSize, setAdjPageSize] = useState(20);
  const [adjSearch, setAdjSearch] = useState("");
  const [adjType, setAdjType] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");
  const [adjLoading, setAdjLoading] = useState(false);

  // Balances
  const [rows, setRows] = useState<MainWalletRow[]>([]);
  const [total, setTotal] = useState(0);
  const [kpis, setKpis] = useState<MainWalletKpis | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [balance, setBalance] = useState<MainWalletBalanceFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebounced(search);

  // Transactions
  const [txRows, setTxRows] = useState<MainWalletTransactionRow[]>([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txTypes, setTxTypes] = useState<string[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState(20);
  const [txSearch, setTxSearch] = useState("");
  const [txType, setTxType] = useState("ALL");
  const [direction, setDirection] = useState<MainWalletDirection>("ALL");
  const [driverFilter, setDriverFilter] = useState<{ id: string; name: string } | null>(null);
  const [txLoading, setTxLoading] = useState(false);
  const debouncedTxSearch = useDebounced(txSearch);

  const loadBalances = useCallback(async () => {
    setLoading(true);
    try {
      const res = await mainWalletApi.wallets({ page, limit: pageSize, search: debouncedSearch || undefined, balance });
      setRows(res.data);
      setTotal(res.total);
      setKpis(res.kpis);
    } catch {
      // interceptor shows the error
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, balance]);

  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    try {
      const res = await mainWalletApi.transactions({
        page: txPage,
        limit: txPageSize,
        search: debouncedTxSearch || undefined,
        type: txType,
        direction,
        driver_id: driverFilter?.id,
      });
      setTxRows(res.data);
      setTxTotal(res.total);
      setTxTypes(res.types);
    } catch {
      // interceptor shows the error
    } finally {
      setTxLoading(false);
    }
  }, [txPage, txPageSize, debouncedTxSearch, txType, direction, driverFilter]);

  const debouncedAdjSearch = useDebounced(adjSearch);
  const loadAdjustments = useCallback(async () => {
    setAdjLoading(true);
    try {
      const res = await mainWalletApi.adjustments({ page: adjPage, limit: adjPageSize, search: debouncedAdjSearch || undefined, type: adjType });
      setAdjRows(res.data);
      setAdjTotal(res.total);
      setAdjAvailable(res.available);
    } catch {
      // interceptor shows the error
    } finally {
      setAdjLoading(false);
    }
  }, [adjPage, adjPageSize, debouncedAdjSearch, adjType]);

  useEffect(() => {
    loadBalances();
  }, [loadBalances]);

  useEffect(() => {
    if (tab === "adjustments") loadAdjustments();
  }, [tab, loadAdjustments]);

  /** After money moved: refresh whatever is on screen. */
  const refreshAll = () => {
    loadBalances();
    if (tab === "transactions") loadTransactions();
    if (tab === "adjustments") loadAdjustments();
  };

  useEffect(() => {
    if (tab === "transactions") loadTransactions();
  }, [tab, loadTransactions]);


  const balanceColumns: ColumnsType<MainWalletRow> = [
    {
      title: "Driver",
      key: "driver",
      render: (_, r) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar size={32} src={r.profile_pic_url ? getMediaUrl(r.profile_pic_url) : undefined}>
            {(r.full_name || "D").charAt(0).toUpperCase()}
          </Avatar>
          <div className="min-w-0">
            <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{r.full_name || "—"}</p>
            <p className="m-0 text-[11.5px] text-gray-500 truncate">
              {[r.t2d_id, r.phone_number].filter(Boolean).join(" · ") || r.driver_id}
            </p>
          </div>
        </div>
      ),
    },
    {
      title: "Balance",
      dataIndex: "balance",
      width: 150,
      align: "right",
      render: (v) => (
        <span className={`tabular-nums font-semibold ${Number(v) > 0 ? "text-gray-900 dark:text-gray-50" : "text-gray-400"}`}>{inr(v)}</span>
      ),
    },
    { title: "Transactions", dataIndex: "transaction_count", width: 120, align: "right", render: (v) => <span className="tabular-nums">{v}</span> },
    { title: "Last activity", dataIndex: "last_activity_at", width: 190, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    {
      title: "",
      key: "open",
      width: 200,
      align: "right",
      fixed: "right",
      render: (_, r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canManage && (
            <Button size="small" icon={<Plus size={13} />} onClick={() => setQuickAdd(r)}>
              Add money
            </Button>
          )}
          <Button size="small" type="text" onClick={() => setDrawerDriver(r.driver_id)}>
            Open
          </Button>
        </div>
      ),
    },
  ];

  const adjColumns: ColumnsType<MainWalletAdjustment> = [
    { title: "Date", dataIndex: "created_at", width: 170, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    {
      title: "Driver",
      key: "driver",
      width: 190,
      render: (_, r) => (
        <button type="button" className="text-left bg-transparent border-0 p-0 cursor-pointer min-w-0" onClick={() => setDrawerDriver(r.driver_id)}>
          <p className="m-0 text-[13px] text-brand-700 dark:text-brand-300 truncate">{r.driver_name || "—"}</p>
          <p className="m-0 text-[11.5px] text-gray-500 truncate">{[r.t2d_id, r.driver_phone].filter(Boolean).join(" · ")}</p>
        </button>
      ),
    },
    {
      title: "Action",
      key: "type",
      width: 170,
      render: (_, r) => (
        <div>
          <Badge tone={r.adjustment_type === "CREDIT" ? "green" : "gray"}>{r.adjustment_type === "CREDIT" ? "Added" : "Deducted"}</Badge>
          <p className="m-0 mt-0.5 text-[11.5px] text-gray-500">{REASON_LABEL[r.reason_code] ?? r.reason_code}</p>
        </div>
      ),
    },
    { title: "Note", dataIndex: "note", ellipsis: true, render: (v) => <Tooltip title={v}><span>{v}</span></Tooltip> },
    {
      title: "Amount",
      key: "amount",
      width: 130,
      align: "right",
      render: (_, r) => (
        <span className={`tabular-nums font-semibold ${r.adjustment_type === "CREDIT" ? "text-emerald-600 dark:text-emerald-400" : "text-gray-900 dark:text-gray-100"}`}>
          {r.adjustment_type === "CREDIT" ? "+" : "−"}
          {inr(r.amount)}
        </span>
      ),
    },
    {
      title: "Balance",
      key: "balance",
      width: 190,
      render: (_, r) => (
        <span className="tabular-nums text-[12px] text-gray-600 dark:text-gray-300">
          {inr(r.balance_before)} → {inr(r.balance_after)}
        </span>
      ),
    },
    {
      title: "By",
      key: "by",
      width: 170,
      render: (_, r) => (
        <div className="text-[12px]">
          <p className="m-0 text-gray-800 dark:text-gray-200">{r.admin_name || "Admin"}</p>
          <p className="m-0 font-mono text-[11px] text-gray-400">{r.reference_id}</p>
        </div>
      ),
    },
  ];

  const txColumns: ColumnsType<MainWalletTransactionRow> = [
    { title: "Date", dataIndex: "created_at", width: 180, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    {
      title: "Driver",
      key: "driver",
      width: 200,
      render: (_, r) => (
        <div className="min-w-0">
          <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100 truncate">{r.driver_name || "—"}</p>
          <p className="m-0 text-[11.5px] text-gray-500 truncate">{[r.t2d_id, r.driver_phone].filter(Boolean).join(" · ")}</p>
        </div>
      ),
    },
    { title: "Type", dataIndex: "transaction_type", width: 170, render: (v) => <Badge tone="gray">{titleCase(v)}</Badge> },
    { title: "Description", dataIndex: "description", ellipsis: true, render: (v) => v || "—" },
    {
      title: "Reference",
      dataIndex: "reference_id",
      width: 180,
      ellipsis: true,
      render: (v) => (v ? <Tooltip title={v}><span className="font-mono text-[11.5px] text-gray-500">{v}</span></Tooltip> : "—"),
    },
    {
      title: "Amount",
      dataIndex: "amount",
      width: 140,
      align: "right",
      render: (v) => {
        const credit = Number(v) >= 0;
        return (
          <span className={`tabular-nums font-semibold inline-flex items-center gap-1 ${credit ? "text-emerald-600 dark:text-emerald-400" : "text-gray-900 dark:text-gray-100"}`}>
            {credit ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
            {credit ? "+" : "−"}
            {inr(Math.abs(Number(v)))}
          </span>
        );
      },
    },
  ];

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "balances", label: "Driver balances", count: total },
    { key: "transactions", label: "Transactions", count: txRows.length || txTotal ? txTotal : undefined },
    { key: "adjustments", label: "Admin adjustments", count: adjRows.length || adjTotal ? adjTotal : undefined },
  ];

  const pager = (current: number, size: number, count: number, onChange: (p: number, s: number) => void) =>
    count > 0 ? (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
        <span className="text-[12px] text-gray-500 dark:text-gray-400">
          {(current - 1) * size + 1}–{Math.min(current * size, count)} of {count.toLocaleString("en-IN")}
        </span>
        <Pagination current={current} pageSize={size} total={count} size="small" showSizeChanger pageSizeOptions={[10, 20, 50, 100]} onChange={onChange} />
      </div>
    ) : null;

  const filterPill = <K extends string>(value: K, current: K, label: string, onPick: (v: K) => void) => (
    <button
      key={value}
      type="button"
      onClick={() => onPick(value)}
      className={`h-8 rounded-full border px-3 text-[12px] transition ${
        current === value
          ? "border-brand-500 bg-brand-50 font-medium text-brand-700 dark:border-brand-400 dark:bg-brand-500/15 dark:text-brand-200"
          : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:bg-transparent dark:text-gray-300"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="vd-page">
      <PageHeader
        title="Main wallet"
        description="Drivers' cash wallet — balances, history and admin top-ups"
        icon={<Wallet size={20} />}
        actions={
          <Tooltip title="Refresh">
            <Button
              aria-label="Refresh"
              icon={<RefreshCw size={15} className={loading || txLoading || adjLoading ? "animate-spin" : ""} />}
              onClick={() => (tab === "balances" ? loadBalances() : tab === "transactions" ? loadTransactions() : loadAdjustments())}
            />
          </Tooltip>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Total balance held" value={inr(kpis?.total_balance)} icon={<Wallet size={17} />} tone="brand" hint="Across every driver" loading={!kpis} />
          <StatCard
            label="Wallets with money"
            value={kpis ? `${kpis.wallets_with_balance.toLocaleString("en-IN")}` : "—"}
            hint={kpis ? `of ${kpis.wallets_opened.toLocaleString("en-IN")} wallets opened` : undefined}
            icon={<Users size={17} />}
            tone="gray"
            loading={!kpis}
          />
          <StatCard label="Money in today" value={inr(kpis?.credited_today)} icon={<ArrowUpRight size={17} />} tone="green" loading={!kpis} />
          <StatCard label="Money out today" value={inr(kpis?.debited_today)} icon={<ArrowDownRight size={17} />} tone="gray" loading={!kpis} />
          <StatCard label="Added by admins" value={inr(kpis?.admin_added_this_month)} hint="This month" icon={<BadgeIndianRupee size={17} />} tone="sky" loading={!kpis} />
        </div>

        <p className="m-0 -mt-1 shrink-0 text-[12px] text-gray-500 dark:text-gray-400">
          This is separate from the{" "}
          <Link to="/ride-wallet/wallets" className="text-brand-600 hover:underline dark:text-brand-300">
            ride wallet
          </Link>{" "}
          that pays ride charges.
          {!canManage && (
            <span className="ml-2 inline-flex items-center gap-1">
              <ShieldCheck size={12} /> Adding or deducting money needs “Ride wallet &amp; plans → Manage” on your role.
            </span>
          )}
        </p>

        <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
          <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Main wallet views">
            {tabs.map((t) => {
              const on = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(t.key)}
                  className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                    on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  {t.label}
                  {t.count != null && (
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                        on ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200" : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                      }`}
                    >
                      {t.count.toLocaleString("en-IN")}
                    </span>
                  )}
                  {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                </button>
              );
            })}
          </div>

          {tab === "balances" ? (
            <>
              <div className="vd-toolbar flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                <SearchInput
                  value={search}
                  onChange={(v) => {
                    setSearch(v);
                    setPage(1);
                  }}
                  placeholder="Search driver name, phone or T2D ID"
                  className="w-full sm:w-80"
                />
                <div className="flex gap-1.5">
                  {(
                    [
                      ["ALL", "All drivers"],
                      ["POSITIVE", "With money"],
                      ["ZERO", "Empty"],
                    ] as [MainWalletBalanceFilter, string][]
                  ).map(([v, l]) =>
                    filterPill(v, balance, l, (x) => {
                      setBalance(x);
                      setPage(1);
                    }),
                  )}
                </div>
              </div>
              <div className="min-h-0 flex-1">
                <Table
                  className="vd-table"
                  rowKey="driver_id"
                  columns={balanceColumns}
                  dataSource={rows}
                  loading={loading}
                  pagination={false}
                  scroll={{ x: 900, y: "calc(100vh - 500px)" }}
                  onRow={(r) => ({ onClick: () => setDrawerDriver(r.driver_id), className: "cursor-pointer" })}
                  locale={{
                    emptyText: (
                      <EmptyState
                        icon={<Wallet size={20} />}
                        title={search || balance !== "ALL" ? "No drivers match" : "No wallets yet"}
                        description={search || balance !== "ALL" ? "Try another search or filter." : "A wallet opens the first time money moves for a driver."}
                      />
                    ),
                  }}
                />
              </div>
              {pager(page, pageSize, total, (p, sz) => {
                setPage(sz !== pageSize ? 1 : p);
                setPageSize(sz);
              })}
            </>
          ) : tab === "adjustments" ? (
            <>
              <div className="vd-toolbar flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                <SearchInput
                  value={adjSearch}
                  onChange={(v) => {
                    setAdjSearch(v);
                    setAdjPage(1);
                  }}
                  placeholder="Search note, reference, driver or admin"
                  className="w-full sm:w-80"
                />
                <div className="flex gap-1.5">
                  {(
                    [
                      ["ALL", "Both"],
                      ["CREDIT", "Added"],
                      ["DEBIT", "Deducted"],
                    ] as ["ALL" | "CREDIT" | "DEBIT", string][]
                  ).map(([v, l]) =>
                    filterPill(v, adjType, l, (x) => {
                      setAdjType(x);
                      setAdjPage(1);
                    }),
                  )}
                </div>
              </div>
              {!adjAvailable && (
                <p className="m-0 border-b border-amber-100 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                  Admin top-ups aren't switched on yet, so there's nothing to show. A developer needs to finish the wallet set-up (migration{" "}
                  <code className="text-[11px]">20261223000003_main_wallet_adjustments.sql</code>).
                </p>
              )}
              <div className="min-h-0 flex-1">
                <Table
                  className="vd-table"
                  rowKey="id"
                  columns={adjColumns}
                  dataSource={adjRows}
                  loading={adjLoading}
                  pagination={false}
                  scroll={{ x: 1200, y: "calc(100vh - 500px)" }}
                  locale={{
                    emptyText: (
                      <EmptyState
                        icon={<BadgeIndianRupee size={20} />}
                        title={adjSearch || adjType !== "ALL" ? "Nothing matches" : "No admin adjustments yet"}
                        description={adjSearch || adjType !== "ALL" ? "Try another search or filter." : "Money added or deducted by admins is listed here with who did it and why."}
                      />
                    ),
                  }}
                />
              </div>
              {pager(adjPage, adjPageSize, adjTotal, (p, sz) => {
                setAdjPage(sz !== adjPageSize ? 1 : p);
                setAdjPageSize(sz);
              })}
            </>
          ) : (
            <>
              <div className="vd-toolbar flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                {driverFilter && (
                  <Button
                    size="small"
                    icon={<X size={13} />}
                    onClick={() => {
                      setDriverFilter(null);
                      setTxPage(1);
                    }}
                  >
                    {driverFilter.name}
                  </Button>
                )}
                <SearchInput
                  value={txSearch}
                  onChange={(v) => {
                    setTxSearch(v);
                    setTxPage(1);
                  }}
                  placeholder="Search description, reference or driver"
                  className="w-full sm:w-80"
                />
                <div className="flex gap-1.5">
                  {(
                    [
                      ["ALL", "In and out"],
                      ["CREDIT", "Money in"],
                      ["DEBIT", "Money out"],
                    ] as [MainWalletDirection, string][]
                  ).map(([v, l]) =>
                    filterPill(v, direction, l, (x) => {
                      setDirection(x);
                      setTxPage(1);
                    }),
                  )}
                </div>
                <Select<string>
                  value={txType}
                  onChange={(v) => {
                    setTxType(v);
                    setTxPage(1);
                  }}
                  style={{ width: 200 }}
                  aria-label="Transaction type"
                  options={[{ value: "ALL", label: "All types" }, ...txTypes.map((t) => ({ value: t, label: titleCase(t) }))]}
                />
              </div>
              <div className="min-h-0 flex-1">
                <Table
                  className="vd-table"
                  rowKey="id"
                  columns={txColumns}
                  dataSource={txRows}
                  loading={txLoading}
                  pagination={false}
                  scroll={{ x: 1100, y: "calc(100vh - 500px)" }}
                  locale={{
                    emptyText: (
                      <EmptyState
                        icon={<History size={20} />}
                        title={txSearch || txType !== "ALL" || direction !== "ALL" || driverFilter ? "Nothing matches" : "No transactions yet"}
                        description="Every movement in a driver's main wallet shows up here."
                      />
                    ),
                  }}
                />
              </div>
              {pager(txPage, txPageSize, txTotal, (p, sz) => {
                setTxPage(sz !== txPageSize ? 1 : p);
                setTxPageSize(sz);
              })}
            </>
          )}
        </section>
      </div>

      <DriverWalletDrawer
        driverId={drawerDriver}
        onClose={() => setDrawerDriver(null)}
        onChanged={refreshAll}
        onShowAllTransactions={(id, name) => {
          setDrawerDriver(null);
          setDriverFilter({ id, name });
          setTxPage(1);
          setTab("transactions");
        }}
      />
      <AdjustWalletModal
        open={!!quickAdd}
        initialType="CREDIT"
        driver={
          quickAdd
            ? { id: quickAdd.driver_id, name: quickAdd.full_name || "Driver", t2dId: quickAdd.t2d_id, balance: Number(quickAdd.balance) }
            : null
        }
        onClose={() => setQuickAdd(null)}
        onDone={() => {
          setQuickAdd(null);
          refreshAll();
        }}
      />
    </div>
  );
};

export default MainWalletPage;
