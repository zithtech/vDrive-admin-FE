import React from "react";
import { KeySquare, ShieldCheck, UserCheck, UserPlus } from "lucide-react";
import dayjs from "dayjs";
import type { AdminUser } from "../../store/slices/adminSlice";
import { StatCard } from "../ui";

interface AdminStatsProps {
  admins: AdminUser[];
  loading: boolean;
}

const AdminStats: React.FC<AdminStatsProps> = ({ admins, loading }) => {
  const total = admins.length;
  const superAdmins = admins.filter((a) => a.role === "super_admin").length;
  const others = total - superAdmins;
  const since = dayjs().subtract(30, "day");
  const recent = admins.filter((a) => dayjs(a.created_at).isAfter(since)).length;
  const withoutPhone = admins.filter((a) => !a.contact).length;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
      <StatCard label="Total admins" value={total} icon={<ShieldCheck size={18} />} tone="brand" loading={loading} hint="Can sign in to this console" />
      <StatCard
        label="Super admins"
        value={superAdmins}
        icon={<KeySquare size={18} />}
        tone="brand"
        loading={loading}
        hint={superAdmins === 1 ? "Only one — consider a backup" : "Full access, can edit roles"}
      />
      <StatCard label="Role-based admins" value={others} icon={<UserCheck size={18} />} tone="sky" loading={loading} hint="Access set by their role" />
      <StatCard
        label="Added in last 30 days"
        value={recent}
        icon={<UserPlus size={18} />}
        tone="gray"
        loading={loading}
        hint={withoutPhone ? `${withoutPhone} without a phone number` : "Everyone has a phone number"}
      />
    </div>
  );
};

export default AdminStats;
