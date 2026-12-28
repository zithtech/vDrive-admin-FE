import { useEffect, useState } from "react";
import { Progress, Segmented, Spin } from "antd";
import { Star } from "lucide-react";
import axiosIns from "../../../api/axios";
import type { Driver } from "../../../store/slices/driverSlice";
import { calculatePerformanceMetrics, type PerformanceMetrics } from "../../../utilities/performanceUtils";
import { MiniStat, SectionCard } from "../../ui";
import { datesForPeriod, driverIdOf, formatDate, inr, PERIOD_OPTIONS, type Period } from "../profileUtils";

const PerformanceTab = ({ driver }: { driver: Driver }) => {
  const driverId = driverIdOf(driver);
  const [period, setPeriod] = useState<Period>("Week");
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!driverId) return;
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const dates = datesForPeriod(period);
        const res = await axiosIns.get(`/api/drivers/activity/${driverId}`, { params: dates });
        const rides = Array.isArray(res.data?.data) ? res.data.data : [];
        const m = calculatePerformanceMetrics(rides);
        if (period === "Today") {
          try {
            const o = await axiosIns.get(`/api/drivers/today-overview/${driverId}`);
            if (o.data?.data?.onlineMinutes !== undefined) m.onlineMinutes = o.data.data.onlineMinutes;
          } catch {
            /* keep the activity-based estimate */
          }
        }
        if (alive) setMetrics(m);
      } catch (err) {
        console.error("Failed to fetch performance data", err);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [driverId, period]);

  return (
    <SectionCard
      title="Performance"
      description="Based on trips in the selected period"
      action={<Segmented size="small" options={PERIOD_OPTIONS} value={period} onChange={(v) => setPeriod(v as Period)} />}
    >
      {loading ? (
        <div className="flex justify-center py-12">
          <Spin />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-5">
            <Progress
              type="circle"
              percent={metrics?.completionRate || 0}
              size={96}
              strokeWidth={9}
              strokeColor="#3b82f6"
              format={(p) => <span className="text-[20px] font-bold text-gray-900 dark:text-gray-50">{p}%</span>}
            />
            <div className="min-w-0">
              <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Completion rate</p>
              <p className="m-0 mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
                {metrics?.completedTrips || 0} completed · {metrics?.cancelledTrips || 0} cancelled · {metrics?.totalTrips || 0} total
              </p>
              <p className="m-0 mt-2 text-[12px] text-gray-500 dark:text-gray-400">
                Last active{" "}
                <b className="text-gray-700 dark:text-gray-200">{formatDate(driver.performance?.last_active, "DD MMM YYYY, h:mm A") || "—"}</b>
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MiniStat label="Earnings" value={inr(metrics?.totalEarnings)} tone="green" />
            <MiniStat label="Online time" value={`${((metrics?.onlineMinutes || 0) / 60).toFixed(1)} h`} tone="sky" />
            <MiniStat
              label="Rating"
              value={
                <span className="inline-flex items-center gap-1">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  {Number(metrics?.rating || driver.rating || 0).toFixed(1)}
                </span>
              }
            />
            <MiniStat label="Acceptance rate" value={`${metrics?.acceptanceRate || 0}%`} tone="brand" />
          </div>
        </div>
      )}
    </SectionCard>
  );
};

export default PerformanceTab;
