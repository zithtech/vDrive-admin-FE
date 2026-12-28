import { Button, Drawer, Tooltip } from "antd";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { ArrowRight, ExternalLink, ShieldAlert, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { ActivityItem } from "../../api/activityApi";
import { initialsOf } from "../../utils/initials";
import { Badge, Field } from "../ui";
import { changeRows, deviceOf, entityLink, formatValue, humanize, moduleMeta, recordType } from "./activityUtils";

dayjs.extend(relativeTime);

interface Props {
  item: ActivityItem | null;
  onClose: () => void;
}

function Changes({ item }: { item: ActivityItem }) {
  const rows = changeRows(item.before_state, item.after_state);
  if (!rows.length) {
    return <p className="m-0 text-[13px] text-gray-500 dark:text-gray-400">No field-level changes were captured for this action.</p>;
  }
  const created = !item.before_state && item.after_state;
  const removed = item.before_state && !item.after_state;
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 dark:border-gray-800">
      <table className="w-full table-fixed border-collapse text-[13px]">
        <thead>
          <tr className="bg-gray-50 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
            <th className="w-[30%] px-3 py-2">Field</th>
            {!created && <th className="px-3 py-2">{removed ? "Value" : "Before"}</th>}
            {!removed && <th className="px-3 py-2">{created ? "Value" : "After"}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-gray-100 align-top dark:border-gray-800">
              <td className="px-3 py-2 font-medium text-gray-700 dark:text-gray-200">{r.label}</td>
              {r.added || r.removed ? (
                <td className="px-3 py-2" colSpan={created || removed ? 1 : 2}>
                  {!created && !removed ? (
                    <div className="flex flex-wrap gap-1">
                      {r.added!.map((p) => (
                        <Badge key={`+${p}`} tone="green">+ {p}</Badge>
                      ))}
                      {r.removed!.map((p) => (
                        <Badge key={`-${p}`} tone="red">− {p}</Badge>
                      ))}
                      {!r.added!.length && !r.removed!.length && <span className="text-gray-400">No change</span>}
                    </div>
                  ) : (
                    <span className="break-words text-gray-700 dark:text-gray-200">{formatValue(r.key, created ? r.after : r.before)}</span>
                  )}
                </td>
              ) : (
                <>
                  {!created && (
                    <td className={`break-words px-3 py-2 ${removed ? "text-gray-700 dark:text-gray-200" : "text-rose-600 line-through decoration-rose-300 dark:text-rose-400"}`}>
                      {formatValue(r.key, r.before)}
                    </td>
                  )}
                  {!removed && (
                    <td className={`break-words px-3 py-2 ${created ? "text-gray-700 dark:text-gray-200" : "font-medium text-emerald-700 dark:text-emerald-400"}`}>
                      {formatValue(r.key, r.after)}
                    </td>
                  )}
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ActivityDetailDrawer({ item, onClose }: Props) {
  const m = item ? moduleMeta(item.module) : null;
  const link = item ? entityLink(item.entity_type, item.entity_id) : null;
  const request = item?.metadata?.request;

  return (
    <Drawer open={!!item} onClose={onClose} width="min(560px,100vw)" closable={false} destroyOnHidden styles={{ header: { display: "none" }, body: { padding: 0 } }}>
      {item && m && (
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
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
              </div>
              <h2 className="m-0 text-[16px] font-semibold leading-snug text-gray-900 dark:text-white">{item.summary}</h2>
              <p className="m-0 mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
                {dayjs(item.created_at).format("dddd, D MMM YYYY · h:mm:ss A")} · {dayjs(item.created_at).fromNow()}
              </p>
            </div>
            <Button type="text" aria-label="Close" icon={<X size={16} />} onClick={onClose} />
          </div>

          <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <section className="flex items-center gap-3 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/50">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[13px] font-semibold text-white">
                {initialsOf(item.admin_name || undefined)}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[14px] font-medium text-gray-900 dark:text-white">{item.admin_name || "Unknown admin"}</div>
                <div className="truncate text-[12px] text-gray-500 dark:text-gray-400">
                  {[item.admin_role && humanize(item.admin_role), item.admin_email].filter(Boolean).join(" · ") || "—"}
                </div>
              </div>
            </section>

            <section className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field
                label="Record"
                value={
                  item.entity_label || item.entity_id ? (
                    <span className="inline-flex flex-wrap items-center gap-1">
                      {item.entity_label || item.entity_id}
                      {link && (
                        <Link to={link} onClick={onClose} className="inline-flex items-center text-brand-600 dark:text-brand-300" aria-label="Open record">
                          <ExternalLink size={13} />
                        </Link>
                      )}
                    </span>
                  ) : undefined
                }
              />
              <Field label="Type" value={recordType(item.entity_type)} />
              <Field label="Action" value={<code className="text-[12px]">{item.action}</code>} />
              {item.metadata?.bulk && (
                <Field label="Bulk action" value={`${item.metadata.bulk.changed} of ${item.metadata.bulk.requested} changed`} />
              )}
              {item.reason && <Field className="col-span-2" label="Reason" value={item.reason} />}
            </section>

            <section>
              <h3 className="m-0 mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-gray-900 dark:text-white">
                What changed
                {item.before_state && item.after_state && <ArrowRight size={13} className="text-gray-400" />}
              </h3>
              <Changes item={item} />
            </section>

            <section>
              <h3 className="m-0 mb-2 text-[13px] font-semibold text-gray-900 dark:text-white">Where it came from</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Field label="IP address" value={item.ip || undefined} />
                <Field label="Device" value={deviceOf(item.user_agent) || undefined} />
                {item.metadata?.method && (
                  <Field className="col-span-2" label="Request" value={<code className="break-all text-[12px]">{`${item.metadata.method} ${item.metadata.path || ""}`}</code>} />
                )}
                {item.metadata?.result && <Field className="col-span-2" label="Result" value={item.metadata.result} />}
              </div>
              {request != null && (
                <details className="mt-3 rounded-xl border border-gray-100 dark:border-gray-800">
                  <summary className="cursor-pointer select-none px-3 py-2 text-[12px] font-medium text-gray-600 dark:text-gray-300">
                    What was sent <span className="font-normal text-gray-400">(passwords and codes removed)</span>
                  </summary>
                  <pre className="custom-scrollbar m-0 max-h-72 overflow-auto border-t border-gray-100 bg-gray-50 px-3 py-2 text-[11px] leading-relaxed text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
                    {JSON.stringify(request, null, 2)}
                  </pre>
                </details>
              )}
              {item.metadata?.requestId && (
                <Tooltip title="Matches the server logs for this request">
                  <p className="m-0 mt-2 inline-block text-[11px] text-gray-400">Request id {item.metadata.requestId}</p>
                </Tooltip>
              )}
            </section>
          </div>
        </div>
      )}
    </Drawer>
  );
}
