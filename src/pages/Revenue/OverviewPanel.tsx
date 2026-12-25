import React, { useEffect, useState } from "react";
import { Alert, Segmented, Spin } from "antd";
import { ArrowDownRight, ArrowUpRight, CarFront, Gift, IndianRupee, Minus, Users, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { SectionCard, StatCard } from "../../components/ui";
import {
  revenueApi,
  type DayRange,
  type Group,
  type PaymentChecks,
  type RevenueSeries,
  type RevenueSummary,
  type TopPayer,
} from "../../api/revenueApi";
import { rs, when } from "../../components/Finance/labels";
import RevenueChart, { RevenueLegend } from "../../components/Revenue/RevenueChart";
import { changePct, daysIn, defaultGroup, rangeLabel, SOURCE_LABEL, SOURCE_ORDER, sourceColors } from "../../components/Revenue/revenueFormat";
import { useTheme } from "../../contexts/ThemeContext";

/** "▲ 12% vs previous 30 days" — text and an arrow, never colour alone. */
const Change = ({ now, before, days, short }: { now: number; before: number; days: number; short?: boolean }) => {
  const pct = changePct(now, before);
  const span = `previous ${days} day${days === 1 ? "" : "s"}`;
  if (pct === null) {
    if (short) return <>{now > 0 ? "new" : ""}</>;
    return <>{now > 0 ? `Nothing in the ${span}` : `No payments in this or the ${span}`}</>;
  }
  const Icon = pct > 0.05 ? ArrowUpRight : pct < -0.05 ? ArrowDownRight : Minus;
  const tone = pct > 0.05 ? "text-emerald-600 dark:text-emerald-400" : pct < -0.05 ? "text-rose-600 dark:text-rose-400" : "text-gray-500";
  return (
    <span className="inline-flex items-center gap-0.5">
      <Icon size={12} className={tone} />
      <span className={tone}>
        {pct > 0 ? "+" : ""}
        {pct.toFixed(Math.abs(pct) < 10 ? 1 : 0)}%
      </span>
      {!short && <span className="ml-1">vs {span}</span>}
    </span>
  );
};

const TopList = ({ title, rows, loading, to }: { title: string; rows: TopPayer[]; loading: boolean; to: string }) => (
  <SectionCard
    title={title}
    action={
      <Link to={to} className="text-[12px] text-brand-600 hover:underline dark:text-brand-300">
        See all payments
      </Link>
    }
    bodyClassName="p-0"
  >
    {loading ? (
      <div className="flex h-[180px] items-center justify-center">
        <Spin size="small" />
      </div>
    ) : rows.length === 0 ? (
      <p className="m-0 px-4 py-8 text-center text-[12.5px] text-gray-500">No payments in this period.</p>
    ) : (
      <ol className="m-0 list-none divide-y divide-gray-100 p-0 dark:divide-gray-800">
        {rows.map((r, i) => (
          <li key={r.party_id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-4 text-right text-[12px] tabular-nums text-gray-400">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[13px] font-medium text-gray-900 dark:text-gray-100">{r.party_name || "—"}</p>
              <p className="m-0 truncate text-[11.5px] text-gray-500">
                {[r.party_code, r.party_phone].filter(Boolean).join(" · ")} · last paid {when(r.last_paid_at)}
              </p>
            </div>
            <div className="text-right">
              <p className="m-0 text-[13px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{rs(r.amount_paise)}</p>
              <p className="m-0 text-[11px] text-gray-500">{r.count} payment{r.count === 1 ? "" : "s"}</p>
            </div>
          </li>
        ))}
      </ol>
    )}
  </SectionCard>
);

/** Totals, revenue over time, where it came from, top payers and payment checks. */
const OverviewPanel: React.FC<{ range: DayRange; refreshKey: number }> = ({ range, refreshKey }) => {
  const { theme } = useTheme();
  const colors = sourceColors(theme === "dark");
  const [summary, setSummary] = useState<RevenueSummary | null>(null);
  const [series, setSeries] = useState<RevenueSeries | null>(null);
  const [group, setGroup] = useState<Group>(defaultGroup(range));
  const [view, setView] = useState<"chart" | "table">("chart");
  const [drivers, setDrivers] = useState<TopPayer[]>([]);
  const [customers, setCustomers] = useState<TopPayer[]>([]);
  const [topLoading, setTopLoading] = useState(true);
  const [checks, setChecks] = useState<PaymentChecks | null>(null);

  // A new range picks a fitting bucket size again.
  useEffect(() => setGroup(defaultGroup(range)), [range]);

  useEffect(() => {
    let live = true;
    setSummary(null);
    setTopLoading(true);
    Promise.all([revenueApi.summary(range), revenueApi.topPayers(range, "DRIVER"), revenueApi.topPayers(range, "CUSTOMER")])
      .then(([s, d, c]) => {
        if (!live) return;
        setSummary(s);
        setDrivers(d);
        setCustomers(c);
      })
      .catch(() => undefined) // the API interceptor shows the error
      .finally(() => live && setTopLoading(false));
    return () => {
      live = false;
    };
  }, [range, refreshKey]);

  useEffect(() => {
    let live = true;
    setSeries(null);
    revenueApi
      .timeseries(range, group)
      .then((s) => live && setSeries(s))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [range, group, refreshKey]);

  useEffect(() => {
    revenueApi.checks().then(setChecks).catch(() => undefined);
  }, [refreshKey]);

  const days = daysIn(range);
  const total = summary?.total.amount_paise ?? 0;
  const by = summary?.by_source;
  const prev = summary?.previous.by_source;
  const icons = { RIDE_RECHARGE: <Zap size={17} />, DRIVER_TOPUP: <CarFront size={17} />, CUSTOMER_TOPUP: <Users size={17} /> };
  const who = { RIDE_RECHARGE: "driver", DRIVER_TOPUP: "driver", CUSTOMER_TOPUP: "customer" } as const;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const problems = checks ? checks.duplicate_orders.length + checks.paid_without_payment_id.length : 0;
  const stale = checks?.stale_unpaid_orders.length ?? 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      {checks && problems > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`${problems} payment record${problems === 1 ? " needs" : "s need"} checking`}
          description={[
            checks.duplicate_orders.length && `${checks.duplicate_orders.length} Razorpay order(s) counted more than once`,
            checks.paid_without_payment_id.length && `${checks.paid_without_payment_id.length} recharge(s) marked paid with no Razorpay payment id`,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      )}
      {checks && stale > 0 && (
        <Alert
          type="info"
          showIcon
          message={`${stale} ride recharge order${stale === 1 ? " is" : "s are"} still unpaid after a day`}
          description="Not counted as revenue. If the driver says they paid, check the order in Razorpay."
        />
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total revenue"
          value={rs(total)}
          icon={<IndianRupee size={17} />}
          tone="green"
          hint={summary ? <Change now={total} before={summary.previous.total.amount_paise} days={days} /> : undefined}
          loading={!summary}
        />
        {SOURCE_ORDER.map((s) => (
          <StatCard
            key={s}
            label={SOURCE_LABEL[s]}
            value={rs(by?.[s].amount_paise)}
            icon={icons[s]}
            tone={s === "CUSTOMER_TOPUP" ? "sky" : s === "DRIVER_TOPUP" ? "amber" : "brand"}
            hint={
              by && prev ? (
                <>
                  {plural(by[s].count, "payment")} · {plural(by[s].payers, who[s])}
                  {(by[s].amount_paise > 0 || prev[s].amount_paise > 0) && (
                    <>
                      {" · "}
                      <Change now={by[s].amount_paise} before={prev[s].amount_paise} days={days} short />
                    </>
                  )}
                </>
              ) : undefined
            }
            loading={!summary}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <SectionCard
          title="Revenue over time"
          description={rangeLabel(range)}
          className="xl:col-span-2"
          action={
            <>
              <Segmented
                size="small"
                value={group}
                onChange={(v) => setGroup(v as Group)}
                options={[
                  { value: "day", label: "Daily", disabled: days > 400 },
                  { value: "week", label: "Weekly" },
                  { value: "month", label: "Monthly" },
                ]}
              />
              <Segmented
                size="small"
                value={view}
                onChange={(v) => setView(v as "chart" | "table")}
                options={[
                  { value: "chart", label: "Chart" },
                  { value: "table", label: "Table" },
                ]}
              />
            </>
          }
        >
          <div className="mb-3">
            <RevenueLegend dark={theme === "dark"} />
          </div>
          {series ? (
            <RevenueChart points={series.points} group={series.group} view={view} />
          ) : (
            <div className="flex h-[300px] items-center justify-center">
              <Spin size="small" />
            </div>
          )}
        </SectionCard>

        <SectionCard title="Where it came from" description={`${summary?.total.count ?? 0} payments`}>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {SOURCE_ORDER.map((s) => {
              const amt = by?.[s].amount_paise ?? 0;
              const share = total > 0 ? (amt / total) * 100 : 0;
              return (
                <li key={s}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="flex items-center gap-1.5 text-gray-700 dark:text-gray-200">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[s] }} />
                      {SOURCE_LABEL[s]}
                    </span>
                    <span className="tabular-nums font-semibold text-gray-900 dark:text-gray-50">
                      {rs(amt)} <span className="font-normal text-gray-500">· {share.toFixed(share > 0 && share < 10 ? 1 : 0)}%</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div className="h-full rounded-full" style={{ width: `${share}%`, background: colors[s] }} />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-5 rounded-lg border border-dashed border-gray-200 px-3 py-2.5 dark:border-gray-700">
            <p className="m-0 flex items-center gap-1.5 text-[12px] font-medium text-gray-700 dark:text-gray-200">
              <Gift size={13} className="text-gray-400" /> Credits given (not revenue)
            </p>
            <p className="m-0 mt-0.5 text-[15px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">
              {rs(summary?.credits_given.CASH.amount_paise)}
              {!!summary?.credits_given.RIDE_VALUE.amount_paise && (
                <span className="ml-2 text-[12px] font-normal text-gray-500">+ {rs(summary.credits_given.RIDE_VALUE.amount_paise)} ride value</span>
              )}
            </p>
            <p className="m-0 mt-0.5 text-[11.5px] text-gray-500">
              Refunds, cancellation pay to drivers, admin, referral and promo credits. No money came in for these.
            </p>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TopList title="Top paying drivers" rows={drivers} loading={topLoading} to="/revenue/recharges" />
        <TopList title="Top paying customers" rows={customers} loading={topLoading} to="/revenue/topups" />
      </div>
    </div>
  );
};

export default OverviewPanel;
