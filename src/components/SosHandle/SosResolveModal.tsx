import React, { useEffect, useState } from "react";
import { Checkbox, Input, Modal } from "antd";
import { CheckCircle2 } from "lucide-react";
import type { ResolveSosDetails } from "../../api/sosApi";
import { SOS_ACTION_OPTIONS, SOS_REASON_OPTIONS } from "./sosOptions";

interface SosResolveModalProps {
  open: boolean;
  /** Name of the person who raised the SOS, for the title. */
  personName: string;
  /** Pre-ticked actions (from the response checklist). */
  defaultActions: string[];
  onCancel: () => void;
  onSubmit: (details: ResolveSosDetails) => Promise<void>;
}

const NOTE_MAX = 2000;

/** Close an SOS: why it happened, what was done, and a short summary. All saved to history. */
const SosResolveModal: React.FC<SosResolveModalProps> = ({ open, personName, defaultActions, onCancel, onSubmit }) => {
  const [reason, setReason] = useState<string>();
  const [actions, setActions] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);

  // Fresh form each time it opens, with the checklist's ticks carried over.
  useEffect(() => {
    if (!open) return;
    setReason(undefined);
    setActions(defaultActions);
    setNotes("");
    setTriedSubmit(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const notesOk = notes.trim().length >= 3;
  const valid = !!reason && notesOk;

  const submit = async () => {
    setTriedSubmit(true);
    if (!valid) return;
    setSaving(true);
    try {
      await onSubmit({ reason: reason!, actions_taken: actions, resolution_notes: notes.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      onOk={submit}
      okText="Resolve SOS"
      okButtonProps={{ loading: saving, icon: <CheckCircle2 size={15} /> }}
      cancelText="Not yet"
      width={620}
      className="vd-modal"
      destroyOnClose
      title={
        <div className="flex flex-col">
          <span className="text-[15px] font-semibold text-gray-900 dark:text-gray-50">Resolve SOS from {personName}</span>
          <span className="text-[12px] font-normal text-gray-500 dark:text-gray-400">Only resolve once you've confirmed they're safe. This is saved to SOS history.</span>
        </div>
      }
    >
      <div className="space-y-5 pt-1">
        {/* Reason */}
        <fieldset className="m-0 p-0 border-0">
          <legend className="mb-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
            What happened? <span className="text-rose-600">*</span>
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup">
            {SOS_REASON_OPTIONS.map((o) => {
              const active = reason === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setReason(o.value)}
                  className={`text-left rounded-lg border border-solid px-3 py-2 cursor-pointer transition-colors ${
                    active
                      ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:border-brand-400 dark:bg-brand-400/15 dark:ring-brand-400"
                      : "border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-transparent dark:hover:border-gray-600"
                  }`}
                >
                  <span className={`block text-[13px] font-medium ${active ? "text-brand-800 dark:text-brand-100" : "text-gray-900 dark:text-gray-100"}`}>{o.label}</span>
                  <span className="block text-[11.5px] text-gray-500 dark:text-gray-400">{o.hint}</span>
                </button>
              );
            })}
          </div>
          {triedSubmit && !reason && <p className="m-0 mt-1.5 text-[12px] text-rose-600 dark:text-rose-400">Choose what happened.</p>}
        </fieldset>

        {/* Actions */}
        <fieldset className="m-0 p-0 border-0">
          <legend className="mb-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
            What did you do? <span className="font-normal text-gray-400">(tick all that apply)</span>
          </legend>
          <Checkbox.Group value={actions} onChange={(v) => setActions(v as string[])} className="!grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-4">
            {SOS_ACTION_OPTIONS.map((o) => (
              <Checkbox key={o.value} value={o.value}>
                <span className="text-[13px]">{o.label}</span>
              </Checkbox>
            ))}
          </Checkbox.Group>
        </fieldset>

        {/* Notes */}
        <div>
          <label htmlFor="sos-resolution-notes" className="block mb-1.5 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
            Summary <span className="text-rose-600">*</span>
          </label>
          <Input.TextArea
            id="sos-resolution-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={NOTE_MAX}
            showCount
            status={triedSubmit && !notesOk ? "error" : undefined}
            placeholder="e.g. Spoke to the driver at 10:32 — minor collision, no injuries. Rider dropped safely, police not needed."
          />
          {triedSubmit && !notesOk && <p className="m-0 mt-1 text-[12px] text-rose-600 dark:text-rose-400">Add a short summary of how it was handled.</p>}
        </div>
      </div>
    </Modal>
  );
};

export default SosResolveModal;
