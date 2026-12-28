import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Spin } from "antd";
import dayjs from "dayjs";
import { RotateCw, Siren } from "lucide-react";
import { getDriverSos, type DriverSosEvent } from "../../../api/driverProfileApi";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { Badge, EmptyState, MiniStat, SectionCard } from "../../ui";

const duration = (from: string, to: string | null) => {
  if (!to) return null;
  const min = Math.max(0, dayjs(to).diff(dayjs(from), "minute"));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h ${min % 60}m`;
};

/** SOS alerts the driver raised, and ones riders raised on this driver's trips. */
const SosTab = ({ driverId }: { driverId: string }) => {
  const navigate = useNavigate();
  const [events, setEvents] = useState<DriverSosEvent[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getDriverSos(driverId)
      .then((d) => {
        if (!alive) return;
        setEvents(d);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [driverId, attempt]);

  if (loading && !events) {
    return (
      <div className="flex justify-center py-12">
        <Spin />
      </div>
    );
  }
  if (failed || !events) {
    return (
      <div className="vd-card">
        <EmptyState
          icon={<Siren size={20} />}
          title="Couldn't load SOS alerts"
          action={
            <Button icon={<RotateCw size={14} />} onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const active = events.filter((e) => e.status !== "RESOLVED" && e.status !== "CANCELLED");
  const byRider = events.filter((e) => e.raised_by === "rider").length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <MiniStat label="Total alerts" value={events.length} />
        <MiniStat label="Active now" value={active.length} tone={active.length ? "red" : "gray"} />
        <MiniStat label="Raised by riders" value={byRider} tone={byRider ? "amber" : "gray"} />
      </div>

      {active.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-500/10 dark:border-rose-500/25 px-4 py-3 flex items-center justify-between gap-3">
          <p className="m-0 text-[13px] font-semibold text-rose-800 dark:text-rose-300">
            {active.length} SOS alert{active.length === 1 ? " is" : "s are"} still open
          </p>
          <Button size="small" danger onClick={() => navigate("/sos-handle")}>
            Open SOS desk
          </Button>
        </div>
      )}

      <SectionCard title="SOS history" description="Latest 50 alerts" bodyClassName="">
        {events.length === 0 ? (
          <EmptyState icon={<Siren size={20} />} title="No SOS alerts" description="Nobody has raised an SOS for this driver or on their trips." />
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
            {events.map((e) => {
              const resolved = e.status === "RESOLVED" || e.status === "CANCELLED";
              const took = duration(e.created_at, e.resolved_at);
              return (
                <li key={e.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge tone={resolved ? "green" : "red"} dot>
                        {formatStatusLabel(e.status.toLowerCase())}
                      </Badge>
                      <Badge tone={e.raised_by === "driver" ? "brand" : "amber"}>
                        {e.raised_by === "driver" ? "Raised by driver" : "Raised by rider"}
                      </Badge>
                      {e.trip_code && <span className="text-[12px] font-mono text-gray-500 dark:text-gray-400">{e.trip_code}</span>}
                    </div>
                    <span className="text-[11px] text-gray-400 shrink-0">{dayjs(e.created_at).format("DD MMM YYYY, h:mm A")}</span>
                  </div>
                  {(e.resolution_reason || e.resolution_notes || took) && (
                    <p className="m-0 mt-1.5 text-[12px] text-gray-500 dark:text-gray-400">
                      {[
                        took && `Closed after ${took}`,
                        e.resolution_reason && formatStatusLabel(e.resolution_reason),
                        e.resolution_notes,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};

export default SosTab;
