import React, { useEffect, useState } from "react";
import { Avatar, Button, Input, InputNumber, Modal, Spin } from "antd";
import { AlertTriangle, BellRing, Check, IndianRupee, MapPin, Radar, Search, UserPlus, XCircle } from "lucide-react";
import { useDispatch } from "react-redux";
import axiosIns from "../../api/axios";
import { adjustFareUI, assignDriverUI, type TripDetailsType } from "../../store/slices/tripSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import { initialsOf } from "../../utils/initials";
import { ADMIN_CANCEL_REASONS, money } from "./tripUtils";

export type TripAction = "ASSIGN_DRIVER" | "TRIGGER_DRIVER" | "ADJUST_FARE" | "CANCEL_TRIP";

interface NearbyDriver {
  id: string;
  name: string;
  location: string;
  distanceKm: number;
  etaMinutes: number;
  phone: string;
}

interface Props {
  action: TripAction | null;
  trip: TripDetailsType | null;
  onClose: () => void;
  /** Called after a successful change so the list can refresh. */
  onDone: () => void;
}

const RADII = [500, 1000, 2000, 5000, 10000, 20000, 50000];
const radiusLabel = (r: number) => (r >= 1000 ? `${r / 1000} km` : `${r} m`);

const RouteSummary = ({ trip }: { trip: TripDetailsType }) => (
  <ol className="m-0 p-0 list-none relative space-y-2.5 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-gray-200 dark:before:bg-gray-700">
    <li className="relative pl-5 text-[12.5px]">
      <span className="absolute left-0 top-1 w-[11px] h-[11px] rounded-full border-2 border-emerald-500 bg-white dark:bg-gray-900" />
      <span className="block text-[11px] uppercase tracking-wide text-gray-400">Pickup</span>
      <span className="text-gray-800 dark:text-gray-200">{trip.pickup_address || "—"}</span>
    </li>
    <li className="relative pl-5 text-[12.5px]">
      <span className="absolute left-0 top-1 w-[11px] h-[11px] rounded-full border-2 border-rose-500 bg-white dark:bg-gray-900" />
      <span className="block text-[11px] uppercase tracking-wide text-gray-400">Drop</span>
      <span className="text-gray-800 dark:text-gray-200">{trip.drop_address || "—"}</span>
    </li>
  </ol>
);

