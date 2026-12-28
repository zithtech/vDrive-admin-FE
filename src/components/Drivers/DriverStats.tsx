import React from "react";
import { Users, CheckCircle2, Radio, ShieldAlert, UserPlus, FileWarning } from "lucide-react";
import { StatCard } from "../ui";
import type { FleetStats } from "../../api/driverFleetApi";

interface DriverStatsProps {
  /** Whole-fleet numbers from the server; null until loaded or if the request failed. */
  stats: FleetStats | null;
  loading?: boolean;
  /** Opens the Needs attention view. */
  onOpenAttention?: () => void;
}

const pct = (part: number | null | undefined, total: number | undefined) =>
  part != null && total ? `${Math.round((part / total) * 100)}% of fleet` : "—";

const show = (n: number | null | undefined) => (n == null ? "—" : n);

const DriverStats: React.FC<DriverStatsProps> = ({ stats, loading, onOpenAttention }) => {
  const isLoading = loading && !stats;

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      <StatCard label="Fleet size" value={show(stats?.total)} icon={<Users size={18} />} tone="brand" hint="Fully onboarded drivers" loading={isLoading} />
      <StatCard label="Active" value={show(stats?.active)} icon={<CheckCircle2 size={18} />} tone="green" hint={pct(stats?.active, stats?.total)} loading={isLoading} />
      <StatCard
        label="Online now"
        value={show(stats?.online)}
        icon={<Radio size={18} />}
        tone="sky"
        hint={stats && stats.online == null ? "Live status unavailable" : pct(stats?.online, stats?.total)}
        loading={isLoading}
      />
      <StatCard label="Suspended / blocked" value={show(stats?.restricted)} icon={<ShieldAlert size={18} />} tone="red" hint={pct(stats?.restricted, stats?.total)} loading={isLoading} />
      <button
        type="button"
        onClick={onOpenAttention}
        className="text-left p-0 border-0 bg-transparent cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-brand-500"
        aria-label="Show drivers who need attention"
      >
        <StatCard
          label="Needs attention"
          value={show(stats?.attention)}
          icon={<FileWarning size={18} />}
          tone={stats?.attention ? "amber" : "green"}
          hint="Documents, SOS or rating"
          loading={isLoading}
        />
      </button>
      <StatCard label="Joined this week" value={show(stats?.newThisWeek)} icon={<UserPlus size={18} />} tone="amber" hint="Last 7 days" loading={isLoading} />
    </div>
  );
};

export default DriverStats;
