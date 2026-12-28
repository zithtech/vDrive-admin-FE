import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Download, RefreshCw, Star, Users, X } from "lucide-react";
import { useHasPermission } from "../hooks/usePermission";
import { RiderStatusModal } from "../components/Customers/RiderStatusModal";
import { RIDER_ACTIONS, type RiderAction, type TargetRider } from "../components/Customers/riderActions";
import { RIDER_BULK_MAX } from "../api/riderAdminApi";
import { Button, DatePicker, Pagination, Popover, Select, Slider, Spin, Tooltip, message } from "antd";
import { useSelector } from "react-redux";
import dayjs from "dayjs";
import type { RootState } from "../store";
import CustomerTable from "../components/CustomerTable/CustomerTable";
import CustomerStats from "../components/Customers/CustomerStats";
import CustomerDetails from "../components/CustomerDetails/CustomerDetails";
import { riderPath } from "../components/RiderProfile/profileUtils";
import { EmptyState, PageHeader, SearchInput, SegmentedTabs } from "../components/ui";
import { useRiderList } from "../hooks/useRiderList";
import { hasRiderFilters, RIDER_ACTIVITIES, RIDER_PAGE_SIZES, RIDER_STATUSES } from "../hooks/riderQuery";
import { exportRidersCsv, getRider, type RiderActivity } from "../api/riderListApi";
import { formatStatusLabel } from "../utils/driverStatus";
import { ColumnPicker } from "../components/ui/ColumnPicker";
import { IssueChips } from "../components/ui/IssueChips";
import { useStoredColumns } from "../hooks/useStoredColumns";
import { DEFAULT_RIDER_COLUMNS, RIDER_COLUMN_KEYS, RIDER_COLUMNS } from "../components/CustomerTable/riderColumns";
import { RIDER_ATTENTION_FILTERS, type RiderIssue } from "../utils/riderIssues";

export type CustomerStatus = "active" | "inactive" | "suspended" | "blocked" | "pending_verification";

export interface EmergencyContact {
  name: string;
  phone: string;
  relationship?: string;
}

export interface Customer {
  id: string;
  full_name: string;
  email: string;
  phone_number: string;
  status: CustomerStatus;
  updated_at: string;
  created_at: string;
  gender?: string;
  role?: string;
  emergency_contacts?: EmergencyContact[];
  user_code?: string;
  /** Completed trips (counted from the trips table). */
  total_trips?: number;
  // From GET /users/riders:
  first_name?: string | null;
  last_name?: string | null;
  alternate_contact?: string | null;
  /** Reason recorded with the last block or suspend. */
  status_note?: string | null;
  date_of_birth?: string | null;
  language?: string | null;
  profile_url?: string | null;
  phone_verified?: boolean;
  onboarding_status?: string | null;
  has_unpaid_penalty?: boolean;
  referral_code?: string | null;
  referral_count?: number | null;
  booked_trips?: number;
  completed_trips?: number;
  rider_cancellations?: number;
  /** Share of bookings the rider cancelled (0–1); null before the first booking. */
  cancel_rate?: number | null;
  total_spent?: number;
  last_ride_at?: string | null;
  last_booking_at?: string | null;
  /** Average of the drivers' ratings of this rider. */
  rating?: number | null;
  rated_trips?: number;
  wallet_balance?: number;
  on_trip?: boolean;
  /** The newest trip in progress, when on_trip. */
  current_trip_id?: string | null;
  current_trip_code?: string | null;
  current_trip_status?: string | null;
  current_trip_driver?: string | null;
  /** What may need an admin's attention, worst first (from the server's rules). */
  issues?: RiderIssue[];
}

const ACTIVITY_LABEL: Record<RiderActivity, string> = {
  new: "No rides yet",
  recent: "Rode in last 30 days",
  lapsed: "No ride in 90+ days",
};
const SEARCH_DEBOUNCE_MS = 300;
/** How often the On a trip view refreshes itself while the tab is in view. */
const ON_TRIP_REFRESH_MS = 30_000;
const DATE_FMT = "YYYY-MM-DD";

/** Multi-selects stay one line: the single pick's label, or "N <noun>" for more. */
const compactTags = (noun: string) => ({
  maxTagCount: 0 as const,
  maxTagPlaceholder: (omitted: { label?: React.ReactNode }[]) =>
    omitted.length === 1 ? omitted[0].label : `${omitted.length} ${noun}`,
});

