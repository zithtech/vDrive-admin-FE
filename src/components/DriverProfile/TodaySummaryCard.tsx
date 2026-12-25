import { useEffect, useState } from "react";
import { Spin } from "antd";
import { getDriverTodayOverview, type DriverTodayOverview } from "../../api/driverProfileApi";
import { MiniStat, SectionCard } from "../ui";
import { inr } from "./profileUtils";

const trend = (pct: number | undefined) => {
  if (pct === undefined || pct === null || Number.isNaN(pct)) return undefined;
  if (pct === 0) return "Same as yesterday";
  return `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs yesterday`;
};

const hours = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

/** Today's trips, earnings and online time, from the driver app's own "today" numbers. */
const TodaySummaryCard = ({ driverId }: { driverId: string }) => {
  const [data, setData] = useState<DriverTodayOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getDriverTodayOverview(driverId)
      .then((d) => alive && (setData(d), setFailed(false)))
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [driverId]);

  return (
    <SectionCard title="Today" description={data?.currentlyOnline ? "Online now" : undefined}>
      {loading ? (
        <div className="flex justify-center py-6">
          <Spin />
        </div>
      ) : failed || !data ? (
        <p className="m-0 text-[13px] text-gray-400">Today's numbers aren't available right now.</p>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          <MiniStat label="Trips completed" value={data.tripsCompleted} hint={trend(data.ridesTrend)} />
          <MiniStat label="Earnings" value={inr(data.totalEarnings)} tone="green" hint={trend(data.earningsTrend)} />
          <MiniStat label="Online time" value={hours(data.onlineMinutes || 0)} tone="sky" hint={trend(data.onlineTrend)} />
        </div>
      )}
    </SectionCard>
  );
};

export default TodaySummaryCard;
