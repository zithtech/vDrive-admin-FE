import { useEffect, useState } from "react";
import { Button, Drawer, Input, Select } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { X } from "lucide-react";
import { callsApi } from "../../api/callsApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import type { Agent } from "../Support/supportUtils";
import PersonPicker from "./PersonPicker";
import { Label, WhenPicker } from "./CallFields";
import { REASONS, emptyPerson, type PickedPerson, type Priority } from "./callUtils";

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  agents: Agent[];
  meId?: string;
}

/** Book a call the team owes someone (asked for a call back by chat, email, missed call, etc.). */
const CallbackDrawer = ({ open, onClose, onSaved, agents, meId }: Props) => {
  const [person, setPerson] = useState<PickedPerson>(emptyPerson);
  const [reason, setReason] = useState<string | undefined>();
  const [notes, setNotes] = useState("");
  const [dueAt, setDueAt] = useState<Dayjs | null>(null);
  const [assignTo, setAssignTo] = useState<string | null>(null);
  const [priority, setPriority] = useState<Priority>("medium");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPerson(emptyPerson);
    setReason(undefined);
    setNotes("");
    setDueAt(dayjs().add(1, "hour"));
    setAssignTo(meId || null);
    setPriority("medium");
  }, [open, meId]);

  const missing = !person.phone_number.trim() ? "Add who to call" : !reason ? "Pick what it's about" : !dueAt ? "Pick when" : null;

  const save = async () => {
    if (missing || !reason || !dueAt) return;
    setSaving(true);
    try {
      await callsApi.createCallback({
        party_type: person.party_type,
        driver_id: person.driver_id,
        user_id: person.user_id,
        phone_number: person.phone_number.trim(),
        caller_name: person.party_type === "unknown" ? person.caller_name.trim() || null : null,
        reason,
        notes: notes.trim() || null,
        priority,
        due_at: dueAt.toISOString(),
        assigned_to: assignTo,
      });
      messageApi.success("Callback booked");
      onSaved();
      onClose();
    } catch {
      // The API toast shows the error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} width="min(460px,100vw)" closable={false} destroyOnHidden styles={{ header: { display: "none" }, body: { padding: 0 } }}>
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          <div>
            <h2 className="m-0 text-[16px] font-semibold text-gray-900 dark:text-white">Book a callback</h2>
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">Someone we need to ring. It joins the callback queue at that time.</p>
          </div>
          <Button type="text" aria-label="Close" icon={<X size={16} />} onClick={onClose} />
        </div>

        <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div>
            <Label>Who</Label>
            <PersonPicker value={person} onChange={setPerson} />
          </div>
          <div>
            <Label>About</Label>
            <Select className="w-full" placeholder="What is it about?" value={reason} onChange={setReason} options={REASONS} />
          </div>
          <div>
            <Label>When</Label>
            <WhenPicker value={dueAt} onChange={setDueAt} />
          </div>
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
          <div>
            <Label hint="optional">Notes for whoever calls</Label>
            <Input.TextArea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Wants to know why the recharge didn't show up" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
          <span className="text-[12px] text-gray-400">{missing}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" loading={saving} disabled={!!missing} onClick={save}>
              Book callback
            </Button>
          </div>
        </div>
      </div>
    </Drawer>
  );
};

export default CallbackDrawer;
