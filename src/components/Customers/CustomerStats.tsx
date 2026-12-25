import React from "react";
import { Car, Repeat, TriangleAlert, UserCheck, UserPlus, Users } from "lucide-react";
import type { RiderStats } from "../../api/riderListApi";
import { StatCard } from "../ui";

interface CustomerStatsProps {
  stats: RiderStats | null;
  loading: boolean;
  /** Opens the Needs attention view. */
  onOpenAttention?: () => void;
}

const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}% of riders` : undefined);
const n = (v?: number) => (v === undefined ? "—" : v.toLocaleString("en-IN"));

/** Whole-base numbers, from the server (not just the page on screen). */
const CustomerStats: React.FC<CustomerStatsProps> = ({ stats, loading, onOpenAttention }) => {
  const isLoading = loading && !stats;
  const total = stats?.total ?? 0;
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      <StatCard label="Total riders" value={n(stats?.total)} icon={<Users size={18} />} tone="brand" hint="Excludes deleted accounts" loading={isLoading} />
      <StatCard
        label="Active"
        value={n(stats?.active)}
        icon={<UserCheck size={18} />}
        tone="green"
        // The Restricted tab has the full count; the card that used to show it now shows Needs attention.
        hint={stats && ([pct(stats.active, total), stats.restricted ? `${n(stats.restricted)} restricted` : null].filter(Boolean).join(" · ") || undefined)}
        loading={isLoading}
      />
      <StatCard label="On a trip now" value={n(stats?.onTrip)} icon={<Car size={18} />} tone="sky" hint="Trip accepted and not yet ended" loading={isLoading} />
      <StatCard label="Rode in last 30 days" value={n(stats?.rodeLast30Days)} icon={<Repeat size={18} />} tone="green" hint={stats && pct(stats.rodeLast30Days, total)} loading={isLoading} />
      <StatCard label="Joined in last 30 days" value={n(stats?.newLast30Days)} icon={<UserPlus size={18} />} tone="amber" loading={isLoading} />
      <button
        type="button"
        onClick={onOpenAttention}
        className="text-left p-0 border-0 bg-transparent cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-brand-500"
        aria-label="Show riders who need attention"
      >
        <StatCard
          label="Needs attention"
          value={n(stats?.attention)}
          icon={<TriangleAlert size={18} />}
          tone={stats?.attention ? "amber" : "green"}
          hint="SOS, stuck trips, money, tickets"
          loading={isLoading}
        />
      </button>
    </div>
  );
};

export default CustomerStats;
