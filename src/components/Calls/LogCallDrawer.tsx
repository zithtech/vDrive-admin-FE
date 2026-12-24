import { useEffect, useMemo, useState } from "react";
import { Button, Drawer, Input, InputNumber, Select, Switch } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { Label, WhenPicker } from "./CallFields";
import { X, CalendarClock, History, Link2, PhoneCall, Radio } from "lucide-react";
import { callsApi } from "../../api/callsApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import type { Agent } from "../Support/supportUtils";
import { Badge, SegmentedTabs } from "../ui";
import PersonPicker from "./PersonPicker";
import {
  CLOSES_CALLBACK,
  NEEDS_CALLBACK,
  OUTCOME_META,
  OUTCOME_ORDER,
  REASONS,
  dueLabel,
  emptyPerson,
  type PickedPerson,
  durationLabel,
  personCode,
  personName,
  reasonLabel,
  type Callback,
  type FinalOutcome,
  needsResult,
  providerStatusLabel,
  type Direction,
  type Priority,
  type SupportCall,
} from "./callUtils";

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  agents: Agent[];
  meId?: string;
  /** Working an existing callback: person and reason come from it. */
  callback?: Callback | null;
  /** A call placed through Exotel (or an answered support-line call): write its result. */
  activeCall?: SupportCall | null;
}

const personFromCallback = (cb: Callback): PickedPerson => ({
  party_type: cb.party_type,
  driver_id: cb.driver_id,
  user_id: cb.user_id,
  phone_number: cb.phone_number,
  caller_name: cb.caller_name || "",
  name: personName(cb),
  code: personCode(cb),
});

const personFromCall = (c: SupportCall): PickedPerson => ({
  party_type: c.party_type,
  driver_id: c.driver_id,
  user_id: c.user_id,
  phone_number: c.phone_number,
  caller_name: c.caller_name || "",
  name: personName(c),
  code: personCode(c),
});

