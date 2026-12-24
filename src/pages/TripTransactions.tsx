import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { AutoComplete, Button, Input, Segmented, Spin, Switch, Tooltip } from "antd";
import {
  ArrowRight,
  Ban,
  BellRing,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Clock,
  Copy,
  FileClock,
  IndianRupee,
  MapPin,
  Phone,
  Play,
  RefreshCw,
  Search,
  Star,
  StickyNote,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import dayjs from "dayjs";
import { store, type AppDispatch, type RootState } from "../store";
import { clearTripTransaction, fetchTripTransaction, type TripTransactionEvent } from "../store/slices/tripTransactionSlice";
import { fetchTrips, selectTripIdByCode, type TripDetailsType } from "../store/slices/tripSlice";
import { Badge, EmptyState, PageHeader, type Tone } from "../components/ui";
import { ACTOR_TONE, actorLabel, eventLabel, money, shortDateTime, statusMeta, titleCase } from "../components/TripDetails/tripUtils";
import { messageApi } from "../utilities/antdStaticHolder";

/* ───────── Helpers ───────── */

const FIELD_LABELS: Record<string, string> = {
  driver_id: "Driver",
  vehicle_id: "Vehicle",
  status: "Status",
  trip_status: "Trip status",
  pickup_location: "Pickup",
  pickup_address: "Pickup",
  dropoff_location: "Drop",
  drop_address: "Drop",
  fare: "Fare",
  total_fare: "Total fare",
  distance: "Distance",
  distance_km: "Distance",
  duration: "Duration",
  payment_method: "Payment method",
  payment_status: "Payment status",
  cancellation_reason: "Cancel reason",
  cancel_reason: "Cancel reason",
  cancel_by: "Cancelled by",
  rating: "Rating",
  notes: "Notes",
  service_type: "Service",
  ride_type: "Ride type",
  scheduled_start_time: "Pickup time",
};
const fieldLabel = (k: string) => FIELD_LABELS[k] ?? titleCase(k);

const MONEY_KEYS = /fare|amount|fee|charges|tip|discount|price/i;
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

const formatValue = (key: string, value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number" && MONEY_KEYS.test(key)) return money(value);
  if (typeof value === "string") {
    if (/status$/i.test(key)) return statusMeta(value).label;
    if (/(_at|time)$/i.test(key) && dayjs(value).isValid()) return dayjs(value).format("D MMM YYYY, h:mm A");
    if (MONEY_KEYS.test(key) && value.trim() !== "" && !isNaN(Number(value))) return money(value);
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

type EventStyle = { icon: React.ReactNode; tone: Tone };
const EVENT_STYLE: Record<string, EventStyle> = {
  trip_requested: { icon: <Clock size={14} />, tone: "amber" },
  trip_assigned: { icon: <UserPlus size={14} />, tone: "sky" },
  driver_assigned: { icon: <UserPlus size={14} />, tone: "sky" },
  driver_reassigned: { icon: <UserPlus size={14} />, tone: "sky" },
  trip_accepted: { icon: <UserCheck size={14} />, tone: "sky" },
  trip_started: { icon: <Play size={14} />, tone: "brand" },
  trip_completed: { icon: <CheckCircle2 size={14} />, tone: "green" },
  trip_cancelled: { icon: <Ban size={14} />, tone: "red" },
  fare_updated: { icon: <IndianRupee size={14} />, tone: "amber" },
  payment_status_changed: { icon: <IndianRupee size={14} />, tone: "gray" },
  pickup_location_updated: { icon: <MapPin size={14} />, tone: "gray" },
  dropoff_location_updated: { icon: <MapPin size={14} />, tone: "gray" },
  rating_submitted: { icon: <Star size={14} />, tone: "gray" },
  note_added: { icon: <StickyNote size={14} />, tone: "gray" },
  drivers_notified: { icon: <BellRing size={14} />, tone: "gray" },
};
const eventStyle = (e: string): EventStyle => EVENT_STYLE[e] ?? { icon: <CircleDot size={14} />, tone: "gray" };

const DOT_TONE: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 ring-brand-100 dark:bg-brand-400/15 dark:text-brand-300 dark:ring-brand-400/20",
  sky: "bg-sky-50 text-sky-600 ring-sky-100 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/20",
  green: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20",
  amber: "bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20",
  red: "bg-rose-50 text-rose-600 ring-rose-100 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/20",
  gray: "bg-gray-100 text-gray-500 ring-gray-200 dark:bg-white/5 dark:text-gray-400 dark:ring-white/10",
};

const normActor = (a?: string) => (a === "customer" ? "user" : a || "system");
const isFailed = (t: TripTransactionEvent) => !!t.status && t.status.toLowerCase() !== "success";

type Change = { key: string; from: unknown; to: unknown };
const changesOf = (t: TripTransactionEvent): Change[] => {
  const nv = (t.new_value ?? {}) as Record<string, unknown>;
  const ov = (t.old_value ?? {}) as Record<string, unknown>;
  const keys = (t.changed_fields?.length ? t.changed_fields : Object.keys(nv)).filter((k) => k !== "updated_at");
  if (t.event_type === "trip_requested") return [];
  return keys.map((k) => ({ key: k, from: ov[k], to: nv[k] }));
};

const hasTechDetails = (t: TripTransactionEvent) =>
  !!(t.actor_ip || t.actor_device || t.parent_transaction_id || (t.metadata && Object.keys(t.metadata).length) || t.entity_snapshot);

/* ───────── Event row ───────── */

const EventRow = ({ t, last }: { t: TripTransactionEvent; last: boolean }) => {
  const [open, setOpen] = useState(false);
  const s = eventStyle(t.event_type);
  const a = normActor(t.actor_type);
  const failed = isFailed(t);
  const changes = changesOf(t);

  return (
    <li className="relative pl-12 pb-5">
      {!last && <span className="absolute left-[15px] top-9 bottom-0 w-px bg-gray-200 dark:bg-gray-700" aria-hidden />}
      <span className={`absolute left-0 top-1 w-8 h-8 rounded-full flex items-center justify-center ring-4 ${failed ? DOT_TONE.red : DOT_TONE[s.tone]}`} aria-hidden>
        {s.icon}
      </span>

      <div className={`rounded-xl border bg-white dark:bg-[#111827] px-4 py-3 ${failed ? "border-rose-200 dark:border-rose-500/30" : "border-gray-200 dark:border-gray-800"}`}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[13.5px] font-semibold text-gray-900 dark:text-gray-50">{eventLabel(t.event_type)}</span>
          <Badge tone={ACTOR_TONE[a] ?? "gray"}>
            {actorLabel(a)}
            {t.actor_name ? ` · ${t.actor_name}` : ""}
          </Badge>
          {failed && (
            <Badge tone="red" dot>
              {titleCase(t.status)}
            </Badge>
          )}
          <span className="ml-auto text-[12px] text-gray-500 dark:text-gray-400 tabular-nums" title={dayjs(t.event_at).format("D MMM YYYY, h:mm:ss A")}>
            {dayjs(t.event_at).format("h:mm:ss A")}
          </span>
        </div>

        {failed && t.failure_reason && <p className="m-0 mt-1.5 text-[12.5px] text-rose-700 dark:text-rose-300">{t.failure_reason}</p>}

        {changes.length > 0 && (
          <dl className="m-0 mt-2 grid gap-1.5">
            {changes.map((c) => {
              const hasFrom = c.from !== undefined && c.from !== null && c.from !== "";
              return (
                <div key={c.key} className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                  <dt className="text-gray-500 dark:text-gray-400 min-w-[96px]">{fieldLabel(c.key)}</dt>
                  <dd className="m-0 flex flex-wrap items-center gap-1.5 min-w-0">
                    {hasFrom && (
                      <>
                        <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 line-through decoration-gray-400/60 dark:bg-white/5 dark:text-gray-400 break-all">
                          {formatValue(c.key, c.from)}
                        </span>
                        <ArrowRight size={12} className="text-gray-400 shrink-0" />
                      </>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-brand-50 text-brand-800 font-medium dark:bg-brand-400/15 dark:text-brand-200 break-all">{formatValue(c.key, c.to)}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        )}

        {t.notes && <p className="m-0 mt-2 text-[12.5px] text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-white/[0.03] rounded-md px-2.5 py-1.5">{t.notes}</p>}

        {hasTechDetails(t) && (
          <>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="mt-2 inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12px] text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 cursor-pointer"
            >
              <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
              Technical details
              <span className="text-gray-400">· #{t.sequence_no}</span>
            </button>
            {open && (
              <div className="mt-2 space-y-2 text-[12px]">
                <dl className="m-0 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                  {t.actor_ip && (
                    <div className="flex gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">IP</dt>
                      <dd className="m-0 font-mono text-gray-800 dark:text-gray-200">{t.actor_ip}</dd>
                    </div>
                  )}
                  {t.actor_device && (
                    <div className="flex gap-2 min-w-0">
                      <dt className="text-gray-500 dark:text-gray-400">Device</dt>
                      <dd className="m-0 text-gray-800 dark:text-gray-200 truncate" title={t.actor_device}>
                        {t.actor_device}
                      </dd>
                    </div>
                  )}
                  {t.parent_transaction_id && (
                    <div className="flex gap-2 min-w-0">
                      <dt className="text-gray-500 dark:text-gray-400">Follows</dt>
                      <dd className="m-0 font-mono text-gray-800 dark:text-gray-200 truncate">{t.parent_transaction_id}</dd>
                    </div>
                  )}
                </dl>
                {t.metadata && Object.keys(t.metadata).length > 0 && (
                  <pre className="m-0 max-h-48 overflow-auto custom-scrollbar rounded-md bg-gray-50 dark:bg-black/30 p-2.5 font-mono text-[11.5px] text-gray-700 dark:text-gray-300">
                    {JSON.stringify(t.metadata, null, 2)}
                  </pre>
                )}
                {t.entity_snapshot && (
                  <details>
                    <summary className="cursor-pointer text-gray-500 dark:text-gray-400">Trip snapshot at this moment</summary>
                    <pre className="m-0 mt-1.5 max-h-64 overflow-auto custom-scrollbar rounded-md bg-gray-50 dark:bg-black/30 p-2.5 font-mono text-[11.5px] text-gray-700 dark:text-gray-300">
                      {JSON.stringify(t.entity_snapshot, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
};

/* ───────── Page ───────── */

type ActorFilter = "all" | "user" | "driver" | "admin" | "system";

const TripTransactions: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const [params, setParams] = useSearchParams();
  const { tripData, loading, error } = useSelector((state: RootState) => state.tripTransaction);
  const trips = useSelector((state: RootState) => state.trips.trips);
  const tripsLoading = useSelector((state: RootState) => state.trips.loading);

  const [query, setQuery] = useState(params.get("trip") ?? "");
  const [searched, setSearched] = useState<string | null>(null);
  const [actor, setActor] = useState<ActorFilter>("all");
  const [failedOnly, setFailedOnly] = useState(false);
  const [order, setOrder] = useState<"oldest" | "newest">("oldest");

  useEffect(() => {
    if (!trips.length) dispatch(fetchTrips());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const lookup = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (!q) return;
      let id = selectTripIdByCode(store.getState() as RootState, q);
      if (!id && !isUuid(q)) {
        try {
          await dispatch(fetchTrips()).unwrap();
        } catch {
          /* fall through and try the raw value */
        }
        id = selectTripIdByCode(store.getState() as RootState, q);
      }
      setSearched(q);
      setActor("all");
      setFailedOnly(false);
      setParams({ trip: q }, { replace: true });
      dispatch(fetchTripTransaction(id || q));
    },
    [dispatch, setParams],
  );

  // Deep link: /trip-transactions?trip=CODE
  useEffect(() => {
    const p = params.get("trip");
    if (p && p !== searched) {
      setQuery(p);
      lookup(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clear = () => {
    setQuery("");
    setSearched(null);
    setParams({}, { replace: true });
    dispatch(clearTripTransaction());
  };

  const trip: TripDetailsType | undefined = useMemo(() => {
    if (!searched) return undefined;
    const s = searched.toLowerCase();
    const firstTripId = tripData?.transactions?.[0]?.trip_id;
    return trips.find((t) => t.trip_code?.toLowerCase() === s || t.trip_id === searched || (firstTripId && t.trip_id === firstTripId));
  }, [trips, searched, tripData]);

  const recent = useMemo(() => [...trips].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 8), [trips]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return trips
      .filter((t) => [t.trip_code, t.user_name, t.driver_name, t.user_phone].some((v) => String(v || "").toLowerCase().includes(q)))
      .slice(0, 8)
      .map((t) => ({
        value: t.trip_code,
        label: (
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="font-mono text-[12.5px] font-semibold">{t.trip_code}</span>
              <span className="ml-2 text-[12px] text-gray-500 truncate">
                {t.user_name}
                {t.driver_name ? ` · ${t.driver_name}` : ""}
              </span>
            </span>
            <span className="text-[11.5px] text-gray-400 shrink-0">{shortDateTime(t.created_at)}</span>
          </div>
        ),
      }));
  }, [trips, query]);

  const events = useMemo(() => tripData?.transactions ?? [], [tripData]);
  const actorCounts = useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e) => {
      const a = normActor(e.actor_type);
      c[a] = (c[a] || 0) + 1;
    });
    return c;
  }, [events]);
  const failedCount = events.filter(isFailed).length;

  const shown = useMemo(() => {
    const list = events.filter((e) => (actor === "all" || normActor(e.actor_type) === actor) && (!failedOnly || isFailed(e)));
    list.sort((a, b) => (dayjs(a.event_at).valueOf() - dayjs(b.event_at).valueOf()) * (order === "oldest" ? 1 : -1));
    return list;
  }, [events, actor, failedOnly, order]);

  // Group by calendar day
  const groups = useMemo(() => {
    const out: { day: string; items: TripTransactionEvent[] }[] = [];
    shown.forEach((e) => {
      const d = dayjs(e.event_at);
      const day = d.isSame(dayjs(), "day") ? "Today" : d.isSame(dayjs().subtract(1, "day"), "day") ? "Yesterday" : d.format("ddd, D MMM YYYY");
      const g = out[out.length - 1];
      if (g && g.day === day) g.items.push(e);
      else out.push({ day, items: [e] });
    });
    return out;
  }, [shown]);

  const first = events.length ? events.reduce((m, e) => (dayjs(e.event_at).isBefore(m.event_at) ? e : m), events[0]) : null;
  const lastEv = events.length ? events.reduce((m, e) => (dayjs(e.event_at).isAfter(m.event_at) ? e : m), events[0]) : null;
  const span = first && lastEv ? dayjs(lastEv.event_at).diff(first.event_at, "minute") : 0;
  const spanLabel = span < 1 ? "under a minute" : span < 60 ? `${span} min` : span < 1440 ? `${Math.floor(span / 60)} h ${span % 60} min` : `${Math.floor(span / 1440)} d ${Math.floor((span % 1440) / 60)} h`;

  const code = trip?.trip_code || events[0]?.trip_code || searched || "";
  const sm = trip ? statusMeta(trip.trip_status) : null;
  const showResult = !!searched && !loading && events.length > 0;

  return (
    <div className="vd-page">
      <PageHeader
        title="Trip activity log"
        description="Every event, status change and admin action on a trip, in order"
        icon={<FileClock size={20} />}
        actions={
          searched && (
            <Tooltip title="Reload this trip's log">
              <Button aria-label="Reload" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={() => lookup(searched)} />
            </Tooltip>
          )
        }
      />

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 md:px-6 pb-8">
        <div className="max-w-[980px] mx-auto space-y-4">
          {/* Search */}
          <section className="vd-card p-3">
            <form
              className="flex flex-col sm:flex-row gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                lookup(query);
              }}
            >
              <AutoComplete
                value={query}
                options={suggestions}
                onChange={setQuery}
                onSelect={(v: string) => {
                  setQuery(v);
                  lookup(v);
                }}
                className="flex-1"
                popupMatchSelectWidth
              >
                <Input
                  size="large"
                  allowClear
                  onClear={clear}
                  prefix={<Search size={16} className="text-gray-400" />}
                  placeholder="Trip code (e.g. T2Dtrip-0343), rider or driver name"
                  aria-label="Find a trip"
                  onPressEnter={(e) => {
                    e.preventDefault();
                    lookup(query);
                  }}
                />
              </AutoComplete>
              <Button type="primary" size="large" htmlType="submit" loading={loading} disabled={!query.trim()}>
                Show activity
              </Button>
            </form>
          </section>

          {/* Start state: recent trips */}
          {!searched && (
            <section className="vd-card overflow-hidden">
              <header className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                <h2 className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Recent trips</h2>
                <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">Pick one, or search above for any trip</p>
              </header>
              {tripsLoading && !recent.length ? (
                <div className="py-10 flex justify-center">
                  <Spin />
                </div>
              ) : recent.length === 0 ? (
                <EmptyState icon={<FileClock size={20} />} title="No trips yet" description="Trips appear here once riders start booking." />
              ) : (
                <ul className="m-0 p-1.5 list-none grid grid-cols-1 md:grid-cols-2 gap-1">
                  {recent.map((t) => {
                    const m = statusMeta(t.trip_status);
                    return (
                      <li key={t.trip_id}>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(t.trip_code);
                            lookup(t.trip_code);
                          }}
                          className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg border-0 bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04] cursor-pointer"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block font-mono text-[12.5px] font-semibold text-gray-900 dark:text-gray-50">{t.trip_code}</span>
                            <span className="block text-[12px] text-gray-500 dark:text-gray-400 truncate">
                              {t.user_name || "Unknown rider"} · {shortDateTime(t.created_at)}
                            </span>
                          </span>
                          <Badge tone={m.tone} dot>
                            {m.label}
                          </Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {searched && loading && (
            <div className="py-20 flex flex-col items-center gap-3">
              <Spin size="large" />
              <span className="text-[13px] text-gray-500 dark:text-gray-400">Loading activity for {searched}…</span>
            </div>
          )}

          {searched && !loading && (error || events.length === 0) && (
            <section className="vd-card py-6">
              <EmptyState
                icon={<Search size={20} />}
                title={error ? `Couldn't find "${searched}"` : "No activity recorded"}
                description={error ? "Check the trip code and try again." : "This trip has no logged events yet."}
                action={<Button onClick={clear}>Search another trip</Button>}
              />
            </section>
          )}

          {showResult && (
            <>
              {/* Summary */}
              <section className="vd-card p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="m-0 font-mono text-[16px] font-semibold text-gray-900 dark:text-gray-50">{code}</h2>
                      <Tooltip title="Copy trip code">
                        <Button
                          type="text"
                          size="small"
                          aria-label="Copy trip code"
                          icon={<Copy size={13} />}
                          onClick={() => navigator.clipboard?.writeText(code).then(() => messageApi?.success("Trip code copied"))}
                        />
                      </Tooltip>
                      {sm && (
                        <Badge tone={sm.tone} dot>
                          {sm.label}
                        </Badge>
                      )}
                    </div>
                    {trip && (
                      <p className="m-0 mt-1 text-[12.5px] text-gray-600 dark:text-gray-300 flex flex-wrap items-center gap-1.5">
                        <span className="truncate max-w-[340px]">{trip.pickup_address || "—"}</span>
                        <ArrowRight size={12} className="text-gray-400 shrink-0" />
                        <span className="truncate max-w-[340px]">{trip.drop_address || "—"}</span>
                      </p>
                    )}
                  </div>
                  {trip && <span className="text-[15px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(trip.total_fare)}</span>}
                </div>

                <dl className="m-0 mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: "Rider", name: tripData?.user?.name, phone: tripData?.user?.phone_number, fallback: "Unknown" },
                    { label: "Driver", name: tripData?.driver?.name, phone: tripData?.driver?.phone_number, fallback: "Not assigned" },
                  ].map((p) => (
                    <div key={p.label} className="min-w-0">
                      <dt className="text-[12px] text-gray-500 dark:text-gray-400">{p.label}</dt>
                      <dd className="m-0 mt-0.5">
                        <span className={`block text-[13px] font-medium truncate ${p.name ? "text-gray-900 dark:text-gray-100" : "text-gray-400"}`}>{p.name || p.fallback}</span>
                        {p.phone && (
                          <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 text-[12px] text-gray-500 hover:text-brand-700 dark:text-gray-400 dark:hover:text-brand-300 tabular-nums">
                            <Phone size={10} /> {p.phone}
                          </a>
                        )}
                      </dd>
                    </div>
                  ))}
                  <div>
                    <dt className="text-[12px] text-gray-500 dark:text-gray-400">Events</dt>
                    <dd className="m-0 mt-0.5 text-[13px] font-medium text-gray-900 dark:text-gray-100 tabular-nums">
                      {tripData?.total ?? events.length}
                      {failedCount > 0 && <span className="ml-1.5 text-rose-600 dark:text-rose-400">· {failedCount} failed</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-gray-500 dark:text-gray-400">Time span</dt>
                    <dd className="m-0 mt-0.5 text-[13px] font-medium text-gray-900 dark:text-gray-100">{spanLabel}</dd>
                    {first && <dd className="m-0 text-[11.5px] text-gray-400 tabular-nums">from {shortDateTime(first.event_at)}</dd>}
                  </div>
                </dl>
              </section>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by who did it">
                  {(["all", "user", "driver", "admin", "system"] as ActorFilter[])
                    .filter((a) => a === "all" || actorCounts[a])
                    .map((a) => (
                      <button
                        key={a}
                        type="button"
                        aria-pressed={actor === a}
                        onClick={() => setActor(a)}
                        className={`h-8 px-3 rounded-full border border-solid text-[12.5px] cursor-pointer transition-colors ${
                          actor === a
                            ? "bg-brand-50 border-brand-300 text-brand-700 font-medium dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                            : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-[#111827] dark:border-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {a === "all" ? "Everyone" : actorLabel(a)}
                        <span className="ml-1.5 tabular-nums text-gray-400">{a === "all" ? events.length : actorCounts[a]}</span>
                      </button>
                    ))}
                </div>
                <div className="ml-auto flex items-center gap-3">
                  {failedCount > 0 && (
                    <label className="inline-flex items-center gap-2 text-[12.5px] text-gray-600 dark:text-gray-300 cursor-pointer">
                      <Switch size="small" checked={failedOnly} onChange={setFailedOnly} />
                      Failed only
                    </label>
                  )}
                  <Segmented
                    size="small"
                    value={order}
                    onChange={(v) => setOrder(v as "oldest" | "newest")}
                    options={[
                      { value: "oldest", label: "Oldest first" },
                      { value: "newest", label: "Newest first" },
                    ]}
                  />
                </div>
              </div>

              {/* Timeline */}
              {shown.length === 0 ? (
                <section className="vd-card py-6">
                  <EmptyState
                    icon={<X size={20} />}
                    title="Nothing matches these filters"
                    action={
                      <Button
                        onClick={() => {
                          setActor("all");
                          setFailedOnly(false);
                        }}
                      >
                        Show all events
                      </Button>
                    }
                  />
                </section>
              ) : (
                groups.map((g, gi) => (
                  <section key={g.day + gi} aria-label={g.day}>
                    <h3 className="m-0 mb-3 text-[12px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{g.day}</h3>
                    <ol className="m-0 p-0 list-none">
                      {g.items.map((t, i) => (
                        <EventRow key={t.id ?? `${gi}-${i}`} t={t} last={gi === groups.length - 1 && i === g.items.length - 1} />
                      ))}
                    </ol>
                  </section>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default TripTransactions;
