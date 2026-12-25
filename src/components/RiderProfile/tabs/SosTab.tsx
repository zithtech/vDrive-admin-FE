import { Link } from "react-router-dom";
import { Siren } from "lucide-react";
import dayjs from "dayjs";
import { getRiderSos } from "../../../api/riderProfileApi";
import { useHasPermission } from "../../../hooks/usePermission";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { Badge, EmptyState, MiniStat, SectionCard } from "../../ui";
import InsightState from "../InsightState";
import { useInsight } from "../useInsight";
import { driverPath, formatDateTime, tripPath } from "../profileUtils";

const CLOSED = new Set(["RESOLVED", "CANCELLED"]);

const duration = (from: string, to: string | null) => {
  if (!to) return null;
  const min = Math.max(0, dayjs(to).diff(dayjs(from), "minute"));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h ${min % 60}m`;
};

/** SOS alerts the rider raised, and ones drivers raised on the rider's trips. */
const SosTab = ({ riderId }: { riderId: string }) => {
  const canSeeTrips = useHasPermission("trips", "read");
  const canSeeDrivers = useHasPermission("drivers", "read");
  const canSeeDesk = useHasPermission("dashboard", "read");
  const { data, loading, failed, retry } = useInsight(riderId, (signal) => getRiderSos(riderId, signal));

  return (
    <InsightState loading={loading} failed={failed} hasData={!!data} icon={<Siren size={20} />} what="SOS alerts" onRetry={retry}>
      {() => {
        const events = data!;
        const active = events.filter((e) => !CLOSED.has(String(e.status).toUpperCase()));
        const byDriver = events.filter((e) => e.raised_by === "driver").length;
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <MiniStat label="Total alerts" value={events.length} />
              <MiniStat label="Open now" value={active.length} tone={active.length ? "red" : "gray"} />
              <MiniStat label="Raised by drivers" value={byDriver} tone={byDriver ? "amber" : "gray"} />
            </div>

            {active.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-500/10 dark:border-rose-500/25 px-4 py-3 flex items-center justify-between gap-3">
                <p className="m-0 text-[13px] font-semibold text-rose-800 dark:text-rose-300">
                  {active.length} SOS alert{active.length === 1 ? " is" : "s are"} still open
                </p>
                {canSeeDesk && (
                  <Link to="/sos-handle" className="text-[12px] font-semibold text-rose-700 dark:text-rose-300 hover:underline">
                    Open SOS desk
                  </Link>
                )}
              </div>
            )}

            <SectionCard title="SOS history" description="Latest 50 alerts" bodyClassName="">
              {events.length === 0 ? (
                <EmptyState icon={<Siren size={20} />} title="No SOS alerts" description="Nobody has raised an SOS from this rider or on their trips." />
              ) : (
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {events.map((e) => {
                    const closed = CLOSED.has(String(e.status).toUpperCase());
                    const took = duration(e.created_at, e.resolved_at);
                    const driverLink = canSeeDrivers ? driverPath(e.driver_code, e.driver_id) : null;
                    return (
                      <li key={e.id} className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <Badge tone={closed ? "green" : "red"} dot>
                              {formatStatusLabel(String(e.status).toLowerCase())}
                            </Badge>
                            <Badge tone={e.raised_by === "rider" ? "brand" : "amber"}>{e.raised_by === "rider" ? "Raised by rider" : "Raised by driver"}</Badge>
                            {e.trip_code &&
                              (canSeeTrips && e.trip_id ? (
                                <Link to={tripPath(e.trip_id)} className="text-[12px] font-mono text-brand-600 dark:text-brand-300 hover:underline">
                                  {e.trip_code}
                                </Link>
                              ) : (
                                <span className="text-[12px] font-mono text-gray-500 dark:text-gray-400">{e.trip_code}</span>
                              ))}
                            {e.driver_name &&
                              (driverLink ? (
                                <Link to={driverLink} className="text-[12px] text-gray-500 dark:text-gray-400 hover:text-brand-600 truncate">
                                  {e.driver_name}
                                </Link>
                              ) : (
                                <span className="text-[12px] text-gray-500 dark:text-gray-400 truncate">{e.driver_name}</span>
                              ))}
                          </div>
                          <span className="text-[11px] text-gray-400 shrink-0">{formatDateTime(e.created_at)}</span>
                        </div>
                        {(e.resolution_reason || e.resolution_notes || took) && (
                          <p className="m-0 mt-1.5 text-[12px] text-gray-500 dark:text-gray-400">
                            {[took && `Closed after ${took}`, e.resolution_reason && formatStatusLabel(e.resolution_reason), e.resolution_notes].filter(Boolean).join(" · ")}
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
      }}
    </InsightState>
  );
};

export default SosTab;
