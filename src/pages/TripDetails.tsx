import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, DatePicker, Pagination, Select, Tooltip } from "antd";
import { AlertTriangle, CarFront, CheckCircle2, Download, Navigation, RefreshCw, Route, Search, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useDebounce } from "use-debounce";
import dayjs, { type Dayjs } from "dayjs";
import { useHasPermission } from "../hooks/usePermission";
import { PageHeader, SearchInput, StatCard } from "../components/ui";
import TripDetailsTable from "../components/TripDetails/TripDetailsTable";
import TripDetailsDrawer from "../components/TripDetails/TripDetailsDrawer";
import TripActionsModal, { type TripAction } from "../components/TripDetails/TripActionsModal";
import { ISSUE_META, PAYMENT_STATE_META, RIDE_TYPE_LABEL, VIEWS, isView, money, type TripView } from "../components/TripDetails/tripUtils";
import { tripsApi, type PaymentState, type TripIssueCode, type TripListItem, type TripPage, type TripQuery, type TripSort } from "../api/tripsApi";
import { errorText } from "../utils/apiError";
import { messageApi } from "../utilities/antdStaticHolder";

const { RangePicker } = DatePicker;
const DAY = "YYYY-MM-DD";

const PRESETS: { label: string; value: [Dayjs, Dayjs] }[] = [
  { label: "Today", value: [dayjs().startOf("day"), dayjs().endOf("day")] },
  { label: "Yesterday", value: [dayjs().subtract(1, "day").startOf("day"), dayjs().subtract(1, "day").endOf("day")] },
  { label: "Tomorrow", value: [dayjs().add(1, "day").startOf("day"), dayjs().add(1, "day").endOf("day")] },
  { label: "Last 7 days", value: [dayjs().subtract(6, "day").startOf("day"), dayjs().endOf("day")] },
  { label: "Last 30 days", value: [dayjs().subtract(29, "day").startOf("day"), dayjs().endOf("day")] },
  { label: "This month", value: [dayjs().startOf("month"), dayjs().endOf("day")] },
];

const SORTS: { value: string; label: string }[] = [
  { value: "booked:desc", label: "Newest booking" },
  { value: "booked:asc", label: "Oldest booking" },
  { value: "pickup:asc", label: "Pickup, soonest" },
  { value: "pickup:desc", label: "Pickup, latest" },
  { value: "updated:desc", label: "Recently changed" },
  { value: "fare:desc", label: "Highest fare" },
];

const ISSUE_ORDER: TripIssueCode[] = ["OPEN_SOS", "STUCK", "NO_DRIVER_SOON", "UNPAID"];
const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);

