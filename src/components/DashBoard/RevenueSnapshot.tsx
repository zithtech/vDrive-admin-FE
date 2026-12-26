import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import dayjs from "dayjs";
import { Link } from "react-router-dom";
import { SectionCard } from "../ui";
import { revenueApi, type RevenueSummary } from "../../api/revenueApi";
import { rs } from "../Finance/labels";
import { SOURCE_LABEL, SOURCE_ORDER, sourceColors } from "../Revenue/revenueFormat";
import { useTheme } from "../../contexts/ThemeContext";

const fmt = (d: dayjs.Dayjs) => d.format("YYYY-MM-DD");
const isSummary = (v: unknown): v is RevenueSummary =>
  !!v && typeof v === "object" && typeof (v as RevenueSummary).total?.amount_paise === "number" && !!(v as RevenueSummary).by_source;

const Figure = ({ label, s, loading }: { label: string; s: RevenueSummary | null; loading: boolean }) => (
  <div className="min-w-0">
    <p className="m-0 text-[12px] font-medium text-gray-500 dark:text-gray-400">{label}</p>
    {loading ? (
      <div className="mt-1.5 h-6 w-20 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
    ) : (
      <p className="m-0 mt-0.5 text-[22px] font-bold leading-7 tabular-nums text-gray-900 dark:text-gray-50">{rs(s?.total.amount_paise)}</p>
    )}
    <p className="m-0 mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
      {s ? `${s.total.count} payment${s.total.count === 1 ? "" : "s"}` : "\u00a0"}
    </p>
  </div>
);

/**
 * T2Drive revenue on the dashboard: money paid in today and this month
 * (ride recharges + driver and customer wallet top-ups). Shown only with revenue.read.
 */
const RevenueSnapshot: React.FC = () => {
  const { theme } = useTheme();
  const colors = sourceColors(theme === "dark");
  const [today, setToday] = useState<RevenueSummary | null>(null);
  const [month, setMonth] = useState<RevenueSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const now = dayjs();
    Promise.all([
      revenueApi.summary({ from: fmt(now), to: fmt(now) }),
      revenueApi.summary({ from: fmt(now.startOf("month")), to: fmt(now) }),
    ])
      .then(([t, m]) => {
        // An unexpected answer shows dashes instead of crashing the dashboard.
        setToday(isSummary(t) ? t : null);
        setMonth(isSummary(m) ? m : null);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const total = month?.total.amount_paise ?? 0;
  return (
    <SectionCard
      title="T2Drive revenue"
      description="Money paid in: ride recharges and wallet top-ups"
      action={
        <Link to="/revenue/overview" className="inline-flex items-center gap-1 text-[12px] text-brand-600 hover:underline dark:text-brand-300">
          Open revenue <ArrowRight size={12} />
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-4 md:grid-cols-[1fr_1fr_2fr] md:items-center">
        <Figure label="Today" s={today} loading={loading} />
        <Figure label={`This month (${dayjs().format("MMMM")})`} s={month} loading={loading} />
        <div className="col-span-2 md:col-span-1">
          {/* Month split by source, as one bar with a labelled legend. */}
          <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800" role="img" aria-label="This month by source">
            {total > 0 &&
              SOURCE_ORDER.map((s) => {
                const amt = month?.by_source[s]?.amount_paise ?? 0;
                return amt > 0 ? <div key={s} style={{ width: `${(amt / total) * 100}%`, background: colors[s] }} /> : null;
              })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {SOURCE_ORDER.map((s) => (
              <span key={s} className="flex items-center gap-1.5 text-[12px] text-gray-600 dark:text-gray-300">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[s] }} />
                {SOURCE_LABEL[s]}
                <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-50">{rs(month?.by_source[s]?.amount_paise)}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </SectionCard>
  );
};

export default RevenueSnapshot;
