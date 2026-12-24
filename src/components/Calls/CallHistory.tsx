import { useEffect, useState } from "react";
import { Button, Spin } from "antd";
import dayjs from "dayjs";
import { CalendarClock, PhoneCall, PhoneIncoming, PhoneOutgoing } from "lucide-react";
import { Link } from "react-router-dom";
import { callsApi } from "../../api/callsApi";
import { useHasPermission } from "../../hooks/usePermission";
import { Badge, EmptyState, SectionCard } from "../ui";
import { OUTCOME_META, dueLabel, durationLabel, isOverdue, reasonLabel, telHref, type Callback, type SupportCall } from "./callUtils";

interface Props {
  party: "driver" | "user";
  personId: string;
  phone?: string | null;
}

/** Support calls with one driver / rider and any callback still owed to them. */
const CallHistory = ({ party, personId, phone }: Props) => {
  const canRead = useHasPermission("support_tickets", "read");
  const [data, setData] = useState<{ calls: SupportCall[]; openCallbacks: Callback[] } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canRead) return;
    let live = true;
    setData(null);
    setFailed(false);
    callsApi
      .history(party, personId)
      .then((d) => live && setData(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [party, personId, canRead]);

  if (!canRead) return <EmptyState icon={<PhoneCall size={20} />} title="No access" description="Call history needs the support tickets permission." />;
  if (failed) return <EmptyState icon={<PhoneCall size={20} />} title="Couldn't load calls" description="The call service didn't respond." />;
  if (!data)
    return (
      <div className="flex justify-center py-10">
        <Spin />
      </div>
    );

  return (
    <div className="space-y-4">
      {data.openCallbacks.length > 0 && (
        <SectionCard title="Callback owed" bodyClassName="p-0">
          <ul className="m-0 list-none divide-y divide-gray-100 p-0 dark:divide-gray-800">
            {data.openCallbacks.map((cb) => (
              <li key={cb.id} className="flex items-center gap-3 px-4 py-3">
                <CalendarClock size={16} className={isOverdue(cb.due_at) ? "text-rose-500" : "text-amber-500"} />
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-white">{reasonLabel(cb.reason)}</p>
                  <p className="m-0 truncate text-[12px] text-gray-500 dark:text-gray-400">
                    {dueLabel(cb.due_at)} · {cb.assigned_name || "Anyone on the team"}
                    {cb.notes ? ` · ${cb.notes}` : ""}
                  </p>
                </div>
                <Link to="/support-calls">
                  <Button size="small">Open call desk</Button>
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard
        title="Support calls"
        description={data.calls.length ? `Last ${data.calls.length} calls` : undefined}
        action={
          phone ? (
            <a href={telHref(phone)}>
              <Button size="small" icon={<PhoneCall size={13} />}>
                Call
              </Button>
            </a>
          ) : undefined
        }
        bodyClassName="p-0"
      >
        {data.calls.length === 0 ? (
          <div className="py-8">
            <EmptyState icon={<PhoneCall size={20} />} title="No calls logged" description="Calls logged on the call desk show up here." />
          </div>
        ) : (
          <ul className="m-0 list-none divide-y divide-gray-100 p-0 dark:divide-gray-800">
            {data.calls.map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3">
                <span className={`mt-0.5 ${c.direction === "inbound" ? "text-sky-600 dark:text-sky-400" : "text-brand-600 dark:text-brand-300"}`}>
                  {c.direction === "inbound" ? <PhoneIncoming size={15} /> : <PhoneOutgoing size={15} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-gray-900 dark:text-white">{reasonLabel(c.reason)}</span>
                    <Badge tone={OUTCOME_META[c.outcome].tone} dot>
                      {OUTCOME_META[c.outcome].label}
                    </Badge>
                    {c.trip_code && <span className="text-[11px] text-gray-400">{c.trip_code}</span>}
                  </div>
                  {c.notes && <p className="m-0 mt-0.5 whitespace-pre-line text-[12px] text-gray-600 dark:text-gray-300">{c.notes}</p>}
                  <p className="m-0 mt-0.5 text-[11px] text-gray-400">
                    {dayjs(c.started_at).format("D MMM YYYY, h:mm A")} · {durationLabel(c.duration_seconds)} · {c.handled_by_name || "—"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};

export default CallHistory;
