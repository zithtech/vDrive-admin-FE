import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, DatePicker, Input, Modal, Select, message } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { Label, WhenPicker } from "../Calls/CallFields";
import { outreachApi, type ContactChannel, type Lead, type LeadInput, type OutreachStatus } from "../../api/outreachApi";
import { errorText } from "../../utils/apiError";
import { CHANNELS, CLOSE_REASONS, CLOSED, PICKABLE_STATUSES, STATUS_META, leadName, suggestedStatus } from "./outreachMeta";

const defaultFollowUp = () => dayjs().add(1, "hour").startOf("minute");

/** Status buttons + whatever the picked status needs (a follow-up time, or a reason). */
function StatusFields({
  status,
  onStatus,
  followUp,
  onFollowUp,
  reason,
  onReason,
  current,
  optional,
}: {
  status: OutreachStatus | null;
  onStatus: (s: OutreachStatus | null) => void;
  followUp: Dayjs | null;
  onFollowUp: (d: Dayjs | null) => void;
  reason: string;
  onReason: (r: string) => void;
  current?: OutreachStatus;
  /** Logging a contact: keeping the status is allowed. */
  optional?: boolean;
}) {
  const closed = status && CLOSED.includes(status);
  return (
    <>
      <div>
        <Label hint={optional ? "optional" : undefined}>{optional ? "Update status" : "New status"}</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Outreach status">
          {PICKABLE_STATUSES.map((s) => {
            const m = STATUS_META[s];
            const active = status === s;
            const isCurrent = current === s;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onStatus(active && optional ? null : s)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:bg-brand-500/15"
                    : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600"
                }`}
              >
                <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-gray-900 dark:text-gray-100">
                  {m.icon}
                  {m.label}
                </span>
                <span className="block text-[11px] text-gray-500 dark:text-gray-400">{isCurrent ? "Current status" : m.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      {status === "follow_up" && (
        <div>
          <Label>Follow up</Label>
          <WhenPicker value={followUp} onChange={onFollowUp} />
        </div>
      )}
      {optional && status !== "follow_up" && !closed && current !== "converted" && (
        <div>
          <Checkbox checked={!!followUp} onChange={(e) => onFollowUp(e.target.checked ? defaultFollowUp() : null)}>
            Set a follow-up
          </Checkbox>
          {followUp && (
            <div className="mt-2">
              <WhenPicker value={followUp} onChange={onFollowUp} />
            </div>
          )}
        </div>
      )}

      {closed && (
        <div>
          <Label>Why is it closed?</Label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {CLOSE_REASONS[status as "not_interested" | "invalid"].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onReason(r)}
                className={`rounded-lg border px-2.5 py-1 text-[12px] transition ${
                  reason === r
                    ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                    : "border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-300"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Input value={reason} maxLength={500} placeholder="Or write the reason" onChange={(e) => onReason(e.target.value)} aria-label="Reason" />
        </div>
      )}
    </>
  );
}

const statusProblem = (status: OutreachStatus | null, followUp: Dayjs | null, reason: string) => {
  if (status === "follow_up" && !followUp) return "Pick when to follow up";
  if (followUp && followUp.isBefore(dayjs())) return "The follow-up time has to be in the future";
  if (status && CLOSED.includes(status) && !reason.trim()) return "Say why the lead is being closed";
  return null;
};

/* ─────────────────────────── Change status (one lead or many) ─────────────────────────── */

export function StatusModal({
  open,
  leads,
  initial,
  onClose,
  onDone,
}: {
  open: boolean;
  leads: Lead[];
  initial?: OutreachStatus;
  onClose: () => void;
  onDone: () => void;
}) {
  const single = leads.length === 1 ? leads[0] : null;
  const [status, setStatus] = useState<OutreachStatus | null>(null);
  const [followUp, setFollowUp] = useState<Dayjs | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStatus(initial ?? null);
    setFollowUp(initial === "follow_up" ? defaultFollowUp() : null);
    setReason("");
    setNote("");
  }, [open, initial]);

  const pick = (s: OutreachStatus | null) => {
    setStatus(s);
    if (s === "follow_up" && !followUp) setFollowUp(defaultFollowUp());
    if (s !== "follow_up") setFollowUp(null);
    if (!s || !CLOSED.includes(s)) setReason("");
  };

  const problem = status ? statusProblem(status, followUp, reason) : "Pick a status";

  const submit = async () => {
    if (!status || problem) return;
    setSaving(true);
    const body = { status, followUpAt: followUp ? followUp.toISOString() : undefined, reason: reason.trim() || undefined, note: note.trim() || undefined };
    try {
      if (single) {
        await outreachApi.setStatus(single.id, body);
        message.success(`${leadName(single)} → ${STATUS_META[status].label}`);
      } else {
        const r = await outreachApi.bulk({ ids: leads.map((l) => l.id), action: "status", ...body });
        if (r.data.failed) message.warning(r.message);
        else message.success(r.message);
      }
      onDone();
    } catch (caught) {
      message.error(errorText(caught, "Could not change the status"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      destroyOnHidden
      width={560}
      title={single ? `Change status · ${leadName(single)}` : `Change status of ${leads.length} leads`}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] text-gray-500">{status && problem}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" loading={saving} disabled={!!problem} onClick={submit}>
              Save
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <StatusFields
          status={status}
          onStatus={pick}
          followUp={followUp}
          onFollowUp={setFollowUp}
          reason={reason}
          onReason={setReason}
          current={single?.outreach_status}
        />
        <div>
          <Label hint="optional">Note</Label>
          <Input.TextArea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} autoSize={{ minRows: 2, maxRows: 5 }} placeholder="Anything the next person should know" />
        </div>
      </div>
    </Modal>
  );
}

