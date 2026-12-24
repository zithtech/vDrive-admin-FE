import React, { useMemo, useState } from "react";
import { Avatar, Button, Drawer, Tooltip } from "antd";
import { BellRing, Car, Check, Copy, ExternalLink, FileClock, IndianRupee, MapPinned, Phone, UserPlus, X, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { buildTripHistory, type TripDetailsType } from "../../store/slices/tripSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import { useHasPermission } from "../../hooks/usePermission";
import { initialsOf } from "../../utils/initials";
import { Badge, Field, SectionCard } from "../ui";
import type { TripAction } from "./TripActionsModal";
import {
  ACTOR_TONE,
  ADMIN_CANCEL_REASONS,
  PAYMENT_TONE,
  actorLabel,
  dateTime,
  eventLabel,
  hasDriver,
  isClosed,
  km,
  minutes,
  money,
  rideTypeLabel,
  serviceLabel,
  statusMeta,
  titleCase,
} from "./tripUtils";

interface Props {
  open: boolean;
  trip: TripDetailsType | null;
  canUpdate: boolean;
  onClose: () => void;
  onAction: (action: TripAction, trip: TripDetailsType) => void;
}

/* ───────── Progress ───────── */

const STEPS = [
  { key: "REQUESTED", label: "Requested" },
  { key: "ASSIGNED", label: "Assigned" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "LIVE", label: "On trip" },
  { key: "COMPLETED", label: "Completed" },
];

const stepIndex = (t: TripDetailsType) => {
  const s = String(t.trip_status).toUpperCase();
  if (s === "UPCOMING") return 0;
  if (s === "MID_CANCELLED") return 3;
  if (s === "CANCELLED") return t.started_at ? 3 : hasDriver(t) ? 1 : 0;
  const i = STEPS.findIndex((x) => x.key === s);
  return i < 0 ? 0 : i;
};

const Progress = ({ trip }: { trip: TripDetailsType }) => {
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
  brand,
}: {
  role: string;
  name: string;
  phone?: string | null;
  extra?: React.ReactNode;
  onOpen?: () => void;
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

const TripDetailsDrawer: React.FC<Props> = ({ open, trip, canUpdate, onClose, onAction }) => {
  const navigate = useNavigate();
  const [actor, setActor] = useState<ActorFilter>("all");
  const canSeeLog = useHasPermission("trip_transaction", "read");

  const history = useMemo(() => (trip ? [...buildTripHistory(trip)].sort((a, b) => b.sequence_no - a.sequence_no) : []), [trip]);
  const actors = useMemo(() => {
    const set = new Set(history.map((h) => (h.actor_type === "customer" ? "user" : h.actor_type)));
    return (["user", "driver", "admin", "system"] as const).filter((a) => set.has(a));
  }, [history]);
  const shownHistory = actor === "all" ? history : history.filter((h) => (h.actor_type === "customer" ? "user" : h.actor_type) === actor);

  if (!trip) return null;

  const m = statusMeta(trip.trip_status);
  const closed = isClosed(trip);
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
      ["Base fare", trip.base_fare],
      [`Distance${trip.distance_fare_per_km ? ` (${money(trip.distance_fare_per_km)}/km)` : ""}`, trip.distance_fare],
      [`Time${trip.time_fare_per_minute ? ` (${money(trip.time_fare_per_minute)}/min)` : ""}`, trip.time_fare],
      ["Waiting charges", trip.waiting_charges],
      ["Driver allowance", trip.driver_allowance],
      ["Return compensation", trip.return_compensation],
      ["Night charges", trip.night_charges],
      ["Toll charges", trip.toll_charges],
      [`Surge${trip.surge_multiplier && Number(trip.surge_multiplier) !== 1 ? ` (×${trip.surge_multiplier})` : ""}`, trip.surge_pricing],
      ["Platform fee", trip.platform_fee],
      [`GST${trip.gst_percentage ? ` (${trip.gst_percentage}%)` : ""}`, trip.gst_amount],
      ["Tip", trip.tip],
    ] as [string, number][]
  ).filter(([, v]) => Number(v) > 0);
  const discount = Number(trip.discount || 0);

  const hasCoords = (lat?: number, lng?: number) => Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (Number(lat) !== 0 || Number(lng) !== 0);
  const directionsUrl =
    hasCoords(trip.pickup_lat, trip.pickup_lng) && hasCoords(trip.drop_lat, trip.drop_lng)
      ? `https://www.google.com/maps/dir/?api=1&origin=${trip.pickup_lat},${trip.pickup_lng}&destination=${trip.drop_lat},${trip.drop_lng}`
      : null;

  const cancelReasonLabel = trip.cancel_reason ? ADMIN_CANCEL_REASONS.find((r) => r.value === trip.cancel_reason)?.label ?? titleCase(trip.cancel_reason) : null;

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
              </div>
              <p className="m-0 mt-0.5 text-[12.5px] text-gray-500 dark:text-gray-400">
                {rideTypeLabel(trip.ride_type)} · {serviceLabel(trip.service_type)} · {String(trip.booking_type).toUpperCase() === "SCHEDULED" ? "Scheduled" : "Ride now"} · Booked {dateTime(trip.created_at)}
              </p>
            </div>
            <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />
          </div>

          {canUpdate && !closed && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type={driverOn ? "default" : "primary"} icon={<UserPlus size={14} />} onClick={() => onAction("ASSIGN_DRIVER", trip)}>
                {driverOn ? "Reassign driver" : "Assign driver"}
              </Button>
              <Button icon={<BellRing size={14} />} onClick={() => onAction("TRIGGER_DRIVER", trip)}>
                Notify nearby drivers
              </Button>
              <Button icon={<IndianRupee size={14} />} onClick={() => onAction("ADJUST_FARE", trip)}>
                Change fare
              </Button>
              <Button danger icon={<XCircle size={14} />} onClick={() => onAction("CANCEL_TRIP", trip)} className="sm:ml-auto">
                Cancel trip
              </Button>
            </div>
          )}

          <div className="mt-4">
            <Progress trip={trip} />
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 md:p-5">
          {stopped && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 px-4 py-3">
              <p className="m-0 text-[13px] font-semibold text-rose-800 dark:text-rose-200">
                {status === "MID_CANCELLED" ? "Stopped mid-trip" : "Cancelled"}
                {trip.cancel_by && ` by ${trip.cancel_by === "USER" ? "the rider" : trip.cancel_by === "DRIVER" ? "the driver" : "an admin"}`}
              </p>
              {(cancelReasonLabel || trip.notes) && (
                <p className="m-0 mt-0.5 text-[12.5px] text-rose-700 dark:text-rose-300">
                  {cancelReasonLabel}
                  {cancelReasonLabel && trip.notes && " — "}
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
                  directionsUrl && (
                    <Button size="small" type="link" href={directionsUrl} target="_blank" rel="noreferrer" icon={<MapPinned size={13} />}>
                      Open in Maps
                    </Button>
                  )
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
              </SectionCard>

              {/* People */}
              <SectionCard title="People" bodyClassName="p-4 space-y-4">
                <PersonRow
                  role="Rider"
                  name={trip.user_name || "Unknown rider"}
                  phone={trip.user_phone}
                  onOpen={trip.user_id ? () => navigate("/customers", { state: { openCustomerDrawer: trip.user_id } }) : undefined}
                />
                <div className="border-t border-gray-100 dark:border-gray-800" />
                {driverOn ? (
                  <PersonRow
                    role="Driver"
                    brand
                    name={trip.driver_name as string}
                    phone={trip.driver_phone}
                    onOpen={trip.driver_id ? () => navigate("/drivers", { state: { openDriverDrawer: trip.driver_id } }) : undefined}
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
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] text-gray-500 dark:text-gray-400">{titleCase(trip.payment_method)}</span>
                    {trip.payment_status && <Badge tone={PAYMENT_TONE[trip.payment_status] ?? "gray"}>{titleCase(trip.payment_status)}</Badge>}
                  </div>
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
                  <span className="text-[18px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(trip.total_fare)}</span>
                </div>
                {Number(trip.paid_amount) > 0 && (
                  <div className="mt-1 flex justify-between text-[12.5px]">
                    <span className="text-gray-500 dark:text-gray-400">Paid</span>
                    <span className="tabular-nums text-gray-700 dark:text-gray-300">{money(trip.paid_amount)}</span>
                  </div>
                )}
              </SectionCard>

              {/* Activity */}
              <SectionCard
                title="Activity"
                description={history.length ? `${history.length} event${history.length === 1 ? "" : "s"}, newest first` : undefined}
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
                    {shownHistory.map((h, i) => {
                      const a = h.actor_type === "customer" ? "user" : h.actor_type;
                      const changed = (h.changed_fields || []).filter((f) => f !== "updated_at");
                      return (
                        <li key={h.id} className="relative pl-6 pb-4 last:pb-0">
                          {i < shownHistory.length - 1 && <span className="absolute left-[5px] top-3 bottom-0 w-px bg-gray-200 dark:bg-gray-700" />}
                          <span className="absolute left-0 top-1.5 w-[11px] h-[11px] rounded-full bg-white border-2 border-brand-400 dark:bg-gray-900" />
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-[13px] font-medium text-gray-900 dark:text-gray-100">{eventLabel(h.event_type)}</span>
                            <Badge tone={ACTOR_TONE[a] ?? "gray"}>
                              {actorLabel(a)}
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
    </Drawer>
  );
};

export default TripDetailsDrawer;
