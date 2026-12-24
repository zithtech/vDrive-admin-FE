import React, { useEffect, useMemo, useState } from "react";
import { App as AntdApp, Button, Input, InputNumber, Modal, Segmented } from "antd";
import { ArrowRight, MinusCircle, PlusCircle } from "lucide-react";
import { rideWalletApi } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";

export interface AdjustTarget {
  driverId: string;
  name: string;
  t2dId?: string | null;
  balance: number;
}

export interface AdjustPreset {
  type: "CREDIT" | "DEBIT";
  amount?: number;
  reason?: string;
}

interface Props {
  open: boolean;
  target: AdjustTarget | null;
  preset?: AdjustPreset | null;
  minToRide?: number;
  onClose: () => void;
  onDone: () => void;
}

const inr = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? `rw-adj-${crypto.randomUUID()}` : `rw-adj-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

const REASONS: Record<"CREDIT" | "DEBIT", string[]> = {
  CREDIT: ["Paid recharge not credited", "Compensation for a cancelled ride", "Wrong ride charge refunded", "Goodwill bonus"],
  DEBIT: ["Duplicate recharge credit", "Credited by mistake", "Policy violation fine"],
};

/**
 * Add or remove ride value from one driver's ride wallet.
 * One safe-retry key per intended adjustment: a retry after a network error or a double click can't apply it twice.
 */
const RideWalletAdjustModal: React.FC<Props> = ({ open, target, preset, minToRide, onClose, onDone }) => {
  const { modal } = AntdApp.useApp();
  const [type, setType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [idemKey, setIdemKey] = useState(newKey);

  useEffect(() => {
    if (!open) return;
    setType(preset?.type ?? "CREDIT");
    setAmount(preset?.amount ?? null);
    setReason(preset?.reason ?? "");
  }, [open, preset]);

  // A new key whenever what would be applied changes; the same key while retrying the same request.
  useEffect(() => setIdemKey(newKey()), [open, type, amount, target?.driverId]);

  const balance = target?.balance ?? 0;
  const after = Math.round((balance + (type === "CREDIT" ? 1 : -1) * (amount || 0)) * 100) / 100;

  const problem = useMemo(() => {
    if (!amount || amount <= 0) return "Enter an amount";
    if (type === "DEBIT" && amount > balance) return `The wallet only has ${inr(balance)}`;
    if (reason.trim().length < 3) return "Add a reason (at least 3 characters)";
    if (reason.trim().length > 500) return "Keep the reason under 500 characters";
    return null;
  }, [amount, type, balance, reason]);

  const submit = async () => {
    if (!target || problem || !amount) return;
    setSaving(true);
    try {
      await rideWalletApi.adjustDriverWallet(target.driverId, {
        adjustment_type: type,
        amount: Math.round(amount * 100) / 100,
        reason: reason.trim(),
        idempotency_key: idemKey,
      });
      messageApi.success(`${type === "CREDIT" ? "Added" : "Removed"} ${inr(amount)} ${type === "CREDIT" ? "to" : "from"} ${target.name}'s ride wallet`);
      onDone();
      onClose();
    } catch {
      // the API error toast explains what went wrong; the same key is kept so trying again is safe
    } finally {
      setSaving(false);
    }
  };

  const confirm = () => {
    if (!target || problem || !amount) return;
    modal.confirm({
      title: type === "CREDIT" ? `Add ${inr(amount)} to ${target.name}'s ride wallet?` : `Remove ${inr(amount)} from ${target.name}'s ride wallet?`,
      content: (
        <div className="space-y-1 text-[13px]">
          <p className="m-0">
            Balance <b>{inr(balance)}</b> → <b>{inr(after)}</b>
          </p>
          <p className="m-0 text-gray-500">Reason: {reason.trim()}</p>
        </div>
      ),
      okText: type === "CREDIT" ? "Add ride value" : "Remove ride value",
      okButtonProps: type === "DEBIT" ? { danger: true } : undefined,
      onOk: submit,
    });
  };

  return (
    <Modal
      open={open}
      onCancel={saving ? undefined : onClose}
      title={target ? `Ride wallet · ${target.name}${target.t2dId ? ` (${target.t2dId})` : ""}` : "Ride wallet"}
      className="vd-modal"
      width={500}
      destroyOnHidden
      footer={[
        <Button key="c" onClick={onClose} disabled={saving}>
          Cancel
        </Button>,
        <Button key="s" type="primary" danger={type === "DEBIT"} disabled={!!problem} loading={saving} onClick={confirm}>
          {type === "CREDIT" ? "Add ride value" : "Remove ride value"}
        </Button>,
      ]}
    >
      <div className="space-y-4 pt-1">
        <Segmented
          block
          value={type}
          onChange={(v) => setType(v as "CREDIT" | "DEBIT")}
          options={[
            { value: "CREDIT", label: <span className="inline-flex items-center gap-1.5"><PlusCircle size={14} /> Add</span> },
            { value: "DEBIT", label: <span className="inline-flex items-center gap-1.5"><MinusCircle size={14} /> Remove</span>, disabled: balance <= 0 },
          ]}
        />

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">Amount of ride value</label>
          <InputNumber<number> className="!w-full" size="large" prefix="₹" min={0.01} precision={2} value={amount} onChange={(v) => setAmount(v ?? null)} placeholder="0" autoFocus />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[100, 250, 500, 1000].map((q) => (
              <Button key={q} size="small" type={amount === q ? "primary" : "default"} onClick={() => setAmount(q)} disabled={type === "DEBIT" && q > balance}>
                ₹{q}
              </Button>
            ))}
            {type === "DEBIT" && balance > 0 && (
              <Button size="small" type={amount === balance ? "primary" : "default"} onClick={() => setAmount(balance)}>
                All ({inr(balance)})
              </Button>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">Reason</label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {REASONS[type].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`rounded-full border px-2.5 py-1 text-xs transition ${
                  reason === r
                    ? "border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-400 dark:bg-brand-500/15 dark:text-brand-300"
                    : "border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-300"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Input.TextArea rows={3} maxLength={500} showCount value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Add details others will need, e.g. the Razorpay order ID or ticket number" />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-[13px] dark:border-gray-800 dark:bg-white/5">
          <span className="text-gray-500 dark:text-gray-400">Balance</span>
          <span className="flex items-center gap-2 tabular-nums">
            <span className="text-gray-600 dark:text-gray-300">{inr(balance)}</span>
            <ArrowRight size={14} className="text-gray-400" />
            <span className={`font-semibold ${after < 0 ? "text-red-600 dark:text-red-400" : type === "CREDIT" ? "text-emerald-600 dark:text-emerald-400" : "text-gray-900 dark:text-white"}`}>
              {inr(after)}
            </span>
          </span>
        </div>
        {minToRide != null && after >= 0 && after < minToRide && amount ? (
          <p className="m-0 -mt-2 text-[12px] text-amber-700 dark:text-amber-300">Below the {inr(minToRide)} needed to take rides.</p>
        ) : null}
        {problem && amount ? <p className="m-0 -mt-2 text-[12px] text-red-600 dark:text-red-400">{problem}</p> : null}
      </div>
    </Modal>
  );
};

export default RideWalletAdjustModal;
