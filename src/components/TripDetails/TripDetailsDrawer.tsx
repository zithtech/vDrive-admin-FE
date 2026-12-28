import React, { useEffect, useMemo, useState } from "react";
import { Avatar, Button, Drawer, Skeleton, Tooltip } from "antd";
import { AlertTriangle, BellRing, Car, Check, CheckCircle2, Copy, ExternalLink, FileClock, Headphones, IndianRupee, MapPinned, Phone, PhoneCall, PhoneIncoming, PhoneOutgoing, RefreshCw, Route as RouteIcon, ShieldCheck, UserPlus, X, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { tripsApi, type TripAdminAction, type TripDetail, type TripListItem } from "../../api/tripsApi";
import type { TripTransaction } from "../../store/slices/tripSlice";
import { OUTCOME_META, reasonLabel, type CallOutcome } from "../Calls/callUtils";
import TripRouteReplay from "./TripRouteReplay";
import { errorText } from "../../utils/apiError";
import { messageApi } from "../../utilities/antdStaticHolder";
import { useHasPermission } from "../../hooks/usePermission";
import { initialsOf } from "../../utils/initials";
import { Badge, Field, SectionCard } from "../ui";
import { ACTION_KEY, type TripAction } from "./tripUtils";
import {
  ACTOR_TONE,
  PRE_START,
  STARTED,
  actorLabel,
  cancelByText,
  cancelReasonLabel,
  dateTime,
  eventLabel,
  hasDriver,
  isClosed,
  isStarted,
  issueMeta,
  paymentStateMeta,
  km,
  minutes,
  money,
  onlinePaymentTone,
  paise,
  partyLabel,
  penaltyMeta,
  refundMeta,
  rideTypeLabel,
  serviceLabel,
  statusMeta,
  titleCase,
} from "./tripUtils";

interface Props {
  /** Trip id or trip code; null when closed. */
  tripId: string | null;
  /** Bumped after a change, to load the trip again. */
  version: number;
  canUpdate: boolean;
  onClose: () => void;
  onAction: (action: TripAction, trip: TripListItem) => void;
}

/* ───────── Progress ───────── */

const STEPS = [
  { key: "REQUESTED", label: "Requested" },
  { key: "ACCEPTED", label: "Driver assigned" },
  { key: "ARRIVED", label: "At pickup" },
  { key: "LIVE", label: "On trip" },
  { key: "COMPLETED", label: "Completed" },
];

const stepIndex = (t: TripListItem) => {
  const s = String(t.trip_status).toUpperCase();
  if (s === "UPCOMING" || s === "REQUESTED") return 0;
  if (s === "ARRIVED" || s === "VERIFICATION_PENDING") return 2;
  if (PRE_START.includes(s)) return 1;
  if (STARTED.includes(s)) return 3;
  if (s === "COMPLETED") return 4;
  if (s === "MID_CANCELLED") return 3;
  if (s === "CANCELLED") return t.started_at ? 3 : t.arrived_at ? 2 : hasDriver(t) ? 1 : 0;
  return 0;
};

const Progress = ({ trip }: { trip: TripListItem }) => {
  const s = String(trip.trip_status).toUpperCase();
  const stopped = s === "CANCELLED" || s === "MID_CANCELLED";
  const at = stepIndex(trip);
  return (
    <ol className="m-0 p-0 list-none flex items-start" aria-label="Trip progress">
      {STEPS.map((step, i) => {
        const done = i < at || (i === at && s === "COMPLETED");
        const current = i === at && !done;
        const isStop = stopped && i === at;
        return (
          <li key={step.key} className="flex-1 flex flex-col items-center relative min-w-0" aria-current={current ? "step" : undefined}>
            {i > 0 && (
              <span className={`absolute top-[11px] right-1/2 w-full h-[2px] ${i <= at ? (stopped ? "bg-gray-300 dark:bg-gray-600" : "bg-brand-500 dark:bg-brand-400") : "bg-gray-200 dark:bg-gray-700"}`} />
            )}
            <span
              className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold ${
                isStop
                  ? "bg-rose-500 text-white"
                  : done
                    ? s === "COMPLETED"
                      ? "bg-emerald-500 text-white"
                      : "bg-brand-600 text-white dark:bg-brand-400"
                    : current
                      ? "bg-white text-brand-700 ring-2 ring-brand-500 dark:bg-gray-900 dark:text-brand-300 dark:ring-brand-400"
                      : "bg-gray-100 text-gray-400 dark:bg-gray-800"
              }`}
            >
              {isStop ? <X size={13} /> : done ? <Check size={13} /> : i + 1}
            </span>
            <span className={`mt-1.5 text-[11.5px] text-center truncate max-w-full ${isStop ? "text-rose-600 dark:text-rose-400 font-medium" : current || done ? "text-gray-800 dark:text-gray-200 font-medium" : "text-gray-400"}`}>
              {isStop ? (s === "MID_CANCELLED" ? "Stopped" : "Cancelled") : step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
};

/* ───────── Person ───────── */

const PersonRow = ({
  role,
  name,
  phone,
  extra,
  onOpen,
  onCalls,
  brand,
}: {
  role: string;
  name: string;
  phone?: string | null;
  extra?: React.ReactNode;
  onOpen?: () => void;
  /** Their call history, in the profile's Calls tab. */
  onCalls?: () => void;
  brand?: boolean;
}) => (
  <div className="flex items-center gap-3 min-w-0">
    <Avatar
      size={40}
      className={`shrink-0 !text-[13px] !font-semibold ${brand ? "!bg-brand-50 !text-brand-700 dark:!bg-brand-400/15 dark:!text-brand-300" : "!bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300"}`}
    >
      {initialsOf(name)}
    </Avatar>
    <div className="min-w-0 flex-1">
      <p className="m-0 text-[11px] uppercase tracking-wide text-gray-400">{role}</p>
      <p className="m-0 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50 truncate">{name}</p>
      {extra}
    </div>
    <div className="flex items-center gap-1 shrink-0">
      {phone && (
        <Tooltip title={`Call ${phone}`}>
          <Button href={`tel:${phone}`} aria-label={`Call ${role.toLowerCase()} ${phone}`} icon={<Phone size={14} />} />
        </Tooltip>
      )}
      {onCalls && (
        <Tooltip title="Call history">
          <Button aria-label={`${role} call history`} icon={<PhoneCall size={14} />} onClick={onCalls} />
        </Tooltip>
      )}
      {onOpen && (
        <Tooltip title="Open profile">
          <Button aria-label={`Open ${role.toLowerCase()} profile`} icon={<ExternalLink size={14} />} onClick={onOpen} />
        </Tooltip>
      )}
    </div>
  </div>
);

/* ───────── Drawer ───────── */

type ActorFilter = "all" | "user" | "driver" | "admin" | "system";

/** One line of the timeline: a booking event, or something an admin did here (with their reason). */
type TimelineItem =
  | { kind: "event"; key: string; at: string; actor: string; event: TripTransaction }
  | { kind: "admin"; key: string; at: string; actor: "admin"; entry: TripAdminAction };

const actorOf = (t: string) => (t === "customer" ? "user" : t);
const ms = (iso?: string | null) => (iso ? new Date(iso).getTime() || 0 : 0);
const callTime = (sec?: number | null) => (sec ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : null);

const TripDetailsDrawer: React.FC<Props> = ({ tripId, version, canUpdate, onClose, onAction }) => {
  const navigate = useNavigate();
  const [actor, setActor] = useState<ActorFilter>("all");
  const canSeeLog = useHasPermission("trip_transaction", "read");
  const canSeeCalls = useHasPermission("support_tickets", "read");
  const [replayOpen, setReplayOpen] = useState(false);
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!tripId) {
      setTrip(null);
      setError(null);
      return;
    }
    const ctl = new AbortController();
    setLoading(true);
    setError(null);
    tripsApi
      .detail(tripId, ctl.signal)
      .then((t) => {
        if (ctl.signal.aborted) return;
        setTrip(t);
      })
      .catch((caught) => {
        if (ctl.signal.aborted) return;
        setTrip(null);
        setError(errorText(caught, "Could not load this trip"));
      })
      .finally(() => !ctl.signal.aborted && setLoading(false));
    return () => ctl.abort();
  }, [tripId, version, retry]);

  // A different trip starts with everyone's activity shown, and no replay open.
  useEffect(() => {
    setActor("all");
    setReplayOpen(false);
  }, [tripId]);

  // Booking events and admin actions together, newest first. Events without a time keep their order.
  const history = useMemo<TimelineItem[]>(() => {
    if (!trip) return [];
    const events: TimelineItem[] = [...(trip.trip_transactions || [])]
      .sort((a, b) => b.sequence_no - a.sequence_no)
      .map((e) => ({ kind: "event", key: `e-${e.id}`, at: e.event_at, actor: actorOf(e.actor_type), event: e }));
    const admin: TimelineItem[] = (trip.admin_actions || []).map((a) => ({ kind: "admin", key: `a-${a.id}`, at: a.created_at, actor: "admin", entry: a }));
    return [...events, ...admin].sort((a, b) => ms(b.at) - ms(a.at));
  }, [trip]);
  const actors = useMemo(() => {
    const set = new Set(history.map((h) => h.actor));
    return (["user", "driver", "admin", "system"] as const).filter((a) => set.has(a));
  }, [history]);
  const shownHistory = actor === "all" ? history : history.filter((h) => h.actor === actor);

  const open = !!tripId;
  // Loading, or failed: a shell with a skeleton or the error.
  if (!trip || (trip.trip_id !== tripId && trip.trip_code?.toUpperCase() !== tripId?.toUpperCase())) {
    return (
      <Drawer open={open} onClose={onClose} placement="right" width="min(960px, 100vw)" closable={false} destroyOnClose styles={{ header: { display: "none" }, body: { padding: 0 } }} rootClassName="vd-trip-drawer">
        <div className="h-full flex flex-col bg-[#f6f7f9] dark:bg-[#0b1120]">
          <header className="shrink-0 bg-white dark:bg-[#111827] border-b border-gray-100 dark:border-gray-800 px-5 py-4 flex items-center gap-3">
            <p className="m-0 flex-1 font-mono text-[15px] font-semibold text-gray-700 dark:text-gray-200">{tripId}</p>
            <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />
          </header>
          <div className="p-5">
            {error && !loading ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 px-4 py-3 flex flex-wrap items-center gap-3">
                <p className="m-0 flex-1 text-[13px] text-rose-800 dark:text-rose-200">{error}</p>
                <Button size="small" icon={<RefreshCw size={13} />} onClick={() => setRetry((n) => n + 1)}>
                  Try again
                </Button>
              </div>
            ) : (
              <Skeleton active paragraph={{ rows: 10 }} />
            )}
          </div>
        </div>
      </Drawer>
    );
  }

  const m = statusMeta(trip.trip_status);
  const closed = isClosed(trip);
  const started = isStarted(trip);
  const act = (key: TripAction, icon: React.ReactNode, label: string, o: { primary?: boolean; danger?: boolean } = {}) => {
    const state = trip.actions?.[ACTION_KEY[key]];
    const off = state?.ok === false;
    const btn = (
      <Button type={o.primary && !off ? "primary" : "default"} danger={o.danger} icon={icon} disabled={off} onClick={() => onAction(key, trip)}>
        {label}
      </Button>
    );
    return off ? (
      <Tooltip key={key} title={state?.why}>
        <span className="inline-flex">{btn}</span>
      </Tooltip>
    ) : (
      <React.Fragment key={key}>{btn}</React.Fragment>
    );
  };
  const driverOn = hasDriver(trip);
  const status = String(trip.trip_status).toUpperCase();
  const stopped = status === "CANCELLED" || status === "MID_CANCELLED";

  // Time-based trips: pickup allowance + ride time + day halts + taxes, from the locked final fare
  // (or the latest estimate while the ride is still open). Stored in paise; money() takes rupees.
  const t = trip as unknown as Record<string, unknown>;
  const num = (v: unknown) => Number(v ?? 0) || 0;
  const isFinal = t.final_total_fare_paise != null;
  const mins = (sec: number) => `${Math.floor(sec / 3600) ? `${Math.floor(sec / 3600)} h ` : ""}${Math.round((sec % 3600) / 60)} min`;
  const timeBasedLines: [string, number][] | null =
    t.pricing_model === "time_based"
      ? (
          [
            [`Pickup allowance${isFinal ? "" : " (est.)"}`, num(isFinal ? t.final_pickup_fare_paise : t.estimated_pickup_fare_paise) / 100],
            [
              `Ride time · ${mins(num(isFinal ? t.actual_ride_seconds : t.estimated_ride_seconds))}${isFinal ? "" : " (est.)"}`,
              num(isFinal ? t.final_ride_fare_paise : t.estimated_ride_fare_paise) / 100,
            ],
            [`Day halt × ${num(t.day_halt_count)}`, num(isFinal ? t.final_day_halt_fare_paise : t.total_day_halt_paise) / 100],
            ["Taxes", num(isFinal ? t.final_tax_paise : t.estimated_tax_paise) / 100],
            ["Tip", num(trip.driver_allowance)],
          ] as [string, number][]
        ).filter(([label, v]) => v > 0 || label.startsWith("Ride time"))
      : null;

  const fareLines: [string, number][] = timeBasedLines ?? (
    [
      // Only what the trip row records; the booking system keeps no finer split for these trips.
      ["Base fare", trip.base_fare],
      ["Waiting charges", trip.waiting_charges],
      ["Day halt charges", num(t.day_halt_charges)],
      ["Driver allowance", trip.driver_allowance],
      ["Additional charges", num(t.additional_charges)],
      ["Platform fee", trip.platform_fee],
    ] as [string, number][]
  ).filter(([, v]) => Number(v) > 0);
  const discount = Number(trip.discount || 0);

  const hasCoords = (lat?: number, lng?: number) => Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (Number(lat) !== 0 || Number(lng) !== 0);
  const directionsUrl =
    hasCoords(trip.pickup_lat, trip.pickup_lng) && hasCoords(trip.drop_lat, trip.drop_lng)
      ? `https://www.google.com/maps/dir/?api=1&origin=${trip.pickup_lat},${trip.pickup_lng}&destination=${trip.drop_lat},${trip.drop_lng}`
      : null;

  const cancelReason = cancelReasonLabel(trip.cancel_reason);
  const gps = trip.route?.points ?? 0;
  const payments = trip.payments ?? [];
  const refunds = trip.refunds ?? [];
  const penalties = trip.penalties ?? [];
  const calls = trip.calls ?? [];
  const profileOf = (who: "rider" | "driver", tab?: string) => {
    const id = who === "rider" ? trip.user_id : trip.driver_id;
    if (!id) return undefined;
    const base = who === "rider" ? `/riders/${encodeURIComponent(String(id))}` : `/drivers/${encodeURIComponent(String(id))}`;
    return () => navigate(tab ? `${base}?tab=${tab}` : base);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      placement="right"
      width="min(960px, 100vw)"
      closable={false}
      destroyOnClose
      styles={{ header: { display: "none" }, body: { padding: 0 } }}
      rootClassName="vd-trip-drawer"
    >
      <div className="h-full flex flex-col bg-[#f6f7f9] dark:bg-[#0b1120]">
        {/* Header */}
        <header className="shrink-0 bg-white dark:bg-[#111827] border-b border-gray-100 dark:border-gray-800 px-5 pt-4 pb-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="m-0 font-mono text-[17px] font-semibold text-gray-900 dark:text-gray-50">{trip.trip_code || trip.trip_id.slice(0, 8)}</h2>
                <Tooltip title="Copy trip code">
                  <Button
                    type="text"
                    size="small"
                    aria-label="Copy trip code"
                    icon={<Copy size={13} />}
                    onClick={() => navigator.clipboard?.writeText(trip.trip_code || trip.trip_id).then(() => messageApi?.success("Trip code copied"))}
                  />
                </Tooltip>
                <Badge tone={m.tone} dot>
                  {m.label}
                </Badge>
                {loading && <RefreshCw size={13} className="animate-spin text-gray-400" aria-label="Refreshing" />}
              </div>
              <p className="m-0 mt-0.5 text-[12.5px] text-gray-500 dark:text-gray-400">
                {rideTypeLabel(trip.ride_type)} · {serviceLabel(trip.service_type)} · {String(trip.booking_type).toUpperCase() === "SCHEDULED" ? "Scheduled" : "Ride now"} · Booked {dateTime(trip.created_at)}
              </p>
            </div>
            <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />
          </div>

          {canUpdate && !closed && (
            <div className="mt-3 flex flex-wrap gap-2">
              {/* Only what the trip allows now; a disabled button says why. */}
              {act("ASSIGN_DRIVER", <UserPlus size={14} />, driverOn ? "Move to another driver" : "Assign driver", { primary: !driverOn })}
              {trip.actions?.notify?.ok && act("TRIGGER_DRIVER", <BellRing size={14} />, "Notify nearby drivers")}
              {act("ADJUST_FARE", <IndianRupee size={14} />, "Change fare")}
              {started && act("COMPLETE_TRIP", <CheckCircle2 size={14} />, "Mark completed")}
              <span className="sm:ml-auto">{act("CANCEL_TRIP", <XCircle size={14} />, started ? "Stop trip" : "Cancel trip", { danger: true })}</span>
            </div>
          )}

          <div className="mt-4">
            <Progress trip={trip} />
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 md:p-5">
          {trip.issues?.length > 0 && (
            <ul className="m-0 mb-4 p-0 list-none space-y-2" aria-label="Needs attention">
              {trip.issues.map((i) => {
                const im = issueMeta(i.code);
                const red = im.tone === "red";
                return (
                  <li
                    key={i.code}
                    className={`flex items-start gap-2 rounded-xl border px-4 py-2.5 text-[13px] ${
                      red
                        ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                        : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"
                    }`}
                  >
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <span className="flex-1 min-w-0">
                      <b>{im.short}.</b> {im.label}
                      {i.code === "STUCK" && ` Last change ${dateTime(trip.updated_at)}.`}
                      {i.code === "STUCK" && canUpdate && !closed && (
                        <span className="mt-2 flex flex-wrap gap-2">
                          {started && trip.actions?.complete?.ok && (
                            <Button size="small" icon={<CheckCircle2 size={13} />} onClick={() => onAction("COMPLETE_TRIP", trip)}>
                              It finished: mark completed
                            </Button>
                          )}
                          {!started && trip.actions?.assign?.ok && (
                            <Button size="small" icon={<UserPlus size={13} />} onClick={() => onAction("ASSIGN_DRIVER", trip)}>
                              {driverOn ? "Move to another driver" : "Assign a driver"}
                            </Button>
                          )}
                          <Button size="small" danger icon={<XCircle size={13} />} onClick={() => onAction("CANCEL_TRIP", trip)}>
                            {started ? "Stop the trip" : "Cancel the trip"}
                          </Button>
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {stopped && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 px-4 py-3">
              <p className="m-0 text-[13px] font-semibold text-rose-800 dark:text-rose-200">
                {status === "MID_CANCELLED" ? "Stopped mid-trip" : "Cancelled"}
                {cancelByText(trip.cancel_by) && ` ${cancelByText(trip.cancel_by)}`}
              </p>
              {(cancelReason || trip.notes) && (
                <p className="m-0 mt-0.5 text-[12.5px] text-rose-700 dark:text-rose-300">
                  {cancelReason}
                  {cancelReason && trip.notes && " — "}
                  {trip.notes}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-4">
            <div className="space-y-4 min-w-0">
              {/* Route */}
              <SectionCard
                title="Route"
                action={
                  <span className="inline-flex items-center gap-1">
                    {gps > 0 && (
                      <Button size="small" type="link" icon={<RouteIcon size={13} />} onClick={() => setReplayOpen(true)}>
                        Replay route
                      </Button>
                    )}
                    {directionsUrl && (
                      <Button size="small" type="link" href={directionsUrl} target="_blank" rel="noreferrer" icon={<MapPinned size={13} />}>
                        Open in Maps
                      </Button>
                    )}
                  </span>
                }
              >
                <ol className="m-0 p-0 list-none relative space-y-4 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-gray-200 dark:before:bg-gray-700">
                  <li className="relative pl-6">
                    <span className="absolute left-0 top-1 w-[11px] h-[11px] rounded-full border-2 border-emerald-500 bg-white dark:bg-gray-900" />
                    <p className="m-0 text-[11px] uppercase tracking-wide text-gray-400">Pickup</p>
                    <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">{trip.pickup_address || "—"}</p>
                  </li>
                  <li className="relative pl-6">
                    <span className="absolute left-0 top-1 w-[11px] h-[11px] rounded-full border-2 border-rose-500 bg-white dark:bg-gray-900" />
                    <p className="m-0 text-[11px] uppercase tracking-wide text-gray-400">Drop</p>
                    <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">{trip.drop_address || "—"}</p>
                  </li>
                </ol>
                <dl className="m-0 mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Field label="Estimated" value={Number(trip.Estimate_km) > 0 ? km(trip.Estimate_km) : ""} />
                  <Field label="Actual distance" value={Number(trip.distance_km) > 0 ? km(trip.distance_km) : ""} />
                  <Field label="Duration" value={Number(trip.trip_duration_minutes) > 0 ? minutes(trip.trip_duration_minutes) : ""} />
                  <Field label="Waiting" value={Number(trip.waiting_time_minutes) > 0 ? minutes(trip.waiting_time_minutes) : ""} />
                </dl>
                <p className="m-0 mt-3 text-[12px] text-gray-500 dark:text-gray-400">
                  {gps > 0
                    ? `GPS: ${gps.toLocaleString("en-IN")} point${gps === 1 ? "" : "s"} from the driver's app${trip.route?.started_at ? `, ${dateTime(trip.route.started_at)} to ${dateTime(trip.route.ended_at)}` : ""}.`
                    : started || closed
                      ? "GPS: none recorded for this trip, so there is no route to replay."
                      : "GPS: recorded once the trip starts."}
                </p>
              </SectionCard>

              {/* People */}
              <SectionCard title="People" bodyClassName="p-4 space-y-4">
                <PersonRow
                  role="Rider"
                  name={trip.user_name || "Unknown rider"}
                  phone={trip.user_phone}
                  onOpen={profileOf("rider")}
                  onCalls={canSeeCalls ? profileOf("rider", "calls") : undefined}
                />
                <div className="border-t border-gray-100 dark:border-gray-800" />
                {driverOn ? (
                  <PersonRow
                    role="Driver"
                    brand
                    name={trip.driver_name as string}
                    phone={trip.driver_phone}
                    onOpen={profileOf("driver")}
                    onCalls={canSeeCalls ? profileOf("driver", "calls") : undefined}
                    extra={
                      (trip.car_number || trip.car_type) && (
                        <p className="m-0 mt-0.5 inline-flex items-center gap-1 text-[12px] text-gray-500 dark:text-gray-400">
                          <Car size={12} /> {[trip.car_number, titleCase(trip.car_type)].filter(Boolean).join(" · ")}
                        </p>
                      )
                    }
                  />
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="m-0 text-[11px] uppercase tracking-wide text-gray-400">Driver</p>
                      <p className="m-0 text-[13px] text-gray-500 dark:text-gray-400">{closed ? "No driver was assigned" : "No driver yet"}</p>
                    </div>
                    {canUpdate && !closed && (
                      <Button type="primary" ghost size="small" icon={<UserPlus size={13} />} onClick={() => onAction("ASSIGN_DRIVER", trip)}>
                        Assign
                      </Button>
                    )}
                  </div>
                )}
              </SectionCard>

              {/* Times */}
              <SectionCard title="Times">
                <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
                  <Field label="Booked" value={dateTime(trip.created_at)} />
                  <Field label="Pickup scheduled" value={dateTime(trip.scheduled_start_time)} />
                  {trip.original_scheduled_start_time && trip.original_scheduled_start_time !== trip.scheduled_start_time && (
                    <Field label="Originally scheduled" value={dateTime(trip.original_scheduled_start_time)} />
                  )}
                  <Field label="Driver assigned" value={trip.assigned_at ? dateTime(trip.assigned_at) : ""} />
                  <Field label="Picked up" value={trip.actual_pickup_time || trip.started_at ? dateTime(trip.actual_pickup_time || trip.started_at) : ""} />
                  <Field label="Dropped off" value={trip.actual_drop_time || trip.ended_at ? dateTime(trip.actual_drop_time || trip.ended_at) : ""} />
                </dl>
              </SectionCard>
            </div>

            <div className="space-y-4 min-w-0">
              {/* Fare */}
              <SectionCard
                title={timeBasedLines ? `Fare · time-based${t.pricing_version ? ` v${t.pricing_version}` : ""}${isFinal ? "" : " (estimate)"}` : "Fare"}
                action={
                  <Tooltip title={paymentStateMeta(trip.payment_state).hint}>
                    <span>
                      <Badge tone={paymentStateMeta(trip.payment_state).tone}>{paymentStateMeta(trip.payment_state).label}</Badge>
                    </span>
                  </Tooltip>
                }
              >
                {fareLines.length > 0 || discount > 0 ? (
                  <dl className="m-0 space-y-1.5 text-[13px]">
                    {fareLines.map(([label, v]) => (
                      <div key={label} className="flex justify-between gap-3">
                        <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
                        <dd className="m-0 tabular-nums text-gray-900 dark:text-gray-100">{money(v)}</dd>
                      </div>
                    ))}
                    {discount > 0 && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-gray-500 dark:text-gray-400">Discount</dt>
                        <dd className="m-0 tabular-nums text-emerald-600 dark:text-emerald-400">−{money(discount)}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="m-0 text-[12.5px] text-gray-400">No breakdown recorded.</p>
                )}
                <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 flex justify-between items-baseline">
                  <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-50">Total</span>
                  <span className="text-[18px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(trip.fare ?? trip.total_fare)}</span>
                </div>
                {Number(trip.paid_amount) > 0 && (
                  <div className="mt-1 flex justify-between text-[12.5px]">
                    <span className="text-gray-500 dark:text-gray-400">Paid</span>
                    <span className="tabular-nums text-gray-700 dark:text-gray-300">{money(trip.paid_amount)}</span>
                  </div>
                )}
              </SectionCard>

              {/* Money after the ride */}
              <SectionCard title="Payments, refunds & penalties" bodyClassName="p-0">
                {payments.length + refunds.length + penalties.length === 0 ? (
                  <p className="m-0 px-4 py-4 text-[12.5px] text-gray-500 dark:text-gray-400">
                    {(paymentStateMeta(trip.payment_state).hint || "Nothing recorded").replace(/\.?$/, ".")} No online payment, refund or penalty is linked to this trip.
                  </p>
                ) : (
                  <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800" aria-label="Payments, refunds and penalties">
                    {payments.map((p) => (
                      <li key={`p-${p.id}`} className="px-4 py-2.5 flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">
                            Online payment{p.payment_type ? ` · ${titleCase(p.payment_type)}` : ""}
                          </p>
                          <p className="m-0 text-[11.5px] text-gray-400 tabular-nums">
                            {dateTime(p.created_at)}
                            {p.razorpay_payment_id ? ` · ${p.razorpay_payment_id}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="m-0 text-[13px] tabular-nums text-gray-900 dark:text-gray-100">{money(p.amount)}</p>
                          <Badge tone={onlinePaymentTone(p.status)}>{titleCase(p.status) || "Unknown"}</Badge>
                        </div>
                      </li>
                    ))}
                    {refunds.map((r) => (
                      <li key={`r-${r.id}`} className="px-4 py-2.5 flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">Refund to the {partyLabel(r.party_type).toLowerCase()}</p>
                          <p className="m-0 text-[11.5px] text-gray-400 tabular-nums">
                            {dateTime(r.created_at)} · paid {money(paise(r.paid_paise))}
                            {paise(r.charge_paise) > 0 ? `, charge ${money(paise(r.charge_paise))}` : ""}
                          </p>
                          {(r.reason || r.failure_reason) && <p className="m-0 mt-0.5 text-[12px] text-gray-600 dark:text-gray-300">{r.failure_reason || r.reason}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="m-0 text-[13px] tabular-nums text-gray-900 dark:text-gray-100">{money(paise(r.refund_paise))}</p>
                          <Badge tone={refundMeta(r.status).tone}>{refundMeta(r.status).label}</Badge>
                        </div>
                      </li>
                    ))}
                    {penalties.map((p) => (
                      <li key={`n-${p.id}`} className="px-4 py-2.5 flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">Cancellation penalty · {partyLabel(p.party_type).toLowerCase()}</p>
                          <p className="m-0 text-[11.5px] text-gray-400 tabular-nums">
                            {dateTime(p.created_at)}
                            {paise(p.outstanding_paise) > 0 ? ` · ${money(paise(p.outstanding_paise))} still owed` : ""}
                            {paise(p.compensation_paise) > 0 ? ` · ${money(paise(p.compensation_paise))} to the driver (${titleCase(p.compensation_status).toLowerCase()})` : ""}
                          </p>
                          {(p.review_note || p.reason) && <p className="m-0 mt-0.5 text-[12px] text-gray-600 dark:text-gray-300">{p.review_note || p.reason}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="m-0 text-[13px] tabular-nums text-gray-900 dark:text-gray-100">{money(paise(p.amount_paise))}</p>
                          <Badge tone={penaltyMeta(p.status).tone}>{penaltyMeta(p.status).label}</Badge>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              {/* Calls about this trip */}
              {canSeeCalls && (
                <SectionCard
                  title="Calls about this trip"
                  bodyClassName="p-0"
                  action={
                    <Button size="small" type="link" icon={<Headphones size={13} />} onClick={() => navigate("/support-calls")}>
                      Call desk
                    </Button>
                  }
                >
                  {calls.length === 0 ? (
                    <p className="m-0 px-4 py-4 text-[12.5px] text-gray-500 dark:text-gray-400">No calls logged with this trip code.</p>
                  ) : (
                    <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800" aria-label="Calls about this trip">
                      {calls.map((c) => {
                        const om = OUTCOME_META[String(c.outcome || "").toLowerCase() as CallOutcome];
                        const inbound = String(c.direction).toLowerCase() === "inbound";
                        return (
                          <li key={c.id} className="px-4 py-2.5 flex items-start gap-3">
                            <span className="mt-0.5 text-gray-400">{inbound ? <PhoneIncoming size={14} /> : <PhoneOutgoing size={14} />}</span>
                            <div className="min-w-0 flex-1">
                              <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">
                                {inbound ? "From" : "To"} {c.party_type === "driver" ? "the driver" : c.party_type === "user" ? "the rider" : "a caller"}
                                {c.caller_name ? ` · ${c.caller_name}` : ""}
                                {c.reason ? ` · ${reasonLabel(c.reason)}` : ""}
                              </p>
                              <p className="m-0 text-[11.5px] text-gray-400 tabular-nums">
                                {dateTime(c.started_at)}
                                {callTime(c.duration_seconds) ? ` · ${callTime(c.duration_seconds)}` : ""}
                                {c.handled_by_name ? ` · ${c.handled_by_name}` : ""}
                              </p>
                              {c.notes && <p className="m-0 mt-0.5 text-[12px] text-gray-600 dark:text-gray-300">{c.notes}</p>}
                            </div>
                            {om && <Badge tone={om.tone}>{om.label}</Badge>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </SectionCard>
              )}

              {/* Activity */}
              <SectionCard
                title="Activity"
                description={history.length ? `${history.length} event${history.length === 1 ? "" : "s"}, newest first${trip.admin_actions?.length ? `, with ${trip.admin_actions.length} by admins` : ""}` : undefined}
                bodyClassName="p-0"
                action={
                  canSeeLog && (
                    <Button size="small" type="link" icon={<FileClock size={13} />} onClick={() => navigate(`/trip-transactions?trip=${encodeURIComponent(trip.trip_code || trip.trip_id)}`)}>
                      Full log
                    </Button>
                  )
                }
              >
                {actors.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 px-4 pt-3" role="group" aria-label="Filter activity by who did it">
                    {(["all", ...actors] as ActorFilter[]).map((a) => (
                      <button
                        key={a}
                        type="button"
                        aria-pressed={actor === a}
                        onClick={() => setActor(a)}
                        className={`h-7 px-2.5 rounded-full border border-solid text-[12px] cursor-pointer transition-colors ${
                          actor === a
                            ? "bg-brand-50 border-brand-300 text-brand-700 font-medium dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                            : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {a === "all" ? "Everyone" : actorLabel(a)}
                      </button>
                    ))}
                  </div>
                )}
                {shownHistory.length === 0 ? (
                  <p className="m-0 px-4 py-6 text-center text-[12.5px] text-gray-400">No activity recorded for this trip.</p>
                ) : (
                  <ol className="m-0 list-none px-4 py-3 space-y-0">
                    {shownHistory.map((item, i) => {
                      const line = i < shownHistory.length - 1 && <span className="absolute left-[5px] top-3 bottom-0 w-px bg-gray-200 dark:bg-gray-700" />;
                      if (item.kind === "admin") {
                        const e = item.entry;
                        return (
                          <li key={item.key} className="relative pl-6 pb-4 last:pb-0">
                            {line}
                            <span className="absolute -left-[2px] top-0.5 w-[15px] h-[15px] rounded-full bg-brand-50 text-brand-600 border border-brand-300 flex items-center justify-center dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-300">
                              <ShieldCheck size={9} />
                            </span>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-[13px] font-medium text-gray-900 dark:text-gray-100">{e.label}</span>
                              {e.detail && <span className="text-[12.5px] text-gray-600 dark:text-gray-300 tabular-nums">{e.detail}</span>}
                              <Badge tone={ACTOR_TONE.admin}>Admin{e.admin_name ? ` · ${e.admin_name}` : ""}</Badge>
                            </div>
                            <p className="m-0 text-[11.5px] text-gray-400 tabular-nums">{dateTime(e.created_at)}</p>
                            {e.reason && (
                              <p className="m-0 mt-1 text-[12.5px] text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-white/[0.03] rounded-md px-2 py-1.5">
                                <span className="text-gray-500 dark:text-gray-400">Reason: </span>
                                {e.reason}
                              </p>
                            )}
                          </li>
                        );
                      }
                      const h = item.event;
                      const changed = (h.changed_fields || []).filter((f) => f !== "updated_at");
                      return (
                        <li key={item.key} className="relative pl-6 pb-4 last:pb-0">
                          {line}
                          <span className="absolute left-0 top-1.5 w-[11px] h-[11px] rounded-full bg-white border-2 border-brand-400 dark:bg-gray-900" />
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-[13px] font-medium text-gray-900 dark:text-gray-100">{eventLabel(h.event_type)}</span>
                            <Badge tone={ACTOR_TONE[item.actor] ?? "gray"}>
                              {actorLabel(item.actor)}
                              {h.actor_name ? ` · ${h.actor_name}` : ""}
                            </Badge>
                          </div>
                          <p className="m-0 text-[11.5px] text-gray-400 tabular-nums">{dateTime(h.event_at)}</p>
                          {changed.length > 0 && <p className="m-0 mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">Changed: {changed.map((f) => titleCase(f).toLowerCase()).join(", ")}</p>}
                          {h.notes && <p className="m-0 mt-1 text-[12.5px] text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-white/[0.03] rounded-md px-2 py-1.5">{h.notes}</p>}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </SectionCard>
            </div>
          </div>
        </div>
      </div>
      {replayOpen && <TripRouteReplay open tripId={trip.trip_id} tripCode={trip.trip_code || trip.trip_id.slice(0, 8)} total={gps} onClose={() => setReplayOpen(false)} />}
    </Drawer>
  );
};

export default TripDetailsDrawer;