const LogCallDrawer = ({ open, onClose, onSaved, agents, meId, callback, activeCall }: Props) => {
  const [direction, setDirection] = useState<Direction>("inbound");
  const [person, setPerson] = useState<PickedPerson>(emptyPerson);
  const [reason, setReason] = useState<string | undefined>();
  const [tripCode, setTripCode] = useState("");
  const [outcome, setOutcome] = useState<FinalOutcome | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [linked, setLinked] = useState<Callback | null>(null);
  const [book, setBook] = useState(false);
  const [dueAt, setDueAt] = useState<Dayjs | null>(null);
  const [assignTo, setAssignTo] = useState<string | null>(null);
  const [priority, setPriority] = useState<Priority>("medium");
  const [history, setHistory] = useState<{ calls: SupportCall[]; openCallbacks: Callback[] } | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset every time the drawer opens (or a different call is being written up).
  const activeId = activeCall?.id;
  useEffect(() => {
    if (!open) return;
    setDirection(activeCall ? activeCall.direction : callback ? "outbound" : "inbound");
    setPerson(activeCall ? personFromCall(activeCall) : callback ? personFromCallback(callback) : emptyPerson);
    setReason(callback?.reason || (activeCall && activeCall.reason !== "general" ? activeCall.reason : undefined));
    setTripCode("");
    setOutcome(null);
    setMinutes(null);
    setNotes("");
    setLinked(callback || null);
    setBook(false);
    setDueAt(dayjs().add(1, "hour"));
    setAssignTo(meId || null);
    setPriority(callback?.priority || "medium");
    setHistory(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset per call, not on every live status update
  }, [open, callback, meId, activeId]);

  const personId = person.party_type === "driver" ? person.driver_id : person.party_type === "user" ? person.user_id : null;
  useEffect(() => {
    if (!open || !personId || person.party_type === "unknown") {
      setHistory(null);
      return;
    }
    let live = true;
    callsApi
      .history(person.party_type, personId)
      .then((h) => live && setHistory(h))
      .catch(() => live && setHistory(null));
    return () => {
      live = false;
    };
  }, [open, person.party_type, personId]);

  // Suggest a callback when the call didn't settle things (only when not already working one).
  useEffect(() => {
    if (outcome && !linked) setBook(NEEDS_CALLBACK.includes(outcome));
  }, [outcome, linked]);

  const hasCallback = !!linked || !!activeCall?.callback_id;
  const retrying = hasCallback && !!outcome && !CLOSES_CALLBACK.includes(outcome);
  /** Exotel already recorded the result (e.g. they didn't answer) while the drawer was open. */
  const alreadyDone = !!activeCall && !needsResult(activeCall);
  const providerDuration = activeCall?.duration_seconds ?? null;
  const otherCallbacks = useMemo(() => (history?.openCallbacks || []).filter((c) => c.id !== linked?.id), [history, linked]);

  const missing = alreadyDone ? "Already saved" : !person.phone_number.trim() ? "Add who you spoke to" : !reason ? "Pick what the call was about" : !outcome ? "Pick how it ended" : null;

  const save = async () => {
    if (missing || !outcome || !reason) return;
    setSaving(true);
    try {
      const duration = providerDuration ?? (OUTCOME_META[outcome].reached && minutes ? Math.round(minutes * 60) : null);
      const schedule = !hasCallback && book && dueAt ? { due_at: dueAt.toISOString(), assigned_to: assignTo, priority, notes: null } : null;
      if (activeCall) {
        await callsApi.saveResult(activeCall.id, {
          reason,
          outcome,
          duration_seconds: duration,
          notes: notes.trim() || null,
          trip_code: tripCode.trim() || null,
          callback_id: linked?.id || null,
          retry_at: retrying && dueAt ? dueAt.toISOString() : null,
          schedule,
        });
      } else await callsApi.logCall({
        direction,
        party_type: person.party_type,
        driver_id: person.driver_id,
        user_id: person.user_id,
        phone_number: person.phone_number.trim(),
        caller_name: person.party_type === "unknown" ? person.caller_name.trim() || null : null,
        reason,
        outcome,
        duration_seconds: duration,
        notes: notes.trim() || null,
        trip_code: tripCode.trim() || null,
        callback_id: linked?.id || null,
        retry_at: retrying && dueAt ? dueAt.toISOString() : null,
        schedule,
      });
      messageApi.success(
        hasCallback
          ? CLOSES_CALLBACK.includes(outcome)
            ? "Call logged · callback done"
            : "Call logged · callback moved"
          : book
            ? "Call logged · callback booked"
            : "Call logged"
      );
      onSaved();
      onClose();
    } catch {
      // The API toast shows the error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} width="min(520px,100vw)" closable={false} destroyOnHidden styles={{ header: { display: "none" }, body: { padding: 0 } }}>
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          <div>
            <h2 className="m-0 text-[16px] font-semibold text-gray-900 dark:text-white">{activeCall ? "How did the call go?" : linked ? "Log callback result" : "Log a call"}</h2>
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
              {activeCall
                ? `${activeCall.direction === "inbound" ? "Answered on the support line" : "Placed through Exotel"} · ${dayjs(activeCall.started_at).format("h:mm A")}`
                : linked ? `Attempt ${linked.attempts + 1} · booked ${dueLabel(linked.due_at)}` : "Write it down while it's fresh — it builds their call history."}
            </p>
          </div>
          <Button type="text" aria-label="Close" icon={<X size={16} />} onClick={onClose} />
        </div>

        <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {activeCall && (
            <div
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] ${
                alreadyDone ? "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200" : "bg-brand-50 text-brand-800 dark:bg-brand-500/10 dark:text-brand-200"
              }`}
              role="status"
              aria-live="polite"
            >
              {alreadyDone ? <PhoneCall size={15} /> : <Radio size={15} className="animate-pulse" />}
              <span className="flex-1">
                {alreadyDone
                  ? `${providerStatusLabel(activeCall.provider_status)} — saved as “${OUTCOME_META[activeCall.outcome].label}”. Nothing more to do.`
                  : providerStatusLabel(activeCall.provider_status) || "On the call"}
              </span>
              {providerDuration != null && <span className="tabular-nums text-[12px] opacity-80">{durationLabel(providerDuration)}</span>}
            </div>
          )}

          {!linked && !activeCall && (
            <div>
              <Label>Call type</Label>
              <SegmentedTabs<Direction>
                items={[
                  { key: "inbound", label: "They called us" },
                  { key: "outbound", label: "We called them" },
                ]}
                value={direction}
                onChange={setDirection}
              />
            </div>
          )}

          <div>
            <Label>Who</Label>
            <PersonPicker value={person} onChange={setPerson} locked={!!linked || !!activeCall} />
          </div>

          {history && (history.calls.length > 0 || otherCallbacks.length > 0) && (
            <div className="space-y-2 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/50">
              {otherCallbacks.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-amber-700 dark:text-amber-300">
                    <CalendarClock size={13} className="shrink-0" />
                    <span className="truncate">
                      Callback booked {dueLabel(c.due_at)} · {reasonLabel(c.reason)}
                    </span>
                  </span>
                  {!linked && (
                    <Button size="small" icon={<Link2 size={12} />} onClick={() => setLinked(c)}>
                      This is that call
                    </Button>
                  )}
                </div>
              ))}
              {history.calls.length > 0 && (
                <div>
                  <p className="m-0 mb-1 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    <History size={12} /> Earlier calls
                  </p>
                  {history.calls.slice(0, 3).map((c) => (
                    <p key={c.id} className="m-0 truncate text-[12px] text-gray-600 dark:text-gray-300">
                      {dayjs(c.started_at).format("D MMM")} · {reasonLabel(c.reason)} · {OUTCOME_META[c.outcome].label}
                      {c.notes ? ` — ${c.notes}` : ""}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {linked && !callback && (
            <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <span>Linked to the callback booked {dueLabel(linked.due_at)}</span>
              <Button size="small" type="link" onClick={() => setLinked(null)}>
                Unlink
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_160px]">
            <div>
              <Label>About</Label>
              <Select className="w-full" placeholder="What was it about?" value={reason} onChange={setReason} options={REASONS} />
            </div>
            <div>
              <Label hint="optional">Trip code</Label>
              <Input value={tripCode} maxLength={50} placeholder="e.g. TRP1234" onChange={(e) => setTripCode(e.target.value)} />
            </div>
          </div>

          <div>
            <Label>How did it end?</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {OUTCOME_ORDER.map((o) => {
                const m = OUTCOME_META[o];
                const active = outcome === o;
                return (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setOutcome(o)}
                    aria-pressed={active}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? "border-brand-500 bg-brand-50 ring-2 ring-brand-500/15 dark:bg-brand-500/10"
                        : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600"
                    }`}
                  >
                    <span className="block text-[13px] font-medium text-gray-900 dark:text-white">{m.label}</span>
                    <span className="block text-[11px] text-gray-500 dark:text-gray-400">{m.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {outcome && OUTCOME_META[outcome].reached && providerDuration == null && (
            <div className="w-40">
              <Label hint="optional">Length (minutes)</Label>
              <InputNumber className="!w-full" min={0} max={600} step={0.5} value={minutes} onChange={setMinutes} placeholder="e.g. 4" />
            </div>
          )}

          <div>
            <Label hint="what they said, what you did">Notes</Label>
            <Input.TextArea rows={3} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Fare charged twice for trip, raised refund with finance" />
          </div>

          {retrying && (
            <div className="space-y-2 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
              <Label hint={`attempt ${(linked?.attempts || 0) + 1} so far`}>Try again</Label>
              <WhenPicker value={dueAt} onChange={setDueAt} />
            </div>
          )}

          {!hasCallback && (
            <div className="space-y-3 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span>
                  <span className="block text-[13px] font-medium text-gray-900 dark:text-white">Book a callback</span>
                  <span className="block text-[11px] text-gray-500 dark:text-gray-400">It shows up in “Callbacks due” at that time</span>
                </span>
                <Switch checked={book} onChange={setBook} />
              </label>
              {book && (
                <>
                  <WhenPicker value={dueAt} onChange={setDueAt} />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label>Who calls</Label>
                      <Select
                        className="w-full"
                        value={assignTo ?? "__none"}
                        onChange={(v) => setAssignTo(v === "__none" ? null : v)}
                        options={[
                          ...(meId ? [{ value: meId, label: "Me" }] : []),
                          ...agents.filter((a) => a.id !== meId).map((a) => ({ value: a.id, label: a.name })),
                          { value: "__none", label: "Anyone on the team" },
                        ]}
                      />
                    </div>
                    <div>
                      <Label>Priority</Label>
                      <Select<Priority>
                        className="w-full"
                        value={priority}
                        onChange={setPriority}
                        options={[
                          { value: "high", label: "High" },
                          { value: "medium", label: "Normal" },
                          { value: "low", label: "Low" },
                        ]}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {hasCallback && outcome && CLOSES_CALLBACK.includes(outcome) && (
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
              <Badge tone="green">Done</Badge> The callback is closed when you save.
            </p>
          )}
          {history && history.calls[0] && (
            <p className="m-0 text-[11px] text-gray-400">
              Last call {dayjs(history.calls[0].started_at).format("D MMM, h:mm A")} · {durationLabel(history.calls[0].duration_seconds)}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
          <span className="text-[12px] text-gray-400">{missing}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>{alreadyDone ? "Close" : activeCall ? "Later" : "Cancel"}</Button>
            {!alreadyDone && (
              <Button type="primary" loading={saving} disabled={!!missing} onClick={save}>
                Save call
              </Button>
            )}
          </div>
        </div>
      </div>
    </Drawer>
  );
};

export default LogCallDrawer;
