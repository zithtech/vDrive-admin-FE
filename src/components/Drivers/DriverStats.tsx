import React, { useMemo } from "react";
import { Users, CheckCircle2, Radio, ShieldAlert, UserPlus } from "lucide-react";
import dayjs from "dayjs";
import type { Driver } from "../../store/slices/driverSlice";
import { StatCard } from "../ui";
import { isDriverOnline } from "../../utils/driverStatus";

interface DriverStatsProps {
  /** Onboarded fleet drivers (applicants excluded). */
  drivers: Driver[];
  loading?: boolean;
}

const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}% of fleet` : "—");

const DriverStats: React.FC<DriverStatsProps> = ({ drivers, loading }) => {
  const stats = useMemo(() => {
    const fleet = drivers.filter((d) => d.status !== "rejected");
    const weekAgo = dayjs().subtract(7, "day");
    return {
      total: fleet.length,
      active: fleet.filter((d) => d.status === "active").length,
      online: fleet.filter(isDriverOnline).length,
      restricted: fleet.filter((d) => d.status === "suspended" || d.status === "blocked").length,
      newThisWeek: fleet.filter((d) => d.created_at && dayjs(d.created_at).isAfter(weekAgo)).length,
    };
  }, [drivers]);

  const isLoading = loading && drivers.length === 0;

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
      <StatCard label="Fleet size" value={stats.total} icon={<Users size={18} />} tone="brand" hint="Fully onboarded drivers" loading={isLoading} />
      <StatCard label="Active" value={stats.active} icon={<CheckCircle2 size={18} />} tone="green" hint={pct(stats.active, stats.total)} loading={isLoading} />
      <StatCard label="Online now" value={stats.online} icon={<Radio size={18} />} tone="sky" hint={pct(stats.online, stats.total)} loading={isLoading} />
      <StatCard label="Suspended / blocked" value={stats.restricted} icon={<ShieldAlert size={18} />} tone="red" hint={pct(stats.restricted, stats.total)} loading={isLoading} />
      <StatCard label="Joined this week" value={stats.newThisWeek} icon={<UserPlus size={18} />} tone="amber" hint="Last 7 days" loading={isLoading} />
    </div>
  );
};

export default DriverStats;
