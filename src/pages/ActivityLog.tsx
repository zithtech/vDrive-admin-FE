import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, DatePicker, Pagination, Select, Switch, Tooltip } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { Activity, CalendarDays, Download, History, RefreshCw, ShieldAlert, UsersRound, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { activityApi, type ActivityItem, type ActivityMeta, type ActivityPage, type ActivityQuery } from "../api/activityApi";
import ActivityDetailDrawer from "../components/Activity/ActivityDetailDrawer";
import ActivityList from "../components/Activity/ActivityList";
import { moduleMeta, recordType } from "../components/Activity/activityUtils";
import { EmptyState, PageHeader, SearchInput, StatCard } from "../components/ui";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { errorText } from "../utils/apiError";

const PAGE_SIZE = 25;
const FILTER_KEYS = ["search", "module", "action", "adminId", "entityType", "entityId", "relatedTo", "from", "to", "sensitive"] as const;

/** Filters live in the URL, so a link can open the log already filtered (e.g. one driver's history). */
function readQuery(sp: URLSearchParams): ActivityQuery {
  const q: ActivityQuery = { page: Math.max(1, Number(sp.get("page")) || 1), limit: PAGE_SIZE };
  for (const k of FILTER_KEYS) {
    const v = sp.get(k);
    if (!v) continue;
    if (k === "sensitive") q.sensitive = v === "true";
    else q[k] = v;
  }
  return q;
}

export default function ActivityLog() {
  const [sp, setSp] = useSearchParams();
  const query = useMemo(() => readQuery(sp), [sp]);
  const canExport = useHasPermission("audit", "manage");

  const [data, setData] = useState<ActivityPage | null>(null);
  const [meta, setMeta] = useState<ActivityMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [open, setOpen] = useState<ActivityItem | null>(null);
  const [search, setSearch] = useState(query.search || "");

  const update = useCallback(
    (patch: Partial<Record<(typeof FILTER_KEYS)[number] | "page", string | undefined>>) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v) next.set(k, v);
            else next.delete(k);
          }
          if (!("page" in patch)) next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(null);
    try {
      setData(await activityApi.list(query));
    } catch (caught) {
      setFailed(errorText(caught, "Could not load the activity log."));
    } finally {
      setLoading(false);
    }
  }, [query]);

  const loadMeta = useCallback(() => {
    activityApi.meta().then(setMeta).catch(() => setMeta(null));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(loadMeta, [loadMeta]);

  // Debounced search box → URL.
  useEffect(() => {
    if ((query.search || "") === search.trim()) return;
    const t = setTimeout(() => update({ search: search.trim() || undefined }), 350);
    return () => clearTimeout(t);
  }, [search, query.search, update]);

  const actionOptions = useMemo(() => {
    const list = (meta?.actions || []).filter((a) => !query.module || a.module === query.module);
    const seen = new Set<string>();
    return list
      .filter((a) => (seen.has(a.value) ? false : (seen.add(a.value), true)))
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((a) => ({ value: a.value, label: a.label }));
  }, [meta, query.module]);

  const scoped = query.entityId || query.relatedTo;
  const filtered = FILTER_KEYS.some((k) => k !== "entityType" && query[k] !== undefined);
  const total = data?.pagination.total ?? 0;
  const scopedLabel = data?.items.find((i) => i.entity_id === scoped)?.entity_label;
  const range: [Dayjs, Dayjs] | null = query.from && query.to ? [dayjs(query.from), dayjs(query.to)] : null;

  const doExport = async () => {
    setExporting(true);
    try {
      await activityApi.exportCsv(query);
    } catch (caught) {
      messageApi.error(errorText(caught, "Could not export the log."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="vd-page vd-page--scroll custom-scrollbar">
      <PageHeader
        title="Activity log"
        description="Every change made in the admin panel: who did it, what changed and when"
        icon={<History size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button
                icon={<RefreshCw size={15} />}
                aria-label="Refresh"
                onClick={() => {
                  void load();
                  loadMeta();
                }}
              />
            </Tooltip>
            {canExport && (
              <Button icon={<Download size={15} />} loading={exporting} onClick={doExport} disabled={!total}>
                Export CSV
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-3 px-4 pb-6 md:px-6">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Actions today" value={meta?.stats.today ?? "—"} icon={<Activity size={18} />} tone="brand" loading={!meta} />
          <StatCard label="Admins active today" value={meta?.stats.admins_today ?? "—"} icon={<UsersRound size={18} />} tone="sky" loading={!meta} />
          <StatCard label="Last 7 days" value={meta?.stats.week ?? "—"} icon={<CalendarDays size={18} />} tone="gray" loading={!meta} />
          <StatCard
            label="Sensitive, last 7 days"
            hint="Blocks, role and permission changes, wallet adjustments, refunds"
            value={meta?.stats.sensitive_7d ?? "—"}
            icon={<ShieldAlert size={18} />}
            tone="red"
            loading={!meta}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
          <SearchInput value={search} onChange={setSearch} placeholder="Search names, records, reasons…" className="w-full sm:w-72" />
          <Select
            allowClear
            placeholder="All areas"
            aria-label="Area"
            className="w-[150px]"
            value={query.module}
            onChange={(v) => update({ module: v, action: undefined })}
            options={(meta?.modules || []).map((m) => ({ value: m.value, label: moduleMeta(m.value).label || m.label }))}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All actions"
            aria-label="Action"
            className="w-[210px]"
            value={query.action}
            onChange={(v) => update({ action: v })}
            options={actionOptions}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All admins"
            aria-label="Admin"
            className="w-[170px]"
            value={query.adminId}
            onChange={(v) => update({ adminId: v })}
            options={(meta?.admins || []).map((a) => ({ value: a.id, label: a.name }))}
          />
          <DatePicker.RangePicker
            aria-label="Dates"
            value={range}
            format="D MMM YYYY"
            allowClear
            disabledDate={(d) => d.isAfter(dayjs(), "day")}
            presets={[
              { label: "Today", value: [dayjs(), dayjs()] },
              { label: "Last 7 days", value: [dayjs().subtract(6, "day"), dayjs()] },
              { label: "Last 30 days", value: [dayjs().subtract(29, "day"), dayjs()] },
            ]}
            onChange={(v) => update({ from: v?.[0]?.format("YYYY-MM-DD"), to: v?.[1]?.format("YYYY-MM-DD") })}
          />
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-gray-700 dark:text-gray-300">
            <Switch size="small" checked={!!query.sensitive} onChange={(on) => update({ sensitive: on ? "true" : undefined })} />
            Sensitive only
          </label>
          {filtered && (
            <Button
              type="link"
              size="small"
              icon={<X size={13} />}
              onClick={() => {
                setSearch("");
                setSp(new URLSearchParams(), { replace: true });
              }}
            >
              Clear filters
            </Button>
          )}
        </div>

        {scoped && (
          <div className="flex items-center justify-between rounded-xl bg-brand-50 px-3 py-2 text-[13px] text-brand-800 dark:bg-brand-500/10 dark:text-brand-200">
            <span>
              Showing the history of one {recordType(query.entityType || "record").toLowerCase()}
              {scopedLabel ? `: ${scopedLabel}` : ""}
            </span>
            <Button size="small" type="text" onClick={() => update({ entityType: undefined, entityId: undefined, relatedTo: undefined })}>
              Show everything
            </Button>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5 text-[12px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
            <span>{loading && !data ? "Loading…" : `${total.toLocaleString("en-IN")} ${total === 1 ? "entry" : "entries"}`}</span>
            <span className="hidden sm:inline">Times shown in your time zone</span>
          </div>
          {failed ? (
            <EmptyState title="Couldn't load the activity log" description={failed} action={<Button onClick={() => void load()}>Try again</Button>} />
          ) : data && data.items.length === 0 && !loading ? (
            <EmptyState
              icon={<History size={20} />}
              title={filtered ? "Nothing matches these filters" : "No activity yet"}
              description={filtered ? "Try a wider date range or clear a filter." : "Changes made in the admin panel will appear here."}
            />
          ) : (
            <div className={loading ? "pointer-events-none opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
              <ActivityList items={data?.items || []} onOpen={setOpen} />
            </div>
          )}
        </div>

        {total > PAGE_SIZE && (
          <div className="flex justify-end">
            <Pagination
              current={query.page}
              pageSize={PAGE_SIZE}
              total={total}
              showSizeChanger={false}
              onChange={(p) => update({ page: p > 1 ? String(p) : undefined })}
            />
          </div>
        )}
      </div>

      <ActivityDetailDrawer item={open} onClose={() => setOpen(null)} />
    </div>
  );
}
