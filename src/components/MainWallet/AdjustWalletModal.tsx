import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Input, InputNumber, Modal, Select } from "antd";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { SegmentedTabs } from "../ui";
import { messageApi, modalApi } from "../../utilities/antdStaticHolder";
import {
  mainWalletApi,
  type AdjustmentLimits,
  type AdjustmentReason,
  type AdjustmentType,
} from "../../api/mainWalletApi";
import { inr } from "./walletFormat";


const FALLBACK_REASONS: Record<AdjustmentReason, string> = {
  COMPENSATION: "Compensation",
  REFUND: "Refund",
  PAYMENT_ISSUE: "Payment issue (paid but not credited)",
  PROMOTION: "Bonus / promotion",
  CORRECTION: "Correction of a wrong entry",
  OTHER: "Other",
};
const QUICK_AMOUNTS = [100, 250, 500, 1000];
/** Above this, the confirm step asks the admin to double-check. */
const LARGE_AMOUNT = 5000;

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `mw-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

interface Props {
  open: boolean;
  driver: { id: string; name: string; t2dId?: string | null; balance: number } | null;
  initialType?: AdjustmentType;
  onClose: () => void;
  /** Called after money moved, with the new balance. */
  onDone: (newBalance: number) => void;
}

/**
 * Add money to (or take money back from) a driver's main wallet.
 * Reason + note are required and kept in the audit trail; the driver sees only the reason.
 */
const AdjustWalletModal: React.FC<Props> = ({ open, driver, initialType = "CREDIT", onClose, onDone }) => {
  const [type, setType] = useState<AdjustmentType>(initialType);
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState<AdjustmentReason | undefined>();
  const [note, setNote] = useState("");
  const [limits, setLimits] = useState<AdjustmentLimits | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // One key per intended adjustment: retrying after a network error reuses it, so money moves once.
  const [idemKey, setIdemKey] = useState(newKey);

  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setAmount(null);
    setReason(undefined);
    setNote("");
    setIdemKey(newKey());
    mainWalletApi
      .limits()
      .then(setLimits)
      .catch(() => setLimits(null));
  }, [open, initialType]);

  const reasons = limits?.reasons ?? FALLBACK_REASONS;
  const max = limits?.maxPerAdjustment ?? 10000;
  const current = driver?.balance ?? 0;
  const delta = type === "CREDIT" ? amount ?? 0 : -(amount ?? 0);
  const after = Math.round((current + delta) * 100) / 100;

  const problem = useMemo(() => {
    if (!amount || amount <= 0) return "Enter an amount.";
    if (amount > max) return `A single adjustment can be at most ${inr(max)}.`;
    if (type === "DEBIT" && amount > current) return `The driver only has ${inr(current)}. You can deduct at most that.`;
    if (!reason) return "Choose a reason.";
    if (note.trim().length < 5) return "Write a short note (at least 5 characters) so others know why.";
    return null;
  }, [amount, max, type, current, reason, note]);

  // The key must change if the admin edits the request after a failed attempt.
  useEffect(() => setIdemKey(newKey()), [type, amount, driver?.id]);

  const submit = async () => {
    if (!driver || problem || !amount || !reason) return;
    setSubmitting(true);
    try {
      const res = await mainWalletApi.adjust(driver.id, {
        adjustment_type: type,
        amount,
        reason_code: reason,
        note: note.trim(),
        idempotency_key: idemKey,
      });
      messageApi.success(
        res.already_processed
          ? "This adjustment was already done. Nothing was changed again."
          : `${type === "CREDIT" ? "Added" : "Deducted"} ${inr(amount)}. New balance ${inr(res.balance)}.`,
      );
      onDone(Number(res.balance));
    } catch {
      // interceptor shows the error; the same key is kept so retrying is safe
    } finally {
      setSubmitting(false);
    }
  };

  const confirm = () => {
    if (!driver || problem || !amount || !reason) return;
    modalApi.confirm({
      title: type === "CREDIT" ? `Add ${inr(amount)} to ${driver.name}'s wallet?` : `Deduct ${inr(amount)} from ${driver.name}'s wallet?`,
      okText: type === "CREDIT" ? "Add money" : "Deduct",
      okButtonProps: type === "DEBIT" ? { danger: true } : undefined,
      content: (
        <div className="text-[13px] space-y-2">
          <p className="m-0">
            Balance <b>{inr(current)}</b> → <b>{inr(after)}</b>
          </p>
          <p className="m-0 text-gray-500">
            Reason: {reasons[reason]}. The driver gets a notification and sees "{type === "CREDIT" ? "Added" : "Deducted"} by T2Drive:{" "}
            {reasons[reason]}". This can't be undone, only corrected with a new adjustment.
          </p>
          {amount >= LARGE_AMOUNT && <Alert type="warning" showIcon message={`Large amount: please double-check ${inr(amount)}.`} />}
        </div>
      ),
      onOk: submit,
    });
  };

  return (
    <Modal
      open={open}
      onCancel={submitting ? undefined : onClose}
      title={driver ? `Main wallet · ${driver.name}${driver.t2dId ? ` (${driver.t2dId})` : ""}` : "Main wallet"}
      footer={[
        <Button key="cancel" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>,
        <Button key="ok" type="primary" danger={type === "DEBIT"} disabled={!!problem} loading={submitting} onClick={confirm}>
          {type === "CREDIT" ? "Add money" : "Deduct money"}
        </Button>,
      ]}
      destroyOnHidden
      className="vd-modal"
      width={520}
    >
      <div className="space-y-4 pt-1">
        <SegmentedTabs<AdjustmentType>
          items={[
            { key: "CREDIT", label: "Add money" },
            { key: "DEBIT", label: "Deduct" },
          ]}
          value={type}
          onChange={setType}
        />

        <div>
          <label className="block text-[12.5px] font-medium text-gray-700 dark:text-gray-300 mb-1">Amount</label>
          <InputNumber<number>
            className="!w-full"
            size="large"
            prefix="₹"
            min={1}
            max={max}
            precision={2}
            value={amount}
            onChange={(v) => setAmount(v ?? null)}
            placeholder="0.00"
            autoFocus
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {QUICK_AMOUNTS.filter((q) => q <= max).map((q) => (
              <Button key={q} size="small" type={amount === q ? "primary" : "default"} onClick={() => setAmount(q)}>
                ₹{q}
              </Button>
            ))}
          </div>
          <p className="m-0 mt-1 text-[11.5px] text-gray-400">
            Up to {inr(max)} per adjustment
            {type === "CREDIT" && limits ? ` · ${inr(limits.maxCreditPerDriverPerDay)} per driver per day` : ""}
          </p>
        </div>

        <div>
          <label className="block text-[12.5px] font-medium text-gray-700 dark:text-gray-300 mb-1">Reason</label>
          <Select<AdjustmentReason>
            className="w-full"
            placeholder="Why is this needed?"
            value={reason}
            onChange={setReason}
            options={(Object.keys(reasons) as AdjustmentReason[]).map((k) => ({ value: k, label: reasons[k] }))}
          />
        </div>

        <div>
          <label className="block text-[12.5px] font-medium text-gray-700 dark:text-gray-300 mb-1">Note (admins only)</label>
          <Input.TextArea
            rows={3}
            maxLength={500}
            showCount
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Trip TRP-1042: customer paid cash but app charged the wallet. Ticket #881."
          />
        </div>

        <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50 px-3 py-2.5 flex items-center justify-between text-[13px]">
          <span className="text-gray-500">Balance</span>
          <span className="flex items-center gap-2 tabular-nums">
            <span className="text-gray-600 dark:text-gray-300">{inr(current)}</span>
            <ArrowRight size={14} className="text-gray-400" />
            <span
              className={`font-semibold inline-flex items-center gap-1 ${
                after < 0 ? "text-rose-600 dark:text-rose-400" : type === "CREDIT" ? "text-emerald-600 dark:text-emerald-400" : "text-gray-900 dark:text-gray-100"
              }`}
            >
              {type === "CREDIT" ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {inr(after)}
            </span>
          </span>
        </div>

        {problem && amount ? <p className="m-0 text-[12px] text-rose-600 dark:text-rose-400">{problem}</p> : null}
      </div>
    </Modal>
  );
};

export default AdjustWalletModal;
