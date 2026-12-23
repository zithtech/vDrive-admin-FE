import React, { useMemo } from "react";
import { Users, UserCheck, UserPlus, ShieldAlert } from "lucide-react";
import dayjs from "dayjs";
import type { Customer } from "../../pages/Customers";
import { StatCard } from "../ui";

interface CustomerStatsProps {
  customers: Customer[];
  loading: boolean;
}

const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}% of riders` : "—");

const CustomerStats: React.FC<CustomerStatsProps> = ({ customers, loading }) => {
  const stats = useMemo(() => {
    const monthAgo = dayjs().subtract(30, "day");
    return {
      total: customers.length,
      active: customers.filter((c) => c.status === "active").length,
      restricted: customers.filter((c) => c.status === "suspended" || c.status === "blocked").length,
      newThisMonth: customers.filter((c) => c.created_at && dayjs(c.created_at).isAfter(monthAgo)).length,
    };
  }, [customers]);
  const isLoading = loading && customers.length === 0;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <StatCard label="Total riders" value={stats.total.toLocaleString("en-IN")} icon={<Users size={18} />} tone="brand" loading={isLoading} />
      <StatCard label="Active" value={stats.active.toLocaleString("en-IN")} icon={<UserCheck size={18} />} tone="green" hint={pct(stats.active, stats.total)} loading={isLoading} />
      <StatCard label="Joined in last 30 days" value={stats.newThisMonth.toLocaleString("en-IN")} icon={<UserPlus size={18} />} tone="amber" loading={isLoading} />
      <StatCard label="Suspended / blocked" value={stats.restricted.toLocaleString("en-IN")} icon={<ShieldAlert size={18} />} tone="red" hint={pct(stats.restricted, stats.total)} loading={isLoading} />
    </div>
  );
};

export default CustomerStats;
