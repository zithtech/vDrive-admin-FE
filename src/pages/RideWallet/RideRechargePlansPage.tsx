import React, { useCallback, useEffect, useMemo, useState } from "react";
import { App as AntdApp, Button, Switch, Tooltip } from "antd";
import { AlertTriangle, ArrowDown, ArrowUp, Coins, Info, Pencil, Plus, ReceiptText, RefreshCw, Sparkles, Wallet, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { rideWalletApi, type RideRechargePlan, type RideWalletConfig } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { useHasPermission } from "../../hooks/usePermission";
import { Badge, EmptyState, PageHeader, SearchInput, SegmentedTabs, StatCard } from "../../components/ui";
import PlanAppPreview from "../../components/RechargePlans/PlanAppPreview";
import PlanFormModal from "../../components/RechargePlans/PlanFormModal";
import { appDefaultPlanId, byAppOrder, inr, isCustomValue, lineupWarnings, multiplierLabel, num } from "../../components/RechargePlans/planUtils";

type Filter = "all" | "live" | "hidden";

const RideRechargePlansPage: React.FC = () => {
  const { modal } = AntdApp.useApp();
  const navigate = useNavigate();
  const canCreate = useHasPermission("recharge", "create");
  const canUpdate = useHasPermission("recharge", "update");

  const [plans, setPlans] = useState<RideRechargePlan[]>([]);
  const [config, setConfig] = useState<RideWalletConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);
  const [form, setForm] = useState<{ open: boolean; plan: RideRechargePlan | null }>({ open: false, plan: null });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, cfg] = await Promise.all([rideWalletApi.getPlans(true), rideWalletApi.getConfig().catch(() => null)]);
      setPlans(list);
      setConfig(cfg);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true); // the global API error toast already explains why
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const ordered = useMemo(() => [...plans].sort(byAppOrder), [plans]);
  const live = useMemo(() => ordered.filter((p) => p.is_active), [ordered]);
  const defaultId = appDefaultPlanId(live);
  const warnings = lineupWarnings(live);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ordered.filter((p) => {
      if (filter === "live" && !p.is_active) return false;
      if (filter === "hidden" && p.is_active) return false;
      if (!q) return true;
      return (
        p.plan_name.toLowerCase().includes(q) ||
        String(num(p.recharge_amount)).includes(q) ||
        String(num(p.ride_value)).includes(q) ||
        (p.description || "").toLowerCase().includes(q)
      );
    });
  }, [ordered, filter, search]);

  const cheapest = live.length ? Math.min(...live.map((p) => num(p.recharge_amount))) : null;
  const biggest = live.length ? Math.max(...live.map((p) => num(p.ride_value))) : null;
  const canReorder = canUpdate && filter === "all" && !search.trim();

  const setActive = async (plan: RideRechargePlan, next: boolean) => {
    setBusyId(plan.id);
    try {
      await rideWalletApi.togglePlanStatus(plan.id, next);
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, is_active: next } : p)));
      messageApi.success(next ? `“${plan.plan_name}” is live in the driver app` : `“${plan.plan_name}” is hidden from drivers`);
    } catch {
      // the API error toast already explains what went wrong
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (plan: RideRechargePlan, next: boolean) => {
    if (!next && live.length === 1 && plan.is_active) {
      modal.confirm({
        title: "Hide the last live plan?",
        content: "Drivers won't be able to recharge their ride wallet from the app until another plan is live.",
        okText: "Hide it",
        okButtonProps: { danger: true },
        onOk: () => setActive(plan, false),
      });
      return;
    }
    setActive(plan, next);
  };

  /** Move a plan up/down, then save positions 1..n for every plan whose position changed. */
  const move = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= ordered.length) return;
    const next = [...ordered];
    [next[index], next[target]] = [next[target], next[index]];
    const changes = next.map((p, i) => ({ p, order: i + 1 })).filter(({ p, order }) => num(p.display_order) !== order);
    const before = plans;
    setPlans(next.map((p, i) => ({ ...p, display_order: i + 1 })));
    setReordering(true);
    try {
      await Promise.all(changes.map(({ p, order }) => rideWalletApi.updatePlan(p.id, { display_order: order })));
    } catch {
      setPlans(before);
      load();
    } finally {
      setReordering(false);
    }
  };

  const nextOrder = ordered.length ? Math.max(...ordered.map((p) => num(p.display_order))) + 1 : 1;

  return (
    <div className="vd-page vd-page--scroll">
      <PageHeader
        title="Recharge plans"
        description="What drivers can buy to top up their ride wallet"
        icon={<ReceiptText size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={load} />
            </Tooltip>
            {canCreate && (
              <Button type="primary" icon={<Plus size={15} />} onClick={() => setForm({ open: true, plan: null })}>
                New plan
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-4 px-4 pb-6 md:px-6">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard
            label="Live in the app"
            value={loading && !plans.length ? "—" : `${live.length}`}
            icon={<Sparkles size={18} />}
            tone={live.length ? "green" : "red"}
            hint={`${plans.length - live.length} hidden`}
            loading={loading && !plans.length}
          />
          <StatCard label="Cheapest recharge" value={cheapest != null ? inr(cheapest) : "—"} icon={<Coins size={18} />} tone="gray" hint="Lowest a driver can pay" loading={loading && !plans.length} />
          <StatCard label="Biggest pack" value={biggest != null ? inr(biggest) : "—"} icon={<Wallet size={18} />} tone="brand" hint="Most ride value in one plan" loading={loading && !plans.length} />
          <StatCard
            label="Default multiplier"
            value={config ? multiplierLabel(config.default_conversion_multiplier) : "—"}
            icon={<ReceiptText size={18} />}
            tone="gray"
            hint={
              canUpdate ? (
                <button type="button" onClick={() => navigate("/ride-wallet/settings")} className="border-0 bg-transparent p-0 text-brand-600 hover:underline dark:text-brand-300">
                  Change in wallet rules
                </button>
              ) : (
                "Used for new plans"
              )
            }
            loading={loading && !config}
          />
        </div>

        {warnings.length > 0 && !loading && (
          <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div className="space-y-0.5">
              {warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </div>
          </div>
        )}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Plans */}
          <section className="vd-card overflow-hidden">
            <div className="vd-toolbar flex flex-wrap items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
              <SegmentedTabs<Filter>
                value={filter}
                onChange={setFilter}
                items={[
                  { key: "all", label: "All", count: plans.length },
                  { key: "live", label: "Live", count: live.length },
                  { key: "hidden", label: "Hidden", count: plans.length - live.length },
                ]}
              />
              <SearchInput value={search} onChange={setSearch} placeholder="Search name or amount…" className="w-full sm:w-[240px]" />
              {canUpdate && !canReorder && plans.length > 1 && <span className="text-[11px] text-gray-400">Show “All” with no search to reorder</span>}
            </div>

            {loadFailed && !plans.length ? (
              <EmptyState icon={<AlertTriangle size={20} />} title="Couldn't load plans" description="The wallet service didn't respond." action={<Button onClick={load}>Try again</Button>} />
            ) : loading && !plans.length ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-[72px] animate-pulse rounded-xl bg-gray-100 dark:bg-white/5" />
                ))}
              </div>
            ) : !shown.length ? (
              plans.length ? (
                <EmptyState
                  icon={<ReceiptText size={20} />}
                  title="No plans match"
                  description="Try another search or filter."
                  action={
                    <Button
                      icon={<X size={14} />}
                      onClick={() => {
                        setSearch("");
                        setFilter("all");
                      }}
                    >
                      Clear
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<ReceiptText size={20} />}
                  title="No recharge plans yet"
                  description="Drivers need at least one live plan to top up their ride wallet."
                  action={
                    canCreate ? (
                      <Button type="primary" icon={<Plus size={14} />} onClick={() => setForm({ open: true, plan: null })}>
                        Create the first plan
                      </Button>
                    ) : undefined
                  }
                />
              )
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {shown.map((p) => {
                  const index = ordered.indexOf(p);
                  const custom = isCustomValue(p);
                  const livePos = p.is_active ? live.indexOf(p) + 1 : null;
                  return (
                    <li key={p.id} className={`group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50/70 dark:hover:bg-white/[0.02] ${p.is_active ? "" : "opacity-70"}`}>
                      {canReorder ? (
                        <div className="flex shrink-0 flex-col">
                          <Tooltip title="Move up" placement="left">
                            <Button type="text" size="small" aria-label={`Move ${p.plan_name} up`} icon={<ArrowUp size={13} />} disabled={index === 0 || reordering} onClick={() => move(index, -1)} />
                          </Tooltip>
                          <Tooltip title="Move down" placement="left">
                            <Button type="text" size="small" aria-label={`Move ${p.plan_name} down`} icon={<ArrowDown size={13} />} disabled={index === ordered.length - 1 || reordering} onClick={() => move(index, 1)} />
                          </Tooltip>
                        </div>
                      ) : null}

                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-xs font-semibold tabular-nums text-gray-600 dark:bg-white/5 dark:text-gray-300">
                        {livePos ?? "—"}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{p.plan_name}</p>
                          <Badge tone="green">{multiplierLabel(p.conversion_multiplier)}</Badge>
                          {custom && (
                            <Tooltip title={`Wallet value set by hand — amount × multiplier would be ${inr(num(p.recharge_amount) * num(p.conversion_multiplier))}`}>
                              <span>
                                <Badge tone="sky">Custom value</Badge>
                              </span>
                            </Tooltip>
                          )}
                          {p.id === defaultId && <Badge tone="brand">Picked by default</Badge>}
                          {!p.is_active && <Badge tone="gray">Hidden</Badge>}
                        </div>
                        <p className="mt-0.5 text-[13px] text-gray-600 dark:text-gray-300">
                          Pays <span className="font-semibold tabular-nums text-gray-900 dark:text-white">{inr(p.recharge_amount)}</span>
                          <span className="mx-1.5 text-gray-300 dark:text-gray-600">→</span>
                          wallet gets <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{inr(p.ride_value)}</span>
                        </p>
                        {p.description && <p className="mt-0.5 line-clamp-1 text-[11px] text-gray-400">{p.description}</p>}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Tooltip title={canUpdate ? (p.is_active ? "Hide from drivers" : "Show in the driver app") : "You can't change plans"}>
                          <Switch
                            size="small"
                            checked={p.is_active}
                            loading={busyId === p.id}
                            disabled={!canUpdate}
                            onChange={(v) => toggle(p, v)}
                            aria-label={`${p.plan_name} live in app`}
                          />
                        </Tooltip>
                        {canUpdate && (
                          <Tooltip title="Edit">
                            <Button type="text" size="small" aria-label={`Edit ${p.plan_name}`} icon={<Pencil size={14} />} onClick={() => setForm({ open: true, plan: p })} />
                          </Tooltip>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex items-start gap-2 border-t border-gray-100 px-4 py-3 text-[12px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
              <Info size={13} className="mt-0.5 shrink-0" />
              <span>
                Drivers pay once through Razorpay. Ride value never expires and is only used up when a ride is completed.{" "}
                <button type="button" onClick={() => navigate("/recharge-plans/payments")} className="border-0 bg-transparent p-0 text-brand-600 hover:underline dark:text-brand-300">
                  See recharge payments
                </button>
              </span>
            </div>
          </section>

          {/* Preview */}
          <aside className="vd-card p-4 xl:sticky xl:top-4">
            <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">Driver app preview</p>
            <PlanAppPreview plans={live} selectedId={defaultId} />
          </aside>
        </div>
      </div>

      <PlanFormModal
        open={form.open}
        plan={form.plan}
        defaultMultiplier={num(config?.default_conversion_multiplier) || 10}
        nextOrder={nextOrder}
        existing={plans}
        onClose={() => setForm({ open: false, plan: null })}
        onSaved={load}
      />
    </div>
  );
};

export default RideRechargePlansPage;