const TripActionsModal: React.FC<Props> = ({ action, trip, onClose, onDone }) => {
  const dispatch = useDispatch();
  const [busy, setBusy] = useState(false);

  // Assign / notify
  const [radius, setRadius] = useState(2000);
  const [drivers, setDrivers] = useState<NearbyDriver[]>([]);
  const [driversLoading, setDriversLoading] = useState(false);
  const [driverQuery, setDriverQuery] = useState("");
  const [selected, setSelected] = useState<NearbyDriver | null>(null);

  // Fare
  const [fare, setFare] = useState<number | null>(null);

  // Cancel
  const [reason, setReason] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  // Reset whenever a new action opens.
  useEffect(() => {
    if (!action) return;
    setBusy(false);
    setRadius(2000);
    setSelected(null);
    setDriverQuery("");
    setFare(null);
    setReason(null);
    setNotes("");
  }, [action, trip?.trip_id]);

  useEffect(() => {
    if (action !== "ASSIGN_DRIVER" || !trip) return;
    let alive = true;
    setDriversLoading(true);
    axiosIns
      .post("/api/drivers/available-for-assignment", { lat: trip.pickup_lat, lng: trip.pickup_lng, radius })
      .then((res) => {
        if (!alive) return;
        const rows: Record<string, unknown>[] = res.data?.data || [];
        setDrivers(
          rows.map((d) => ({
            id: String(d.id),
            name: String(d.name || "Unnamed driver"),
            location: String(d.current_address || "Location unknown"),
            distanceKm: Number(d.distance_km || 0),
            etaMinutes: Number(d.eta_minutes || 0),
            phone: String(d.phone_number || ""),
          })),
        );
      })
      .catch(() => alive && setDrivers([]))
      .finally(() => alive && setDriversLoading(false));
    return () => {
      alive = false;
    };
  }, [action, trip, radius]);

  if (!trip) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      onDone();
      onClose();
    } catch (err) {
      // The global API error toast explains the failure.
      console.error(`[TripAction] ${action} failed`, err);
    } finally {
      setBusy(false);
    }
  };

  const assign = () =>
    run(async () => {
      if (!selected) return;
      await axiosIns.post(`/api/trips/${trip.trip_id}/assign`, { driver_id: selected.id });
      dispatch(assignDriverUI({ trip_id: trip.trip_id, driver_id: selected.id, driver_name: selected.name, driver_phone: selected.phone }));
      messageApi?.success(`Sent to ${selected.name} — waiting for them to accept`);
    });

  const notify = () =>
    run(async () => {
      const res = await axiosIns.post(`/api/trips/${trip.trip_id}/trigger`, { radius });
      const n = res.data?.data?.notifiedCount || 0;
      messageApi?.success(n ? `Alert sent to ${n} driver${n === 1 ? "" : "s"} nearby` : "No drivers were in range — try a wider radius");
    });

  const saveFare = () =>
    run(async () => {
      if (fare === null) return;
      await axiosIns.patch(`/api/trips/update/${trip.trip_id}`, { total_fare: fare });
      dispatch(adjustFareUI({ trip_id: trip.trip_id, total_fare: fare }));
      messageApi?.success(`Fare changed to ${money(fare)}`);
    });

  const cancel = () =>
    run(async () => {
      if (!reason) return;
      const label = ADMIN_CANCEL_REASONS.find((r) => r.value === reason)?.label || reason;
      await axiosIns.post(`/api/trips/cancel/${trip.trip_id}`, {
        cancel_reason: reason,
        cancel_by: "ADMIN",
        notes: notes.trim() || `Cancelled by admin: ${label}`,
      });
      messageApi?.success(`Trip ${trip.trip_code} cancelled`);
    });

  const shownDrivers = drivers.filter((d) => !driverQuery || d.name.toLowerCase().includes(driverQuery.toLowerCase()) || d.phone.includes(driverQuery));
  const fareDiff = fare === null ? 0 : fare - Number(trip.total_fare || 0);

  const config: Record<TripAction, { title: string; subtitle: string; icon: React.ReactNode; ok: string; onOk: () => void; disabled: boolean; danger?: boolean; width: number }> = {
    ASSIGN_DRIVER: {
      title: trip.driver_name ? "Reassign driver" : "Assign a driver",
      subtitle: "They'll get the trip and have to accept it",
      icon: <UserPlus size={17} />,
      ok: selected ? `Assign ${selected.name.split(" ")[0]}` : "Assign",
      onOk: assign,
      disabled: !selected,
      width: 760,
    },
    TRIGGER_DRIVER: {
      title: "Notify nearby drivers",
      subtitle: "Send this trip to every available driver in range",
      icon: <BellRing size={17} />,
      ok: "Send alert",
      onOk: notify,
      disabled: false,
      width: 520,
    },
    ADJUST_FARE: {
      title: "Change fare",
      subtitle: "Sets a new total for this trip",
      icon: <IndianRupee size={17} />,
      ok: "Save new fare",
      onOk: saveFare,
      disabled: fare === null || fare < 0 || fare === Number(trip.total_fare || 0),
      width: 460,
    },
    CANCEL_TRIP: {
      title: "Cancel trip",
      subtitle: "The rider and driver are notified. This can't be undone.",
      icon: <XCircle size={17} />,
      ok: "Cancel trip",
      onOk: cancel,
      disabled: !reason || (reason === "OTHER" && !notes.trim()),
      danger: true,
      width: 520,
    },
  };

  if (!action) return null;
  const c = config[action];

  return (
    <Modal
      open={!!action}
      onCancel={onClose}
      onOk={c.onOk}
      okText={c.ok}
      cancelText={action === "CANCEL_TRIP" ? "Keep trip" : "Close"}
      okButtonProps={{ disabled: c.disabled, loading: busy, danger: c.danger }}
      width={c.width}
      centered
      destroyOnClose
      className="vd-modal"
      title={
        <div className="flex items-center gap-3">
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              c.danger ? "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400" : "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300"
            }`}
          >
            {c.icon}
          </span>
          <div>
            <p className="m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50">
              {c.title} <span className="font-mono text-[12.5px] font-medium text-gray-400">· {trip.trip_code}</span>
            </p>
            <p className="m-0 text-[12px] font-normal text-gray-500 dark:text-gray-400">{c.subtitle}</p>
          </div>
        </div>
      }
    >
      {/* ── Assign ── */}
      {action === "ASSIGN_DRIVER" && (
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-5 pt-2">
          <div className="space-y-4">
            <RouteSummary trip={trip} />
            <div className="rounded-lg bg-gray-50 dark:bg-white/[0.03] px-3 py-2.5 text-[12.5px] space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Fare</span>
                <b className="text-gray-900 dark:text-gray-100">{money(trip.total_fare)}</b>
              </div>
              {trip.driver_name && (
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500 dark:text-gray-400">Current</span>
                  <span className="text-gray-900 dark:text-gray-100 truncate">{trip.driver_name}</span>
                </div>
              )}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="inline-flex items-center gap-1 text-[12px] text-gray-500 dark:text-gray-400">
                <Radar size={13} /> Within
              </span>
              {RADII.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadius(r)}
                  aria-pressed={radius === r}
                  className={`h-7 px-2.5 rounded-full border border-solid text-[12px] cursor-pointer transition-colors ${
                    radius === r
                      ? "bg-brand-50 border-brand-300 text-brand-700 font-medium dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                      : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-300"
                  }`}
                >
                  {radiusLabel(r)}
                </button>
              ))}
            </div>
            {drivers.length > 5 && (
              <Input allowClear prefix={<Search size={14} className="text-gray-400" />} placeholder="Find a driver" value={driverQuery} onChange={(e) => setDriverQuery(e.target.value)} className="mb-2" />
            )}
            <div className="h-[340px] overflow-y-auto custom-scrollbar rounded-lg border border-gray-200 dark:border-gray-800">
              {driversLoading ? (
                <div className="h-full flex items-center justify-center">
                  <Spin />
                </div>
              ) : shownDrivers.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
                  <p className="m-0 text-[13px] font-medium text-gray-700 dark:text-gray-200">No available drivers within {radiusLabel(radius)}</p>
                  {radius < 50000 && (
                    <Button size="small" onClick={() => setRadius(RADII[RADII.indexOf(radius) + 1] || 50000)}>
                      Search wider
                    </Button>
                  )}
                </div>
              ) : (
                <ul className="m-0 p-1 list-none" role="listbox" aria-label="Available drivers">
                  {shownDrivers.map((d) => {
                    const on = selected?.id === d.id;
                    return (
                      <li key={d.id} role="option" aria-selected={on}>
                        <button
                          type="button"
                          onClick={() => setSelected(d)}
                          className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg border-0 cursor-pointer transition-colors ${
                            on ? "bg-brand-50 dark:bg-brand-400/15" : "bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04]"
                          }`}
                        >
                          <Avatar size={34} className={`shrink-0 !text-[12px] !font-semibold ${on ? "!bg-brand-600 !text-white dark:!bg-brand-400" : "!bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300"}`}>
                            {initialsOf(d.name)}
                          </Avatar>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{d.name}</span>
                            <span className="flex items-center gap-1 text-[12px] text-gray-500 dark:text-gray-400 truncate">
                              <MapPin size={11} className="shrink-0" /> {d.location}
                            </span>
                          </span>
                          <span className="text-right shrink-0">
                            <span className="block text-[12.5px] font-medium tabular-nums text-gray-900 dark:text-gray-100">{d.distanceKm} km</span>
                            <span className="block text-[11.5px] tabular-nums text-gray-500 dark:text-gray-400">~{d.etaMinutes} min</span>
                          </span>
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 border-solid ${
                              on ? "bg-brand-600 border-brand-600 text-white dark:bg-brand-400 dark:border-brand-400" : "border-gray-300 dark:border-gray-600"
                            }`}
                          >
                            {on && <Check size={12} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Notify ── */}
      {action === "TRIGGER_DRIVER" && (
        <div className="space-y-4 pt-2">
          <RouteSummary trip={trip} />
          <div>
            <p className="m-0 mb-2 text-[13px] font-medium text-gray-900 dark:text-gray-50">Send to drivers within</p>
            <div className="flex flex-wrap gap-2">
              {RADII.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadius(r)}
                  aria-pressed={radius === r}
                  className={`h-8 px-3 rounded-lg border border-solid text-[12.5px] cursor-pointer transition-colors ${
                    radius === r
                      ? "bg-brand-50 border-brand-300 text-brand-700 font-medium dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                      : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-300"
                  }`}
                >
                  {radiusLabel(r)}
                </button>
              ))}
            </div>
          </div>
          <p className="m-0 rounded-lg bg-gray-50 dark:bg-white/[0.03] px-3 py-2.5 text-[12.5px] text-gray-600 dark:text-gray-300">
            Every available driver in range gets a new-trip alert. The first to accept gets the trip; each alert lasts about 15 seconds.
          </p>
        </div>
      )}

      {/* ── Fare ── */}
      {action === "ADJUST_FARE" && (
        <div className="space-y-4 pt-2">
          <div className="flex items-end gap-4">
            <div>
              <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">Current total</p>
              <p className="m-0 text-[20px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(trip.total_fare)}</p>
            </div>
            <div className="flex-1">
              <label htmlFor="trip-new-fare" className="block text-[12px] text-gray-500 dark:text-gray-400 mb-1">
                New total
              </label>
              <InputNumber
                id="trip-new-fare"
                autoFocus
                min={0}
                step={10}
                precision={2}
                prefix="₹"
                value={fare}
                onChange={(v) => setFare(v === null ? null : Number(v))}
                className="!w-full"
                size="large"
              />
            </div>
          </div>
          {fare !== null && fareDiff !== 0 && (
            <p className={`m-0 text-[12.5px] font-medium ${fareDiff > 0 ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>
              {fareDiff > 0 ? "+" : "−"}
              {money(Math.abs(fareDiff))} {fareDiff > 0 ? "more" : "less"} than now
            </p>
          )}
          <p className="m-0 flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5 text-[12.5px] text-amber-800 dark:text-amber-300">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            Only the total changes — the breakdown (base, distance, GST…) isn't recalculated.
          </p>
        </div>
      )}

      {/* ── Cancel ── */}
      {action === "CANCEL_TRIP" && (
        <div className="space-y-4 pt-2">
          {String(trip.trip_status).toUpperCase() === "LIVE" && (
            <p className="m-0 flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 px-3 py-2.5 text-[12.5px] text-rose-800 dark:text-rose-300">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                <b>This trip is in progress.</b> Cancelling ends it immediately for the rider and the driver.
              </span>
            </p>
          )}
          <fieldset className="m-0 p-0 border-0">
            <legend className="mb-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Why are you cancelling?</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup">
              {ADMIN_CANCEL_REASONS.map((r) => {
                const on = reason === r.value;
                return (
                  <button
                    key={r.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setReason(r.value)}
                    className={`text-left rounded-lg border border-solid px-3 py-2 text-[13px] cursor-pointer transition-colors ${
                      on
                        ? "border-rose-400 bg-rose-50 text-rose-800 ring-1 ring-rose-400 dark:border-rose-500/60 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/60"
                        : "border-gray-200 bg-white text-gray-800 hover:border-gray-300 dark:border-gray-700 dark:bg-transparent dark:text-gray-200"
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div>
            <label htmlFor="trip-cancel-notes" className="block mb-1.5 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
              Notes {reason === "OTHER" ? <span className="text-rose-600">*</span> : <span className="font-normal text-gray-400">(optional)</span>}
            </label>
            <Input.TextArea id="trip-cancel-notes" rows={3} maxLength={500} showCount value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the team should know about this cancellation" />
          </div>
        </div>
      )}
    </Modal>
  );
};

export default TripActionsModal;
