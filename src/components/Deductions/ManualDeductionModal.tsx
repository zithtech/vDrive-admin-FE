import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, InputNumber, Modal, Select, Spin } from "antd";
import { MinusCircle } from "lucide-react";
import { rideWalletApi, type DriverRideWalletRow } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { initialsOf } from "../../utils/initials";
import { inr, num } from "./deductionUtils";

interface Props {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}

const REASONS = ["Damage to customer vehicle", "Customer complaint upheld", "Duplicate recharge credit", "Policy violation fine"];

const ManualDeductionModal: React.FC<Props> = ({ open, onClose, onDone }) => {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<DriverRideWalletRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [driver, setDriver] = useState<DriverRideWalletRow | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const idemKey = useRef<string>("");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setDriver(null);
    setAmount(null);
    setReason("");
    idemKey.current = `admin_deduct_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }, [open]);

  // Debounced driver lookup against the wallet list (so we also get the live balance).
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await rideWalletApi.getWalletsOverview({ page: 1, limit: 10, search: query.trim() });
        if (!cancelled) setOptions(res?.data || []);
      } catch {
        if (!cancelled) setOptions([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, open]);

  const balance = driver ? num(driver.available_balance) : 0;
  const tooMuch = amount != null && amount > balance;
  const reasonOk = reason.trim().length >= 3;
  const canSubmit = !!driver && amount != null && amount > 0 && !tooMuch && reasonOk;

  const selectOptions = useMemo(
    () =>
      options.map((d) => ({
        value: d.driver_id,
        label: (
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[10px] font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                {initialsOf(d.full_name || "?")}
              </span>
              <span className="truncate">
                {d.full_name}
                <span className="ml-1.5 text-xs text-gray-400">{d.t2d_id || d.phone_number}</span>
              </span>
            </span>
            <span className="shrink-0 text-xs tabular-nums text-gray-500">{inr(d.available_balance, 0)}</span>
          </div>
        ),
      })),
    [options],
  );

  const submit = async () => {
    if (!driver || amount == null) return;
    setSaving(true);
    try {
      await rideWalletApi.adjustDriverWallet(driver.driver_id, {
        adjustment_type: "DEBIT",
        amount: Math.round(amount * 100) / 100,
        reason: reason.trim(),
        idempotency_key: idemKey.current,
      });
      messageApi.success(`${inr(amount)} deducted from ${driver.full_name}`);
      onDone();
      onClose();
    } catch {
      // the global API error toast already explains what went wrong
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={
        <span className="flex items-center gap-2">
          <MinusCircle size={18} className="text-red-500" /> Deduct from a driver's ride wallet
        </span>
      }
      className="vd-modal"
      width={520}
      destroyOnHidden
      footer={[
        <Button key="c" onClick={onClose}>
          Cancel
        </Button>,
        <Button key="s" type="primary" danger loading={saving} disabled={!canSubmit} onClick={submit}>
          {amount ? `Deduct ${inr(amount)}` : "Deduct"}
        </Button>,
      ]}
    >
      <div className="space-y-4 pt-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Driver</label>
          <Select
            showSearch
            className="w-full"
            placeholder="Search by name, phone or T2D ID"
            filterOption={false}
            onSearch={setQuery}
            notFoundContent={searching ? <Spin size="small" /> : "No drivers found"}
            value={driver?.driver_id}
            onChange={(id) => setDriver(options.find((o) => o.driver_id === id) || null)}
            options={selectOptions}
          />
          {driver && (
            <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
              Current balance <span className="font-semibold tabular-nums text-gray-800 dark:text-gray-100">{inr(balance)}</span>
            </p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Amount</label>
          <InputNumber
            className="!w-full"
            prefix="₹"
            min={0.01}
            step={10}
            precision={2}
            value={amount}
            onChange={(v) => setAmount(v == null ? null : Number(v))}
            disabled={!driver}
            status={tooMuch ? "error" : undefined}
          />
          {tooMuch && <p className="mt-1 text-xs text-red-600 dark:text-red-400">More than the wallet holds — the most you can deduct is {inr(balance)}.</p>}
          {driver && amount != null && amount > 0 && !tooMuch && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Balance afterwards: <span className="font-semibold tabular-nums">{inr(balance - amount)}</span>
              {balance - amount <= 0 && <span className="text-red-600 dark:text-red-400"> — the driver won't be able to take rides until they recharge.</span>}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Reason</label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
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
          <Input.TextArea
            rows={3}
            maxLength={500}
            showCount
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Saved with the deduction so anyone can see why it was made"
          />
        </div>
      </div>
    </Modal>
  );
};

export default ManualDeductionModal;