/* ─────────────────────────────── Log a call / WhatsApp / SMS ─────────────────────────────── */

export function ContactModal({
  lead,
  channel: initialChannel,
  onClose,
  onDone,
}: {
  lead: Lead | null;
  channel: ContactChannel;
  onClose: () => void;
  onDone: (lead: Lead) => void;
}) {
  const [channel, setChannel] = useState<ContactChannel>(initialChannel);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [status, setStatus] = useState<OutreachStatus | null>(null);
  const [followUp, setFollowUp] = useState<Dayjs | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [touchedStatus, setTouchedStatus] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setChannel(initialChannel);
    setOutcome(null);
    setStatus(null);
    setFollowUp(null);
    setReason("");
    setNote("");
    setTouchedStatus(false);
  }, [lead, initialChannel]);

  // Suggest the usual next status until the admin picks one themselves.
  useEffect(() => {
    if (!lead || !outcome || touchedStatus) return;
    const s = suggestedStatus(channel, outcome, lead.outreach_status);
    setStatus(s);
    setFollowUp(null);
    setReason(s === "invalid" ? (outcome === "wrong_number" ? "Wrong number" : "") : "");
  }, [channel, outcome, lead, touchedStatus]);

  const converted = lead?.outreach_status === "converted";
  const problem = !outcome ? "How did it go?" : statusProblem(status, followUp, reason);

  const submit = async () => {
    if (!lead || !outcome || problem) return;
    setSaving(true);
    try {
      const updated = await outreachApi.logContact(lead.id, {
        channel,
        outcome,
        note: note.trim() || undefined,
        status: status && status !== lead.outreach_status ? status : undefined,
        followUpAt: followUp ? followUp.toISOString() : undefined,
        reason: reason.trim() || undefined,
      });
      message.success(`${CHANNELS[channel].label} logged`);
      onDone(updated);
    } catch (caught) {
      message.error(errorText(caught, "Could not log the contact"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!lead}
      onCancel={onClose}
      destroyOnHidden
      width={560}
      title={lead ? `Log contact · ${leadName(lead)}` : ""}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] text-gray-500">{outcome && problem}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" loading={saving} disabled={!!problem} onClick={submit}>
              Save
            </Button>
          </div>
        </div>
      }
    >
      {lead && (
        <div className="space-y-4 pt-1">
          <div>
            <Label>How</Label>
            <div className="flex gap-2">
              {(Object.keys(CHANNELS) as ContactChannel[]).map((c) => (
                <Button
                  key={c}
                  type={channel === c ? "primary" : "default"}
                  icon={CHANNELS[c].icon}
                  aria-pressed={channel === c}
                  onClick={() => {
                    setChannel(c);
                    setOutcome(null);
                  }}
                >
                  {CHANNELS[c].label}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <Label>How did it go?</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Outcome">
              {CHANNELS[channel].outcomes.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={outcome === o.value}
                  onClick={() => setOutcome(o.value)}
                  className={`rounded-xl border px-3 py-2 text-left text-[12.5px] font-medium transition ${
                    outcome === o.value
                      ? "border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-500 dark:bg-brand-500/15 dark:text-brand-200"
                      : "border-gray-200 text-gray-800 hover:border-gray-300 dark:border-gray-700 dark:text-gray-200"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label hint="optional">Note</Label>
            <Input.TextArea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} autoSize={{ minRows: 2, maxRows: 5 }} placeholder="What did they say?" />
          </div>

          {outcome && !converted && (
            <StatusFields
              status={status}
              onStatus={(s) => {
                setTouchedStatus(true);
                setStatus(s);
                if (s === "follow_up" && !followUp) setFollowUp(defaultFollowUp());
                if (s && CLOSED.includes(s)) setFollowUp(null);
                if (!s || !CLOSED.includes(s)) setReason("");
              }}
              followUp={followUp}
              onFollowUp={setFollowUp}
              reason={reason}
              onReason={setReason}
              current={lead.outreach_status}
              optional
            />
          )}
        </div>
      )}
    </Modal>
  );
}

/* ────────────────────────────────── Add / edit a lead ────────────────────────────────── */

const FIELDS: { key: keyof LeadInput; label: string; placeholder?: string; span?: 2 }[] = [
  { key: "driver_name", label: "Name", placeholder: "Full name" },
  { key: "phone", label: "Phone", placeholder: "10-digit mobile" },
  { key: "mail", label: "E-mail", placeholder: "name@example.com", span: 2 },
  { key: "address", label: "Address", placeholder: "House, street", span: 2 },
  { key: "area", label: "Area" },
  { key: "district", label: "District / city" },
  { key: "state", label: "State" },
  { key: "pincode", label: "Pincode", placeholder: "6 digits" },
];

export function LeadFormModal({
  open,
  lead,
  states,
  onClose,
  onSaved,
  onOpenExisting,
}: {
  open: boolean;
  lead?: Lead | null;
  states: string[];
  onClose: () => void;
  onSaved: (lead: Lead) => void;
  onOpenExisting?: (id: number) => void;
}) {
  const [form, setForm] = useState<LeadInput>({});
  const [dob, setDob] = useState<Dayjs | null>(null);
  const [assignToMe, setAssignToMe] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ text: string; existingId?: number } | null>(null);
  const linked = Boolean(lead?.has_account || lead?.driver_id);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      lead
        ? Object.fromEntries(FIELDS.map((f) => [f.key, (lead[f.key as keyof Lead] as string | null) ?? ""]))
        : { country: "India" },
    );
    setDob(lead?.dob ? dayjs(lead.dob) : null);
  }, [open, lead]);

  const phoneDigits = String(form.phone || "").replace(/\D/g, "");
  const problem = useMemo(() => {
    if (!lead && !phoneDigits) return "Phone is required";
    if (phoneDigits && phoneDigits.length < 10) return "Phone needs 10 digits";
    if (form.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(form.mail))) return "E-mail looks wrong";
    if (form.pincode && !/^\d{6}$/.test(String(form.pincode))) return "Pincode needs 6 digits";
    return null;
  }, [lead, phoneDigits, form.mail, form.pincode]);

  const submit = async () => {
    if (problem) return;
    setSaving(true);
    setError(null);
    const body: LeadInput = { ...form, dob: dob ? dob.format("YYYY-MM-DD") : null };
    try {
      let saved: Lead;
      if (lead) {
        // Send only what changed.
        const changes = Object.fromEntries(
          Object.entries(body).filter(([k, v]) => String((lead[k as keyof Lead] as string | null) ?? "") !== String(v ?? "")),
        ) as LeadInput;
        if (linked) delete changes.phone;
        if (!Object.keys(changes).length) {
          onClose();
          return;
        }
        saved = await outreachApi.update(lead.id, changes);
        message.success("Lead updated");
      } else {
        saved = await outreachApi.create({ ...body, assign_to_me: assignToMe });
        message.success(saved.has_account ? "Lead added and linked to the driver's account" : "Lead added");
      }
      onSaved(saved);
    } catch (caught) {
      const data = (caught as { response?: { data?: { existingId?: number } } }).response?.data;
      setError({ text: errorText(caught, "Could not save the lead"), existingId: data?.existingId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      destroyOnHidden
      width={580}
      title={lead ? `Edit lead · ${leadName(lead)}` : "Add a lead"}
      footer={
        <div className="flex items-center justify-between gap-2">
          {!lead ? (
            <Checkbox checked={assignToMe} onChange={(e) => setAssignToMe(e.target.checked)}>
              Make me the owner
            </Checkbox>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" loading={saving} disabled={!!problem} onClick={submit}>
              {lead ? "Save" : "Add lead"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.key} className={f.span === 2 ? "sm:col-span-2" : ""}>
            <Label>{f.label}</Label>
            {f.key === "state" ? (
              <Select
                showSearch
                allowClear
                className="w-full"
                value={form.state || undefined}
                placeholder="State"
                onChange={(v) => setForm({ ...form, state: v ?? "" })}
                options={Array.from(new Set([...states, ...(form.state ? [form.state] : [])])).map((s) => ({ value: s, label: s }))}
                aria-label="State"
              />
            ) : (
              <Input
                value={(form[f.key] as string) ?? ""}
                placeholder={f.placeholder}
                disabled={f.key === "phone" && linked}
                maxLength={f.key === "address" ? 1000 : 255}
                inputMode={f.key === "phone" || f.key === "pincode" ? "numeric" : undefined}
                aria-label={f.label}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            )}
            {f.key === "phone" && linked && (
              <p className="m-0 mt-1 text-[11px] text-gray-500">Linked to a driver account. Change it on the driver's profile.</p>
            )}
          </div>
        ))}
        <div>
          <Label hint="optional">Date of birth</Label>
          <DatePicker className="w-full" value={dob} onChange={setDob} format="D MMM YYYY" disabledDate={(d) => d.isAfter(dayjs())} aria-label="Date of birth" />
        </div>
        {(problem || error) && (
          <div className="sm:col-span-2 text-[12px]" role={error ? "alert" : undefined}>
            {error ? (
              <span className="text-rose-600 dark:text-rose-400">
                {error.text}
                {error.existingId && onOpenExisting && (
                  <Button type="link" size="small" onClick={() => onOpenExisting(error.existingId as number)}>
                    Open that lead
                  </Button>
                )}
              </span>
            ) : (
              <span className="text-gray-500">{problem}</span>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
