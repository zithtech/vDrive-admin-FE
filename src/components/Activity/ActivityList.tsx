import dayjs from "dayjs";
import { ChevronRight, ShieldAlert } from "lucide-react";
import type { ActivityItem } from "../../api/activityApi";
import { initialsOf } from "../../utils/initials";
import { Badge } from "../ui";
import { changeCount, dayLabel, moduleMeta } from "./activityUtils";

interface Props {
  items: ActivityItem[];
  onOpen: (item: ActivityItem) => void;
  /** Hide the admin's avatar column (e.g. when the list is already one admin's). */
  compact?: boolean;
}

/** Activity rows grouped by day, newest first. */
export default function ActivityList({ items, onOpen, compact }: Props) {
  const groups: { day: string; rows: ActivityItem[] }[] = [];
  for (const item of items) {
    const day = dayLabel(item.created_at);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(item);
    else groups.push({ day, rows: [item] });
  }

  return (
    <div className="flex flex-col">
      {groups.map((g) => (
        <section key={g.day} aria-label={g.day}>
          <h3 className="sticky top-0 z-[1] m-0 border-b border-gray-100 bg-white/95 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95 dark:text-gray-400">
            {g.day}
          </h3>
          <ul className="m-0 list-none p-0">
            {g.rows.map((item) => {
              const m = moduleMeta(item.module);
              const changed = changeCount(item);
              return (
                <li key={item.id} className="border-b border-gray-100 last:border-b-0 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => onOpen(item)}
                    className="group flex w-full cursor-pointer items-start gap-3 border-0 bg-transparent px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40"
                  >
                    {!compact && (
                      <span
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[12px] font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                        title={item.admin_name || undefined}
                      >
                        {initialsOf(item.admin_name || undefined)}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] leading-snug text-gray-900 dark:text-gray-100">
                        <span className="font-semibold">{item.admin_name || "Unknown admin"}</span>{" "}
                        <span className="text-gray-700 dark:text-gray-300">{lowerFirst(item.summary)}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-gray-500 dark:text-gray-400">
                        <span className="tabular-nums">{dayjs(item.created_at).format("h:mm A")}</span>
                        <Badge tone={m.tone}>
                          <span className="inline-flex items-center gap-1">
                            {m.icon}
                            {m.label}
                          </span>
                        </Badge>
                        {item.sensitive && (
                          <Badge tone="red">
                            <span className="inline-flex items-center gap-1">
                              <ShieldAlert size={12} /> Sensitive
                            </span>
                          </Badge>
                        )}
                        {changed > 0 && <span>{changed === 1 ? "1 field changed" : `${changed} fields changed`}</span>}
                        {item.reason && <span className="max-w-[28rem] truncate italic">“{item.reason}”</span>}
                      </span>
                    </span>
                    <ChevronRight size={16} className="mt-1 shrink-0 text-gray-300 transition-colors group-hover:text-gray-500" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** "Blocked driver X" → "blocked driver X", so it reads after the admin's name. Keeps acronyms (SOS, KYC). */
function lowerFirst(s: string) {
  if (!s) return s;
  const first = s.split(/\s/)[0];
  if (first.length > 1 && first === first.toUpperCase()) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}
