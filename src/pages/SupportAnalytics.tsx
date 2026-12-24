import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, DatePicker, Segmented, Spin, Tooltip } from "antd";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip as ChartTip, XAxis, YAxis } from "recharts";
import { ChartColumn, CheckCircle2, Clock, Inbox, MessageSquareReply, RefreshCw, Table2, Timer } from "lucide-react";
import { useNavigate } from "react-router-dom";
import dayjs, { type Dayjs } from "dayjs";
import axiosIns from "../api/axios";
import { useTheme } from "../contexts/ThemeContext";
import { chartChrome } from "../components/DashBoard/chartTheme";
import { Badge, EmptyState, MiniStat, PageHeader, SectionCard, SegmentedTabs, StatCard } from "../components/ui";
import { callsApi } from "../api/callsApi";
import { durationLabel, type CallSummary } from "../components/Calls/callUtils";
import { PRIORITY_META, categoryLabel, isOpen, personOf, shortId, sideOf, type SupportTicket } from "../components/Support/supportUtils";

type Who = "all" | "drivers" | "customers";
type Range = [Dayjs, Dayjs];

/** Validated with the dataviz palette checker (CVD ΔE ≥ 20, contrast ≥ 3:1) on each surface. */
const seriesColors = (dark: boolean) => (dark ? { opened: "#60a5fa", resolved: "#10b981" } : { opened: "#3b82f6", resolved: "#059669" });

const PRESETS: { key: string; label: string; days: number }[] = [
  { key: "7", label: "7 days", days: 7 },
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
];

const lastDays = (n: number): Range => [dayjs().subtract(n - 1, "day").startOf("day"), dayjs().endOf("day")];

const duration = (mins: number | null | undefined) => {
  if (mins === null || mins === undefined || !isFinite(mins)) return "—";
  if (mins < 1) return "< 1 min";
  if (mins < 60) return `${Math.round(mins)} min`;
  if (mins < 60 * 24) return `${(mins / 60).toFixed(mins < 600 ? 1 : 0)} h`;
  return `${(mins / 1440).toFixed(1)} days`;
};

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

type Ticket = SupportTicket & { resolved_at?: string | null };
const isDone = (t: Ticket) => t.status === "resolved" || t.status === "closed";
const doneAt = (t: Ticket) => (isDone(t) ? t.resolved_at || t.updated_at : null);
const resolutionMins = (t: Ticket) => {
  const d = doneAt(t);
  return d ? Math.max(0, dayjs(d).diff(dayjs(t.created_at), "minute")) : null;
};
const inRange = (iso: string | null | undefined, r: Range) => !!iso && !dayjs(iso).isBefore(r[0]) && !dayjs(iso).isAfter(r[1]);

/* ───────── Trend tooltip ───────── */

const TrendTip = ({ active, payload, label }: { active?: boolean; payload?: { dataKey: string; value: number; color: string }[]; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 shadow-sm text-[12px]">
      <p className="m-0 mb-1 font-medium text-gray-900 dark:text-gray-50">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="m-0 flex items-center gap-2 text-gray-600 dark:text-gray-300">
          <span className="w-2.5 h-[2px] rounded-full" style={{ background: p.color }} />
          {p.dataKey === "opened" ? "Opened" : "Resolved"}
          <b className="ml-auto pl-3 tabular-nums text-gray-900 dark:text-gray-50">{p.value}</b>
        </p>
      ))}
    </div>
  );
};

/* ───────── Page ───────── */

