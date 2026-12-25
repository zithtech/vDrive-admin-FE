import React, { useEffect, useMemo, useState } from "react";
import { Alert, Checkbox, Input, InputNumber, Modal, Select, Spin } from "antd";
import { financeApi, type PartyTrip, type PartyType, type PersonHit } from "../../api/financeApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { SegmentedTabs } from "../ui";
import { newKey, rs, titleCase, when } from "./labels";

const MAX_RUPEES = 100000;

export interface RefundPrefill {
  partyType: PartyType;
  person: { id: string; name?: string | null; code?: string | null };
  tripId?: string | null;
}

/**
 * New refund. Money always goes into a wallet: the customer's wallet or the
 * driver's main wallet. Nothing is refunded to a card or bank.
 */
const RefundModal: React.FC<{
  open: boolean;
  canApprove: boolean;
  prefill?: RefundPrefill | null;
  onClose: () => void;
  onDone: () => void;
}> = ({ open, canApprove, prefill, onClose, onDone }) => {
  const [partyType, setPartyType] = useState<PartyType>("CUSTOMER");
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<PersonHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [person, setPerson] = useState<{ id: string; name?: string | null; code?: string | null; balance?: number } | null>(null);
  const [trips, setTrips] = useState<PartyTrip[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [approveNow, setApproveNow] = useState(false);
  const [busy, setBusy] = useState(false);
  // One key per intended refund: a retry after a network error can't create a second one.
  const [key, setKey] = useState(newKey);

  useEffect(() => {
    if (!open) return;
    setPartyType(prefill?.partyType ?? "CUSTOMER");
    setPerson(prefill?.person ?? null);
    setTripId(prefill?.tripId ?? null);
    setSearch("");
    setHits([]);
    setAmount(null);
    setReason("");
    setApproveNow(false);
    setKey(newKey());
  }, [open, prefill]);

  // Person search
  useEffect(() => {
    if (search.trim().length < 2) return setHits([]);
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        setHits(await financeApi.people(partyType, search.trim()));
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [search, partyType]);

  // Their recent trips
  useEffect(() => {
    if (!open || !person) return setTrips([]);
    financeApi.partyTrips(partyType, person.id).then(setTrips).catch(() => setTrips([]));
  }, [open, person, partyType]);

  const trip = trips.find((t) => t.trip_id === tripId) || null;
  const paidRupees = trip ? Number(trip.paid_amount) : null;

  const problem = useMemo(() => {
    if (!person) return "Choose who gets the refund.";
    if (trip?.refund_id) return "This trip already has a refund. Reject that one first if it was wrong.";
    if (partyType === "CUSTOMER" && trip && (trip.payment_status !== "PAID" || !paidRupees)) return "Nothing was paid for this trip.";
    if (!amount || amount <= 0) return "Enter an amount.";
    if (amount > MAX_RUPEES) return `A single refund can be at most ₹${MAX_RUPEES.toLocaleString("en-IN")}.`;
    if (partyType === "CUSTOMER" && paidRupees != null && amount > paidRupees) return `The customer paid ₹${paidRupees.toFixed(2)} for this trip; refund at most that.`;
    if (reason.trim().length < 5) return "Write a reason (at least 5 characters).";
    return null;
  }, [person, trip, partyType, paidRupees, amount, reason]);

  const submit = async () => {
    if (problem || !person || !amount) return;
    setBusy(true);
    try {
      const r = await financeApi.createRefund({
        party_type: partyType,
        party_id: person.id,
        trip_id: tripId,
        refund_paise: Math.round(amount * 100),
        reason: reason.trim(),
        idempotency_key: key,
        approve_now: canApprove && approveNow,
      });
      messageApi.success(r.status === "CREDITED" ? `${rs(r.refund_paise)} added to the wallet` : "Refund created — waiting for approval");
      onDone();
    } catch {
      // interceptor shows the error
    } finally {
      setBusy(false);
    }
  };

  const walletName = partyType === "DRIVER" ? "driver's main wallet" : "customer's wallet";

  return (
    <Modal
      open={open}
      title="New refund"
      okText={canApprove && approveNow ? "Refund to wallet now" : "Create refund"}
      okButtonProps={{ disabled: !!problem, loading: busy }}
      cancelButtonProps={{ disabled: busy }}
      onOk={submit}
      onCancel={() => !busy && onClose()}
      width={560}
      destroyOnHidden
    >
      <div className="flex flex-col gap-4">
        <Alert type="info" showIcon message={`The money goes into the ${walletName}. Nothing is refunded to a card or bank.`} />

        {!prefill && (
          <SegmentedTabs<PartyType>
            items={[
              { key: "CUSTOMER", label: "Customer" },
              { key: "DRIVER", label: "Driver" },
            ]}
            value={partyType}
            onChange={(v) => {
              setPartyType(v);
              setPerson(null);
              setTripId(null);
              setSearch("");
            }}
          />
        )}

        <div>
          <label className="mb-1 block text-[12px] font-medium text-gray-600 dark:text-gray-300">Who</label>
          {person ? (
            <div className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-700">
              <div className="min-w-0">
                <p className="m-0 truncate text-[13px] font-medium">{person.name || "—"}</p>
                <p className="m-0 text-[11.5px] text-gray-500">
                  {[person.code, person.balance != null ? `wallet ${rs(person.balance * 100)}` : null].filter(Boolean).join(" · ")}
                </p>
              </div>
              {!prefill && (
                <button type="button" className="cursor-pointer border-0 bg-transparent text-[12px] text-brand-600" onClick={() => setPerson(null)}>
                  Change
                </button>
              )}
            </div>
          ) : (
            <Select
              showSearch
              filterOption={false}
              value={null}
              placeholder={`Search ${partyType === "DRIVER" ? "driver name, phone or T2D ID" : "customer name, phone or code"}`}
              onSearch={setSearch}
              notFoundContent={searching ? <Spin size="small" /> : search.trim().length < 2 ? "Type at least 2 characters" : "No one found"}
              onChange={(id) => {
                const h = hits.find((x) => x.id === id);
                if (h) setPerson({ id: h.id, name: h.name, code: h.code, balance: Number(h.wallet_balance) });
              }}
              options={hits.map((h) => ({
                value: h.id,
                label: `${h.name || "—"}${h.code ? ` · ${h.code}` : ""}${h.phone ? ` · ${h.phone}` : ""}`,
              }))}
              style={{ width: "100%" }}
            />
          )}
        </div>

        {person && (
          <div>
            <label className="mb-1 block text-[12px] font-medium text-gray-600 dark:text-gray-300">For a trip (optional)</label>
            <Select
              allowClear
              value={tripId}
              onChange={(v) => setTripId(v ?? null)}
              placeholder={partyType === "CUSTOMER" ? "Goodwill credit (no trip)" : "Not for a specific trip"}
              style={{ width: "100%" }}
              options={trips.map((t) => ({
                value: t.trip_id,
                label: `${t.trip_code || t.trip_id.slice(0, 8)} · ${titleCase(t.trip_status)} · ${
                  t.payment_status === "PAID" ? `paid ₹${Number(t.paid_amount).toFixed(2)}` : "not paid"
                } · ${when(t.created_at)}${t.refund_id ? " · already refunded" : ""}`,
                disabled: !!t.refund_id || (partyType === "CUSTOMER" && t.payment_status !== "PAID"),
              }))}
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-[12px] font-medium text-gray-600 dark:text-gray-300">Amount (₹)</label>
          <InputNumber
            value={amount}
            onChange={(v) => setAmount(v)}
            min={0.01}
            max={MAX_RUPEES}
            precision={2}
            prefix="₹"
            style={{ width: "100%" }}
          />
          {partyType === "CUSTOMER" && paidRupees != null && paidRupees > 0 && (
            <button
              type="button"
              className="mt-1 cursor-pointer border-0 bg-transparent p-0 text-[12px] text-brand-600"
              onClick={() => setAmount(paidRupees)}
            >
              Full amount paid: ₹{paidRupees.toFixed(2)}
            </button>
          )}
        </div>

        <div>
          <label className="mb-1 block text-[12px] font-medium text-gray-600 dark:text-gray-300">Reason (kept in the audit log)</label>
          <Input.TextArea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} showCount placeholder="e.g. Charged for waiting time the driver didn't wait" />
        </div>

        {canApprove ? (
          <Checkbox checked={approveNow} onChange={(e) => setApproveNow(e.target.checked)}>
            Add to the wallet now (skip the separate approval)
          </Checkbox>
        ) : (
          <p className="m-0 text-[12px] text-gray-500">Someone with Finance → Manage approves it before the money moves.</p>
        )}
        {problem && person && <p className="m-0 text-[12px] text-amber-700 dark:text-amber-400">{problem}</p>}
      </div>
    </Modal>
  );
};

export default RefundModal;