const TripDetails = () => {
  const canRead = useHasPermission("trips", "read");
  const canUpdate = useHasPermission("trips", "update");

  /* ─────────────── URL state ─────────────── */

  const [params, setParams] = useSearchParams();
  const view: TripView = isView(params.get("view")) ? (params.get("view") as TripView) : "all";
  const search = params.get("q") || "";
  // No dates in the URL means today; "dates=all" means every date.
  const allDates = params.get("dates") === "all";
  const today = dayjs().format(DAY);
  const from = allDates ? undefined : params.get("from") || today;
  const to = allDates ? undefined : params.get("to") || (params.get("from") ? undefined : today);
  const dateBy = params.get("date_by") === "pickup" ? "pickup" : "booked";
  const driver = (params.get("driver") || undefined) as TripQuery["driver"];
  const paymentParam = params.get("payment");
  const rideTypeParam = params.get("ride_type");
  const issueParam = params.get("issue");
  const payments = useMemo(() => list(paymentParam) as PaymentState[], [paymentParam]);
  const rideTypes = useMemo(() => list(rideTypeParam), [rideTypeParam]);
  const issues = useMemo(() => list(issueParam) as TripIssueCode[], [issueParam]);
  const [sortKey, sortOrder] = (params.get("sort") || "booked:desc").split(":") as [TripSort, "asc" | "desc"];
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = Number(params.get("size")) || 20;
  // Deep link: ?selected=<trip id or code> opens that trip (dashboard, live map, new-trip alert, profiles).
  const openId = params.get("selected");

  const update = useCallback(
    (patch: Record<string, string | number | null | undefined>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === null || v === "") next.delete(k);
            else next.set(k, String(v));
          }
          if (!("page" in patch) && !("selected" in patch)) next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Search box: typed locally, sent after a pause.
  const [searchText, setSearchText] = useState(search);
  const [debounced] = useDebounce(searchText.trim(), 350);
  const lastSent = useRef(search);
  useEffect(() => {
    if (debounced === lastSent.current) return;
    lastSent.current = debounced;
    update({ q: debounced || null });
  }, [debounced, update]);
  useEffect(() => {
    // The URL changed from elsewhere (back button, Reset).
    if (search === lastSent.current) return;
    lastSent.current = search;
    setSearchText(search);
  }, [search]);

  const query: TripQuery = useMemo(
    () => ({
      page,
      limit: pageSize,
      view,
      search: search || undefined,
      from,
      to,
      date_by: dateBy,
      driver,
      payment: payments,
      ride_type: rideTypes,
      issue: view === "attention" ? issues : undefined,
      sort: sortKey,
      order: sortOrder,
    }),
    [page, pageSize, view, search, from, to, dateBy, driver, payments, rideTypes, issues, sortKey, sortOrder],
  );

  /* ─────────────── Data ─────────────── */

  const [result, setResult] = useState<TripPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [action, setAction] = useState<{ type: TripAction; trip: TripListItem } | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!canRead) return;
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    setLoading(true);
    setLoadError(null);
    try {
      const r = await tripsApi.list(query, ctl.signal);
      if (!ctl.signal.aborted) setResult(r);
    } catch (caught) {
      if (!ctl.signal.aborted) setLoadError(errorText(caught, "Could not load trips"));
    } finally {
      if (!ctl.signal.aborted) setLoading(false);
    }
  }, [query, canRead]);

  useEffect(() => {
    load();
    return () => controller.current?.abort();
  }, [load]);

  const trips = result?.trips ?? [];
  const counts = result?.counts;
  const now = result?.now;
  const total = result?.total ?? 0;
  const first = loading && !result;

  /* ─────────────── Filters ─────────────── */

  const isToday = from === today && to === today && dateBy === "booked";
  const hasFilters = Boolean(search || driver || payments.length || rideTypes.length || !isToday || view !== "all" || issues.length);
  const clearFilters = () => {
    setSearchText("");
    update({ q: null, driver: null, payment: null, ride_type: null, from: null, to: null, dates: null, date_by: null, view: null, issue: null });
  };
  const setRange = (r: [Dayjs | null, Dayjs | null] | null) => {
    if (!r?.[0] || !r?.[1]) update({ from: null, to: null, dates: "all" });
    else update({ from: r[0].format(DAY), to: r[1].format(DAY), dates: null });
  };
  /** Needs attention looks across every date: a trip stuck since last month still needs fixing. */
  const showAttention = (issue?: TripIssueCode) => update({ view: "attention", from: null, to: null, dates: "all", issue: issue ?? null });

  const periodLabel =
    !from && !to ? "All dates" : isToday ? "Today" : from === to ? dayjs(from).format("D MMM YYYY") : `${from ? dayjs(from).format("D MMM") : "…"} – ${to ? dayjs(to).format("D MMM") : "…"}`;
  const rangeStart = total ? (page - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(page * pageSize, total);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const r = await tripsApi.exportCsv(query);
      messageApi?.success(
        r.truncatedAt ? `Downloaded the first ${r.truncatedAt.toLocaleString()} trips. Narrow the filters for the rest.` : `Downloaded ${r.rows.toLocaleString()} trip${r.rows === 1 ? "" : "s"}`,
      );
    } catch (caught) {
      messageApi?.error(errorText(caught, "Could not export trips"));
    } finally {
      setExporting(false);
    }
  };

  const issueBreakdown = now
    ? ISSUE_ORDER.filter((c) => now.issues[c] > 0)
        .map((c) => `${now.issues[c]} ${ISSUE_META[c].short.toLowerCase()}`)
        .join(" · ")
    : "";

  const onAction = (type: TripAction, trip: TripListItem) => setAction({ type, trip });
  const afterChange = () => {
    load();
    setDetailVersion((v) => v + 1);
  };

  return (
    <div className="vd-page">
      <PageHeader
        title="Trips"
        description="Every booking, its driver and where it stands"
        icon={<Route size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={load} />
            </Tooltip>
            <Tooltip title={total ? `Download the ${total.toLocaleString()} trips that match` : "Nothing to export"}>
              <Button icon={<Download size={15} />} disabled={!total} loading={exporting} onClick={exportCsv}>
                Export
              </Button>
            </Tooltip>
          </>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col gap-4 px-4 md:px-6 pb-5">
        {/* Needs attention, across every date */}
        {now && now.attention > 0 && view !== "attention" && (
          <div role="status" className="shrink-0 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 dark:border-amber-500/30 dark:bg-amber-500/10">
            <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="m-0 flex-1 min-w-[200px] text-[13px] text-amber-900 dark:text-amber-100">
              <b>
                {now.attention} trip{now.attention === 1 ? " needs" : "s need"} attention
              </b>
              {issueBreakdown && <span className="text-amber-800 dark:text-amber-200"> · {issueBreakdown}</span>}
            </p>
            <Button size="small" onClick={() => showAttention()}>
              Show {now.attention === 1 ? "it" : "them"}
            </Button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
          <StatCard label="Trips booked" value={counts?.all ?? 0} icon={<CarFront size={18} />} tone="brand" hint={periodLabel} loading={first} />
          <StatCard
            label="On trip now"
            value={now?.onTrip ?? 0}
            icon={<Navigation size={18} />}
            tone="sky"
            hint={now ? `${now.driverOnWay} driver${now.driverOnWay === 1 ? "" : "s"} on the way` : "Right now"}
            loading={first}
          />
          <StatCard
            label="Finding a driver"
            value={now?.findingDriver ?? 0}
            icon={<Search size={18} />}
            tone={now?.findingDriver ? "amber" : "gray"}
            hint={now ? `${now.upcoming} upcoming pickup${now.upcoming === 1 ? "" : "s"}` : "Right now"}
            loading={first}
          />
          <StatCard
            label="Completed"
            value={counts?.completed ?? 0}
            icon={<CheckCircle2 size={18} />}
            tone="green"
            hint={result ? `${money(result.totals.completedFare)} fare · ${periodLabel}` : periodLabel}
            loading={first}
          />
        </div>

        <section className="vd-card flex-1 min-h-[420px] flex flex-col overflow-hidden">
          {/* Tabs */}
          <div className="flex gap-1 overflow-x-auto no-scrollbar px-3 pt-3 border-b border-gray-100 dark:border-gray-800" role="tablist" aria-label="Trip status">
            {VIEWS.map((v) => {
              const on = view === v.key;
              const n = counts?.[v.key] ?? 0;
              const attention = v.key === "attention" && n > 0;
              return (
                <Tooltip key={v.key} title={v.hint} mouseEnterDelay={0.6}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => (v.key === "attention" ? showAttention() : update({ view: v.key === "all" ? null : v.key, issue: null }))}
                    className={`relative shrink-0 inline-flex items-center gap-1.5 h-9 px-3 border-0 bg-transparent text-[13px] cursor-pointer whitespace-nowrap transition-colors ${
                      on ? "text-brand-700 font-semibold dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                    }`}
                  >
                    {v.label}
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums inline-flex items-center justify-center ${
                        attention
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                          : on
                            ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200"
                            : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                      }`}
                    >
                      {result ? n : "·"}
                    </span>
                    {on && <span className="absolute left-2 right-2 -bottom-px h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                  </button>
                </Tooltip>
              );
            })}
          </div>

          {/* Toolbar */}
          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <SearchInput value={searchText} onChange={setSearchText} placeholder="Trip code, rider, driver, phone, vehicle, address…" className="w-full sm:w-[320px]" />
            <Select
              value={dateBy}
              onChange={(v) => update({ date_by: v === "booked" ? null : v })}
              aria-label="Which date"
              className="w-[112px]"
              options={[
                { value: "booked", label: "Booked" },
                { value: "pickup", label: "Pickup" },
              ]}
            />
            <RangePicker
              value={from || to ? [from ? dayjs(from) : null, to ? dayjs(to) : null] : null}
              onChange={(d) => setRange(d as [Dayjs | null, Dayjs | null] | null)}
              presets={PRESETS}
              allowClear
              placeholder={["All dates", ""]}
              aria-label={dateBy === "pickup" ? "Pickup between" : "Booked between"}
            />
            <Select
              value={driver ?? "all"}
              onChange={(v) => update({ driver: v === "all" ? null : v })}
              className="min-w-[150px]"
              aria-label="Driver"
              options={[
                { value: "all", label: "Any driver" },
                { value: "assigned", label: "Driver assigned" },
                { value: "unassigned", label: "No driver yet" },
              ]}
            />
            <Select
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              value={payments}
              onChange={(v: string[]) => update({ payment: v.join(",") || null })}
              placeholder="Any payment"
              aria-label="Payment"
              className="min-w-[150px] max-w-[260px]"
              options={Object.entries(PAYMENT_STATE_META).map(([value, m]) => ({ value, label: m.label }))}
            />
            <Select
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              value={rideTypes}
              onChange={(v: string[]) => update({ ride_type: v.join(",") || null })}
              placeholder="Any ride type"
              aria-label="Ride type"
              className="min-w-[150px] max-w-[260px]"
              options={Object.entries(RIDE_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
            />
            <Select value={`${sortKey}:${sortOrder}`} onChange={(v) => update({ sort: v === "booked:desc" ? null : v })} aria-label="Sort" className="min-w-[160px] sm:ml-auto" options={SORTS} />
            {hasFilters && (
              <Button type="text" icon={<X size={14} />} onClick={clearFilters}>
                Reset
              </Button>
            )}
          </div>

          {/* Needs attention: narrow by issue */}
          {view === "attention" && (
            <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-b border-gray-100 dark:border-gray-800" role="group" aria-label="Filter by issue">
              <span className="text-[12px] text-gray-500 dark:text-gray-400 mr-1">Show</span>
              {(["all", ...ISSUE_ORDER] as const).map((c) => {
                const on = c === "all" ? issues.length === 0 : issues.length === 1 && issues[0] === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => update({ issue: c === "all" ? null : c })}
                    className={`h-7 px-2.5 rounded-full border border-solid text-[12px] cursor-pointer transition-colors ${
                      on
                        ? "bg-brand-50 border-brand-300 text-brand-700 font-medium dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                        : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {c === "all" ? "Every issue" : ISSUE_META[c].short}
                  </button>
                );
              })}
            </div>
          )}

          {loadError && (
            <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-2.5 border-b border-rose-100 bg-rose-50 text-[13px] text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200">
              <span className="flex-1">{loadError}</span>
              <Button size="small" onClick={load}>
                Try again
              </Button>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-hidden">
            <TripDetailsTable
              data={trips}
              loading={loading}
              ready={!!result}
              canUpdate={canUpdate}
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
              onOpen={(t) => update({ selected: t.trip_id })}
              onAction={onAction}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing{" "}
              <b className="text-gray-700 dark:text-gray-200">
                {rangeStart}–{rangeEnd}
              </b>{" "}
              of <b className="text-gray-700 dark:text-gray-200">{total.toLocaleString()}</b> trips
            </span>
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              size="small"
              showSizeChanger
              pageSizeOptions={[10, 20, 50, 100]}
              onChange={(p, ps) => update(ps !== pageSize ? { size: ps === 20 ? null : ps, page: null } : { page: p === 1 ? null : p })}
            />
          </div>
        </section>
      </div>

      <TripDetailsDrawer tripId={openId} version={detailVersion} canUpdate={canUpdate} onClose={() => update({ selected: null })} onAction={onAction} />

      <TripActionsModal action={action?.type ?? null} trip={action?.trip ?? null} onClose={() => setAction(null)} onDone={afterChange} />
    </div>
  );
};

export default TripDetails;
