import React, { useEffect, useState } from "react";
import { Button, DatePicker, Drawer, Input, InputNumber, Segmented, Switch, Tooltip } from "antd";
import { AlertTriangle, RefreshCw, Target, Ticket, Timer, X } from "lucide-react";
import dayjs, { type Dayjs } from "dayjs";
import { useAppDispatch } from "../../store/hooks";
import { addCoupon, updateCoupon, type Coupon, type CouponPayload } from "../../store/slices/couponSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import { discountFor, eligibilityOf, inr, makeCode, num } from "./couponUtils";

interface Props {
  open: boolean;
  coupon: Coupon | null;
  existingCodes: string[];
  canSave: boolean;
  onClose: () => void;
}

type DType = Coupon["discount_type"];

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

const SAMPLE_FARES = [150, 300, 600];

const CouponFormDrawer: React.FC<Props> = ({ open, coupon, existingCodes, canSave, onClose }) => {
  const dispatch = useAppDispatch();
  const [code, setCode] = useState("");
  const [type, setType] = useState<DType>("PERCENTAGE");
  const [value, setValue] = useState<number | null>(10);
  const [cap, setCap] = useState<number | null>(null);
  const [minFare, setMinFare] = useState<number | null>(0);
  const [start, setStart] = useState<Dayjs>(dayjs());
  const [end, setEnd] = useState<Dayjs | null>(null);
  const [totalUses, setTotalUses] = useState<number | null>(null);
  const [perRider, setPerRider] = useState<number | null>(1);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [triedSave, setTriedSave] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTriedSave(false);
    if (coupon) {
      setCode(coupon.code);
      setType(coupon.discount_type);
      setValue(num(coupon.discount_value));
      setCap(num(coupon.max_discount_amount) > 0 ? num(coupon.max_discount_amount) : null);
      setMinFare(num(coupon.min_ride_amount));
      setStart(dayjs(coupon.valid_from));
      setEnd(coupon.valid_until ? dayjs(coupon.valid_until) : null);
      setTotalUses(coupon.usage_limit != null ? num(coupon.usage_limit) : null);
      setPerRider(num(coupon.per_user_limit) || 1);
      setActive(coupon.is_active);
    } else {
      setCode(makeCode());
      setType("PERCENTAGE");
      setValue(10);
      setCap(100);
      setMinFare(0);
      setStart(dayjs());
      setEnd(dayjs().add(30, "day").endOf("day"));
      setTotalUses(null);
      setPerRider(1);
      setActive(true);
    }
  }, [open, coupon]);

  const cleanCode = code.trim().toUpperCase();
  const duplicate = existingCodes.some((c) => c.toUpperCase() === cleanCode && c.toUpperCase() !== (coupon?.code || "").toUpperCase());
  const freeRide = type === "FREE_RIDE";

  const errors = {
    code: !/^[A-Z0-9_-]{3,50}$/.test(cleanCode) ? "3–50 letters, numbers, - or _" : duplicate ? "Another coupon already uses this code" : "",
    value: freeRide ? "" : !value || value <= 0 ? "Enter the discount" : type === "PERCENTAGE" && value > 100 ? "Keep it at 100% or less" : "",
    dates: !end ? "Pick an end date" : !end.isAfter(start) ? "The end must be after the start" : "",
    perRider: !perRider || perRider < 1 ? "At least once" : "",
  };
  const valid = !Object.values(errors).some(Boolean);
  const err = (k: keyof typeof errors) => (triedSave || k === "code" || k === "dates" ? errors[k] : "");

  const draft = { discount_type: type, discount_value: value ?? 0, max_discount_amount: type === "PERCENTAGE" ? cap : null };
  const examples = SAMPLE_FARES.map((fare) => ({ fare, below: fare < num(minFare), off: discountFor(draft, fare) }));

  const summary = (() => {
    if (freeRide) return null;
    const what = type === "PERCENTAGE" ? `${value || 0}% off${cap ? `, up to ${inr(cap)}` : ""}` : `${inr(value)} off`;
    const min = num(minFare) > 0 ? ` on rides of ${inr(minFare)} or more` : " on any ride";
    const times = `${perRider || 1} use${(perRider || 1) === 1 ? "" : "s"} per rider${totalUses ? `, ${totalUses.toLocaleString("en-IN")} in total` : ""}`;
    return `Riders get ${what}${min}. ${times}.`;
  })();

  const save = async () => {
    setTriedSave(true);
    if (!valid || !end || !perRider) return;
    setSaving(true);
    // Only fields the admin API accepts. applicable_to is left out: coupons are rider-only and the column isn't read anywhere.
    const payload = {
      code: cleanCode,
      discount_type: type,
      discount_value: freeRide ? num(coupon?.discount_value) : (value as number),
      min_ride_amount: minFare || 0,
      max_discount_amount: type === "FIXED" ? null : cap || null,
      usage_limit: totalUses || null,
      per_user_limit: perRider,
      valid_from: start.toISOString(),
      valid_until: end.toISOString(),
      is_active: active,
    };
    try {
      if (coupon) {
        await dispatch(updateCoupon({ id: coupon.id, couponData: payload })).unwrap();
        messageApi.success(`${cleanCode} saved`);
      } else {
        await dispatch(addCoupon({ ...payload, user_eligibility: "ALL" } as CouponPayload)).unwrap();
        messageApi.success(active ? `${cleanCode} created — riders can use it ${start.isAfter(dayjs()) ? `from ${start.format("D MMM")}` : "now"}` : `${cleanCode} created (off)`);
      }
      onClose();
    } catch {
      // the global API error toast explains what went wrong
    } finally {
      setSaving(false);
    }
  };

  const typeOptions: { label: string; value: DType }[] = [
    { label: "% off", value: "PERCENTAGE" },
    { label: "Fixed ₹ off", value: "FIXED" },
  ];
  // Free-ride coupons can't be created any more (the rider app gives ₹0 for them), but old ones stay editable.
  if (coupon?.discount_type === "FREE_RIDE") typeOptions.push({ label: "Free ride", value: "FREE_RIDE" });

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
            <p className="text-base font-semibold text-gray-900 dark:text-white">{coupon ? `Edit ${coupon.code}` : "New coupon"}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">A code riders enter in the app for money off a ride</p>
          </div>
          <Button type="text" icon={<X size={16} />} onClick={onClose} aria-label="Close" />
        </div>

        <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-5">
          {!canSave && (
            <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">You can view this coupon but your role can't change it.</div>
          )}
          {coupon && eligibilityOf(coupon) === "nobody" && (
            <div className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>
                This coupon is limited to “{coupon.user_eligibility === "NEW_USERS" ? "new riders" : "existing riders"}”, which the rider app doesn't support — no rider can see or use it. Saving here doesn't change that setting.
              </span>
            </div>
          )}

          <Section icon={<Ticket size={15} />} title="Code and discount">
            <div>
              <Label hint="riders type this">Code</Label>
              <div className="flex gap-2">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
                  maxLength={50}
                  className="font-mono font-semibold tracking-wide"
                  status={err("code") ? "error" : undefined}
                  disabled={!canSave}
                />
                {!coupon && (
                  <Tooltip title="Make a new random code">
                    <Button icon={<RefreshCw size={14} />} onClick={() => setCode(makeCode())} aria-label="Generate code" />
                  </Tooltip>
                )}
              </div>
              {err("code") && <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{err("code")}</p>}
              {coupon && cleanCode !== coupon.code.toUpperCase() && (
                <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Riders who saved the old code won't be able to use it any more.</p>
              )}
            </div>

            <div>
              <Label>Discount type</Label>
              <Segmented value={type} onChange={(v) => setType(v as DType)} options={typeOptions} disabled={!canSave} />
            </div>

            {freeRide ? (
              <div className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>The rider app doesn't apply free-ride coupons yet — riders get ₹0 off. Switch it to a % or fixed discount to make it work.</span>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Discount</Label>
                  <InputNumber
                    className="!w-full"
                    min={1}
                    max={type === "PERCENTAGE" ? 100 : undefined}
                    precision={type === "PERCENTAGE" ? 0 : 2}
                    value={value}
                    onChange={(v) => setValue(v == null ? null : Number(v))}
                    prefix={type === "FIXED" ? "₹" : undefined}
                    suffix={type === "PERCENTAGE" ? "%" : undefined}
                    status={err("value") ? "error" : undefined}
                    disabled={!canSave}
                  />
                  {err("value") && <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{err("value")}</p>}
                </div>
                {type === "PERCENTAGE" && (
                  <div>
                    <Label hint={cap ? undefined : "no cap"}>Most off per ride</Label>
                    <InputNumber className="!w-full" min={1} precision={2} prefix="₹" value={cap} onChange={(v) => setCap(v == null ? null : Number(v))} placeholder="No cap" disabled={!canSave} />
                  </div>
                )}
              </div>
            )}

            <div>
              <Label hint={num(minFare) > 0 ? undefined : "any fare"}>Minimum fare</Label>
              <InputNumber className="!w-full" min={0} precision={2} prefix="₹" value={minFare} onChange={(v) => setMinFare(v == null ? 0 : Number(v))} disabled={!canSave} />
            </div>

            {!freeRide && (
              <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
                <p className="border-b border-gray-100 bg-gray-50 px-3 py-2 text-[11px] font-medium text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300">What a rider pays with this code</p>
                <table className="w-full text-[12px]">
                  <tbody>
                    {examples.map((x) => (
                      <tr key={x.fare} className="border-b border-gray-100 last:border-0 dark:border-gray-800">
                        <td className="px-3 py-1.5 text-gray-600 dark:text-gray-300">{inr(x.fare)} ride</td>
                        {x.below ? (
                          <td colSpan={2} className="px-3 py-1.5 text-right text-gray-400">
                            Below the minimum fare — code not accepted
                          </td>
                        ) : (
                          <>
                            <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">−{inr(x.off)}</td>
                            <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-gray-900 dark:text-white">= {inr(x.fare - x.off)}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {summary && <p className="border-t border-gray-100 px-3 py-2 text-[11px] text-gray-500 dark:border-gray-800 dark:text-gray-400">{summary}</p>}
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
                <Label>Ends</Label>
                <DatePicker
                  showTime={{ format: "h:mm A" }}
                  format="D MMM YYYY, h:mm A"
                  className="w-full"
                  value={end}
                  onChange={(d) => setEnd(d)}
                  placeholder="Pick an end date"
                  status={err("dates") ? "error" : undefined}
                  disabled={!canSave}
                />
              </div>
            </div>
            {err("dates") && <p className="-mt-1 text-[11px] text-red-600 dark:text-red-400">{err("dates")}</p>}
            <div className="flex flex-wrap gap-1.5">
              {[7, 14, 30, 90].map((d) => (
                <Button key={d} size="small" disabled={!canSave} onClick={() => setEnd(start.add(d, "day").endOf("day"))}>
                  {d} days
                </Button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label hint={totalUses ? undefined : "unlimited"}>Total uses</Label>
                <InputNumber className="!w-full" min={1} precision={0} value={totalUses} onChange={(v) => setTotalUses(v == null ? null : Number(v))} placeholder="Unlimited" disabled={!canSave} />
              </div>
              <div>
                <Label>Uses per rider</Label>
                <InputNumber className="!w-full" min={1} precision={0} value={perRider} onChange={(v) => setPerRider(v == null ? null : Number(v))} status={err("perRider") ? "error" : undefined} disabled={!canSave} />
              </div>
            </div>
          </Section>

          <Section icon={<Target size={15} />} title="Status">
            <div className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-700">
              <div>
                <p className="text-[13px] font-medium text-gray-900 dark:text-white">{active ? "On" : "Off"}</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">{active ? "Shows in the rider app's coupon list during the dates above" : "Nobody can use it until you turn it on"}</p>
              </div>
              <Switch checked={active} onChange={setActive} disabled={!canSave} />
            </div>
          </Section>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
          <span className="text-[11px] text-red-600 dark:text-red-400">{triedSave && !valid ? "Fix the highlighted fields" : ""}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>{canSave ? "Cancel" : "Close"}</Button>
            {canSave && (
              <Button type="primary" loading={saving} onClick={save}>
                {coupon ? "Save changes" : "Create coupon"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Drawer>
  );
};

export default CouponFormDrawer;
