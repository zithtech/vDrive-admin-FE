import { useEffect, useMemo, useState } from "react";
import { Button, DatePicker, Pagination, Select, Tooltip } from "antd";
import { CarFront, CheckCircle2, Download, Navigation, RefreshCw, Route, UserPlus, X } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";
import dayjs, { type Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import type { AppDispatch, RootState } from "../store";
import { fetchTrips, type TripDetailsType } from "../store/slices/tripSlice";
import { useHasPermission } from "../hooks/usePermission";
import { PageHeader, SearchInput, StatCard } from "../components/ui";
import TripDetailsTable from "../components/TripDetails/TripDetailsTable";
import TripDetailsDrawer from "../components/TripDetails/TripDetailsDrawer";
import TripActionsModal, { type TripAction } from "../components/TripDetails/TripActionsModal";
import { VIEWS, hasDriver, money, type TripView } from "../components/TripDetails/tripUtils";

dayjs.extend(utc);

const { RangePicker } = DatePicker;

const exportTripsToExcel = (data: TripDetailsType[], fileName: string) => {
  if (!data.length) return;

  const worksheet = XLSX.utils.json_to_sheet(
    data.map((trip) => ({
      TripID: trip.trip_id,
      TripCode: trip.trip_code,
      Created: trip.created_at,
      User: trip.user_name,
      UserPhone: trip.user_phone,
      Driver: trip.driver_name ?? "Not Assigned",
      DriverPhone: trip.driver_phone ?? "-",
      Pickup: trip.pickup_address,
      Drop: trip.drop_address,
      Status: trip.trip_status,
      Fare: trip.total_fare,
      Payment: trip.payment_status,
      Service: trip.service_type,
      Type: trip.ride_type,
    })),
  );

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Trips");
  XLSX.writeFile(workbook, fileName);
};

type Range = [Dayjs | null, Dayjs | null] | null;
type DriverFilter = "all" | "assigned" | "unassigned";

const todayRange = (): Range => [dayjs().startOf("day"), dayjs().endOf("day")];

const PRESETS: { label: string; value: [Dayjs, Dayjs] }[] = [
  { label: "Today", value: [dayjs().startOf("day"), dayjs().endOf("day")] },
  { label: "Yesterday", value: [dayjs().subtract(1, "day").startOf("day"), dayjs().subtract(1, "day").endOf("day")] },
  { label: "Last 7 days", value: [dayjs().subtract(6, "day").startOf("day"), dayjs().endOf("day")] },
  { label: "Last 30 days", value: [dayjs().subtract(29, "day").startOf("day"), dayjs().endOf("day")] },
  { label: "This month", value: [dayjs().startOf("month"), dayjs().endOf("day")] },
];

const TripDetails = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { trips, loading } = useSelector((state: RootState) => state.trips);
  const role = useSelector((state: RootState) => state.auth.role);
  const canUpdateTrips = useHasPermission("trips", "update");
  const canUpdate = role === "super_admin" || canUpdateTrips;

  const [view, setView] = useState<TripView>("ALL");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<Range>(todayRange);
  const [driverFilter, setDriverFilter] = useState<DriverFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Deep link: /TripDetails?selected=<trip_id> opens that trip (dashboard, live map, new-trip alert).
  const [searchParams, setSearchParams] = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(() => searchParams.get("selected"));
  const [action, setAction] = useState<{ type: TripAction; id: string } | null>(null);

  useEffect(() => {
    dispatch(fetchTrips());
  }, [dispatch]);

  useEffect(() => {
    setPage(1);
  }, [view, search, range, driverFilter]);

  /** Date + search + driver filter — the set every count and stat is based on. */
  const base = useMemo(() => {
    let list = trips || [];
    if (range?.[0] && range?.[1]) {
      const start = range[0].startOf("day");
      const end = range[1].endOf("day");
      list = list.filter((t) => {
        if (!t.created_at) return false;
        const d = dayjs.utc(t.created_at).local();
        return !d.isBefore(start) && !d.isAfter(end);
      });
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((t) =>
        [t.trip_id, t.trip_code, t.user_name, t.user_phone, t.driver_name, t.driver_phone, t.pickup_address, t.drop_address, t.car_number].some((v) =>
          String(v || "").toLowerCase().includes(q),
        ),
      );
    }
    if (driverFilter === "assigned") list = list.filter(hasDriver);
    if (driverFilter === "unassigned") list = list.filter((t) => !hasDriver(t));
    return list;
  }, [trips, range, search, driverFilter]);

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.key, base.filter(v.match).length])) as Record<TripView, number>, [base]);

  const filtered = useMemo(() => {
    const v = VIEWS.find((x) => x.key === view) ?? VIEWS[0];
    return [...base.filter(v.match)].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [base, view]);

  const pageData = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);

  const revenue = useMemo(() => base.filter((t) => String(t.trip_status).toUpperCase() === "COMPLETED").reduce((s, t) => s + Number(t.total_fare || 0), 0), [base]);

  const openTrip = useMemo(() => (openId ? trips.find((t) => t.trip_id === openId) ?? null : null), [trips, openId]);
  const actionTrip = useMemo(() => (action ? trips.find((t) => t.trip_id === action.id) ?? null : null), [trips, action]);

  const isToday = !!range?.[0] && !!range?.[1] && range[0].isSame(dayjs(), "day") && range[1].isSame(dayjs(), "day");
  const hasFilters = !!search.trim() || driverFilter !== "all" || !isToday || view !== "ALL";
  const clearFilters = () => {
    setSearch("");
    setDriverFilter("all");
    setRange(todayRange());
    setView("ALL");
  };

  const periodLabel = !range?.[0] || !range?.[1] ? "All time" : isToday ? "Today" : `${range[0].format("D MMM")} – ${range[1].format("D MMM")}`;
  const total = filtered.length;
  const rangeStart = total ? (page - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(page * pageSize, total);

  const onAction = (type: TripAction, t: TripDetailsType) => setAction({ type, id: t.trip_id });

  return (
    <div className="vd-page">
      <PageHeader
        title="Trips"
        description="Every booking, its driver and where it stands"
        icon={<Route size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={() => dispatch(fetchTrips())} />
            </Tooltip>
            <Tooltip title={filtered.length ? `Download the ${filtered.length} trips shown` : "Nothing to export"}>
              <Button icon={<Download size={15} />} disabled={!filtered.length} onClick={() => exportTripsToExcel(filtered, `Trips_${dayjs().format("YYYY-MM-DD")}.xlsx`)}>
                Export
              </Button>
            </Tooltip>
          </>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col gap-4 px-4 md:px-6 pb-5">
        {/* Stats */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
          <StatCard label="Trips" value={base.length} icon={<CarFront size={18} />} tone="brand" hint={periodLabel} loading={loading && !trips.length} />
          <StatCard label="On trip now" value={counts.LIVE} icon={<Navigation size={18} />} tone="sky" hint="In progress" loading={loading && !trips.length} />
          <StatCard
            label="Needs a driver"
            value={counts.NEEDS_DRIVER}
            icon={<UserPlus size={18} />}
            tone={counts.NEEDS_DRIVER ? "amber" : "gray"}
            hint={counts.NEEDS_DRIVER ? "Waiting for assignment" : "All covered"}
            loading={loading && !trips.length}
          />
          <StatCard label="Completed" value={counts.COMPLETED} icon={<CheckCircle2 size={18} />} tone="green" hint={`${money(revenue)} fare`} loading={loading && !trips.length} />
        </div>

        <section className="vd-card flex-1 min-h-[420px] flex flex-col overflow-hidden">
          {/* Status tabs */}
          <div className="flex gap-1 overflow-x-auto no-scrollbar px-3 pt-3 border-b border-gray-100 dark:border-gray-800" role="tablist" aria-label="Trip status">
            {VIEWS.map((v) => {
              const on = view === v.key;
              const attention = v.key === "NEEDS_DRIVER" && counts[v.key] > 0;
              return (
                <button
                  key={v.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setView(v.key)}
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
                    {counts[v.key]}
                  </span>
                  {on && <span className="absolute left-2 right-2 -bottom-px h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                </button>
              );
            })}
          </div>

          {/* Toolbar */}
          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <SearchInput value={search} onChange={setSearch} placeholder="Search trip code, rider, driver, phone, address…" className="w-full sm:w-[340px]" />
            <RangePicker
              value={range as [Dayjs, Dayjs] | null}
              onChange={(d) => setRange(d as Range)}
              presets={PRESETS}
              allowClear
              placeholder={["From", "To"]}
              aria-label="Booked between"
            />
            <Select
              value={driverFilter}
              onChange={setDriverFilter}
              className="min-w-[160px]"
              aria-label="Driver"
              options={[
                { value: "all", label: "Any driver status" },
                { value: "assigned", label: "Driver assigned" },
                { value: "unassigned", label: "No driver yet" },
              ]}
            />
            {!range?.[0] && <span className="text-[12px] text-gray-500 dark:text-gray-400">Showing all dates</span>}
            {hasFilters && (
              <Button type="text" icon={<X size={14} />} onClick={clearFilters}>
                Reset
              </Button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            <TripDetailsTable
              data={pageData}
              loading={loading}
              canUpdate={canUpdate}
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
              onOpen={(t) => setOpenId(t.trip_id)}
              onAction={onAction}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of <b className="text-gray-700 dark:text-gray-200">{total}</b> trips
            </span>
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              size="small"
              showSizeChanger
              pageSizeOptions={[10, 20, 50, 100]}
              onChange={(p, ps) => {
                setPage(ps !== pageSize ? 1 : p);
                setPageSize(ps);
              }}
            />
          </div>
        </section>
      </div>

      <TripDetailsDrawer
        open={!!openTrip}
        trip={openTrip}
        canUpdate={canUpdate}
        onClose={() => {
          setOpenId(null);
          if (searchParams.has("selected")) setSearchParams({}, { replace: true });
        }}
        onAction={onAction}
      />

      <TripActionsModal action={action?.type ?? null} trip={actionTrip} onClose={() => setAction(null)} onDone={() => dispatch(fetchTrips())} />
    </div>
  );
};

export default TripDetails;
