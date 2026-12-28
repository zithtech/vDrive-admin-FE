import React, { useEffect, useState } from "react";
import { Button, Input, Select, Tooltip } from "antd";
import { Copy, ExternalLink, Phone, StickyNote } from "lucide-react";
import dayjs from "dayjs";
import { messageApi } from "../../utilities/antdStaticHolder";
import { Badge } from "../ui";
import type { ManagePatch } from "../../api/supportApi";
import AssignMenu from "./AssignMenu";
import { CATEGORY_LABEL, PRIORITY_META, STATUS_META, categoryLabel, isOpen, minutesLabel, personOf, shortId, type Agent, type SupportTicket } from "./supportUtils";

interface Props {
  ticket: SupportTicket;
  agents: Agent[];
  meId?: string;
  canManage: boolean;
  busy: string | null;
  onManage: (patch: ManagePatch, key: string) => Promise<boolean>;
  onOpenProfile: () => void;
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
    <dd className="m-0 mt-0.5 text-gray-900 dark:text-gray-100">{children}</dd>
  </div>
);

const TicketDetails: React.FC<Props> = ({ ticket, agents, meId, canManage, busy, onManage, onOpenProfile }) => {
  const person = personOf(ticket);
  const editable = canManage && isOpen(ticket);
  const [note, setNote] = useState(ticket.admin_notes || "");

  useEffect(() => setNote(ticket.admin_notes || ""), [ticket.id, ticket.admin_notes]);

  const firstReply = ticket.first_response_at ? dayjs(ticket.first_response_at).diff(dayjs(ticket.created_at), "minute", true) : null;
  const waitingMins = !ticket.first_response_at && isOpen(ticket) ? dayjs().diff(dayjs(ticket.created_at), "minute", true) : null;
  const categoryOptions = Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }));
  if (ticket.category && !CATEGORY_LABEL[ticket.category]) categoryOptions.push({ value: ticket.category, label: categoryLabel(ticket.category) });
  const noteDirty = note.trim() !== (ticket.admin_notes || "").trim();

  return (
    <aside className="custom-scrollbar flex w-[300px] shrink-0 flex-col gap-5 overflow-y-auto border-l border-gray-100 p-4 dark:border-gray-800 max-lg:hidden" aria-label="Ticket details">
      <div>
        <p className="m-0 text-[11px] uppercase tracking-wide text-gray-400">{person.role}</p>
        <p className="m-0 mt-0.5 text-[14px] font-semibold text-gray-900 dark:text-gray-50">{person.name}</p>
        {person.code && <p className="m-0 font-mono text-[12px] text-gray-500 dark:text-gray-400">{person.code}</p>}
        {person.phone && (
          <a href={`tel:${person.phone}`} className="mt-1 inline-flex items-center gap-1 text-[12.5px] tabular-nums text-gray-600 hover:text-brand-700 dark:text-gray-300 dark:hover:text-brand-300">
            <Phone size={12} /> {person.phone}
          </a>
        )}
        {person.id && (
          <Button size="small" className="!mt-2 w-full" icon={<ExternalLink size={13} />} onClick={onOpenProfile}>
            Open profile
          </Button>
        )}
      </div>

      {ticket.description && ticket.description !== ticket.subject && (
        <div>
          <p className="m-0 mb-1 text-[12.5px] text-gray-500 dark:text-gray-400">What they wrote</p>
          <p className="m-0 whitespace-pre-wrap rounded-md bg-gray-50 px-2.5 py-2 text-[12.5px] text-gray-800 dark:bg-white/[0.03] dark:text-gray-200">{ticket.description}</p>
        </div>
      )}

      <dl className="m-0 space-y-3 text-[12.5px]">
        <Row label="Handled by">
          {editable ? (
            <div className="mt-1">
              <AssignMenu ticket={ticket} agents={agents} meId={meId} size="small" loading={busy === "assign"} onAssign={(id) => onManage({ assigned_to: id }, "assign")} />
            </div>
          ) : ticket.assigned_to ? (
            ticket.assigned_to === meId ? "You" : ticket.assigned_name || "Teammate"
          ) : (
            <span className="text-gray-400">Nobody</span>
          )}
        </Row>
        <Row label="Status">
          <span className="mt-0.5 inline-flex">
            <Badge tone={STATUS_META[ticket.status]?.tone ?? "gray"} dot>
              {STATUS_META[ticket.status]?.label ?? ticket.status}
            </Badge>
          </span>
        </Row>
        <Row label="Priority">
          {editable ? (
            <Select
              size="small"
              className="mt-1 w-full"
              value={ticket.priority === "urgent" ? "high" : ticket.priority}
              loading={busy === "priority"}
              onChange={(v) => onManage({ priority: v }, "priority")}
              options={(["high", "medium", "low"] as const).map((p) => ({ value: p, label: PRIORITY_META[p].label }))}
            />
          ) : (
            <span className="mt-0.5 inline-flex">
              <Badge tone={PRIORITY_META[ticket.priority]?.tone ?? "gray"} dot>
                {PRIORITY_META[ticket.priority]?.label ?? ticket.priority}
              </Badge>
            </span>
          )}
        </Row>
        <Row label="Topic">
          {editable ? (
            <Select size="small" className="mt-1 w-full" value={ticket.category || "general"} loading={busy === "category"} onChange={(v) => onManage({ category: v }, "category")} options={categoryOptions} />
          ) : (
            categoryLabel(ticket.category)
          )}
        </Row>
        <Row label="Ticket">
          <span className="flex items-center gap-1 font-mono">
            {shortId(ticket.id)}
            <Tooltip title="Copy full ticket ID">
              <Button
                type="text"
                size="small"
                aria-label="Copy ticket ID"
                icon={<Copy size={12} />}
                onClick={() => navigator.clipboard?.writeText(ticket.id).then(() => messageApi?.success("Ticket ID copied"))}
              />
            </Tooltip>
          </span>
        </Row>
        <Row label="Opened">{dayjs(ticket.created_at).format("D MMM YYYY, h:mm A")}</Row>
        <Row label="First reply">
          {firstReply != null ? (
            <span className={firstReply > 60 ? "text-amber-700 dark:text-amber-300" : ""}>after {minutesLabel(firstReply)}</span>
          ) : waitingMins != null ? (
            <span className="font-medium text-amber-700 dark:text-amber-300">Waiting {minutesLabel(waitingMins)}</span>
          ) : (
            <span className="text-gray-400">No reply</span>
          )}
        </Row>
        {!isOpen(ticket) && (
          <Row label={ticket.status === "closed" ? "Closed" : "Resolved"}>
            {dayjs(ticket.resolved_at || ticket.updated_at).format("D MMM YYYY, h:mm A")}
            {ticket.resolved_by_name && <span className="text-gray-500 dark:text-gray-400"> · {ticket.resolved_by === meId ? "you" : ticket.resolved_by_name}</span>}
          </Row>
        )}
      </dl>

      <div>
        <p className="m-0 mb-1 flex items-center gap-1.5 text-[12.5px] text-gray-500 dark:text-gray-400">
          <StickyNote size={12} /> Team note <span className="text-gray-400">· not shown to {person.role.toLowerCase()}</span>
        </p>
        {editable ? (
          <>
            <Input.TextArea rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What's going on, what you've checked, next steps…" />
            {noteDirty && (
              <div className="mt-1.5 flex justify-end gap-1.5">
                <Button size="small" onClick={() => setNote(ticket.admin_notes || "")}>
                  Cancel
                </Button>
                <Button size="small" type="primary" loading={busy === "note"} onClick={() => onManage({ admin_notes: note.trim() || null }, "note")}>
                  Save note
                </Button>
              </div>
            )}
          </>
        ) : ticket.admin_notes ? (
          <p className="m-0 whitespace-pre-wrap rounded-md bg-gray-50 px-2.5 py-2 text-[12.5px] text-gray-800 dark:bg-white/[0.03] dark:text-gray-200">{ticket.admin_notes}</p>
        ) : (
          <p className="m-0 text-[12.5px] text-gray-400">No note</p>
        )}
      </div>
    </aside>
  );
};

export default TicketDetails;
