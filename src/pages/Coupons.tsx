import React, { useEffect, useMemo, useState } from "react";
import { App as AntdApp, Button, Pagination, Switch, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { AlertTriangle, ArrowUpRight, CalendarClock, Clock, Copy, Mail, Pencil, Plus, RefreshCw, ShieldAlert, Ticket, TicketPercent, Trash2, X } from "lucide-react";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { COUPON_LIST_PARAMS, deleteCoupon, fetchCoupons, updateCouponStatus, type Coupon } from "../store/slices/couponSlice";
import { fetchReferralConfigs, fetchReferralLogs, type ReferralConfig } from "../store/slices/referralSlice";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { Badge, EmptyState, PageHeader, SearchInput, SegmentedTabs, StatCard } from "../components/ui";
import CouponFormDrawer from "../components/Coupons/CouponFormDrawer";
import NotifyModal from "../components/Coupons/NotifyModal";
import { NOTIFY_META, STATE_META, couponState, discountLabel, eligibilityOf, endingSoon, inr, num, validityLabel, type CouponState } from "../components/Coupons/couponUtils";
import ReferralFormDrawer from "../components/Referrals/ReferralFormDrawer";
import ReferralRulesPanel from "../components/Referrals/ReferralRulesPanel";
import ReferralActivityPanel from "../components/Referrals/ReferralActivityPanel";
import type { Audience } from "../components/Referrals/referralUtils";

type Section = "coupons" | "rules" | "activity";
type View = "all" | CouponState | "ending";

const VIEWS: { key: View; label: string }[] = [
  { key: "all", label: "All" },
  { key: "live", label: "Live" },
  { key: "ending", label: "Ending this week" },
  { key: "scheduled", label: "Scheduled" },
  { key: "expired", label: "Expired" },
  { key: "off", label: "Off" },
];

/** A coupon that looks on but that riders can't actually benefit from. */
const brokenReason = (c: Coupon) => {
  if (eligibilityOf(c) === "nobody") return "Limited to a rider group the rider app doesn't support — nobody can see it";
  if (c.discount_type === "FREE_RIDE") return "The rider app gives ₹0 off for free-ride coupons";
  return null;
};

const CouponsPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { modal } = AntdApp.useApp();
  const { coupons, total, isLoading: couponsLoading, error: couponError } = useAppSelector((s) => s.coupon);
  const { configs, logs, isLoading: referralsLoading } = useAppSelector((s) => s.referral);

  const canReadCoupons = useHasPermission("coupons", "read");
  const canCreateCoupon = useHasPermission("coupons", "create");
  const canUpdateCoupon = useHasPermission("coupons", "update");
  const canDeleteCoupon = useHasPermission("coupons", "delete");
  const canReadUserReferrals = useHasPermission("user_referrals", "read");
  const canReadDriverReferrals = useHasPermission("driver_referrals", "read");
  // Every referral endpoint is gated on user_referrals, so the buttons follow it too.
  const canCreateRule = useHasPermission("user_referrals", "create");
  const canUpdateRule = useHasPermission("user_referrals", "update");
  const canDeleteRule = useHasPermission("user_referrals", "delete");
  const canReadPromos = useHasPermission("promos", "read");
  const canReadRecharge = useHasPermission("recharge", "read");
  const canReadReferrals = canReadUserReferrals || canReadDriverReferrals;

  const sections = useMemo(() => {
    const list: { key: Section; label: string; count?: number }[] = [];
    if (canReadCoupons) list.push({ key: "coupons", label: "Rider coupons", count: coupons.length });
    if (canReadReferrals) {
      list.push({ key: "rules", label: "Referral rewards", count: configs.length });
      list.push({ key: "activity", label: "Referral activity" });
    }
    return list;
  }, [canReadCoupons, canReadReferrals, coupons.length, configs.length]);

  const [section, setSection] = useState<Section>("coupons");
  const [logAudience, setLogAudience] = useState<Audience>("DRIVER");
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [couponDrawer, setCouponDrawer] = useState<{ open: boolean; coupon: Coupon | null }>({ open: false, coupon: null });
  const [notifyFor, setNotifyFor] = useState<Coupon | null>(null);
  const [ruleDrawer, setRuleDrawer] = useState<{ open: boolean; rule: ReferralConfig | null; audience: Audience }>({ open: false, rule: null, audience: "CUSTOMER" });

  // Land on the first section this role can see.
  useEffect(() => {
    if (sections.length && !sections.some((s) => s.key === section)) setSection(sections[0].key);
  }, [sections, section]);

  useEffect(() => {
    if (canReadCoupons) dispatch(fetchCoupons(COUPON_LIST_PARAMS));
  }, [dispatch, canReadCoupons]);

  useEffect(() => {
    if (canReadReferrals) dispatch(fetchReferralConfigs());
  }, [dispatch, canReadReferrals]);

  useEffect(() => {
    if (section === "activity" && canReadReferrals) dispatch(fetchReferralLogs(logAudience));
  }, [dispatch, section, logAudience, canReadReferrals]);

  useEffect(() => setPage(1), [view, search]);

  const refresh = () => {
    if (section === "coupons") dispatch(fetchCoupons(COUPON_LIST_PARAMS));
    else if (section === "rules") dispatch(fetchReferralConfigs());
    else dispatch(fetchReferralLogs(logAudience));
  };

  /* ---------------- coupons ---------------- */

  const withState = useMemo(() => {
    const now = dayjs();
    return coupons.map((c) => ({ c, state: couponState(c, now) }));
  }, [coupons]);

  const counts = useMemo(() => {
    const k: Record<View, number> = { all: coupons.length, live: 0, scheduled: 0, expired: 0, off: 0, ending: 0 };
    withState.forEach(({ c, state }) => {
      k[state] += 1;
      if (endingSoon(c)) k.ending += 1;
    });
    return k;
  }, [withState, coupons.length]);

  const broken = useMemo(() => withState.filter(({ c, state }) => (state === "live" || state === "scheduled") && brokenReason(c)).length, [withState]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withState
      .filter(({ c, state }) => {
        if (view === "ending" ? !endingSoon(c) : view !== "all" && state !== view) return false;
        return !q || c.code.toLowerCase().includes(q);
      })
      .map(({ c }) => c);
  }, [withState, view, search]);
  const paged = shown.slice((page - 1) * pageSize, page * pageSize);

  const toggle = async (c: Coupon, next: boolean) => {
    setBusyId(c.id);
    try {
      await dispatch(updateCouponStatus({ id: c.id, is_active: next })).unwrap();
      messageApi.success(next ? `${c.code} turned on` : `${c.code} turned off — riders can no longer use it`);
    } catch {
      // the global API error toast explains what went wrong
    } finally {
      setBusyId(null);
    }
  };

  const remove = (c: Coupon) => {
    modal.confirm({
      title: `Delete ${c.code}?`,
      content: "Riders can no longer use it and it can't be brought back. Turning it off keeps it for later.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await dispatch(deleteCoupon(c.id)).unwrap();
          messageApi.success(`${c.code} deleted`);
        } catch {
          // the global API error toast explains what went wrong
        }
      },
    });
  };

  const copy = (code: string) => navigator.clipboard?.writeText(code).then(() => messageApi.success(`${code} copied`));

  const columns: ColumnsType<Coupon> = [
    {
      title: "Code",
      key: "code",
      width: 240,
      render: (_, c) => {
        const why = brokenReason(c);
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="truncate font-mono text-[13px] font-semibold tracking-wide text-gray-900 dark:text-white">{c.code}</span>
              <Tooltip title="Copy code">
                <Button
                  type="text"
                  size="small"
                  aria-label={`Copy ${c.code}`}
                  icon={<Copy size={12} />}
                  onClick={(e) => {
                    e.stopPropagation();
                    copy(c.code);
                  }}
                />
              </Tooltip>
            </div>
            {why ? (
              <p className="flex items-center gap-1 truncate text-[11px] text-amber-700 dark:text-amber-300">
                <AlertTriangle size={11} className="shrink-0" />
                <span className="truncate">{why}</span>
              </p>
            ) : (
              eligibilityOf(c) === "one" && <p className="text-[11px] text-gray-500 dark:text-gray-400">For one rider only</p>
            )}
          </div>
        );
      },
    },
    {
      title: "Discount",
      key: "discount",
      width: 180,
      render: (_, c) => (
        <div>
          <p className={`text-[13px] font-semibold ${c.discount_type === "FREE_RIDE" ? "text-gray-500" : "text-emerald-600 dark:text-emerald-400"}`}>{discountLabel(c)}</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">{num(c.min_ride_amount) > 0 ? `Rides of ${inr(c.min_ride_amount)}+` : "Any fare"}</p>
        </div>
      ),
    },
    {
      title: "Limits",
      key: "limits",
      width: 150,
      render: (_, c) => (
        <div className="text-[12px] text-gray-600 dark:text-gray-400">
          <p>{num(c.per_user_limit) || 1}× per rider</p>
          <p className="text-gray-400">{c.usage_limit ? `${num(c.usage_limit).toLocaleString("en-IN")} in total` : "No total limit"}</p>
        </div>
      ),
    },
    {
      title: "Dates",
      key: "dates",
      width: 200,
      render: (_, c) => <span className={`text-[12px] ${endingSoon(c) ? "font-medium text-amber-700 dark:text-amber-300" : "text-gray-600 dark:text-gray-400"}`}>{validityLabel(c)}</span>,
    },
    {
      title: "Email",
      key: "email",
      width: 150,
      render: (_, c) => {
        const m = c.notify_status && c.notify_status !== "NONE" ? NOTIFY_META[c.notify_status] : null;
        if (!m) return <span className="text-[12px] text-gray-400">Not sent</span>;
        return (
          <div>
            <Badge tone={m.tone}>{m.label}</Badge>
            {(num(c.notify_count) > 0 || c.notify_sent_at) && (
              <p className="mt-0.5 text-[11px] text-gray-400">
                {num(c.notify_count) > 0 ? `${num(c.notify_count).toLocaleString("en-IN")} riders` : ""}
                {c.notify_sent_at ? `${num(c.notify_count) > 0 ? " · " : ""}${dayjs(c.notify_sent_at).format("D MMM")}` : ""}
              </p>
            )}
          </div>
        );
      },
    },
    {
      title: "Status",
      key: "status",
      width: 110,
      render: (_, c) => {
        const s = STATE_META[couponState(c)];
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
      width: 150,
      render: (_, c) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Tooltip title={canUpdateCoupon ? (c.is_active ? "Turn off" : "Turn on") : "You can't change coupons"}>
            <Switch size="small" checked={c.is_active} loading={busyId === c.id} disabled={!canUpdateCoupon} onChange={(v) => toggle(c, v)} aria-label={`${c.code} on`} />
          </Tooltip>
          {canUpdateCoupon && (
            <Tooltip title="Email riders">
              <Button type="text" size="small" aria-label={`Email riders about ${c.code}`} icon={<Mail size={14} />} onClick={() => setNotifyFor(c)} />
            </Tooltip>
          )}
          <Tooltip title={canUpdateCoupon ? "Edit" : "View"}>
            <Button type="text" size="small" aria-label={`Edit ${c.code}`} icon={<Pencil size={14} />} onClick={() => setCouponDrawer({ open: true, coupon: c })} />
          </Tooltip>
          {canDeleteCoupon && (
            <Tooltip title="Delete">
              <Button type="text" size="small" danger aria-label={`Delete ${c.code}`} icon={<Trash2 size={14} />} onClick={() => remove(c)} />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  const hasFilters = view !== "all" || !!search.trim();
  const resetFilters = () => {
    setView("all");
    setSearch("");
  };
  const firstLoad = couponsLoading && !coupons.length;

  const activeRules = useMemo(() => {
    const m: Partial<Record<Audience, ReferralConfig>> = {};
    configs.forEach((c) => {
      if (c.is_active && !m[c.user_type]) m[c.user_type] = c;
    });
    return m;
  }, [configs]);

  const loading = section === "coupons" ? couponsLoading : referralsLoading;

  if (!sections.length) {
    return (
      <div className="vd-page">
        <PageHeader title="Coupons & referrals" description="Rider discount codes and invite rewards" icon={<TicketPercent size={20} />} />
        <div className="px-6">
          <EmptyState icon={<ShieldAlert size={20} />} title="No access" description="Your role can't see coupons or referral rules." />
        </div>
      </div>
    );
  }

  return (
    <div className="vd-page">
      <PageHeader
        title="Coupons & referrals"
        description="Rider discount codes and invite rewards"
        icon={<TicketPercent size={20} />}
        actions={
          <>
            {canReadPromos && canReadRecharge && (
              <Tooltip title="Driver codes give extra ride value on recharge and live with the ride wallet">
                <Button type="text" icon={<ArrowUpRight size={14} />} iconPosition="end" onClick={() => navigate("/recharge-plans/offers")}>
                  Driver offers
                </Button>
              </Tooltip>
            )}
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={refresh} />
            </Tooltip>
            {section === "coupons" && canCreateCoupon && (
              <Button type="primary" icon={<Plus size={15} />} onClick={() => setCouponDrawer({ open: true, coupon: null })}>
                New coupon
              </Button>
            )}
            {section === "rules" && canCreateRule && (
              <Button type="primary" icon={<Plus size={15} />} onClick={() => setRuleDrawer({ open: true, rule: null, audience: "CUSTOMER" })}>
                New rule
              </Button>
            )}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        {sections.length > 1 && (
          <div className="shrink-0">
            <SegmentedTabs items={sections} value={section} onChange={setSection} />
          </div>
        )}

        {section === "coupons" && (
          <>
            <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
              <StatCard label="Live now" value={counts.live} icon={<Ticket size={18} />} tone={counts.live ? "green" : "gray"} hint="Riders can use these" loading={firstLoad} />
              <StatCard
                label="Ending this week"
                value={counts.ending}
                icon={<CalendarClock size={18} />}
                tone={counts.ending ? "amber" : "gray"}
                hint={counts.ending ? "Extend or let them end" : "Nothing ending soon"}
                loading={firstLoad}
              />
              <StatCard label="Scheduled" value={counts.scheduled} icon={<Clock size={18} />} tone={counts.scheduled ? "sky" : "gray"} hint="Start later" loading={firstLoad} />
              <StatCard
                label="Not working"
                value={broken}
                icon={<AlertTriangle size={18} />}
                tone={broken ? "amber" : "gray"}
                hint={broken ? "On, but riders get nothing" : "Every live coupon works"}
                loading={firstLoad}
              />
            </div>

            <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
              <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-3 dark:border-gray-800" role="tablist" aria-label="Coupon status">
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
                <SearchInput value={search} onChange={setSearch} placeholder="Search code…" className="w-full sm:w-[300px]" />
                {hasFilters && (
                  <Button type="text" icon={<X size={14} />} onClick={resetFilters}>
                    Reset
                  </Button>
                )}
                {total > coupons.length && (
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-amber-700 dark:text-amber-300">
                    <AlertTriangle size={13} /> Showing the newest {coupons.length} of {total} coupons
                  </span>
                )}
              </div>

              <div className="min-h-0 flex-1">
                <Table
                  columns={columns}
                  dataSource={paged}
                  rowKey="id"
                  loading={couponsLoading}
                  pagination={false}
                  tableLayout="fixed"
                  className="vd-table"
                  scroll={{ x: 1180, y: "calc(100vh - 520px)" }}
                  onRow={(c) => ({
                    onClick: () => setCouponDrawer({ open: true, coupon: c }),
                    onKeyDown: (e) => {
                      if (e.key === "Enter") setCouponDrawer({ open: true, coupon: c });
                    },
                    tabIndex: 0,
                    className: "cursor-pointer",
                  })}
                  locale={{
                    emptyText:
                      couponError && !coupons.length ? (
                        <EmptyState icon={<AlertTriangle size={20} />} title="Couldn't load coupons" description="The coupons service didn't respond." action={<Button onClick={refresh}>Try again</Button>} />
                      ) : hasFilters ? (
                        <EmptyState icon={<Ticket size={20} />} title="No coupons here" description="Try another tab or search." action={<Button onClick={resetFilters}>Show all</Button>} />
                      ) : (
                        <EmptyState
                          icon={<TicketPercent size={20} />}
                          title="No coupons yet"
                          description="Create a code riders can enter for money off a ride."
                          action={
                            canCreateCoupon ? (
                              <Button type="primary" icon={<Plus size={14} />} onClick={() => setCouponDrawer({ open: true, coupon: null })}>
                                New coupon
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
          </>
        )}

        {section === "rules" && (
          <ReferralRulesPanel
            configs={configs}
            loading={referralsLoading}
            canCreate={canCreateRule}
            canUpdate={canUpdateRule}
            canDelete={canDeleteRule}
            onEdit={(rule) => setRuleDrawer({ open: true, rule, audience: rule.user_type })}
            onNew={(audience) => setRuleDrawer({ open: true, rule: null, audience })}
          />
        )}

        {section === "activity" && <ReferralActivityPanel logs={logs} loading={referralsLoading} audience={logAudience} onAudience={setLogAudience} />}
      </div>

      <CouponFormDrawer
        open={couponDrawer.open}
        coupon={couponDrawer.coupon}
        existingCodes={coupons.map((c) => c.code)}
        canSave={couponDrawer.coupon ? canUpdateCoupon : canCreateCoupon}
        onClose={() => setCouponDrawer({ open: false, coupon: null })}
      />
      <NotifyModal open={!!notifyFor} coupon={notifyFor} onClose={() => setNotifyFor(null)} onSent={() => dispatch(fetchCoupons(COUPON_LIST_PARAMS))} />
      <ReferralFormDrawer
        open={ruleDrawer.open}
        rule={ruleDrawer.rule}
        defaultAudience={ruleDrawer.audience}
        activeRules={activeRules}
        canSave={ruleDrawer.rule ? canUpdateRule : canCreateRule}
        onClose={() => setRuleDrawer((d) => ({ ...d, open: false }))}
      />
    </div>
  );
};

export default CouponsPage;