const Customers = () => {
  const { query, update, reset, data, loading, error, stats, statsLoading, reload, refreshQuietly } = useRiderList();
  const [columns, setColumns] = useStoredColumns("vd.riders.columns.v1", RIDER_COLUMN_KEYS, DEFAULT_RIDER_COLUMNS);

  // Trips start and end all the time; keep the On a trip view current without a manual refresh.
  useEffect(() => {
    if (query.view !== "on_trip") return;
    const tick = () => {
      if (document.visibilityState === "visible") refreshQuietly();
    };
    const t = setInterval(tick, ON_TRIP_REFRESH_MS);
    // Coming back to the tab after a while: catch up at once.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [query.view, refreshQuietly]);
  const { role } = useSelector((state: RootState) => state.auth);
  const listVersion = useSelector((state: RootState) => state.customers.listVersion);
  const isSuperAdmin = role === "super_admin";
  const canUpdate = useHasPermission("customers", "update") || isSuperAdmin;

  // Selection for bulk actions. Survives paging; cleared when the filters or tab change.
  const [selectedRows, setSelectedRows] = useState<Map<string, Customer>>(new Map());
  const [statusAction, setStatusAction] = useState<{ action: RiderAction; riders: TargetRider[]; bulk: boolean } | null>(null);
  const onSelectionChange = useCallback((keys: string[], rows: (Customer | undefined)[]) => {
    setSelectedRows((prev) => {
      const byKey = new Map<string, Customer>();
      for (const row of rows) if (row) byKey.set(row.id, row);
      const next = new Map<string, Customer>();
      // Rows from other pages aren't in `rows`; keep what we already had for them.
      for (const k of keys) {
        const row = byKey.get(k) ?? prev.get(k);
        if (row) next.set(k, row);
      }
      return next;
    });
  }, []);
  const targetOf = (r: Customer): TargetRider => ({ id: r.id, name: r.full_name || "Unnamed rider" });
  const onRowAction = useCallback(
    (r: Customer, action: RiderAction) =>
      setStatusAction({ action, riders: [{ id: r.id, name: r.full_name || "Unnamed rider" }], bulk: false }),
    [],
  );

  const location = useLocation();
  const navigate = useNavigate();
  // The drawer works from an id, so a rider can be opened from a link even when not on this page.
  const [selected, setSelected] = useState<Customer | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const openRider = useCallback(
    (rider: Customer, mode: "drawer" | "page" | "tab" = "drawer") => {
      if (mode === "page") navigate(riderPath(rider));
      else if (mode === "tab") window.open(riderPath(rider), "_blank", "noopener");
      else {
        setSelected(rider);
        setDrawerOpen(true);
      }
    },
    [navigate],
  );

  // Keep the open rider fresh after a block, suspend or enable.
  const selectedId = selected?.id;
  const seenVersion = useRef(listVersion);
  useEffect(() => {
    if (!selectedId || seenVersion.current === listVersion) return;
    seenVersion.current = listVersion;
    getRider(selectedId)
      .then((fresh) => {
        if (fresh) setSelected(fresh);
        else setDrawerOpen(false); // deleted
      })
      .catch(() => {
        // Keep what we have; the list shows its own error.
      });
  }, [listVersion, selectedId]);

  // Links from trips, SOS and support tickets: navigate("/customers", { state: { openCustomerDrawer: id } }).
  const deepLinkId = (location.state as { openCustomerDrawer?: string } | null)?.openCustomerDrawer;
  useEffect(() => {
    if (!deepLinkId) return;
    // Clear the state so a refresh or back doesn't open it again.
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    getRider(String(deepLinkId))
      .then((rider) => {
        if (rider) openRider(rider);
        else message.warning("That rider no longer exists.");
      })
      .catch(() => message.error("Couldn't open that rider."));
  }, [deepLinkId, location.pathname, location.search, navigate, openRider]);

  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    setExporting(true);
    try {
      const result = await exportRidersCsv(query);
      if (result.truncatedAt) {
        message.warning(`Exported the first ${result.truncatedAt.toLocaleString("en-IN")} riders. Narrow the filters to export the rest.`);
      } else {
        message.success(`Exported ${result.rows.toLocaleString("en-IN")} rider${result.rows === 1 ? "" : "s"}.`);
      }
    } catch {
      message.error("Couldn't export riders. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  // The box updates at once; the URL (and the request) follow after a short pause.
  const [searchText, setSearchText] = useState(query.search);
  const lastSent = useRef(query.search);
  useEffect(() => {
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
  const filtered = hasRiderFilters(query) || searchText.trim() !== "";
  const counts = data?.counts;
  const total = data?.pagination.total ?? 0;
  const riders = data?.riders ?? [];
  const rangeStart = total > 0 ? (query.page - 1) * query.limit + 1 : 0;
  const rangeEnd = Math.min(query.page * query.limit, total);
  const firstLoad = loading && !data;

  const filterKey = JSON.stringify({ ...query, page: 0, limit: 0, sort: "", order: "" });
  useEffect(() => setSelectedRows(new Map()), [filterKey]);
  const selectedRiders = Array.from(selectedRows.values());
  const overBulkLimit = selectedRiders.length > RIDER_BULK_MAX;

  return (
    // Below md the stats push the table out of view, so the page scrolls instead of the table shrinking.
    <div className="vd-page max-md:overflow-y-auto!">
      <PageHeader
        title="Riders"
        description="Everyone who books rides on the platform"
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
                aria-label="Refresh riders"
              />
            </Tooltip>
          </div>
        }
      />

      <div className="flex-1 min-h-0 max-md:flex-none flex flex-col gap-4 px-6 pb-5">
        <CustomerStats stats={stats} loading={statsLoading} onOpenAttention={() => update({ view: "attention" })} />

        <section className="vd-card flex-1 min-h-[420px] max-md:min-h-[640px] flex flex-col overflow-hidden">
          {/* Bulk actions */}
          {selectedRiders.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-brand-50/70 dark:bg-brand-500/10 border-b border-brand-100 dark:border-brand-500/20">
              <span className="text-[13px] font-semibold text-gray-800 dark:text-gray-100 tabular-nums">
                {selectedRiders.length} selected
              </span>
              {overBulkLimit && (
                <span className="text-[12px] text-red-600 dark:text-red-400">Pick up to {RIDER_BULK_MAX} at a time</span>
              )}
              <div className="flex flex-wrap items-center gap-1.5 ml-2">
                {(["activate", "deactivate", "suspend", "block"] as RiderAction[]).map((a) => (
                  <Button
                    key={a}
                    size="small"
                    danger={a === "block"}
                    disabled={overBulkLimit}
                    onClick={() => setStatusAction({ action: a, riders: selectedRiders.map(targetOf), bulk: true })}
                  >
                    {RIDER_ACTIONS[a].title}
                  </Button>
                ))}
              </div>
              <Button size="small" type="text" className="ml-auto" icon={<X size={13} />} onClick={() => setSelectedRows(new Map())}>
                Clear selection
              </Button>
            </div>
          )}

          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <SegmentedTabs
              value={query.view}
              onChange={(view) => update({ view })}
              items={[
                { key: "all", label: "All", count: counts?.all },
                { key: "active", label: "Active", count: counts?.active },
                { key: "on_trip", label: "On a trip", count: counts?.on_trip },
                { key: "inactive", label: "Inactive", count: counts?.inactive },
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
                options={RIDER_STATUSES.map((s) => ({ label: formatStatusLabel(s), value: s }))}
                value={query.status}
                onChange={(status) => update({ status })}
                {...compactTags("statuses")}
                allowClear
              />
              <Select
                placeholder="Activity"
                className="min-w-[170px]"
                options={RIDER_ACTIVITIES.map((a) => ({ label: ACTIVITY_LABEL[a], value: a }))}
                value={query.activity ?? undefined}
                onChange={(activity) => update({ activity: activity ?? null })}
                allowClear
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
                      <span>Rating from drivers</span>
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
                    <p className="m-0 mt-1 text-[11px] text-gray-400">Riders no driver has rated are left out.</p>
                  </div>
                }
              >
                <Button icon={<Star size={14} />} type={ratingFiltered ? "primary" : "default"} ghost={ratingFiltered}>
                  {ratingFiltered ? `${query.rating[0]}–${query.rating[1]}★` : "Rating"}
                </Button>
              </Popover>
              <ColumnPicker
                columns={RIDER_COLUMNS}
                defaults={DEFAULT_RIDER_COLUMNS}
                value={columns}
                onChange={setColumns}
                note="Rider name and actions always show."
              />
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
            <IssueChips filters={RIDER_ATTENTION_FILTERS} value={query.issue} counts={data?.issueCounts} onChange={(issue) => update({ issue })} />
          )}

          <div className="flex-1 min-h-0 overflow-hidden">
            {firstLoad ? (
              <div className="h-full flex items-center justify-center">
                <Spin size="large" />
              </div>
            ) : error && !data ? (
              <EmptyState
                icon={<AlertTriangle size={20} />}
                title="Couldn't load riders"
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
                  <CustomerTable
                    data={riders}
                    onOpen={openRider}
                    visibleColumns={columns}
                    onAction={canUpdate ? onRowAction : undefined}
                    selection={canUpdate ? { keys: Array.from(selectedRows.keys()), onChange: onSelectionChange } : undefined}
                    serverSort={{
                      sort: query.sort,
                      order: query.order,
                      onChange: (sort, order) => update({ sort, order }),
                    }}
                    emptyDescription={
                      filtered
                        ? "Try a different search or clear some filters."
                        : query.view === "on_trip"
                          ? "No rider is on a trip right now. This view refreshes every 30 seconds."
                          : query.view === "attention"
                            ? "Nothing needs attention: no open SOS, stuck trips, penalties, tickets or unpaid fares."
                            : "No riders in this view."
                    }
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of{" "}
              <b className="text-gray-700 dark:text-gray-200">{total}</b> riders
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
              pageSizeOptions={RIDER_PAGE_SIZES}
              size="small"
            />
          </div>
        </section>
      </div>

      <RiderStatusModal
        open={Boolean(statusAction)}
        action={statusAction?.action ?? null}
        riders={statusAction?.riders ?? []}
        onClose={() => setStatusAction(null)}
        onDone={() => {
          if (statusAction?.bulk) setSelectedRows(new Map());
        }}
      />
      <CustomerDetails
        customer={selected}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
};

export default Customers;
