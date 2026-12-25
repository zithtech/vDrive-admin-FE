import React, { useEffect, useMemo, useRef, useState } from "react";
import { Users, RefreshCw, Star, X, AlertTriangle, Download } from "lucide-react";
import { Select, DatePicker, Slider, Spin, Pagination, Button, Popover, Tooltip, message } from "antd";
import dayjs from "dayjs";
import DriverTable from "../components/DriverTable/DriverTable";
import DriverStats from "../components/Drivers/DriverStats";
import { PageHeader, SegmentedTabs, SearchInput, EmptyState } from "../components/ui";
import {
  useDriverFleet,
  hasFleetFilters,
  FLEET_STATUSES,
  FLEET_SOURCES,
  FLEET_PAGE_SIZES,
} from "../hooks/useDriverFleet";
import { exportFleetCsv, type FleetSource } from "../api/driverFleetApi";
import { ColumnPicker } from "../components/Drivers/ColumnPicker";
import { IssueChips } from "../components/ui/IssueChips";
import { useFleetColumns } from "../components/Drivers/useFleetColumns";
import { useLiveDrivers } from "../hooks/useLiveDrivers";
import { StatusChangeModal, type StatusAction } from "../components/Drivers/StatusChangeModal";
import { rowKeyOf } from "../components/DriverTable/rowKey";
import { BULK_MAX } from "../api/driverAdminApi";
import { useHasPermission } from "../hooks/usePermission";
import type { Driver } from "../store/slices/driverSlice";
import type { LiveDriver } from "../api/liveTrackingApi";
import { ATTENTION_FILTERS } from "../utils/compliance";

const SOURCE_LABEL: Record<FleetSource, string> = { app: "App", web: "Web", offline: "Offline" };
const SEARCH_DEBOUNCE_MS = 300;
const DATE_FMT = "YYYY-MM-DD";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Multi-selects stay one line: the single pick's label, or "N <noun>" for more. */
const compactTags = (noun: string) => ({
  maxTagCount: 0 as const,
  maxTagPlaceholder: (omitted: { label?: React.ReactNode }[]) =>
    omitted.length === 1 ? omitted[0].label : `${omitted.length} ${noun}`,
});

