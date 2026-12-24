import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, FileCheck2, LifeBuoy, ShieldCheck, Wifi } from "lucide-react";
import axiosIns from "../../api/axios";
import { useHasPermission } from "../../hooks/usePermission";
import type { Tone } from "../ui";

interface BottomActionRowProps {
  stats: { activeDrivers?: number; totalDrivers?: number; onboardingPending?: number; loading?: boolean };
}

const TONE: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
  green: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
  red: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
  gray: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300",
  sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
};

interface ActionTileProps {
  label: string;
  value: React.ReactNode;
  hint: React.ReactNode;
  icon: React.ReactNode;
  tone: Tone;
  onClick?: () => void;
  footer?: React.ReactNode;
}

const ActionTile = ({ label, value, hint, icon, tone, onClick, footer }: ActionTileProps) => (
  <button
    type="button"
    onClick={onClick}
    disabled={!onClick}
    className="group vd-card w-full text-left p-4 flex items-start gap-3 cursor-pointer disabled:cursor-default hover:border-gray-300 dark:hover:border-white/20 transition-colors"
  >
    <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${TONE[tone]}`}>{icon}</span>
    <span className="flex-1 min-w-0">
      <span className="block text-[12px] text-gray-500 dark:text-gray-400">{label}</span>
      <span className="block text-[20px] font-semibold text-gray-900 dark:text-gray-50 tabular-nums leading-tight mt-0.5">{value}</span>
      <span className="block text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{hint}</span>
      {footer}
    </span>
    {onClick && <ChevronRight size={16} className="text-gray-300 group-hover:text-gray-500 dark:text-gray-600 dark:group-hover:text-gray-400 mt-1 transition-colors" />}
  </button>
);

const BottomActionRow: React.FC<BottomActionRowProps> = ({ stats }) => {
  const navigate = useNavigate();
  const canReadTickets = useHasPermission("support_tickets", "read");
  const canReadTrips = useHasPermission("trips", "read");
  const [openTickets, setOpenTickets] = useState<number | null>(null);
  const [pendingVerifications, setPendingVerifications] = useState<number | null>(null);

  useEffect(() => {
    if (!canReadTickets) return;
    axiosIns
      .get("/api/support-management/tickets", { silent: true } as any)
      .then(({ data }) => {
        const tickets = data?.data?.tickets;
        if (Array.isArray(tickets)) setOpenTickets(tickets.filter((t: any) => t.status === "open").length);
      })
      .catch(() => setOpenTickets(null));
  }, [canReadTickets]);

  useEffect(() => {
    if (!canReadTrips) return;
    axiosIns
      .get("/api/trip-verification/pending", { silent: true } as any)
      .then(({ data }) => {
        if (data?.success) setPendingVerifications(data.data?.length || 0);
      })
      .catch(() => setPendingVerifications(null));
  }, [canReadTrips]);

  const loading = stats?.loading;
  const active = stats?.activeDrivers ?? 0;
  const total = stats?.totalDrivers ?? 0;
  const pct = total > 0 ? Math.round((active / total) * 100) : 0;
  const show = (n: number | null | undefined) => (loading || n === null || n === undefined ? "—" : n.toLocaleString("en-IN"));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <ActionTile
        label="Drivers online"
        value={loading ? "—" : <>{active.toLocaleString("en-IN")}<span className="text-[13px] font-normal text-gray-400"> / {total.toLocaleString("en-IN")}</span></>}
        hint={`${pct}% of fleet`}
        icon={<Wifi size={16} />}
        tone="green"
        onClick={() => navigate("/drivers")}
        footer={
          <span className="block h-1 mt-2 rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden">
            <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
          </span>
        }
      />
      <ActionTile
        label="Pending onboarding"
        value={show(stats?.onboardingPending)}
        hint="Driver applications to review"
        icon={<FileCheck2 size={16} />}
        tone="amber"
        onClick={() => navigate("/driver-applications")}
      />
      {canReadTrips && (
        <ActionTile
          label="Trips to verify"
          value={show(pendingVerifications)}
          hint="Awaiting verification"
          icon={<ShieldCheck size={16} />}
          tone="brand"
          onClick={() => navigate("/trip-verifications")}
        />
      )}
      {canReadTickets && (
        <ActionTile
          label="Open support tickets"
          value={show(openTickets)}
          hint="Need a response"
          icon={<LifeBuoy size={16} />}
          tone="red"
          onClick={() => navigate("/support-tickets")}
        />
      )}
    </div>
  );
};

export default BottomActionRow;