const SupportAnalytics: React.FC = () => {
  const navigate = useNavigate();
  const { isDarkMode } = useTheme();
  const chrome = chartChrome(isDarkMode);
  const colors = seriesColors(isDarkMode);

  const [drivers, setDrivers] = useState<Ticket[]>([]);
  const [customers, setCustomers] = useState<Ticket[]>([]);
  const [driverTotal, setDriverTotal] = useState(0);
  const [firstReply, setFirstReply] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);

  const [who, setWho] = useState<Who>("all");
  const [preset, setPreset] = useState<string>("30");
  const [range, setRange] = useState<Range>(() => lastDays(30));
  const [asTable, setAsTable] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, c, s] = await Promise.allSettled([
        axiosIns.get("/api/support-management/tickets", { params: { limit: 1000 } }),
        axiosIns.get("/api/support-management/tickets/user/all"),
        axiosIns.get("/api/support-management/tickets/stats", { silent: true } as Parameters<typeof axiosIns.get>[1]),
      ]);
      if (d.status === "fulfilled") {
        setDrivers(d.value.data?.data?.tickets || []);
        setDriverTotal(Number(d.value.data?.data?.pagination?.total || 0));
      }
      if (c.status === "fulfilled") setCustomers(c.value.data?.data || []);
      if (s.status === "fulfilled") {
        const v = Number(s.value.data?.data?.avg_response_minutes);
        setFirstReply(isFinite(v) && v > 0 ? v : null);
      }
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  // Phone desk figures (today). Hidden if the call service isn't available.
  const [calls, setCalls] = useState<CallSummary | null>(null);
  const loadCalls = useCallback(() => {
    callsApi.summary().then(setCalls).catch(() => setCalls(null));
  }, []);

  useEffect(() => {
    load();
    loadCalls();
  }, [load, loadCalls]);

  const tickets = useMemo(() => (who === "drivers" ? drivers : who === "customers" ? customers : [...drivers, ...customers]), [who, drivers, customers]);

  const opened = useMemo(() => tickets.filter((t) => inRange(t.created_at, range)), [tickets, range]);
  const resolved = useMemo(() => tickets.filter((t) => inRange(doneAt(t), range)), [tickets, range]);
  const openNow = useMemo(() => tickets.filter((t) => isOpen(t)).sort((a, b) => dayjs(a.created_at).valueOf() - dayjs(b.created_at).valueOf()), [tickets]);
  const medianResolution = useMemo(() => median(resolved.map(resolutionMins).filter((x): x is number => x !== null)), [resolved]);
  const resolvedShare = opened.length ? Math.round((opened.filter(isDone).length / opened.length) * 100) : null;
  const oldestMins = openNow.length ? dayjs().diff(dayjs(openNow[0].created_at), "minute") : 0;

  // Trend: by day up to 60 days, by week beyond.
  const trend = useMemo(() => {
    const days = range[1].diff(range[0], "day") + 1;
    const weekly = days > 60;
    const unit = weekly ? "week" : "day";
    const buckets: { key: string; label: string; opened: number; resolved: number }[] = [];
    let cur = range[0].startOf(unit);
    while (!cur.isAfter(range[1])) {
      buckets.push({ key: cur.format("YYYY-MM-DD"), label: weekly ? `Wk of ${cur.format("D MMM")}` : cur.format(days > 14 ? "D MMM" : "ddd D"), opened: 0, resolved: 0 });
      cur = cur.add(1, unit);
    }
    const idx = (iso: string) => buckets.findIndex((b) => b.key === dayjs(iso).startOf(unit).format("YYYY-MM-DD"));
    opened.forEach((t) => {
      const i = idx(t.created_at);
      if (i >= 0) buckets[i].opened++;
    });
    resolved.forEach((t) => {
      const i = idx(doneAt(t) as string);
      if (i >= 0) buckets[i].resolved++;
    });
    return { buckets, weekly };
  }, [opened, resolved, range]);

  const topics = useMemo(() => {
    const map = new Map<string, { key: string; total: number; open: number; mins: number[] }>();
    opened.forEach((t) => {
      const k = t.category || "general";
      const e = map.get(k) ?? { key: k, total: 0, open: 0, mins: [] };
      e.total++;
      if (isOpen(t)) e.open++;
      const m = resolutionMins(t);
      if (m !== null) e.mins.push(m);
      map.set(k, e);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [opened]);
  const topicMax = topics[0]?.total || 1;

  const priorities = useMemo(
    () =>
      (["high", "medium", "low"] as const).map((p) => ({
        key: p,
        total: opened.filter((t) => t.priority === p).length,
        open: openNow.filter((t) => t.priority === p).length,
      })),
    [opened, openNow],
  );

  const truncated = (who !== "customers" && driverTotal > drivers.length) || false;
  const periodLabel = preset === "custom" ? `${range[0].format("D MMM")} – ${range[1].format("D MMM YYYY")}` : `Last ${PRESETS.find((p) => p.key === preset)?.label}`;

  return (
    <div className="vd-page vd-page--scroll">
      <PageHeader
        title="Support analytics"
        description="How many people need help, about what, and how fast the team responds"
        icon={<ChartColumn size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={() => { load(); loadCalls(); }} />
            </Tooltip>
            <Button icon={<Inbox size={15} />} onClick={() => navigate("/support-tickets")}>
              Open inbox
            </Button>
          </>
        }
      />

      <div className="px-4 md:px-6 pb-8 space-y-4">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedTabs<Who>
            items={[
              { key: "all", label: "Everyone" },
              { key: "drivers", label: "Drivers" },
              { key: "customers", label: "Riders" },
            ]}
            value={who}
            onChange={setWho}
          />
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <Segmented
              value={preset}
              onChange={(v) => {
                const p = PRESETS.find((x) => x.key === v);
                setPreset(String(v));
                if (p) setRange(lastDays(p.days));
              }}
              options={[...PRESETS.map((p) => ({ value: p.key, label: p.label })), { value: "custom", label: "Custom" }]}
            />
            {preset === "custom" && (
              <DatePicker.RangePicker
                value={range}
                allowClear={false}
                disabledDate={(d) => d.isAfter(dayjs().endOf("day"))}
                onChange={(d) => d?.[0] && d?.[1] && setRange([d[0].startOf("day"), d[1].endOf("day")])}
              />
            )}
          </div>
        </div>

        {truncated && (
          <p className="m-0 rounded-lg bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-800 dark:text-amber-300">
            Showing the latest {drivers.length.toLocaleString("en-IN")} of {driverTotal.toLocaleString("en-IN")} driver tickets — older ones aren't counted.
          </p>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          <StatCard label="New tickets" value={opened.length} icon={<Inbox size={18} />} tone="brand" hint={periodLabel} loading={!loaded} />
          <StatCard
            label="Resolved"
            value={resolved.length}
            icon={<CheckCircle2 size={18} />}
            tone="green"
            hint={resolvedShare === null ? "In this period" : `${resolvedShare}% of new tickets closed`}
            loading={!loaded}
          />
          <StatCard
            label="Open right now"
            value={openNow.length}
            icon={<Clock size={18} />}
            tone={openNow.length ? (oldestMins > 1440 ? "red" : "amber") : "gray"}
            hint={openNow.length ? `Oldest waiting ${duration(oldestMins)}` : "Inbox is clear"}
            loading={!loaded}
          />
          <StatCard label="Typical time to resolve" value={duration(medianResolution)} icon={<Timer size={18} />} tone="sky" hint="Median, tickets resolved in period" loading={!loaded} />
          <StatCard label="Avg first reply" value={duration(firstReply)} icon={<MessageSquareReply size={18} />} tone="gray" hint="Driver tickets, all time" loading={!loaded} />
        </div>

        {/* Trend */}
        <SectionCard
          title="Opened vs resolved"
          description={trend.weekly ? "Per week" : "Per day"}
          action={
            <Tooltip title={asTable ? "Show chart" : "Show as table"}>
              <Button size="small" type="text" aria-pressed={asTable} aria-label={asTable ? "Show chart" : "Show as table"} icon={asTable ? <ChartColumn size={14} /> : <Table2 size={14} />} onClick={() => setAsTable((v) => !v)} />
            </Tooltip>
          }
        >
          {!loaded ? (
            <div className="h-[260px] flex items-center justify-center">
              <Spin />
            </div>
          ) : !opened.length && !resolved.length ? (
            <div className="h-[260px] flex items-center justify-center">
              <EmptyState icon={<ChartColumn size={20} />} title="No tickets in this period" description="Try a longer date range." />
            </div>
          ) : asTable ? (
            <div className="max-h-[260px] overflow-y-auto custom-scrollbar">
              <table className="w-full text-[12.5px]">
                <thead className="sticky top-0 bg-white dark:bg-[#111827]">
                  <tr className="text-left text-gray-500 dark:text-gray-400">
                    <th className="py-1.5 font-medium">{trend.weekly ? "Week" : "Day"}</th>
                    <th className="py-1.5 font-medium text-right">Opened</th>
                    <th className="py-1.5 font-medium text-right">Resolved</th>
                  </tr>
                </thead>
                <tbody>
                  {trend.buckets.map((b) => (
                    <tr key={b.key} className="border-t border-gray-100 dark:border-gray-800">
                      <td className="py-1.5 text-gray-700 dark:text-gray-300">{b.label}</td>
                      <td className="py-1.5 text-right tabular-nums text-gray-900 dark:text-gray-100">{b.opened}</td>
                      <td className="py-1.5 text-right tabular-nums text-gray-900 dark:text-gray-100">{b.resolved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              className="h-[260px]"
              role="img"
              aria-label={`Line chart. ${opened.length} tickets opened and ${resolved.length} resolved, ${periodLabel.toLowerCase()}. Use "Show as table" for each ${trend.weekly ? "week" : "day"}.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend.buckets} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={chrome.grid} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: chrome.axis, fontSize: 12 }} dy={8} minTickGap={16} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: chrome.axis, fontSize: 12 }} allowDecimals={false} />
                  <ChartTip content={<TrendTip />} cursor={{ stroke: chrome.axis, strokeWidth: 1, strokeDasharray: "4 4" }} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    height={28}
                    iconType="plainline"
                    formatter={(v: string) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{v === "opened" ? "Opened" : "Resolved"}</span>}
                  />
                  {(["opened", "resolved"] as const).map((k) => (
                    <Line
                      key={k}
                      type="monotone"
                      dataKey={k}
                      stroke={colors[k]}
                      strokeWidth={2}
                      dot={trend.buckets.length <= 31 ? { r: 4, strokeWidth: 2, fill: chrome.surface, stroke: colors[k] } : false}
                      activeDot={{ r: 6, strokeWidth: 2, stroke: chrome.surface, fill: colors[k] }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-4">
          {/* Topics */}
          <SectionCard title="What people need help with" description={`New tickets by topic · ${periodLabel.toLowerCase()}`} bodyClassName="p-0">
            {!topics.length ? (
              <div className="py-10">
                <EmptyState icon={<Inbox size={20} />} title="No tickets in this period" />
              </div>
            ) : (
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
                    <th className="px-4 py-2 font-medium">Topic</th>
                    <th className="px-2 py-2 font-medium w-[38%]">
                      <span className="sr-only">Share</span>
                    </th>
                    <th className="px-2 py-2 font-medium text-right">Tickets</th>
                    <th className="px-2 py-2 font-medium text-right">Still open</th>
                    <th className="px-4 py-2 font-medium text-right">Typical fix</th>
                  </tr>
                </thead>
                <tbody>
                  {topics.map((t) => {
                    const pct = Math.round((t.total / opened.length) * 100);
                    return (
                      <tr key={t.key} className="border-b last:border-0 border-gray-100 dark:border-gray-800">
                        <td className="px-4 py-2.5 font-medium text-gray-900 dark:text-gray-100">{categoryLabel(t.key)}</td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-gray-100 dark:bg-white/5 overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${(t.total / topicMax) * 100}%`, background: colors.opened }} />
                            </div>
                            <span className="w-9 text-right tabular-nums text-gray-500 dark:text-gray-400">{pct}%</span>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums text-gray-900 dark:text-gray-100">{t.total}</td>
                        <td className={`px-2 py-2.5 text-right tabular-nums ${t.open ? "text-amber-700 dark:text-amber-400 font-medium" : "text-gray-400"}`}>{t.open || "—"}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-gray-700 dark:text-gray-300">{duration(median(t.mins))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </SectionCard>

          <div className="space-y-4">
            {/* Priority */}
            <SectionCard title="By priority" description="New in period · open right now">
              <dl className="m-0 space-y-2.5">
                {priorities.map((p) => (
                  <div key={p.key} className="flex items-center gap-3">
                    <dt className="w-24 shrink-0">
                      <Badge tone={PRIORITY_META[p.key].tone} dot>
                        {PRIORITY_META[p.key].label}
                      </Badge>
                    </dt>
                    <dd className="m-0 flex-1 flex items-center justify-between text-[12.5px]">
                      <span className="tabular-nums text-gray-900 dark:text-gray-100">
                        <b>{p.total}</b> <span className="text-gray-500 dark:text-gray-400">new</span>
                      </span>
                      <span className={`tabular-nums ${p.open ? "text-amber-700 dark:text-amber-400" : "text-gray-400"}`}>{p.open} open</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </SectionCard>

            {/* Oldest open */}
            <SectionCard title="Waiting longest" description="Open tickets, oldest first" bodyClassName="p-1.5">
              {!openNow.length ? (
                <p className="m-0 px-3 py-6 text-center text-[12.5px] text-gray-400">No open tickets — everyone has been helped.</p>
              ) : (
                <ul className="m-0 p-0 list-none">
                  {openNow.slice(0, 6).map((t) => {
                    const mins = dayjs().diff(dayjs(t.created_at), "minute");
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => navigate(`/support-tickets?ticketId=${t.id}`)}
                          className="w-full text-left flex items-center gap-3 px-2.5 py-2 rounded-lg border-0 bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04] cursor-pointer"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{t.subject}</span>
                            <span className="block text-[12px] text-gray-500 dark:text-gray-400 truncate">
                              {personOf(t).name} · {sideOf(t) === "drivers" ? "Driver" : "Rider"} · {shortId(t.id)}
                            </span>
                          </span>
                          <span className={`shrink-0 text-[12px] tabular-nums font-medium ${mins > 1440 ? "text-rose-600 dark:text-rose-400" : mins > 120 ? "text-amber-600 dark:text-amber-400" : "text-gray-500"}`}>
                            {duration(mins)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>

            {calls && (
              <SectionCard
                title="Phone desk"
                description="Today · callbacks right now"
                action={
                  <Button size="small" type="link" className="!px-0" onClick={() => navigate("/support-calls")}>
                    Open calls
                  </Button>
                }
              >
                <div className="grid grid-cols-2 gap-2">
                  <MiniStat label="Calls today" value={calls.calls_today} hint={`${calls.resolved_today} sorted`} />
                  <MiniStat label="Not reached" value={calls.missed_today} tone={calls.missed_today ? "amber" : "gray"} hint="No answer or busy" />
                  <MiniStat label="Callbacks due" value={calls.callbacks_due} tone={calls.callbacks_due ? "red" : "gray"} hint={`${calls.callbacks_open} booked in all`} />
                  <MiniStat label="Avg call" value={durationLabel(calls.avg_duration_7d)} hint="Last 7 days" />
                </div>
              </SectionCard>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SupportAnalytics;
