import React, { useEffect, useMemo, useState } from "react";
import { Button, Input, InputNumber, Modal, Segmented, Switch } from "antd";
import { Info, Sparkles } from "lucide-react";
import { rideWalletApi, type RideRechargePlan } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { AppPlanCard } from "./PlanAppPreview";
import { inr, isCustomValue, num } from "./planUtils";

interface Props {
  open: boolean;
  plan: RideRechargePlan | null; // null = new plan
  defaultMultiplier: number;
  nextOrder: number;
  existing: RideRechargePlan[];
  onClose: () => void;
  onSaved: () => void;
}

const Label = ({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) => (
  <div className="mb-1 flex items-baseline justify-between gap-2">
    <label className="text-xs font-medium text-gray-700 dark:text-gray-300">{children}</label>
    {hint && <span className="text-[11px] text-gray-400">{hint}</span>}
  </div>
);

const PlanFormModal: React.FC<Props> = ({ open, plan, defaultMultiplier, nextOrder, existing, onClose, onSaved }) => {
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [amount, setAmount] = useState<number | null>(100);
  const [multiplier, setMultiplier] = useState<number | null>(defaultMultiplier);
  const [valueMode, setValueMode] = useState<"auto" | "custom">("auto");
  const [customValue, setCustomValue] = useState<number | null>(null);
  const [order, setOrder] = useState<number>(nextOrder);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (plan) {
      setName(plan.plan_name);
      setNameTouched(true);
      setAmount(num(plan.recharge_amount));
      setMultiplier(num(plan.conversion_multiplier) || defaultMultiplier);
      const custom = isCustomValue(plan);
      setValueMode(custom ? "custom" : "auto");
      setCustomValue(custom ? num(plan.ride_value) : null);
      setOrder(num(plan.display_order));
      setActive(plan.is_active);
      setNotes(plan.description || "");
    } else {
      setName("");
      setNameTouched(false);
      setAmount(100);
      setMultiplier(defaultMultiplier);
      setValueMode("auto");
      setCustomValue(null);
      setOrder(nextOrder);
      setActive(true);
      setNotes("");
    }
  }, [open, plan, defaultMultiplier, nextOrder]);

  const suggestedName = amount ? `${inr(amount)} Recharge` : "";
  // Keep the name in step with the price until the admin types their own.
  const shownName = nameTouched ? name : suggestedName;

  const autoValue = Math.round((amount || 0) * (multiplier || 0) * 100) / 100;
  const walletValue = valueMode === "custom" && customValue ? customValue : autoValue;
  const effectiveMultiplier = amount ? walletValue / amount : 0;

  const duplicate = useMemo(
    () => (amount ? existing.find((p) => p.is_active && p.id !== plan?.id && num(p.recharge_amount) === amount) : undefined),
    [existing, amount, plan],
  );

  const errors = {
    name: shownName.trim().length < 2 ? "Give the plan a name (at least 2 characters)" : "",
    amount: !amount || amount <= 0 ? "Enter what the driver pays" : "",
    multiplier: !multiplier || multiplier <= 0 ? "Enter a multiplier above 0" : "",
    custom: valueMode === "custom" && (!customValue || customValue <= 0) ? "Enter the wallet value" : "",
  };
  const valid = !Object.values(errors).some(Boolean);

  const save = async () => {
    if (!valid || !amount || !multiplier) return;
    setSaving(true);
    const payload = {
      plan_name: shownName.trim(),
      description: notes.trim() || null,
      recharge_amount: amount,
      conversion_multiplier: multiplier,
      ride_value: walletValue,
      display_order: order,
      is_active: active,
    };
    try {
      if (plan) {
        await rideWalletApi.updatePlan(plan.id, payload);
        messageApi.success(`“${payload.plan_name}” saved`);
      } else {
        await rideWalletApi.createPlan(payload);
        messageApi.success(`“${payload.plan_name}” created${active ? " and live in the driver app" : ""}`);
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
    <Modal
      open={open}
      onCancel={onClose}
      title={plan ? `Edit ${plan.plan_name}` : "New recharge plan"}
      className="vd-modal"
      width={760}
      destroyOnHidden
      footer={[
        <Button key="c" onClick={onClose}>
          Cancel
        </Button>,
        <Button key="s" type="primary" loading={saving} disabled={!valid} onClick={save}>
          {plan ? "Save changes" : active ? "Create and publish" : "Create as hidden"}
        </Button>,
      ]}
    >
      <div className="grid gap-5 pt-2 md:grid-cols-[1fr_260px]">
        <div className="space-y-4">
          {/* Price */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Driver pays</Label>
              <InputNumber className="!w-full" prefix="₹" min={1} precision={2} value={amount} onChange={(v) => setAmount(v == null ? null : Number(v))} status={errors.amount ? "error" : undefined} />
              {duplicate && <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">“{duplicate.plan_name}” already costs {inr(amount)}.</p>}
            </div>
            <div>
              <Label hint={`default ${defaultMultiplier}x`}>Multiplier</Label>
              <InputNumber
                className="!w-full"
                suffix="x"
                min={0.1}
                step={0.5}
                precision={2}
                value={multiplier}
                onChange={(v) => setMultiplier(v == null ? null : Number(v))}
                status={errors.multiplier ? "error" : undefined}
                disabled={valueMode === "custom"}
              />
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-gray-700 dark:text-gray-300">Ride wallet receives</span>
              <Segmented
                size="small"
                value={valueMode}
                onChange={(v) => {
                  setValueMode(v as "auto" | "custom");
                  if (v === "custom" && !customValue) setCustomValue(autoValue || null);
                }}
                options={[
                  { label: "Amount × multiplier", value: "auto" },
                  { label: "Set my own", value: "custom" },
                ]}
              />
            </div>
            {valueMode === "auto" ? (
              <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{inr(autoValue)}</p>
            ) : (
              <div className="mt-2">
                <InputNumber className="!w-full" prefix="₹" min={1} precision={2} value={customValue} onChange={(v) => setCustomValue(v == null ? null : Number(v))} status={errors.custom ? "error" : undefined} />
                {amount ? <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">Works out to {effectiveMultiplier.toFixed(2)}x. The app's badge still shows the multiplier above.</p> : null}
              </div>
            )}
          </div>

          {/* Name */}
          <div>
            <Label hint={!nameTouched ? "follows the price until you edit it" : undefined}>Plan name</Label>
            <Input
              value={shownName}
              maxLength={100}
              onChange={(e) => {
                setNameTouched(true);
                setName(e.target.value);
              }}
              status={errors.name && nameTouched ? "error" : undefined}
              placeholder="e.g. ₹100 Recharge"
            />
            {nameTouched && suggestedName && shownName !== suggestedName && (
              <button type="button" onClick={() => setNameTouched(false)} className="mt-1 inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[11px] text-brand-600 hover:underline dark:text-brand-300">
                <Sparkles size={11} /> Use “{suggestedName}”
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label hint="lower shows first">Position</Label>
              <InputNumber className="!w-full" min={0} precision={0} value={order} onChange={(v) => setOrder(Number(v ?? 0))} />
            </div>
            <div>
              <Label>Show in the driver app</Label>
              <div className="flex h-8 items-center gap-2">
                <Switch checked={active} onChange={setActive} />
                <span className="text-xs text-gray-500 dark:text-gray-400">{active ? "Live" : "Hidden"}</span>
              </div>
            </div>
          </div>

          <div>
            <Label hint="not shown to drivers">Internal note</Label>
            <Input.TextArea rows={2} maxLength={500} showCount value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why this plan exists, campaign it belongs to…" />
          </div>
        </div>

        {/* Preview */}
        <div className="space-y-3">
          <p className="text-xs font-medium text-gray-700 dark:text-gray-300">In the driver app</p>
          <div className="rounded-2xl bg-gray-50 p-3 dark:bg-[#0b1120]">
            <AppPlanCard
              plan={{ id: "draft", plan_name: shownName, recharge_amount: amount || 0, ride_value: walletValue, conversion_multiplier: multiplier || 0 }}
              selected={false}
            />
          </div>
          {!active && <p className="text-[11px] text-gray-500 dark:text-gray-400">Hidden plans aren't shown to drivers.</p>}
          {plan && (
            <div className="flex gap-2 rounded-lg bg-sky-50 p-2.5 text-[11px] text-sky-800 dark:bg-sky-500/10 dark:text-sky-200">
              <Info size={13} className="mt-px shrink-0" />
              <span>Changes apply to new recharges. Drivers who already bought this plan keep what they were credited.</span>
            </div>
          )}
          {multiplier && Math.abs(multiplier - 10) > 0.001 && valueMode === "auto" && (
            <div className="flex gap-2 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <Info size={13} className="mt-px shrink-0" />
              <span>The app's recharge screen headline always reads “Get 10x ride value”.</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default PlanFormModal;
