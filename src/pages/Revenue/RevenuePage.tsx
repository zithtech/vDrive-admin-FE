import React, { useMemo, useState } from "react";
import { Button, DatePicker, Tooltip } from "antd";
import { ChartColumn, Info, RefreshCw } from "lucide-react";
import dayjs, { type Dayjs } from "dayjs";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PageHeader } from "../../components/ui";
import { useAppSelector } from "../../store/hooks";
import type { DayRange } from "../../api/revenueApi";
import { daysIn, rangeLabel } from "../../components/Revenue/revenueFormat";
import OverviewPanel from "./OverviewPanel";
import PaymentsPanel from "./PaymentsPanel";
import CreditsPanel from "./CreditsPanel";
import StatementPanel from "./StatementPanel";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "recharges", label: "Ride recharges" },
  { key: "topups", label: "Wallet top-ups" },
  { key: "credits", label: "Credits given" },
  { key: "reports", label: "Yearly statement" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const fmt = (d: Dayjs) => d.format("YYYY-MM-DD");

/** Date range from ?from=&to= (India-time days); default the last 30 days. */
const useRange = (): [DayRange, (r: DayRange) => void] => {
  const [params, setParams] = useSearchParams();
  const from = params.get("from");
  const to = params.get("to");
  const range = useMemo<DayRange>(() => {
    if (from && to && DAY.test(from) && DAY.test(to) && from <= to) return { from, to };
    return { from: fmt(dayjs().subtract(29, "day")), to: fmt(dayjs()) };
  }, [from, to]);
  const set = (r: DayRange) =>
    setParams(
      (p) => {
        p.set("from", r.from);
        p.set("to", r.to);
        return p;
      },
      { replace: true },
    );
  return [range, set];
};

const PRESETS: { label: string; value: [Dayjs, Dayjs] }[] = [
  { label: "Today", value: [dayjs(), dayjs()] },
  { label: "Yesterday", value: [dayjs().subtract(1, "day"), dayjs().subtract(1, "day")] },
  { label: "Last 7 days", value: [dayjs().subtract(6, "day"), dayjs()] },
  { label: "Last 30 days", value: [dayjs().subtract(29, "day"), dayjs()] },
  { label: "This month", value: [dayjs().startOf("month"), dayjs()] },
  {
    label: "Last month",
    value: [
      dayjs().subtract(1, "month").startOf("month"),
      dayjs().subtract(1, "month").endOf("month"),
    ],
  },
  { label: "Last 90 days", value: [dayjs().subtract(89, "day"), dayjs()] },
  { label: "This year", value: [dayjs().startOf("year"), dayjs()] },
  {
    label: "Last year",
    value: [dayjs().subtract(1, "year").startOf("year"), dayjs().subtract(1, "year").endOf("year")],
  },
];

/**
 * Revenue: money T2Drive received through Razorpay — driver ride-wallet recharges,
 * driver main-wallet top-ups and customer wallet top-ups. Trip fares are not revenue.
 */
const RevenuePage: React.FC = () => {
  const { tab } = useParams<{ tab: TabKey }>();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [range, setRange] = useRange();
  const [refreshKey, setRefreshKey] = useState(0);
  const user = useAppSelector((s) => s.auth.currentUser);
  const perms =
    (user?.permissions as Record<string, Record<string, boolean>> | undefined)?.revenue || {};
  const canExport = user?.role === "super_admin" || !!perms.export;

  if (!TABS.some((t) => t.key === tab)) return <Navigate to="/revenue/overview" replace />;
  const qs = search.toString();

  return (
    <div className="vd-page">
      <PageHeader
        title="Revenue"
        description="Money paid in: ride recharges and wallet top-ups (India time)"
        icon={<ChartColumn size={20} />}
        actions={
          <>
            {tab !== "reports" && (
              <DatePicker.RangePicker
                allowClear={false}
                value={[dayjs(range.from), dayjs(range.to)]}
                presets={PRESETS}
                format="D MMM YYYY"
                disabledDate={(d) => d.isAfter(dayjs(), "day")}
                onChange={(v) => v?.[0] && v?.[1] && setRange({ from: fmt(v[0]), to: fmt(v[1]) })}
                aria-label="Date range"
              />
            )}
            <Tooltip title="Refresh">
              <Button
                aria-label="Refresh"
                icon={<RefreshCw size={15} />}
                onClick={() => setRefreshKey((k) => k + 1)}
              />
            </Tooltip>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-5 md:px-6">
        <section className="vd-card flex min-h-[460px] flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-end justify-between gap-3 border-b border-gray-100 px-3 pt-3 dark:border-gray-800">
            <div
              className="no-scrollbar flex gap-1 overflow-x-auto"
              role="tablist"
              aria-label="Revenue views"
            >
              {TABS.map((t) => {
                const on = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => navigate(`/revenue/${t.key}${qs ? `?${qs}` : ""}`)}
                    className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                      on
                        ? "font-semibold text-brand-700 dark:text-brand-300"
                        : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {t.label}
                    {on && (
                      <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />
                    )}
                  </button>
                );
              })}
            </div>
            {tab !== "reports" && (
              <span className="hidden shrink-0 pb-2.5 text-[12px] text-gray-500 lg:inline dark:text-gray-400">
                {rangeLabel(range)} · {daysIn(range)} day{daysIn(range) === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {tab === "overview" && <OverviewPanel range={range} refreshKey={refreshKey} />}
          {tab === "recharges" && (
            <PaymentsPanel
              key="recharges"
              kind="recharges"
              range={range}
              canExport={canExport}
              refreshKey={refreshKey}
            />
          )}
          {tab === "topups" && (
            <PaymentsPanel
              key="topups"
              kind="topups"
              range={range}
              canExport={canExport}
              refreshKey={refreshKey}
            />
          )}
          {tab === "credits" && (
            <CreditsPanel range={range} canExport={canExport} refreshKey={refreshKey} />
          )}
          {tab === "reports" && <StatementPanel canExport={canExport} refreshKey={refreshKey} />}
        </section>

        <p className="m-0 -mt-1 flex shrink-0 items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400">
          <Info size={12} /> Counts only payments received through Razorpay. Trip fares, penalties
          and wallet spending are not revenue: that money was already counted when it was topped up.
        </p>
      </div>
    </div>
  );
};

export default RevenuePage;
