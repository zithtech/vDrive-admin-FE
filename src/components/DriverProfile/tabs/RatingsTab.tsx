import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Spin } from "antd";
import dayjs from "dayjs";
import { LifeBuoy, MessageSquareQuote, RotateCw, Star } from "lucide-react";
import { getDriverRatings, type DriverRatings } from "../../../api/driverProfileApi";
import { useHasPermission } from "../../../hooks/usePermission";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { Badge, EmptyState, MiniStat, SectionCard, type Tone } from "../../ui";

const TICKET_TONE: Record<string, Tone> = { open: "amber", in_progress: "sky", needs_info: "amber", resolved: "green", closed: "gray" };

const Stars = ({ value }: { value: number }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={12} className={i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-gray-300 dark:text-gray-600"} />
    ))}
  </span>
);

/** What riders said about this driver, plus the support tickets the driver raised. */
const RatingsTab = ({ driverId }: { driverId: string }) => {
  const navigate = useNavigate();
  const canSeeTickets = useHasPermission("support_tickets", "read");
  const [data, setData] = useState<DriverRatings | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getDriverRatings(driverId)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [driverId, attempt]);

  if (loading && !data) {
    return (
      <div className="flex justify-center py-12">
        <Spin />
      </div>
    );
  }
  if (failed || !data) {
    return (
      <div className="vd-card">
        <EmptyState
          icon={<Star size={20} />}
          title="Couldn't load ratings"
          action={
            <Button icon={<RotateCw size={14} />} onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const max = Math.max(1, ...Object.values(data.distribution));

  return (
    <div className="space-y-4">
      <SectionCard title="Rider ratings" description={`${data.rated_trips} rated trip${data.rated_trips === 1 ? "" : "s"}`}>
        {data.rated_trips === 0 ? (
          <p className="m-0 text-[13px] text-gray-400">No rider has rated this driver yet.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)] items-center">
            <div>
              <p className="m-0 text-[36px] leading-10 font-bold tabular-nums text-gray-900 dark:text-gray-50">
                {Number(data.average || 0).toFixed(1)}
              </p>
              <Stars value={Number(data.average || 0)} />
              <div className="mt-3">
                <MiniStat label="Rated 1–2 stars" value={data.low_rated} tone={data.low_rated ? "red" : "gray"} />
              </div>
            </div>
            <ul className="m-0 p-0 list-none space-y-1.5">
              {(["5", "4", "3", "2", "1"] as const).map((k) => {
                const n = data.distribution[k];
                return (
                  <li key={k} className="grid grid-cols-[28px_minmax(0,1fr)_36px] items-center gap-2 text-[12px] text-gray-500 dark:text-gray-400">
                    <span className="inline-flex items-center gap-0.5">
                      {k}
                      <Star size={11} className="fill-amber-400 text-amber-400" />
                    </span>
                    <span className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                      <span
                        className={`block h-full rounded-full ${Number(k) <= 2 ? "bg-rose-500" : "bg-amber-400"}`}
                        style={{ width: `${(n / max) * 100}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums">{n}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Recent reviews" description="Latest 25 ratings or comments from riders" bodyClassName="">
        {data.reviews.length === 0 ? (
          <p className="m-0 px-4 py-6 text-center text-[13px] text-gray-400">No reviews yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
            {data.reviews.map((r) => {
              const low = r.rating !== null && r.rating <= 2;
              return (
                <li key={r.trip_id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {r.rating !== null && <Stars value={r.rating} />}
                      {low && <Badge tone="red">Complaint</Badge>}
                      <span className="text-[12px] text-gray-500 dark:text-gray-400 truncate">{r.rider_name || "Rider"}</span>
                    </div>
                    <span className="text-[11px] text-gray-400 shrink-0">
                      {r.trip_code && <span className="font-mono mr-2">{r.trip_code}</span>}
                      {dayjs(r.created_at).format("DD MMM YYYY")}
                    </span>
                  </div>
                  {r.feedback?.trim() && (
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

      <SectionCard title="Support tickets" description="Raised by the driver from the app" bodyClassName="">
        {data.tickets.length === 0 ? (
          <p className="m-0 px-4 py-6 text-center text-[13px] text-gray-400">This driver hasn't raised any tickets.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
            {data.tickets.map((t) => {
              const status = (t.status || "open").toLowerCase();
              const open = canSeeTickets ? () => navigate(`/support-tickets?ticketId=${encodeURIComponent(t.id)}`) : undefined;
              return (
                <li
                  key={t.id}
                  className={`px-4 py-3 flex items-start justify-between gap-3 ${open ? "cursor-pointer hover:bg-gray-50 dark:hover:bg-white/[0.03]" : ""}`}
                  onClick={open}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <LifeBuoy size={16} className="shrink-0 mt-0.5 text-gray-400" />
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{t.subject || "No subject"}</p>
                      <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 truncate">
                        {[t.category && formatStatusLabel(t.category), dayjs(t.created_at).format("DD MMM YYYY")].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                  <Badge tone={TICKET_TONE[status] || "gray"} dot>
                    {formatStatusLabel(status)}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};

export default RatingsTab;
