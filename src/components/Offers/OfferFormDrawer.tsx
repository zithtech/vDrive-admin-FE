import React, { useEffect, useMemo, useState } from "react";
import { Button, DatePicker, Drawer, Input, InputNumber, Segmented, Select, Spin, Switch, Tooltip } from "antd";
import { Gift, RefreshCw, Target, Timer, Users, X } from "lucide-react";
import dayjs, { type Dayjs } from "dayjs";
import axiosIns from "../../api/axios";
import { rideWalletApi, type DriverRideWalletRow, type RideRechargePlan } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { bonusFor, inr, makeCode, num, type Offer } from "./offerUtils";

interface Props {
  open: boolean;
  offer: Offer | null;
  plans: RideRechargePlan[]; // live plans, in app order
  existingCodes: string[];
  driverName?: string | null;
  canSave: boolean;
  onClose: () => void;
  onSaved: () => void;
}

type Audience = Offer["target_type"];

const Section = ({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) => (
  <section className="space-y-3">
    <h4 className="flex items-center gap-2 text-[13px] font-semibold text-gray-900 dark:text-white">
      <span className="text-gray-400">{icon}</span>
      {title}
    </h4>
    {children}
  </section>
);

const Label = ({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) => (
  <div className="mb-1 flex items-baseline justify-between gap-2">
    <label className="text-xs font-medium text-gray-700 dark:text-gray-300">{children}</label>
    {hint && <span className="text-[11px] text-gray-400">{hint}</span>}
  </div>
);

const AUDIENCES: { key: Audience; title: string; text: string }[] = [
  { key: "global", title: "All drivers", text: "Anyone with the code" },
  { key: "ride_count_based", title: "Experienced drivers", text: "After a number of completed rides" },
  { key: "specific_driver", title: "One driver", text: "Only works for the driver you pick" },
];

const OfferFormDrawer: React.FC<Props> = ({ open, offer, plans, existingCodes, driverName, canSave, onClose, onSaved }) => {
  const [code, setCode] = useState("");
  const [type, setType] = useState<Offer["discount_type"]>("percentage");
  const [value, setValue] = useState<number | null>(10);
  const [audience, setAudience] = useState<Audience>("global");
  const [driverId, setDriverId] = useState<string | null>(null);
  const [minRides, setMinRides] = useState<number | null>(10);
  const [start, setStart] = useState<Dayjs>(dayjs());
  const [end, setEnd] = useState<Dayjs | null>(null);
  const [maxUses, setMaxUses] = useState<number | null>(null);
  const [perDriver, setPerDriver] = useState<number | null>(1);
  const [active, setActive] = useState(true);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [triedSave, setTriedSave] = useState(false);

  const [driverQuery, setDriverQuery] = useState("");
  const [driverOptions, setDriverOptions] = useState<DriverRideWalletRow[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTriedSave(false);
    if (offer) {
      setCode(offer.code);
      setType(offer.discount_type);
      setValue(num(offer.discount_value));
      setAudience(offer.target_type);
      setDriverId(offer.target_driver_id || null);
      setMinRides(num(offer.min_rides_required) || 10);
      setStart(dayjs(offer.start_date));
      setEnd(offer.expiry_date ? dayjs(offer.expiry_date) : null);
      setMaxUses(offer.max_uses != null ? num(offer.max_uses) : null);
      setPerDriver(num(offer.max_uses_per_driver) || 1);
      setActive(offer.is_active);
      setNote(offer.description || "");
    } else {
      setCode(makeCode());
      setType("percentage");
      setValue(10);
      setAudience("global");
      setDriverId(null);
      setMinRides(10);
      setStart(dayjs());
      setEnd(dayjs().add(30, "day").endOf("day"));
      setMaxUses(null);
      setPerDriver(1);
      setActive(true);
      setNote("");
    }
  }, [open, offer]);

  // Driver lookup only when targeting one driver (no more loading every driver on page open).
  useEffect(() => {
    if (!open || audience !== "specific_driver") return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await rideWalletApi.getWalletsOverview({ page: 1, limit: 10, search: driverQuery.trim() });
        if (!cancelled) setDriverOptions(res?.data || []);
      } catch {
        if (!cancelled) setDriverOptions([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [driverQuery, audience, open]);

  const cleanCode = code.trim().toUpperCase();
  const duplicate = existingCodes.some((c) => c.toUpperCase() === cleanCode && c.toUpperCase() !== (offer?.code || "").toUpperCase());

  const errors = {
    code: !/^[A-Z0-9_-]{3,30}$/.test(cleanCode) ? "3–30 letters, numbers, - or _" : duplicate ? "Another offer already uses this code" : "",
    value: !value || value <= 0 ? "Enter the bonus" : type === "percentage" && value > 100 ? "Keep it at 100% or less" : "",
    driver: audience === "specific_driver" && !driverId ? "Pick the driver" : "",
    rides: audience === "ride_count_based" && (!minRides || minRides < 1) ? "At least 1 ride" : "",
    dates: end && !end.isAfter(start) ? "The end must be after the start" : "",
    perDriver: !perDriver || perDriver < 1 ? "At least once" : "",
  };
  const valid = !Object.values(errors).some(Boolean);
  const err = (k: keyof typeof errors) => (triedSave || k === "code" || k === "dates" ? errors[k] : "");

  const examples = useMemo(
    () =>
      plans.slice(0, 4).map((p) => {
        const rv = num(p.ride_value);
        return { p, bonus: value ? bonusFor(type, value, rv) : 0, rv };
      }),
    [plans, type, value],
  );

  const driverSelectOptions = useMemo(() => {
    const opts = driverOptions.map((d) => ({ value: d.driver_id, label: `${d.full_name}${d.phone_number ? ` · ${d.phone_number}` : ""}` }));
    if (driverId && !opts.some((o) => o.value === driverId)) {
      opts.unshift({ value: driverId, label: driverName || `Current driver (${driverId.slice(0, 8)}…)` });
    }
    return opts;
  }, [driverOptions, driverId, driverName]);

  const save = async () => {
    setTriedSave(true);
    if (!valid || !value || !perDriver) return;
    setSaving(true);
    const payload = {
      code: cleanCode,
      description: note.trim() || null,
      discount_type: type,
      discount_value: value,
      target_type: audience,
      target_driver_id: audience === "specific_driver" ? driverId : null,
      min_rides_required: audience === "ride_count_based" ? minRides : 0,
      max_uses: maxUses || null,
      max_uses_per_driver: perDriver,
      start_date: start.toISOString(),
      expiry_date: end ? end.toISOString() : null,
      is_active: active,
      // The update query writes every column; without this an edited offer loses its type and drops off this page.
      promo_type: "OFFER",
    };
    try {
      if (offer) {
        await axiosIns.put(`/api/promos/${offer.id}`, payload);
        messageApi.success(`${cleanCode} saved`);
      } else {
        await axiosIns.post("/api/promos", payload);
        messageApi.success(active ? `${cleanCode} created — drivers can use it ${start.isAfter(dayjs()) ? `from ${start.format("D MMM")}` : "now"}` : `${cleanCode} created (off)`);
      }
      onSaved();
      onClose();
    } catch {
      // the global API error toast explains what went wrong
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="min(560px, 100vw)"
      closable={false}
      destroyOnHidden
      styles={{ header: { display: "none" }, body: { padding: 0 } }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          <div>
            <p className="text-base font-semibold text-gray-900 dark:text-white">{offer ? `Edit ${offer.code}` : "New offer"}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">A code drivers enter when they recharge, for extra ride value</p>
          </div>
          <Button type="text" icon={<X size={16} />} onClick={onClose} aria-label="Close" />
        </div>

        <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-5">
          {!canSave && (
            <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">You can view this offer but your role can't change it.</div>
          )}

          <Section icon={<Gift size={15} />} title="Code and bonus">
            <div>
              <Label hint="drivers type this">Code</Label>
              <div className="flex gap-2">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
                  maxLength={30}
                  className="font-mono font-semibold tracking-wide"
                  status={err("code") ? "error" : undefined}
                  disabled={!canSave}
                />
                {!offer && (
                  <Tooltip title="Make a new random code">
                    <Button icon={<RefreshCw size={14} />} onClick={() => setCode(makeCode())} aria-label="Generate code" />
                  </Tooltip>
                )}
              </div>
              {err("code") && <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{err("code")}</p>}
              {offer && num(offer.usage_count) > 0 && cleanCode !== offer.code.toUpperCase() && (
                <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Drivers who saved the old code won't be able to use it any more.</p>
              )}
            </div>

            <div className="grid grid-cols-[auto_1fr] items-end gap-3">
              <div>
                <Label>Bonus type</Label>
                <Segmented
                  value={type}
                  onChange={(v) => setType(v as Offer["discount_type"])}
                  options={[
                    { label: "% of ride value", value: "percentage" },
                    { label: "Fixed ₹", value: "fixed" },
                  ]}
                  disabled={!canSave}
                />
              </div>
              <div>
                <Label>Bonus</Label>
                <InputNumber
                  className="!w-full"
                  min={1}
                  max={type === "percentage" ? 100 : undefined}
                  precision={type === "percentage" ? 0 : 2}
                  value={value}
                  onChange={(v) => setValue(v == null ? null : Number(v))}
                  prefix={type === "fixed" ? "₹" : undefined}
                  suffix={type === "percentage" ? "%" : undefined}
                  status={err("value") ? "error" : undefined}
                  disabled={!canSave}
                />
              </div>
            </div>
            {err("value") && <p className="-mt-2 text-[11px] text-red-600 dark:text-red-400">{err("value")}</p>}

            {examples.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
                <p className="border-b border-gray-100 bg-gray-50 px-3 py-2 text-[11px] font-medium text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300">
                  What a driver gets with this code
                </p>
                <table className="w-full text-[12px]">
                  <tbody>
                    {examples.map(({ p, bonus, rv }) => (
                      <tr key={p.id} className="border-b border-gray-100 last:border-0 dark:border-gray-800">
                        <td className="px-3 py-1.5 text-gray-600 dark:text-gray-300">Pays {inr(p.recharge_amount)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-500 dark:text-gray-400">{inr(rv)}</td>
                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">+{inr(bonus)}</td>
                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-gray-900 dark:text-white">= {inr(rv + bonus)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {type === "fixed" && <p className="px-3 py-1.5 text-[11px] text-gray-400">A fixed bonus is never more than the plan's own ride value.</p>}
              </div>
            )}
          </Section>

          <Section icon={<Users size={15} />} title="Who can use it">
            <div className="grid gap-2 sm:grid-cols-3">
              {AUDIENCES.map((a) => {
                const on = audience === a.key;
                return (
                  <button
                    key={a.key}
                    type="button"
                    disabled={!canSave}
                    onClick={() => setAudience(a.key)}
                    className={`rounded-xl border p-3 text-left transition ${
                      on ? "border-brand-500 bg-brand-50/60 dark:border-brand-400 dark:bg-brand-500/10" : "border-gray-200 hover:border-gray-300 dark:border-gray-700"
                    } disabled:cursor-not-allowed`}
                  >
                    <p className={`text-[13px] font-semibold ${on ? "text-brand-700 dark:text-brand-200" : "text-gray-900 dark:text-white"}`}>{a.title}</p>
                    <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">{a.text}</p>
                  </button>
                );
              })}
            </div>
            {audience === "specific_driver" && (
              <div>
                <Label>Driver</Label>
                <Select
                  showSearch
                  className="w-full"
                  placeholder="Search by name, phone or T2D ID"
                  filterOption={false}
                  onSearch={setDriverQuery}
                  value={driverId ?? undefined}
                  onChange={setDriverId}
                  options={driverSelectOptions}
                  notFoundContent={searching ? <Spin size="small" /> : "No drivers found"}
                  status={err("driver") ? "error" : undefined}
                  disabled={!canSave}
                />
              </div>
            )}
            {audience === "ride_count_based" && (
              <div>
                <Label>Completed rides needed</Label>
                <InputNumber className="!w-full" min={1} precision={0} value={minRides} onChange={(v) => setMinRides(v == null ? null : Number(v))} status={err("rides") ? "error" : undefined} disabled={!canSave} />
              </div>
            )}
          </Section>

          <Section icon={<Timer size={15} />} title="When and how often">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Starts</Label>
                <DatePicker showTime={{ format: "h:mm A" }} format="D MMM YYYY, h:mm A" className="w-full" value={start} onChange={(d) => d && setStart(d)} allowClear={false} disabled={!canSave} />
              </div>
              <div>
                <Label hint={end ? undefined : "runs until turned off"}>Ends</Label>
                <DatePicker
                  showTime={{ format: "h:mm A" }}
                  format="D MMM YYYY, h:mm A"
                  className="w-full"
                  value={end}
                  onChange={(d) => setEnd(d)}
                  placeholder="No end date"
                  status={err("dates") ? "error" : undefined}
                  disabled={!canSave}
                />
              </div>
            </div>
            {err("dates") && <p className="-mt-1 text-[11px] text-red-600 dark:text-red-400">{err("dates")}</p>}
            <div className="flex flex-wrap gap-1.5">
              {[7, 14, 30].map((d) => (
                <Button key={d} size="small" disabled={!canSave} onClick={() => setEnd(start.add(d, "day").endOf("day"))}>
                  {d} days
                </Button>
              ))}
              <Button size="small" disabled={!canSave} onClick={() => setEnd(null)}>
                No end date
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label hint={maxUses ? undefined : "unlimited"}>Total uses</Label>
                <InputNumber className="!w-full" min={1} precision={0} value={maxUses} onChange={(v) => setMaxUses(v == null ? null : Number(v))} placeholder="Unlimited" disabled={!canSave} />
              </div>
              <div>
                <Label>Uses per driver</Label>
                <InputNumber className="!w-full" min={1} precision={0} value={perDriver} onChange={(v) => setPerDriver(v == null ? null : Number(v))} status={err("perDriver") ? "error" : undefined} disabled={!canSave} />
              </div>
            </div>
            {offer && maxUses != null && maxUses < num(offer.usage_count) && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">Already used {num(offer.usage_count)} times — this limit means it stops working straight away.</p>
            )}
          </Section>

          <Section icon={<Target size={15} />} title="Status and description">
            <div className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-700">
              <div>
                <p className="text-[13px] font-medium text-gray-900 dark:text-white">{active ? "On" : "Off"}</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">{active ? "Works during the dates above" : "Nobody can use it until you turn it on"}</p>
              </div>
              <Switch checked={active} onChange={setActive} disabled={!canSave} />
            </div>
            <div>
              <Label hint="drivers see this in the offers list">Description</Label>
              <Input.TextArea rows={2} maxLength={500} showCount value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Get 10% extra ride value on any recharge this week" disabled={!canSave} />
            </div>
          </Section>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
          <span className="text-[11px] text-red-600 dark:text-red-400">{triedSave && !valid ? "Fix the highlighted fields" : ""}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>{canSave ? "Cancel" : "Close"}</Button>
            {canSave && (
              <Button type="primary" loading={saving} onClick={save}>
                {offer ? "Save changes" : "Create offer"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Drawer>
  );
};

export default OfferFormDrawer;