const Drivers = () => {
  const { query, update, reset, data, loading, error, stats, statsLoading, reload } = useDriverFleet();
  const [columns, setColumns] = useFleetColumns();

  // Live status for the table, from the same feed as the live map.
  const liveFeed = useLiveDrivers(true);
  const liveConnected = liveFeed.connection === "live" || liveFeed.connection === "reconnecting";
  const liveById = useMemo(() => {
    if (!liveConnected) return null;
    const m = new Map<string, LiveDriver>();
    for (const d of liveFeed.drivers) m.set(d.driverId, d);
    return m;
  }, [liveFeed.drivers, liveConnected]);

  // The Online tab is a server list; when drivers come online or go offline, reload it quietly.
  const onlineKey = useMemo(
    () => (liveById ? Array.from(liveById.keys()).sort().join(",") : null),
    [liveById],
  );
  const lastOnlineKey = useRef(onlineKey);
  useEffect(() => {
    const previous = lastOnlineKey.current;
    lastOnlineKey.current = onlineKey;
    if (query.view !== "online" || previous === null || onlineKey === null || previous === onlineKey) return;
    const t = setTimeout(reload, 1500);
    return () => clearTimeout(t);
  }, [onlineKey, query.view, reload]);

  // Selection for bulk actions. Survives paging; cleared when the filters or tab change.
  const canUpdate = useHasPermission("drivers", "update");
  const [selected, setSelected] = useState<Map<string, Driver>>(new Map());
  const [bulkAction, setBulkAction] = useState<StatusAction | null>(null);
  const filterKey = JSON.stringify({ ...query, page: 0, limit: 0, sort: "", order: "" });
  useEffect(() => setSelected(new Map()), [filterKey]);
  const onSelectionChange = (keys: string[], rows: (Driver | undefined)[]) => {
    setSelected((prev) => {
      const byKey = new Map<string, Driver>();
      for (const row of rows) if (row) byKey.set(rowKeyOf(row), row);
      const next = new Map<string, Driver>();
      for (const key of keys) {
        const row = byKey.get(key) ?? prev.get(key);
        if (row) next.set(key, row);
      }
      return next;
    });
  };
  const selectedDrivers = Array.from(selected.values());
  const overBulkLimit = selectedDrivers.length > BULK_MAX;

  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    setExporting(true);
    try {
      const result = await exportFleetCsv(query);
      if (result.truncatedAt) {
        message.warning(`Exported the first ${result.truncatedAt.toLocaleString("en-IN")} drivers. Narrow the filters to export the rest.`);
      } else {
        message.success(`Exported ${result.rows.toLocaleString("en-IN")} driver${result.rows === 1 ? "" : "s"}.`);
      }
    } catch {
      message.error("Couldn't export drivers. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  // The box updates at once; the URL (and the request) follow after a short pause.
  const [searchText, setSearchText] = useState(query.search);
  const lastSent = useRef(query.search);
  useEffect(() => {
    // Follow outside changes (Clear filters, back/forward) without fighting the typing.
    if (query.search !== lastSent.current) {
      lastSent.current = query.search;
      setSearchText(query.search);
    }
  }, [query.search]);
  useEffect(() => {
    if (searchText === lastSent.current) return;
    const t = setTimeout(() => {
      lastSent.current = searchText;
      update({ search: searchText });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchText, update]);

  // Rating slider: drag locally, apply when released.
  const [ratingDraft, setRatingDraft] = useState<[number, number]>(query.rating);
  useEffect(() => setRatingDraft(query.rating), [query.rating]);

  const ratingFiltered = query.rating[0] > 0 || query.rating[1] < 5;
  const filtered = hasFleetFilters(query) || searchText.trim() !== "";
  const counts = data?.counts;
  const total = data?.pagination.total ?? 0;
  const drivers = data?.drivers ?? [];
  const rangeStart = total > 0 ? (query.page - 1) * query.limit + 1 : 0;
  const rangeEnd = Math.min(query.page * query.limit, total);
  const firstLoad = loading && !data;

  const planOptions = (stats?.plans ?? []).map((p) => ({ value: p, label: p }));
  // Keep plans picked from a link selectable even if no driver is on them now.
  for (const p of query.plan) if (!planOptions.some((o) => o.value === p)) planOptions.push({ value: p, label: p });
  const cityOptions = (stats?.cities ?? []).map((c) => ({ value: c, label: c }));
  for (const c of query.city) if (!cityOptions.some((o) => o.value.toLowerCase() === c.toLowerCase())) cityOptions.push({ value: c, label: c });
  const onlineCount = data && !data.liveAvailable ? undefined : counts?.online;

  return (
    // Below md the stats push the table out of view, so the page scrolls instead of the table shrinking.
    <div className="vd-page max-md:overflow-y-auto!">
      <PageHeader
        title="Drivers"
        description="Monitor and manage your onboarded fleet"
        icon={<Users size={20} />}
        actions={
          <div className="flex items-center gap-2">
            <Tooltip title={total ? "Download the filtered list as a CSV file" : "Nothing to export"}>
              <Button icon={<Download size={15} />} onClick={handleExport} loading={exporting} disabled={!total}>
                Export
              </Button>
            </Tooltip>
            <Tooltip title="Refresh">
              <Button
                icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />}
                onClick={reload}
                aria-label="Refresh drivers"
              />
            </Tooltip>
          </div>
        }
      />

      <div className="flex-1 min-h-0 max-md:flex-none flex flex-col gap-4 px-6 pb-5">
        <DriverStats stats={stats} loading={statsLoading} onOpenAttention={() => update({ view: "attention" })} />

        <section className="vd-card flex-1 min-h-[420px] max-md:min-h-[640px] flex flex-col overflow-hidden">
          {/* Bulk actions */}
          {selectedDrivers.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-brand-50/70 dark:bg-brand-500/10 border-b border-brand-100 dark:border-brand-500/20">
              <span className="text-[13px] font-semibold text-gray-800 dark:text-gray-100 tabular-nums">
                {selectedDrivers.length} selected
              </span>
              {overBulkLimit && (
                <span className="text-[12px] text-red-600 dark:text-red-400">Pick up to {BULK_MAX} at a time</span>
              )}
              {canUpdate && (
                <div className="flex flex-wrap items-center gap-1.5 ml-2">
                  {(
                    [
                      ["activate", "Activate"],
                      ["deactivate", "Deactivate"],
                      ["suspend", "Suspend"],
                      ["block", "Block"],
                    ] as [StatusAction, string][]
                  ).map(([action, label]) => (
                    <Button
                      key={action}
                      size="small"
                      danger={action === "block"}
                      disabled={overBulkLimit}
                      onClick={() => setBulkAction(action)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              )}
              <Button size="small" type="text" className="ml-auto" icon={<X size={13} />} onClick={() => setSelected(new Map())}>
                Clear selection
              </Button>
            </div>
          )}

          {/* Toolbar */}
          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <SegmentedTabs
              value={query.view}
              onChange={(view) => update({ view })}
              items={[
                { key: "all", label: "All", count: counts?.all },
                { key: "active", label: "Active", count: counts?.active },
                { key: "online", label: "Online now", count: onlineCount },
                { key: "restricted", label: "Restricted", count: counts?.restricted },
                { key: "attention", label: "Needs attention", count: counts?.attention, alert: true },
              ]}
            />

            <SearchInput
              value={searchText}
              onChange={setSearchText}
              placeholder="Name, ID, phone or email"
              className="w-full sm:w-64 lg:w-72"
            />

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <Select
                mode="multiple"
                placeholder="Status"
                className="min-w-[130px]"
                options={FLEET_STATUSES.map((s) => ({ label: capitalize(s), value: s }))}
                value={query.status}
                onChange={(status) => update({ status })}
                {...compactTags("statuses")}
                allowClear
              />
              <Select
                mode="multiple"
                placeholder="Plan"
                className="min-w-[130px]"
                options={planOptions}
                value={query.plan}
                onChange={(plan) => update({ plan })}
                {...compactTags("plans")}
                allowClear
                notFoundContent={<span className="text-xs text-gray-400">No plans</span>}
              />
              <Select
                mode="multiple"
                placeholder="Source"
                className="min-w-[120px]"
                options={FLEET_SOURCES.map((s) => ({ label: SOURCE_LABEL[s], value: s }))}
                value={query.source}
                onChange={(source) => update({ source })}
                {...compactTags("sources")}
                allowClear
              />
              <Select
                mode="multiple"
                placeholder="City"
                className="min-w-[120px]"
                options={cityOptions}
                value={query.city}
                onChange={(city) => update({ city })}
                {...compactTags("cities")}
                allowClear
                showSearch
                notFoundContent={<span className="text-xs text-gray-400">No cities</span>}
              />
              <DatePicker.RangePicker
                placeholder={["Joined from", "To"]}
                className="w-[240px]"
                allowEmpty={[true, true]}
                disabledDate={(d) => d.isAfter(dayjs(), "day")}
                value={[
                  query.joinedFrom ? dayjs(query.joinedFrom) : null,
                  query.joinedTo ? dayjs(query.joinedTo) : null,
                ]}
                onChange={(range) =>
                  update({
                    joinedFrom: range?.[0] ? range[0].format(DATE_FMT) : null,
                    joinedTo: range?.[1] ? range[1].format(DATE_FMT) : null,
                  })
                }
              />
              <Popover
                trigger="click"
                placement="bottomRight"
                content={
                  <div className="w-60 py-1">
                    <div className="flex justify-between text-[12px] text-gray-500 mb-1">
                      <span>Rating range</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-100">
                        {ratingDraft[0].toFixed(1)} – {ratingDraft[1].toFixed(1)} ★
                      </span>
                    </div>
                    <Slider
                      range
                      min={0}
                      max={5}
                      step={0.1}
                      value={ratingDraft}
                      onChange={(val: number[]) => setRatingDraft([val[0], val[1]])}
                      onChangeComplete={(val: number[]) => update({ rating: [val[0], val[1]] })}
                      tooltip={{ formatter: (v) => `${v}★` }}
                    />
                  </div>
                }
              >
                <Button icon={<Star size={14} />} type={ratingFiltered ? "primary" : "default"} ghost={ratingFiltered}>
                  {ratingFiltered ? `${query.rating[0]}–${query.rating[1]}★` : "Rating"}
                </Button>
              </Popover>
              <ColumnPicker value={columns} onChange={setColumns} />
              {filtered && (
                <Button
                  type="text"
                  icon={<X size={14} />}
                  onClick={() => {
                    lastSent.current = "";
                    setSearchText("");
                    reset();
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {query.view === "attention" && (
            <IssueChips filters={ATTENTION_FILTERS} value={query.issue} counts={data?.issueCounts} onChange={(issue) => update({ issue })} />
          )}

          {/* Table */}
          <div className="relative flex-1 min-h-0 overflow-hidden">
            {firstLoad ? (
              <div className="h-full flex items-center justify-center">
                <Spin size="large" />
              </div>
            ) : error && !data ? (
              <EmptyState
                icon={<AlertTriangle size={20} />}
                title="Couldn't load drivers"
                description={error}
                action={<Button onClick={reload}>Try again</Button>}
              />
            ) : (
              <>
                {error && (
                  <div className="flex items-center gap-2 px-4 py-2 text-[12px] text-red-700 bg-red-50 dark:bg-red-500/10 dark:text-red-300 border-b border-red-100 dark:border-red-500/20">
                    <AlertTriangle size={14} />
                    <span className="flex-1">Couldn't refresh the list: {error}</span>
                    <Button size="small" type="link" onClick={reload}>
                      Retry
                    </Button>
                  </div>
                )}
                <div className={`h-full transition-opacity ${loading ? "opacity-60 pointer-events-none" : ""}`} aria-busy={loading}>
                  <DriverTable
                    data={drivers}
                    live={liveById}
                    liveNow={liveFeed.serverNow()}
                    visibleColumns={columns}
                    selection={{ keys: Array.from(selected.keys()), onChange: onSelectionChange }}
                    serverSort={{
                      sort: query.sort,
                      order: query.order,
                      onChange: (sort, order) => update({ sort, order }),
                    }}
                    emptyDescription={
                      filtered
                        ? "Try a different search or clear some filters."
                        : query.view === "online"
                          ? "No drivers are online right now."
                          : query.view === "attention"
                            ? "Nothing needs attention: documents, ratings and SOS are all in order."
                            : "No drivers in this view yet."
                    }
                  />
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of{" "}
              <b className="text-gray-700 dark:text-gray-200">{total}</b> drivers
            </span>
            <Pagination
              current={query.page}
              pageSize={query.limit}
              total={total}
              onChange={(page, limit) =>
                // A new page size starts over at page 1.
                limit !== query.limit ? update({ limit }) : update({ page })
              }
              showSizeChanger
              pageSizeOptions={FLEET_PAGE_SIZES}
              size="small"
            />
          </div>
        </section>
      </div>
      <StatusChangeModal
        open={Boolean(bulkAction)}
        action={bulkAction}
        drivers={selectedDrivers.map((d) => ({ id: String(d.id || rowKeyOf(d)), name: d.full_name || "Unnamed driver" }))}
        onClose={() => setBulkAction(null)}
        onDone={() => setSelected(new Map())}
      />
    </div>
  );
};

export default Drivers;
