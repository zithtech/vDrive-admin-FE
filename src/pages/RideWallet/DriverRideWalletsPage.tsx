import React, { useCallback, useEffect, useRef, useState } from "react";
import { Avatar, Button, Pagination, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { AlertTriangle, IndianRupee, RefreshCw, SlidersHorizontal, UserCheck, Wallet, WalletCards, X } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosIns from "../../api/axios";
import type { DriverRideWalletRow, RideWalletConfig, RideWalletKpis } from "../../api/rideWalletApi";
import { useHasPermission } from "../../hooks/usePermission";
import { getMediaUrl } from "../../components/DriverDetails/DriverDetails";
import { Badge, EmptyState, PageHeader, SearchInput, StatCard } from "../../components/ui";
import RideWalletDrawer from "../../components/RideWallet/RideWalletDrawer";
import RideWalletAdjustModal, { type AdjustPreset } from "../../components/RideWallet/RideWalletAdjustModal";
import { WALLET_STATE, inr, num, walletState } from "../../components/RideWallet/rideWalletUtils";

dayjs.extend(relativeTime);

type Filter = "ALL" | "SUFFICIENT" | "LOW" | "ZERO";
const FILTERS: Filter[] = ["ALL", "SUFFICIENT", "LOW", "ZERO"];

const DriverRideWalletsPage: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const canAdjust = useHasPermission("recharge", "update");

  const initialFilter = (params.get("filter") || "ALL").toUpperCase() as Filter;
  const [filter, setFilter] = useState<Filter>(FILTERS.includes(initialFilter) ? initialFilter : "ALL");
  const [search, setSearch] = useState(params.get("search") || "");
  const [debounced, setDebounced] = useState(params.get("search") || "");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [rows, setRows] = useState<DriverRideWalletRow[]>([]);
  const [total, setTotal] = useState(0);
  const [kpis, setKpis] = useState<RideWalletKpis | null>(null);
  const [config, setConfig] = useState<RideWalletConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [open, setOpen] = useState<DriverRideWalletRow | null>(null);
  const [adjust, setAdjust] = useState<{ row: DriverRideWalletRow; preset: AdjustPreset | null } | null>(null);
  // A link can ask to pre-fill a credit (e.g. a paid recharge that never reached the wallet).
  const pendingCredit = useRef<AdjustPreset | null>(
    params.get("credit") ? { type: "CREDIT", amount: num(params.get("credit")) || undefined, reason: params.get("reason") || undefined } : null,
  );

  // Links that arrive while the page is already open (e.g. from a payment inside the driver panel).
  const creditParam = params.get("credit");
  const searchParam = params.get("search");
  const reasonParam = params.get("reason");
  useEffect(() => {
    if (!creditParam) return;
    pendingCredit.current = { type: "CREDIT", amount: num(creditParam) || undefined, reason: reasonParam || undefined };
    setOpen(null);
    if (searchParam != null) {
      setSearch(searchParam);
      setDebounced(searchParam);
      setFilter("ALL");
      setPage(1);
    }
    setReloadKey((k) => k + 1);
  }, [creditParam, searchParam, reasonParam]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosIns.get("/api/ride-wallet/wallets", {
        params: { page, limit: pageSize, search: debounced || undefined, balanceFilter: filter },
        silent: true,
      } as Parameters<typeof axiosIns.get>[1]);
      const d = res.data?.data;
      const list: DriverRideWalletRow[] = d?.data || [];
      setRows(list);
      setTotal(d?.total || 0);
      setKpis(d?.kpis || null);
      setConfig(d?.config || null);
      setFailed(false);
      if (pendingCredit.current && canAdjust && list.length === 1) {
        setAdjust({ row: list[0], preset: pendingCredit.current });
        pendingCredit.current = null;
        setParams((p) => {
          p.delete("credit");
          p.delete("reason");
          return p;
        }, { replace: true });
      }
    } catch {
      setFailed(true);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debounced, filter, canAdjust, setParams]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const refresh = () => setReloadKey((k) => k + 1);

  const counts: Record<Filter, number | undefined> = {
    ALL: kpis?.total_drivers,
    SUFFICIENT: kpis?.eligible_drivers_count,
    LOW: kpis?.low_balance_drivers_count,
    ZERO: kpis?.zero_balance_drivers_count,
  };
  const tabs: { key: Filter; label: string; tone?: "amber" | "red" }[] = [
    { key: "ALL", label: "All drivers" },
    { key: "SUFFICIENT", label: "Can take rides" },
    { key: "LOW", label: "Running low", tone: "amber" },
    { key: "ZERO", label: "Empty", tone: "red" },
  ];

  const columns: ColumnsType<DriverRideWalletRow> = [
    {
      title: "Driver",
      key: "driver",
      width: 250,
      render: (_, r) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar size={32} src={r.profile_pic_url ? getMediaUrl(r.profile_pic_url) : undefined}>
            {(r.full_name || "D").charAt(0).toUpperCase()}
          </Avatar>
          <div className="min-w-0">
            <p className="m-0 truncate text-[13px] font-medium text-gray-900 dark:text-gray-100">{r.full_name || "Unnamed driver"}</p>
            <p className="m-0 truncate text-[11px] text-gray-500 dark:text-gray-400">{[r.t2d_id, r.phone_number].filter(Boolean).join(" · ") || r.driver_id.slice(0, 8)}</p>
          </div>
        </div>
      ),
    },
    {
      title: <span className="block text-right">Ride value</span>,
      key: "bal",
      width: 130,
      render: (_, r) => (
        <p className={`m-0 text-right text-[14px] font-semibold tabular-nums ${num(r.available_balance) <= 0 ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"}`}>
          {inr(r.available_balance)}
        </p>
      ),
    },
    {
      title: "Status",
      key: "state",
      width: 150,
      render: (_, r) => {
        const m = WALLET_STATE[walletState(r, config)];
        return (
          <Tooltip title={m.explain(config)}>
            <span>
              <Badge tone={m.tone} dot>
                {m.label}
              </Badge>
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: <span className="block text-right">Credited</span>,
      key: "cr",
      width: 120,
      render: (_, r) => <p className="m-0 text-right text-[13px] tabular-nums text-gray-600 dark:text-gray-300">{inr(r.total_credited)}</p>,
    },
    {
      title: <span className="block text-right">Used on rides</span>,
      key: "used",
      width: 130,
      render: (_, r) => <p className="m-0 text-right text-[13px] tabular-nums text-gray-600 dark:text-gray-300">{inr(r.total_deducted)}</p>,
    },
    {
      title: "Last recharge",
      key: "last",
      width: 150,
      render: (_, r) =>
        r.last_recharge_at ? (
          <Tooltip title={dayjs(r.last_recharge_at).format("D MMM YYYY, h:mm A")}>
            <span className="text-[12px] text-gray-600 dark:text-gray-300">{dayjs(r.last_recharge_at).fromNow()}</span>
          </Tooltip>
        ) : (
          <span className="text-[12px] text-gray-400">Never</span>
        ),
    },
    {
      title: "",
      key: "act",
      width: 110,
      render: (_, r) =>
        canAdjust ? (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <Button size="small" icon={<SlidersHorizontal size={13} />} onClick={() => setAdjust({ row: r, preset: null })}>
              Adjust
            </Button>
          </div>
        ) : null,
    },
  ];

  const hasFilters = filter !== "ALL" || !!debounced;
  const lowAll = (kpis?.low_balance_drivers_count ?? 0) + (kpis?.zero_balance_drivers_count ?? 0);

  return (
    <div className="vd-page">
      <PageHeader
        title="Driver ride wallets"
        description="Prepaid ride value each driver has left — used up as they complete rides"
        icon={<WalletCards size={20} />}
        actions={
          <Tooltip title="Refresh">
            <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={refresh} />
          </Tooltip>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard
            label="Ride value held"
            value={kpis ? inr(kpis.total_available_ride_value) : "—"}
            icon={<Wallet size={18} />}
            tone="brand"
            hint={kpis ? `${inr(kpis.total_ride_value_credited)} credited · ${inr(kpis.total_ride_value_deducted)} used` : "What drivers can still ride with"}
            loading={!kpis && loading}
          />
          <StatCard
            label="Cash collected"
            value={kpis ? inr(kpis.total_actual_cash_collected) : "—"}
            icon={<IndianRupee size={18} />}
            tone="gray"
            hint={
              <button type="button" onClick={() => navigate("/recharge-plans/payments")} className="border-0 bg-transparent p-0 text-brand-600 hover:underline dark:text-brand-300">
                See recharge payments
              </button>
            }
            loading={!kpis && loading}
          />
          <StatCard
            label="Can take rides"
            value={kpis ? `${kpis.eligible_drivers_count.toLocaleString("en-IN")}` : "—"}
            icon={<UserCheck size={18} />}
            tone="green"
            hint={kpis ? `of ${kpis.total_drivers.toLocaleString("en-IN")} drivers · need ${inr(config?.min_required_balance ?? 1)}+` : undefined}
            loading={!kpis && loading}
          />
          <StatCard
            label="Need a recharge"
            value={kpis ? lowAll.toLocaleString("en-IN") : "—"}
            icon={<AlertTriangle size={18} />}
            tone={kpis?.zero_balance_drivers_count ? "red" : lowAll ? "amber" : "gray"}
            hint={kpis ? `${kpis.low_balance_drivers_count} running low · ${kpis.zero_balance_drivers_count} empty` : undefined}
            loading={!kpis && loading}
          />
        </div>

        <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
          <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Wallet balance">
            {tabs.map((t) => {
              const on = filter === t.key;
              const c = counts[t.key];
              const alert = t.tone && (c ?? 0) > 0;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => {
                    setFilter(t.key);
                    setPage(1);
                  }}
                  className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                    on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  {t.label}
                  {c != null && (
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                        alert && t.tone === "red"
                          ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                          : alert
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                            : on
                              ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200"
                              : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                      }`}
                    >
                      {c.toLocaleString("en-IN")}
                    </span>
                  )}
                  {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                </button>
              );
            })}
          </div>

          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <SearchInput value={search} onChange={setSearch} placeholder="Search driver name, phone or T2D ID…" className="w-full sm:w-[320px]" />
            {hasFilters && (
              <Button
                type="text"
                icon={<X size={14} />}
                onClick={() => {
                  setFilter("ALL");
                  setSearch("");
                }}
              >
                Reset
              </Button>
            )}
            {config && (
              <span className="text-[12px] text-gray-500 dark:text-gray-400">
                Running low at {inr(config.low_balance_threshold)} · rides need {inr(config.min_required_balance)}+
              </span>
            )}
          </div>

          <div className="min-h-0 flex-1">
            <Table
              columns={columns}
              dataSource={rows}
              rowKey="driver_id"
              loading={loading}
              pagination={false}
              tableLayout="fixed"
              className="vd-table"
              scroll={{ x: 1040, y: "calc(100vh - 470px)" }}
              onRow={(r) => ({
                onClick: () => setOpen(r),
                onKeyDown: (e) => {
                  if (e.key === "Enter") setOpen(r);
                },
                tabIndex: 0,
                className: "cursor-pointer",
              })}
              locale={{
                emptyText: failed ? (
                  <EmptyState icon={<AlertTriangle size={20} />} title="Couldn't load wallets" description="The wallet service didn't respond." action={<Button onClick={refresh}>Try again</Button>} />
                ) : hasFilters ? (
                  <EmptyState icon={<Wallet size={20} />} title="No drivers here" description="Try another tab or search." />
                ) : (
                  <EmptyState icon={<Wallet size={20} />} title="No ride wallets yet" description="A wallet is created when a driver first recharges." />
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

      <RideWalletDrawer driver={open} config={config} reloadKey={reloadKey} onClose={() => setOpen(null)} onAdjust={(r) => setAdjust({ row: r, preset: null })} />
      <RideWalletAdjustModal
        open={!!adjust}
        target={adjust ? { driverId: adjust.row.driver_id, name: adjust.row.full_name || "Driver", t2dId: adjust.row.t2d_id, balance: num(adjust.row.available_balance) } : null}
        preset={adjust?.preset}
        minToRide={config ? num(config.min_required_balance) : undefined}
        onClose={() => setAdjust(null)}
        onDone={refresh}
      />
    </div>
  );
};

export default DriverRideWalletsPage;
