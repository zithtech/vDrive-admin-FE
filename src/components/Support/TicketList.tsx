import React from "react";
import { Avatar, Spin, Tooltip } from "antd";
import { Car, Inbox, User } from "lucide-react";
import { initialsOf } from "../../utils/initials";
import { EmptyState } from "../ui";
import { ago, isOpen, personOf, sideOf, ticketStage, type SupportTicket } from "./supportUtils";

interface Props {
  tickets: SupportTicket[];
  selectedId: string | null;
  meId?: string;
  loaded: boolean;
  emptyTitle: string;
  emptyText?: string;
  onSelect: (t: SupportTicket) => void;
}

const TicketList: React.FC<Props> = ({ tickets, selectedId, meId, loaded, emptyTitle, emptyText, onSelect }) => {
  if (!loaded) {
    return (
      <div className="flex justify-center py-16">
        <Spin />
      </div>
    );
  }
  if (!tickets.length) {
    return (
      <div className="py-10">
        <EmptyState icon={<Inbox size={20} />} title={emptyTitle} description={emptyText} />
      </div>
    );
  }

  return (
    <ul className="m-0 list-none space-y-0.5 p-1.5" role="listbox" aria-label="Tickets">
      {tickets.map((t) => {
        const p = personOf(t);
        const on = t.id === selectedId;
        const unread = t.unread_count || 0;
        const stage = ticketStage(t);
        const mine = !!meId && t.assigned_to === meId;
        const urgent = t.priority === "high" || t.priority === "urgent";
        const preview = t.last_message
          ? `${t.last_sender_type === "admin" ? "Support: " : ""}${t.last_message}`
          : t.description || "";
        return (
          <li key={t.id} role="option" aria-selected={on}>
            <button
              type="button"
              onClick={() => onSelect(t)}
              className={`relative flex w-full cursor-pointer gap-3 rounded-lg border-0 px-3 py-2.5 text-left transition-colors ${
                on ? "bg-brand-50 dark:bg-brand-400/10" : "bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04]"
              }`}
            >
              {on && <span className="absolute bottom-2 left-0 top-2 w-[3px] rounded-full bg-brand-600 dark:bg-brand-400" />}
              <span className="relative shrink-0">
                <Avatar size={36} className="!bg-gray-100 !text-[12px] !font-semibold !text-gray-600 dark:!bg-white/5 dark:!text-gray-300">
                  {initialsOf(p.name)}
                </Avatar>
                <span
                  className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-gray-500 ring-1 ring-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:ring-gray-700"
                  title={p.role}
                >
                  {sideOf(t) === "drivers" ? <Car size={9} /> : <User size={9} />}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate text-[13px] ${unread ? "font-bold text-gray-900 dark:text-white" : "font-semibold text-gray-800 dark:text-gray-100"}`}>{p.name}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[11.5px] tabular-nums text-gray-400">{ago(t.last_message_at || t.updated_at || t.created_at)}</span>
                    {unread > 0 && (
                      <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10.5px] font-semibold tabular-nums text-white dark:bg-brand-500" aria-label={`${unread} unread`}>
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </span>
                </span>
                <span className={`block truncate text-[12.5px] ${unread ? "font-medium text-gray-800 dark:text-gray-200" : "text-gray-600 dark:text-gray-300"}`}>{t.subject}</span>
                {preview && <span className="block truncate text-[12px] text-gray-400 dark:text-gray-500">{preview}</span>}
                <span className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className={`inline-flex h-5 items-center rounded-full px-1.5 text-[11px] font-medium ${stage.cls}`}>{stage.label}</span>
                  {urgent && isOpen(t) && <span className="inline-flex h-5 items-center rounded-full bg-red-50 px-1.5 text-[11px] font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">{t.priority === "urgent" ? "Urgent" : "High"}</span>}
                  {isOpen(t) &&
                    (t.assigned_to ? (
                      <Tooltip title={`Handled by ${t.assigned_name || "a teammate"}`}>
                        <span className={`inline-flex h-5 items-center gap-1 rounded-full px-1.5 text-[11px] ${mine ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-400/15 dark:text-brand-200" : "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-300"}`}>
                          {mine ? "You" : (t.assigned_name || "Teammate").split(" ")[0]}
                        </span>
                      </Tooltip>
                    ) : (
                      <span className="inline-flex h-5 items-center rounded-full border border-dashed border-gray-300 px-1.5 text-[11px] text-gray-500 dark:border-gray-600 dark:text-gray-400">Unassigned</span>
                    ))}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};

export default TicketList;
