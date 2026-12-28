import React, { useState } from "react";
import { Button, Input, Spin } from "antd";
import { CheckCircle2, Hand, MessageSquareText, Repeat2, Send, Siren, XCircle } from "lucide-react";
import type { SosLog } from "../../store/slices/sosSlice";
import { actionLabel, reasonLabel } from "./sosOptions";

const who = (l: SosLog, currentUserId?: string) => {
  if (l.actor_type === "admin") return l.actor_id && l.actor_id === currentUserId ? "You" : l.actor_name || "An admin";
  if (l.actor_type === "driver") return "Driver";
  if (l.actor_type === "customer") return "Rider";
  return "System";
};

const STYLE: Record<string, { icon: React.ReactNode; dot: string; text: (l: SosLog, by: string) => string }> = {
  TRIGGERED: { icon: <Siren size={12} />, dot: "bg-rose-500 text-white", text: (_l, by) => `${by} raised the SOS` },
  ACKNOWLEDGED: { icon: <Hand size={12} />, dot: "bg-brand-600 text-white dark:bg-brand-400", text: (_l, by) => `${by} started handling it` },
  TAKEN_OVER: { icon: <Repeat2 size={12} />, dot: "bg-brand-600 text-white dark:bg-brand-400", text: (_l, by) => `${by} took over` },
  NOTE: { icon: <MessageSquareText size={12} />, dot: "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-200", text: (_l, by) => `${by} added a note` },
  RESOLVED: { icon: <CheckCircle2 size={12} />, dot: "bg-emerald-500 text-white", text: (_l, by) => `${by} resolved it` },
  CANCELLED: { icon: <XCircle size={12} />, dot: "bg-gray-400 text-white", text: (_l, by) => `${by} cancelled it from the app` },
};

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

interface SosActivityProps {
  logs?: SosLog[];
  loading?: boolean;
  /** Shown when the timeline couldn't load (e.g. backend not updated yet). */
  unavailable?: boolean;
  currentUserId?: string;
  canWrite: boolean;
  onAddNote?: (note: string) => Promise<void>;
  /** Hide the note box (e.g. in history). */
  readOnly?: boolean;
}

/** Who did what, and when, for one SOS. */
const SosActivity: React.FC<SosActivityProps> = ({ logs, loading, unavailable, currentUserId, canWrite, onAddNote, readOnly }) => {
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    const text = note.trim();
    if (!text || !onAddNote) return;
    setSending(true);
    try {
      await onAddNote(text);
      setNote("");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3">
      {loading && !logs ? (
        <div className="flex justify-center py-4">
          <Spin size="small" />
        </div>
      ) : unavailable ? (
        <p className="m-0 text-[12.5px] text-gray-500 dark:text-gray-400">Activity isn't available yet.</p>
      ) : !logs?.length ? (
        <p className="m-0 text-[12.5px] text-gray-500 dark:text-gray-400">No activity yet.</p>
      ) : (
        <ol className="m-0 p-0 list-none relative space-y-3 before:absolute before:left-[11px] before:top-3 before:bottom-3 before:w-px before:bg-gray-200 dark:before:bg-gray-700">
          {logs.map((l) => {
            const st = STYLE[l.action] || STYLE.NOTE;
            const by = who(l, currentUserId);
            const meta = (l.meta || {}) as { reason?: string; actions_taken?: string[] };
            return (
              <li key={l.id} className="relative pl-9">
                <span className={`absolute left-0 top-0 w-[23px] h-[23px] rounded-full flex items-center justify-center ring-4 ring-white dark:ring-gray-900 ${st.dot}`}>{st.icon}</span>
                <p className="m-0 flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span className="font-medium text-gray-900 dark:text-gray-100">{st.text(l, by)}</span>
                  <span className="shrink-0 text-[11.5px] tabular-nums text-gray-400">{time(l.created_at)}</span>
                </p>
                {l.action === "RESOLVED" && meta.reason && (
                  <p className="m-0 mt-0.5 text-[12px] text-gray-600 dark:text-gray-300">
                    Reason: <b className="font-medium">{reasonLabel(meta.reason) || meta.reason}</b>
                    {meta.actions_taken?.length ? ` · ${meta.actions_taken.map(actionLabel).join(", ")}` : ""}
                  </p>
                )}
                {l.note && <p className="m-0 mt-1 rounded-lg bg-gray-50 dark:bg-white/[0.04] px-2.5 py-1.5 text-[12.5px] text-gray-700 dark:text-gray-200 whitespace-pre-wrap">{l.note}</p>}
              </li>
            );
          })}
        </ol>
      )}

      {!readOnly && canWrite && !unavailable && (
        <div className="flex gap-2 pt-1">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onPressEnter={send}
            maxLength={2000}
            placeholder="Add an update, e.g. “Ambulance on the way”"
            aria-label="Add a note"
          />
          <Button type="primary" icon={<Send size={14} />} loading={sending} disabled={!note.trim()} onClick={send} aria-label="Add note" />
        </div>
      )}
    </div>
  );
};

export default SosActivity;
