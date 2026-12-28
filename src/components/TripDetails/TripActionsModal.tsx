import React, { useEffect, useState } from "react";
import { Avatar, Button, Input, InputNumber, Modal, Spin } from "antd";
import { AlertTriangle, BellRing, Check, CheckCircle2, Info, IndianRupee, MapPin, Radar, Search, UserPlus, XCircle } from "lucide-react";
import axiosIns from "../../api/axios";
import { tripsApi, type ActionState, type CancelOutcome, type TripDetail, type TripListItem } from "../../api/tripsApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { initialsOf } from "../../utils/initials";
import { errorText } from "../../utils/apiError";
import { ACTION_KEY, ADMIN_CANCEL_REASONS, isStarted, money, statusMeta, type TripAction } from "./tripUtils";

export type { TripAction };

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
  trip: TripListItem | null;
  onClose: () => void;
  /** Called after a successful change so the list can refresh. */
  onDone: () => void;
}

const RADII = [500, 1000, 2000, 5000, 10000, 20000, 50000];
const radiusLabel = (r: number) => (r >= 1000 ? `${r / 1000} km` : `${r} m`);
const REASON_MIN = 5;

const RouteSummary = ({ trip }: { trip: TripListItem }) => (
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

const Note = ({ tone, icon, children }: { tone: "amber" | "rose" | "gray" | "sky"; icon?: React.ReactNode; children: React.ReactNode }) => {
  const cls = {
    amber: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    rose: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
    gray: "bg-gray-50 text-gray-600 dark:bg-white/[0.03] dark:text-gray-300",
    sky: "bg-sky-50 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200",
  }[tone];
  return (
    <div className={`m-0 flex items-start gap-2 rounded-lg px-3 py-2.5 text-[12.5px] ${cls}`}>
      <span className="shrink-0 mt-0.5">{icon ?? <Info size={14} />}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
};

/** What cancelling does to money, in words. */
const CancelMoney = ({ outcome }: { outcome: CancelOutcome }) => (
  <Note tone="gray">
    <p className="m-0">
      <b>No cancellation fee</b> is charged to the rider or the driver when an admin cancels.
    </p>
    {outcome.refund === "none" && <p className="m-0 mt-1">Nothing was paid for this trip, so there is nothing to refund.</p>}
    {outcome.refund === "manual" && (
      <p className="m-0 mt-1">
        The rider paid <b>{money(outcome.paidAmount)}</b>. Refunds are not automatic yet (finance is in record-only mode), so return it from Finance if it is owed.
      </p>
    )}
    {outcome.refund === "review" && (
      <p className="m-0 mt-1">
        The rider paid <b>{money(outcome.paidAmount)}</b>. A refund to their wallet is created and waits for approval in Finance.
      </p>
    )}
    {outcome.refund === "wallet" && (
      <p className="m-0 mt-1">
        The rider paid <b>{money(outcome.paidAmount)}</b>. It goes back to their T2Drive wallet.
      </p>
    )}
  </Note>
);

const Reason = ({ id, label, value, onChange, required, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; required?: boolean; placeholder: string }) => (
  <div>
    <label htmlFor={id} className="block mb-1.5 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
      {label} {required ? <span className="text-rose-600">*</span> : <span className="font-normal text-gray-400">(optional)</span>}
    </label>
    <Input.TextArea id={id} rows={3} maxLength={500} showCount value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    {required && value.trim().length > 0 && value.trim().length < REASON_MIN && <p className="m-0 mt-1 text-[12px] text-amber-700 dark:text-amber-400">A few more words, please.</p>}
  </div>
);

const TripActionsModal: React.FC<Props> = ({ action, trip, onClose, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The trip as it is now: what each action allows and what cancelling would do.
  const [fresh, setFresh] = useState<TripDetail | null>(null);
  const [freshLoading, setFreshLoading] = useState(false);

  // Assign / notify
  const [radius, setRadius] = useState(2000);
  const [drivers, setDrivers] = useState<NearbyDriver[]>([]);
  const [driversLoading, setDriversLoading] = useState(false);
  const [driverQuery, setDriverQuery] = useState("");
  const [selected, setSelected] = useState<NearbyDriver | null>(null);

  // Fare
  const [fare, setFare] = useState<number | null>(null);

  // Cancel
  const [cancelReason, setCancelReason] = useState<string | null>(null);

  // Free text: the note, or the reason (fare, cancel, complete).
  const [text, setText] = useState("");

  // Reset whenever a new action opens, and read the trip as it is now.
  useEffect(() => {
    if (!action || !trip) return;
    setBusy(false);
    setError(null);
    setRadius(2000);
    setSelected(null);
    setDriverQuery("");
    setFare(null);
    setCancelReason(null);
    setText("");
    setFresh(null);
    const ctl = new AbortController();
    setFreshLoading(true);
    tripsApi
      .detail(trip.trip_id, ctl.signal)
      .then((d) => !ctl.signal.aborted && setFresh(d))
      .catch(() => undefined) // The action itself still checks on the server.
      .finally(() => !ctl.signal.aborted && setFreshLoading(false));
    return () => ctl.abort();
  }, [action, trip]);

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
          rows
            .map((d) => ({
              id: String(d.id),
              name: String(d.name || "Unnamed driver"),
              location: String(d.current_address || "Location unknown"),
              distanceKm: Number(d.distance_km || 0),
              etaMinutes: Number(d.eta_minutes || 0),
              phone: String(d.phone_number || ""),
            }))
            // The current driver already has it.
            .filter((d) => d.id !== trip.driver_id),
        );
      })
      .catch(() => alive && setDrivers([]))
      .finally(() => alive && setDriversLoading(false));
    return () => {
      alive = false;
    };
  }, [action, trip, radius]);

  if (!trip || !action) return null;

  const current = fresh ?? trip;
  const allowed: ActionState | undefined = (fresh?.actions ?? trip.actions)?.[ACTION_KEY[action]];
  const blocked = allowed && !allowed.ok ? allowed.why || "This action isn't available for this trip now." : null;
  const currentFare = Number(current.total_fare || 0);
  const started = isStarted(current);
  const reasonOk = text.trim().length >= REASON_MIN;

  const run = async (fn: () => Promise<{ message: string }>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      messageApi?.success(r.message);
      onDone();
      onClose();
    } catch (caught) {
      setError(errorText(caught, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const id = trip.trip_id;
  const config: Record<TripAction, { title: string; subtitle: string; icon: React.ReactNode; ok: string; onOk: () => void; disabled: boolean; danger?: boolean; width: number }> = {
    ASSIGN_DRIVER: {
      title: current.driver_id ? "Move to another driver" : "Assign a driver",
      subtitle: current.driver_id ? "The current driver hasn't accepted yet. The trip goes to the new driver instead." : "They'll get the trip and have to accept it",
      icon: <UserPlus size={17} />,
      ok: selected ? `Send to ${selected.name.split(" ")[0]}` : "Assign",
      onOk: () => selected && run(() => tripsApi.assign(id, selected.id, text.trim())),
      disabled: !selected,
      width: 780,
    },
    TRIGGER_DRIVER: {
      title: "Notify nearby drivers",
      subtitle: "Send this trip to every available driver in range",
      icon: <BellRing size={17} />,
      ok: "Send alert",
      onOk: () => run(() => tripsApi.notify(id, radius)),
      disabled: false,
      width: 520,
    },
    ADJUST_FARE: {
      title: "Change fare",
      subtitle: "Sets a new total for this trip",
      icon: <IndianRupee size={17} />,
      ok: "Save new fare",
      onOk: () => fare !== null && run(() => tripsApi.changeFare(id, fare, text.trim())),
      disabled: fare === null || fare < 0 || Math.round(fare * 100) === Math.round(currentFare * 100) || !reasonOk,
      width: 480,
    },
    CANCEL_TRIP: {
      title: started ? "Stop this trip" : "Cancel trip",
      subtitle: "The rider and driver are told. This can't be undone.",
      icon: <XCircle size={17} />,
      ok: started ? "Stop trip" : "Cancel trip",
      onOk: () => cancelReason && run(() => tripsApi.cancel(id, cancelReason, text.trim())),
      disabled: !cancelReason || (cancelReason === "OTHER" && !reasonOk),
      danger: true,
      width: 540,
    },
    COMPLETE_TRIP: {
      title: "Mark trip completed",
      subtitle: "For a trip that ended but the driver never closed it",
      icon: <CheckCircle2 size={17} />,
      ok: "Mark completed",
      onOk: () => run(() => tripsApi.complete(id, text.trim())),
      disabled: !reasonOk,
      width: 520,
    },
  };

  const c = config[action];
  const fareDiff = fare === null ? 0 : fare - currentFare;

  return (
    <Modal
      open={!!action}
      onCancel={onClose}
      onOk={c.onOk}
      okText={c.ok}
      cancelText={action === "CANCEL_TRIP" ? "Keep trip" : "Close"}
      okButtonProps={{ disabled: c.disabled || !!blocked || freshLoading, loading: busy, danger: c.danger }}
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
      <div className="space-y-4 pt-2">
        {blocked && (
          <Note tone="amber" icon={<AlertTriangle size={14} />}>
            {blocked}
          </Note>
        )}
        {error && (
          <div role="alert">
            <Note tone="rose" icon={<AlertTriangle size={14} />}>
              {error}
            </Note>
          </div>
        )}

        {/* ── Assign ── */}
        {action === "ASSIGN_DRIVER" && !blocked && (
          <div className="grid grid-cols-1 md:grid-cols-[230px_1fr] gap-5">
            <div className="space-y-4">
              <RouteSummary trip={trip} />
              <div className="rounded-lg bg-gray-50 dark:bg-white/[0.03] px-3 py-2.5 text-[12.5px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Fare</span>
                  <b className="text-gray-900 dark:text-gray-100">{money(current.fare ?? current.total_fare)}</b>
                </div>
                {current.driver_name && (
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500 dark:text-gray-400">Now with</span>
                    <span className="text-gray-900 dark:text-gray-100 truncate">{current.driver_name}</span>
                  </div>
                )}
              </div>
              <Reason id="trip-assign-note" label="Note" value={text} onChange={setText} placeholder="Why this driver, for the activity log" />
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
                ) : (
                  (() => {
                    const shown = drivers.filter((d) => !driverQuery || d.name.toLowerCase().includes(driverQuery.toLowerCase()) || d.phone.includes(driverQuery));
                    return shown.length === 0 ? (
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
                        {shown.map((d) => {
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
                    );
                  })()
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Notify ── */}
        {action === "TRIGGER_DRIVER" && !blocked && (
          <>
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
            <Note tone="gray">Every available driver in range gets a new-trip alert. The first to accept gets the trip; each alert lasts about 15 seconds.</Note>
          </>
        )}

        {/* ── Fare ── */}
        {action === "ADJUST_FARE" && !blocked && (
          <>
            <div className="flex items-end gap-4">
              <div>
                <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">Current total</p>
                <p className="m-0 text-[20px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(currentFare)}</p>
              </div>
              <div className="flex-1">
                <label htmlFor="trip-new-fare" className="block text-[12px] text-gray-500 dark:text-gray-400 mb-1">
                  New total
                </label>
                <InputNumber id="trip-new-fare" autoFocus min={0} max={200000} step={10} precision={2} prefix="₹" value={fare} onChange={(v) => setFare(v === null ? null : Number(v))} className="!w-full" size="large" />
              </div>
            </div>
            {fare !== null && fareDiff !== 0 && (
              <p className={`m-0 text-[12.5px] font-medium ${fareDiff > 0 ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                {fareDiff > 0 ? "+" : "−"}
                {money(Math.abs(fareDiff))} {fareDiff > 0 ? "more" : "less"} than now
              </p>
            )}
            <Reason id="trip-fare-reason" label="Reason" required value={text} onChange={setText} placeholder="Why the fare changes, e.g. toll paid in cash, wrong drop" />
            <Note tone="amber" icon={<AlertTriangle size={14} />}>
              Only the total changes. The breakdown (base fare, charges) isn't recalculated.
            </Note>
          </>
        )}

        {/* ── Cancel ── */}
        {action === "CANCEL_TRIP" && !blocked && (
          <>
            {started && (
              <Note tone="rose" icon={<AlertTriangle size={14} />}>
                <b>This trip is under way ({statusMeta(current.trip_status).label.toLowerCase()}).</b> Stopping it ends it now for the rider and the driver, and it is recorded as stopped mid-trip.
              </Note>
            )}
            <fieldset className="m-0 p-0 border-0">
              <legend className="mb-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Why?</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup">
                {ADMIN_CANCEL_REASONS.map((r) => {
                  const on = cancelReason === r.value;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setCancelReason(r.value)}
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
            <Reason id="trip-cancel-notes" label="Notes" required={cancelReason === "OTHER"} value={text} onChange={setText} placeholder="Anything the team should know about this cancellation" />
            {fresh?.cancel_outcome ? <CancelMoney outcome={fresh.cancel_outcome} /> : freshLoading ? <Spin size="small" /> : null}
          </>
        )}

        {/* ── Complete ── */}
        {action === "COMPLETE_TRIP" && !blocked && (
          <>
            <Note tone="sky">
              <p className="m-0">This does what the driver's “End trip” does:</p>
              <ul className="m-0 mt-1 pl-4 space-y-0.5">
                <li>
                  the trip is completed at its current fare, <b>{money(current.fare ?? current.total_fare)}</b>;
                </li>
                <li>the payment is marked as paid;</li>
                <li>the platform commission is taken from the driver's ride wallet, and the driver is released from this trip.</li>
              </ul>
              <p className="m-0 mt-1">Check with the driver that the ride really happened first. If it didn't, stop the trip instead.</p>
            </Note>
            <Reason id="trip-complete-reason" label="Reason" required value={text} onChange={setText} placeholder="e.g. Driver confirmed the drop by phone at 6:40 pm" />
          </>
        )}
      </div>
    </Modal>
  );
};

export default TripActionsModal;
