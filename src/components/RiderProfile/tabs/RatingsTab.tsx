import { Link } from "react-router-dom";
import { LifeBuoy, MessageSquareQuote, Star } from "lucide-react";
import { getRiderRatings } from "../../../api/riderProfileApi";
import { useHasPermission } from "../../../hooks/usePermission";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { Badge, MiniStat, SectionCard, type Tone } from "../../ui";
import InsightState from "../InsightState";
import { useInsight } from "../useInsight";
import { driverPath, formatDate, plural, tripPath } from "../profileUtils";

const TICKET_TONE: Record<string, Tone> = { open: "amber", in_progress: "sky", needs_info: "amber", resolved: "green", closed: "gray" };

const Stars = ({ value }: { value: number }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={12} className={i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-gray-300 dark:text-gray-600"} />
    ))}
  </span>
);

/** What drivers said about this rider, how the rider rates drivers, and the rider's support tickets. */
const RatingsTab = ({ riderId }: { riderId: string }) => {
  const canSeeTickets = useHasPermission("support_tickets", "read");
  const canSeeTrips = useHasPermission("trips", "read");
  const canSeeDrivers = useHasPermission("drivers", "read");
  const { data, loading, failed, retry } = useInsight(riderId, (signal) => getRiderRatings(riderId, signal));

  return (
    <InsightState loading={loading} failed={failed} hasData={!!data} icon={<Star size={20} />} what="ratings" onRetry={retry}>
      {() => {
        const d = data!;
        const max = Math.max(1, ...Object.values(d.distribution));
        const openTickets = d.tickets.filter((t) => !["resolved", "closed"].includes(String(t.status).toLowerCase())).length;
        return (
          <div className="space-y-4">
            <SectionCard title="Drivers' ratings of this rider" description={plural(d.rated_trips, "rated trip")}>
              {d.rated_trips === 0 ? (
                <p className="m-0 text-[13px] text-gray-400">No driver has rated this rider yet.</p>
              ) : (
                <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)] items-center">
                  <div>
                    <p className="m-0 text-[36px] leading-10 font-bold tabular-nums text-gray-900 dark:text-gray-50">{Number(d.average || 0).toFixed(1)}</p>
                    <Stars value={Number(d.average || 0)} />
                    <div className="mt-3">
                      <MiniStat label="Rated 1–2 stars" value={d.low_rated} tone={d.low_rated ? "red" : "gray"} />
                    </div>
                  </div>
                  <ul className="m-0 p-0 list-none space-y-1.5">
                    {(["5", "4", "3", "2", "1"] as const).map((k) => {
                      const n = d.distribution[k];
                      return (
                        <li key={k} className="grid grid-cols-[28px_minmax(0,1fr)_36px] items-center gap-2 text-[12px] text-gray-500 dark:text-gray-400">
                          <span className="inline-flex items-center gap-0.5">
                            {k}
                            <Star size={11} className="fill-amber-400 text-amber-400" />
                          </span>
                          <span className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                            <span className={`block h-full rounded-full ${Number(k) <= 2 ? "bg-rose-500" : "bg-amber-400"}`} style={{ width: `${(n / max) * 100}%` }} />
                          </span>
                          <span className="text-right tabular-nums">{n}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </SectionCard>

            <div className="grid grid-cols-3 gap-3">
              <MiniStat label="Their average for drivers" value={d.given.average ? `★ ${d.given.average.toFixed(1)}` : "—"} />
              <MiniStat label="Drivers they rated" value={d.given.count} />
              <MiniStat label="Gave 1–2 stars" value={d.given.low} tone={d.given.low ? "amber" : "gray"} />
            </div>

            <SectionCard title="What drivers said" description="Latest 25 ratings or comments" bodyClassName="">
              {d.reviews.length === 0 ? (
                <p className="m-0 px-4 py-6 text-center text-[13px] text-gray-400">No ratings yet.</p>
              ) : (
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {d.reviews.map((r) => {
                    const low = r.rating !== null && r.rating <= 2;
                    const driverLink = canSeeDrivers ? driverPath(r.driver_code, r.driver_id) : null;
                    return (
                      <li key={r.trip_id} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            {r.rating !== null && <Stars value={r.rating} />}
                            {low && <Badge tone="red">Low rating</Badge>}
                            {driverLink ? (
                              <Link to={driverLink} className="text-[12px] text-gray-500 dark:text-gray-400 hover:text-brand-600 truncate">
                                {r.driver_name || "Driver"}
                              </Link>
                            ) : (
                              <span className="text-[12px] text-gray-500 dark:text-gray-400 truncate">{r.driver_name || "Driver"}</span>
                            )}
                          </div>
                          <span className="text-[11px] text-gray-400 shrink-0">
                            {r.trip_code &&
                              (canSeeTrips ? (
                                <Link to={tripPath(r.trip_id)} className="font-mono mr-2 text-brand-600 dark:text-brand-300 hover:underline">
                                  {r.trip_code}
                                </Link>
                              ) : (
                                <span className="font-mono mr-2">{r.trip_code}</span>
                              ))}
                            {formatDate(r.created_at)}
                          </span>
                        </div>
                        {r.feedback && (
                          <p className="m-0 mt-1.5 text-[13px] text-gray-700 dark:text-gray-300 flex gap-1.5">
                            <MessageSquareQuote size={14} className="shrink-0 mt-0.5 text-gray-400" />
                            {r.feedback}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              title="Support tickets"
              description={d.tickets.length ? `${openTickets} open · raised from the rider app` : "Raised from the rider app"}
              bodyClassName=""
            >
              {d.tickets.length === 0 ? (
                <p className="m-0 px-4 py-6 text-center text-[13px] text-gray-400">This rider hasn't raised any tickets.</p>
              ) : (
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {d.tickets.map((t) => {
                    const status = (t.status || "open").toLowerCase();
                    const body = (
                      <>
                        <div className="flex items-start gap-3 min-w-0">
                          <LifeBuoy size={16} className="shrink-0 mt-0.5 text-gray-400" />
                          <div className="min-w-0">
                            <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{t.subject || "No subject"}</p>
                            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 truncate">
                              {[
                                t.category && formatStatusLabel(t.category),
                                t.priority && `${formatStatusLabel(t.priority)} priority`,
                                formatDate(t.created_at),
                                t.messages ? plural(t.messages, "message") : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </div>
                        <Badge tone={TICKET_TONE[status] || "gray"} dot>
                          {formatStatusLabel(status)}
                        </Badge>
                      </>
                    );
                    return (
                      <li key={t.id}>
                        {canSeeTickets ? (
                          <Link
                            to={`/support-tickets?ticketId=${encodeURIComponent(t.id)}`}
                            className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-gray-50 dark:hover:bg-white/[0.03]"
                          >
                            {body}
                          </Link>
                        ) : (
                          <div className="px-4 py-3 flex items-start justify-between gap-3">{body}</div>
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

export default RatingsTab;
