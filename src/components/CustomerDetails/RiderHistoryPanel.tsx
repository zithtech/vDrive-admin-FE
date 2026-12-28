import { useCallback, useEffect, useState } from "react";
import { Button, Input, Popconfirm, Spin, Tooltip, message } from "antd";
import { ArrowRight, History, StickyNote, Trash2, UserX } from "lucide-react";
import dayjs from "dayjs";
import {
  addRiderNote,
  deleteRiderNote,
  getRiderHistory,
  getRiderNotes,
  riderApiError as apiErrorMessage,
  RIDER_NOTE_MAX_LENGTH as NOTE_MAX_LENGTH,
  type RiderHistoryEntry,
  type RiderNote,
} from "../../api/riderAdminApi";
import { useAppSelector } from "../../store/hooks";
import { useHasPermission } from "../../hooks/usePermission";
import { Badge, EmptyState, type Tone } from "../ui";
import { formatStatusLabel } from "../../utils/driverStatus";

const STATUS_TONE: Record<string, Tone> = {
  active: "green",
  inactive: "gray",
  suspended: "amber",
  blocked: "red",
  deleted: "red",
  pending_verification: "brand",
};

interface RiderHistoryPanelProps {
  riderId: string;
}

const when = (iso: string) => {
  const t = dayjs(iso);
  return { short: t.format("DD MMM YYYY, h:mm A"), full: t.format("dddd, DD MMM YYYY, h:mm:ss A") };
};

const StatusBadge = ({ status }: { status: string | null }) =>
  status ? (
    <Badge tone={STATUS_TONE[status.toLowerCase()] || "gray"} dot>
      {formatStatusLabel(status)}
    </Badge>
  ) : null;

/** Admin notes and the account history (status changes, deletion) for one rider. */
const RiderHistoryPanel = ({ riderId }: RiderHistoryPanelProps) => {
  const canUpdate = useHasPermission("customers", "update");
  const me = useAppSelector((s) => s.auth.currentUser);
  const isSuperAdmin = useAppSelector((s) => s.auth.role) === "super_admin";
  // Reload when something changed this rider elsewhere (status change in the drawer, bulk action).
  const listVersion = useAppSelector((s) => s.customers.listVersion);

  const [history, setHistory] = useState<RiderHistoryEntry[] | null>(null);
  const [notes, setNotes] = useState<RiderNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [h, n] = await Promise.all([getRiderHistory(riderId), getRiderNotes(riderId)]);
      setHistory(h);
      setNotes(n);
      setError(null);
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't load the history."));
    }
  }, [riderId]);

  useEffect(() => {
    void load();
  }, [load, listVersion]);

  const saveNote = async () => {
    const body = draft.trim();
    if (!body) return;
    setSaving(true);
    try {
      const note = await addRiderNote(riderId, body);
      setNotes((prev) => [note, ...(prev ?? [])]);
      setDraft("");
    } catch (err) {
      message.error(apiErrorMessage(err, "Couldn't save the note."));
    } finally {
      setSaving(false);
    }
  };

  const removeNote = async (note: RiderNote) => {
    try {
      await deleteRiderNote(riderId, note.id);
      setNotes((prev) => (prev ?? []).filter((n) => n.id !== note.id));
    } catch (err) {
      message.error(apiErrorMessage(err, "Couldn't delete the note."));
    }
  };

  if (error && !history) {
    return (
      <EmptyState
        icon={<History size={20} />}
        title="Couldn't load the history"
        description={error}
        action={<Button onClick={() => void load()}>Try again</Button>}
      />
    );
  }
  if (!history || !notes) {
    return (
      <div className="py-12 flex justify-center">
        <Spin />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Notes */}
      <section>
        <h4 className="m-0! mb-2! flex items-center gap-2 text-[13px] font-semibold text-gray-800 dark:text-gray-100">
          <StickyNote size={15} /> Admin notes
          <span className="text-[11px] font-normal text-gray-400">Only admins see these</span>
        </h4>
        {canUpdate && (
          <div className="mb-3">
            <Input.TextArea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Add a note, e.g. called the rider about repeated cancellations"
              autoSize={{ minRows: 2, maxRows: 6 }}
              maxLength={NOTE_MAX_LENGTH}
              onPressEnter={(e) => {
                if (e.metaKey || e.ctrlKey) {
                  e.preventDefault();
                  void saveNote();
                }
              }}
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11px] text-gray-400">Ctrl/⌘ + Enter to save</span>
              <Button type="primary" size="small" onClick={() => void saveNote()} loading={saving} disabled={!draft.trim()}>
                Add note
              </Button>
            </div>
          </div>
        )}
        {notes.length === 0 ? (
          <p className="m-0! text-[12px] text-gray-400">No notes yet.</p>
        ) : (
          <ul className="m-0! p-0! list-none flex flex-col gap-2">
            {notes.map((note) => {
              const t = when(note.created_at);
              const canDelete = canUpdate && (isSuperAdmin || (me?.id && note.author_id === me.id));
              return (
                <li key={note.id} className="group rounded-lg border border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      <b className="font-semibold text-gray-700 dark:text-gray-200">{note.author_name || "An admin"}</b>
                      {" · "}
                      <Tooltip title={t.full}>{t.short}</Tooltip>
                    </span>
                    {canDelete && (
                      <Popconfirm title="Delete this note?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => void removeNote(note)}>
                        <Button
                          type="text"
                          size="small"
                          aria-label="Delete note"
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-gray-400! hover:text-red-600!"
                          icon={<Trash2 size={13} />}
                        />
                      </Popconfirm>
                    )}
                  </div>
                  <p className="m-0! mt-1! whitespace-pre-wrap break-words text-[13px] text-gray-800 dark:text-gray-100">{note.body}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* History */}
      <section>
        <h4 className="m-0! mb-3! flex items-center gap-2 text-[13px] font-semibold text-gray-800 dark:text-gray-100">
          <History size={15} /> Account history
        </h4>
        {history.length === 0 ? (
          <p className="m-0! text-[12px] text-gray-400">No status changes recorded yet. Changes made from now on show here.</p>
        ) : (
          <ol className="m-0! p-0! list-none relative border-l border-gray-200 dark:border-gray-700 ml-1.5">
            {history.map((h) => {
              const t = when(h.created_at);
              return (
                <li key={h.id} className="relative pl-5 pb-4 last:pb-0">
                  <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-white dark:bg-gray-900 ring-2 ring-gray-300 dark:ring-gray-600" />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {h.action === "deleted" ? (
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-red-700 dark:text-red-300">
                        <UserX size={13} /> Account deleted
                      </span>
                    ) : (
                      <>
                        {h.old_status && h.old_status !== h.new_status && (
                          <>
                            <StatusBadge status={h.old_status} />
                            <ArrowRight size={12} className="text-gray-400" />
                          </>
                        )}
                        <StatusBadge status={h.new_status} />
                      </>
                    )}
                  </div>
                  {h.reason && <p className="m-0! mt-1! whitespace-pre-wrap break-words text-[12px] text-gray-700 dark:text-gray-300">{h.reason}</p>}
                  <p className="m-0! mt-0.5! text-[11px] text-gray-400">
                    {h.actor_name || (h.actor_role === "super_admin" ? "Super admin" : "An admin")} ·{" "}
                    <Tooltip title={t.full}>{t.short}</Tooltip>
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
};

export default RiderHistoryPanel;
