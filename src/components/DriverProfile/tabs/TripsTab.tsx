import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Segmented, Select, Spin } from "antd";
import { History, Star } from "lucide-react";
import axiosIns from "../../../api/axios";
import type { Driver } from "../../../store/slices/driverSlice";
import { calculatePerformanceMetrics, type PerformanceMetrics } from "../../../utilities/performanceUtils";
import { useHasPermission } from "../../../hooks/usePermission";
import { Badge, EmptyState, MiniStat, SectionCard } from "../../ui";
import { datesForPeriod, driverIdOf, inr, PERIOD_OPTIONS, type Period } from "../profileUtils";

/** One row of /api/drivers/activity/:id, as the user API formats it. */
interface ActivityRide {
  id: string;
  trip_code?: string;
  status: string;
  date?: string;
  time?: string;
  amount?: number | string;
  pickup?: string;
  drop?: string;
  distance?: string;
  customer?: { name?: string; rating?: number | string; feedback?: string };
}

const TripsTab = ({ driver }: { driver: Driver }) => {
  const navigate = useNavigate();
  const canSeeTrips = useHasPermission("trips", "read");
  const driverId = driverIdOf(driver);
  const [period, setPeriod] = useState<Period>("Week");
  const [status, setStatus] = useState("all");
  const [rides, setRides] = useState<ActivityRide[]>([]);
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!driverId) return;
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const params: Record<string, string> = { ...datesForPeriod(period) };
        if (status !== "all") params.status = status;
        const res = await axiosIns.get(`/api/drivers/activity/${driverId}`, { params });
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        if (!alive) return;
        setRides(list);
        setMetrics(calculatePerformanceMetrics(list));
      } catch (err) {
        console.error("Failed to fetch ride history", err);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [driverId, period, status]);

  return (
    <SectionCard
      title="Trips"
      action={
        <>
          <Select
            size="small"
            value={status}
            onChange={setStatus}
            className="w-32"
            options={[
              { label: "All statuses", value: "all" },
              { label: "Completed", value: "Completed" },
              { label: "Cancelled", value: "Cancelled" },
            ]}
          />
          <Segmented size="small" options={PERIOD_OPTIONS} value={period} onChange={(v) => setPeriod(v as Period)} />
        </>
      }
    >
      {loading ? (
        <div className="flex justify-center py-12">
          <Spin />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <MiniStat label="Trips" value={metrics?.totalTrips || 0} />
            <MiniStat label="Earnings" value={inr(metrics?.totalEarnings)} tone="green" />
            <MiniStat label="Success rate" value={`${metrics?.completionRate || 0}%`} tone="brand" />
          </div>

          {rides.length === 0 ? (
            <EmptyState icon={<History size={20} />} title="No trips in this period" description="Try a longer period or another status." />
          ) : (
            <ul className="m-0 p-0 list-none space-y-2">
              {rides.map((trip) => {
                const cancelled = trip.status === "Cancelled";
                const open = canSeeTrips && trip.id ? () => navigate(`/TripDetails?selected=${encodeURIComponent(trip.id)}`) : undefined;
                return (
                  <li
                    key={trip.id}
                    className={`rounded-lg border border-gray-100 dark:border-gray-800 p-3 ${open ? "cursor-pointer hover:border-brand-200 dark:hover:border-brand-500/40" : ""}`}
                    onClick={open}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[12px] font-mono text-gray-500 dark:text-gray-400">
                          #{trip.trip_code || trip.id?.toString().slice(-6).toUpperCase()}
                        </span>
                        <span className="text-[12px] text-gray-400">
                          {trip.date} · {trip.time}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone={cancelled ? "red" : "green"}>{trip.status}</Badge>
                        <span
                          className={`text-[14px] font-semibold tabular-nums ${cancelled ? "text-gray-400 line-through" : "text-gray-900 dark:text-gray-50"}`}
                        >
                          {inr(trip.amount)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 grid grid-cols-[12px_1fr] gap-x-2 gap-y-1 items-center text-[13px] text-gray-700 dark:text-gray-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 justify-self-center" />
                      <span className="truncate">{trip.pickup}</span>
                      <span className="w-2 h-2 rounded-sm bg-rose-500 justify-self-center" />
                      <span className="truncate">{trip.drop}</span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-gray-500 dark:text-gray-400">
                      {trip.distance && <span>{trip.distance}</span>}
                      {trip.customer?.name && <span>{trip.customer.name}</span>}
                      {trip.customer?.rating && (
                        <span className="inline-flex items-center gap-1">
                          <Star size={12} className="fill-amber-400 text-amber-400" />
                          {Number(trip.customer.rating).toFixed(1)}
                        </span>
                      )}
                      {trip.customer?.feedback && <span className="italic truncate max-w-[260px]">“{trip.customer.feedback}”</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </SectionCard>
  );
};

export default TripsTab;
