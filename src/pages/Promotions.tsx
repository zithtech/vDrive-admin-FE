import React, { useCallback, useEffect, useMemo, useState } from "react";
import { App as AntdApp, Button, Pagination, Switch, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { AlertTriangle, CalendarClock, Copy, Gift, Pencil, Plus, RefreshCw, Ticket, Trash2, Users, X } from "lucide-react";
import dayjs from "dayjs";
import axiosIns from "../api/axios";
import type { RideRechargePlan } from "../api/rideWalletApi";
import { useAppSelector } from "../store/hooks";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { Badge, EmptyState, PageHeader, SearchInput, StatCard } from "../components/ui";
import OfferFormDrawer from "../components/Offers/OfferFormDrawer";
import {
  STATE_META,
  audienceLabel,
  bonusLabel,
  endingSoon,
  inr,
  num,
  offerState,
  validityLabel,
  type Offer,
  type OfferState,
} from "../components/Offers/offerUtils";

type View = "all" | OfferState | "ending";
const LOAD_LIMIT = 500; // the API pages at 10 by default — ask for everything we can show

const VIEWS: { key: View; label: string }[] = [
  { key: "all", label: "All" },
  { key: "live", label: "Live" },
  { key: "ending", label: "Ending this week" },
  { key: "scheduled", label: "Scheduled" },
  { key: "used_up", label: "Used up" },
  { key: "expired", label: "Expired" },
  { key: "off", label: "Off" },
];

const PromotionsPage: React.FC = () => {
  const { modal } = AntdApp.useApp();
  const canCreate = useHasPermission("promos", "create");
  const canUpdate = useHasPermission("promos", "update");
  const canDelete = useHasPermission("promos", "delete");
  const cachedDrivers = useAppSelector((s) => s.drivers.drivers);

  const [offers, setOffers] = useState<Offer[]>([]);
  const [total, setTotal] = useState(0);
  const [plans, setPlans] = useState<RideRechargePlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [drawer, setDrawer] = useState<{ open: boolean; offer: Offer | null }>({ open: false, offer: null });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, planRes] = await Promise.all([
        axiosIns.get("/api/promos", { params: { page: 1, limit: LOAD_LIMIT, promo_type: "OFFER" } }),
        // Only used to show example bonuses; quietly skipped if unavailable.
        axiosIns.get("/api/ride-wallet/plans", { params: { includeInactive: false }, silent: true } as Parameters<typeof axiosIns.get>[1]).catch(() => null),
      ]);
      setOffers(res.data?.data || []);
      setTotal(Number(res.data?.total) || 0);
      const list: RideRechargePlan[] = planRes?.data?.data?.plans || [];
      setPlans(
        list
          .filter((p) => p.is_active)
          .sort((a, b) => num(a.display_order) - num(b.display_order) || num(a.recharge_amount) - num(b.recharge_amount)),
      );
      setFailed(false);
    } catch {
      setFailed(true); // the global API error toast explains why
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => setPage(1), [view, search]);

  const withState = useMemo(() => {
    const now = dayjs();
    return offers.map((o) => ({ o, state: offerState(o, now) }));
  }, [offers]);

  const counts = useMemo(() => {
    const c: Record<View, number> = { all: offers.length, live: 0, scheduled: 0, expired: 0, used_up: 0, off: 0, ending: 0 };
    withState.forEach(({ o, state }) => {
      c[state] += 1;
      if (endingSoon(o)) c.ending += 1;
    });
    return c;
  }, [withState, offers.length]);

  const driverName = useCallback(
    (id?: string | null) => {
      if (!id) return null;
      const d = cachedDrivers.find((x) => x.id === id);
      return d?.full_name || null;
    },
    [cachedDrivers],
  );

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withState
      .filter(({ o, state }) => {
        if (view === "ending" ? !endingSoon(o) : view !== "all" && state !== view) return false;
        if (!q) return true;
        return o.code.toLowerCase().includes(q) || (o.description || "").toLowerCase().includes(q);
      })
      .map(({ o }) => o);
  }, [withState, view, search]);

  const paged = shown.slice((page - 1) * pageSize, page * pageSize);

  const totals = useMemo(
    () => ({
      uses: offers.reduce((s, o) => s + num(o.usage_count), 0),
      bonus: offers.reduce((s, o) => s + num(o.total_discount), 0),
    }),
    [offers],
  );

  const toggle = async (o: Offer, next: boolean) => {
    setBusyId(o.id);
    try {
      await axiosIns.patch(`/api/promos/${o.id}/toggle`, { is_active: next });
      setOffers((prev) => prev.map((x) => (x.id === o.id ? { ...x, is_active: next } : x)));
      messageApi.success(next ? `${o.code} turned on` : `${o.code} turned off — drivers can no longer use it`);
    } catch {
      // the API error toast already explains what went wrong
    } finally {
      setBusyId(null);
    }
  };

  const remove = (o: Offer) => {
    const used = num(o.usage_count);
    modal.confirm({
      title: `Delete ${o.code}?`,
      content: used
        ? `It has been used ${used} time${used === 1 ? "" : "s"}. Deleting removes the offer and its usage history for good. Turning it off keeps the history.`
        : "This can't be undone.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await axiosIns.delete(`/api/promos/${o.id}`);
          setOffers((prev) => prev.filter((x) => x.id !== o.id));
          setTotal((t) => Math.max(0, t - 1));
          messageApi.success(`${o.code} deleted`);
        } catch {
          // the API error toast already explains what went wrong
        }
      },
    });
  };

  const copy = (code: string) => navigator.clipboard?.writeText(code).then(() => messageApi.success(`${code} copied`));

  const columns: ColumnsType<Offer> = [
    {
      title: "Code",
      key: "code",
      width: 230,
      render: (_, o) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <span className="truncate font-mono text-[13px] font-semibold tracking-wide text-gray-900 dark:text-white">{o.code}</span>
            <Tooltip title="Copy code">
              <Button
                type="text"
                size="small"
                aria-label={`Copy ${o.code}`}
                icon={<Copy size={12} />}
                onClick={(e) => {
                  e.stopPropagation();
                  copy(o.code);
                }}
              />
            </Tooltip>
          </div>
          {o.description && <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">{o.description}</p>}
        </div>
      ),
    },
    {
      title: "Bonus",
      key: "bonus",
      width: 170,
      render: (_, o) => <span className="text-[13px] font-semibold text-emerald-600 dark:text-emerald-400">{bonusLabel(o)}</span>,
    },
    {
      title: "Who",
      key: "who",
      width: 200,
      render: (_, o) => <span className="line-clamp-2 text-[13px] text-gray-700 dark:text-gray-300">{audienceLabel(o, driverName(o.target_driver_id))}</span>,
    },
    {
      title: "Used",
      key: "used",
      width: 160,
      render: (_, o) => {
        const used = num(o.usage_count);
        const max = o.max_uses != null && num(o.max_uses) > 0 ? num(o.max_uses) : null;
        const pct = max ? Math.min(100, (used / max) * 100) : 0;
        return (
          <div>
            <p className="text-[13px] tabular-nums text-gray-900 dark:text-gray-100">
              {used.toLocaleString("en-IN")}
              <span className="text-gray-400"> / {max ? max.toLocaleString("en-IN") : "no limit"}</span>
            </p>
            {max && (
              <div className="mt-1 h-1 w-24 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                <div className={`h-full rounded-full ${pct >= 90 ? "bg-amber-500" : "bg-brand-500 dark:bg-brand-400"}`} style={{ width: `${pct}%` }} />
              </div>
            )}
            <p className="mt-0.5 text-[11px] text-gray-400">
              {num(o.total_discount) > 0 ? `${inr(o.total_discount)} given · ` : ""}
              {num(o.max_uses_per_driver) || 1}× per driver
            </p>
          </div>
        );
      },
    },
    {
      title: "Dates",
      key: "dates",
      width: 190,
      render: (_, o) => (
        <span className={`text-[12px] ${endingSoon(o) ? "font-medium text-amber-700 dark:text-amber-300" : "text-gray-600 dark:text-gray-400"}`}>{validityLabel(o)}</span>
      ),
    },
    {
      title: "Status",
      key: "status",
      width: 120,
      render: (_, o) => {
        const s = STATE_META[offerState(o)];
        return (
          <Tooltip title={s.hint}>
            <span>
              <Badge tone={s.tone} dot>
                {s.label}
              </Badge>
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: "",
      key: "actions",
      width: 130,
      render: (_, o) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Tooltip title={canUpdate ? (o.is_active ? "Turn off" : "Turn on") : "You can't change offers"}>
            <Switch size="small" checked={o.is_active} loading={busyId === o.id} disabled={!canUpdate} onChange={(v) => toggle(o, v)} aria-label={`${o.code} on`} />
          </Tooltip>
          <Tooltip title={canUpdate ? "Edit" : "View"}>
            <Button type="text" size="small" aria-label={`Edit ${o.code}`} icon={<Pencil size={14} />} onClick={() => setDrawer({ open: true, offer: o })} />
          </Tooltip>
          {canDelete && (
            <Tooltip title="Delete">
              <Button type="text" size="small" danger aria-label={`Delete ${o.code}`} icon={<Trash2 size={14} />} onClick={() => remove(o)} />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  const hasFilters = view !== "all" || !!search.trim();

  return (
    <div className="vd-page">
      <PageHeader
        title="Offers"
        description="Codes that give drivers extra ride value when they recharge"
        icon={<Ticket size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={load} />
            </Tooltip>
            {canCreate && (
              <Button type="primary" icon={<Plus size={15} />} onClick={() => setDrawer({ open: true, offer: null })}>
                New offer
              </Button>
            )}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Live now" value={counts.live} icon={<Ticket size={18} />} tone={counts.live ? "green" : "gray"} hint={`${counts.scheduled} scheduled`} loading={loading && !offers.length} />
          <StatCard
            label="Ending this week"
            value={counts.ending}
            icon={<CalendarClock size={18} />}
            tone={counts.ending ? "amber" : "gray"}
            hint={counts.ending ? "Extend or let them end" : "Nothing ending soon"}
            loading={loading && !offers.length}
          />
          <StatCard label="Times used" value={totals.uses.toLocaleString("en-IN")} icon={<Users size={18} />} tone="brand" hint="Across all offers" loading={loading && !offers.length} />
          <StatCard label="Bonus given" value={inr(totals.bonus)} icon={<Gift size={18} />} tone="gray" hint="Extra ride value credited" loading={loading && !offers.length} />
        </div>

        <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
          <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Offer status">
            {VIEWS.map((v) => {
              const on = view === v.key;
              const attention = v.key === "ending" && counts.ending > 0;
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
                  <span
                    className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                      attention
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                        : on
                          ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200"
                          : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                    }`}
                  >
                    {counts[v.key]}
                  </span>
                  {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                </button>
              );
            })}
          </div>

          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <SearchInput value={search} onChange={setSearch} placeholder="Search code or description…" className="w-full sm:w-[320px]" />
            {hasFilters && (
              <Button
                type="text"
                icon={<X size={14} />}
                onClick={() => {
                  setView("all");
                  setSearch("");
                }}
              >
                Reset
              </Button>
            )}
            {total > offers.length && (
              <span className="inline-flex items-center gap-1.5 text-[12px] text-amber-700 dark:text-amber-300">
                <AlertTriangle size={13} /> Showing the newest {offers.length} of {total} offers
              </span>
            )}
          </div>

          <div className="min-h-0 flex-1">
            <Table
              columns={columns}
              dataSource={paged}
              rowKey="id"
              loading={loading}
              pagination={false}
              tableLayout="fixed"
              className="vd-table"
              scroll={{ x: 1200, y: "calc(100vh - 470px)" }}
              onRow={(o) => ({
                onClick: () => setDrawer({ open: true, offer: o }),
                onKeyDown: (e) => {
                  if (e.key === "Enter") setDrawer({ open: true, offer: o });
                },
                tabIndex: 0,
                className: "cursor-pointer",
              })}
              locale={{
                emptyText: failed ? (
                  <EmptyState icon={<AlertTriangle size={20} />} title="Couldn't load offers" description="The offers service didn't respond." action={<Button onClick={load}>Try again</Button>} />
                ) : hasFilters ? (
                  <EmptyState
                    icon={<Ticket size={20} />}
                    title="No offers here"
                    description="Try another tab or search."
                    action={
                      <Button
                        onClick={() => {
                          setView("all");
                          setSearch("");
                        }}
                      >
                        Show all
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<Gift size={20} />}
                    title="No offers yet"
                    description="Create a code to give drivers extra ride value when they recharge."
                    action={
                      canCreate ? (
                        <Button type="primary" icon={<Plus size={14} />} onClick={() => setDrawer({ open: true, offer: null })}>
                          New offer
                        </Button>
                      ) : undefined
                    }
                  />
                ),
              }}
            />
          </div>

          {shown.length > 0 && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
              <span className="text-[12px] text-gray-500 dark:text-gray-400">
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, shown.length)} of {shown.length}
              </span>
              <Pagination
                current={page}
                pageSize={pageSize}
                total={shown.length}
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

      <OfferFormDrawer
        open={drawer.open}
        offer={drawer.offer}
        plans={plans}
        existingCodes={offers.map((o) => o.code)}
        driverName={driverName(drawer.offer?.target_driver_id)}
        canSave={drawer.offer ? canUpdate : canCreate}
        onClose={() => setDrawer({ open: false, offer: null })}
        onSaved={load}
      />
    </div>
  );
};

export default PromotionsPage;
