import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Avatar, Button, Dropdown, Tooltip, message } from "antd";
import type { MenuProps } from "antd";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  Copy,
  Expand,
  History,
  Navigation,
  PauseCircle,
  Phone,
  PhoneCall,
  PowerOff,
  Route,
  Siren,
  Star,
  Tag,
  Trash2,
  UserRound,
  Wallet,
  X,
  ShieldCheck,
} from "lucide-react";
import type { Customer } from "../../pages/Customers";
import { getRiderOverview } from "../../api/riderProfileApi";
import { useHasPermission } from "../../hooks/usePermission";
import { useAppSelector } from "../../store/hooks";
import { formatStatusLabel } from "../../utils/driverStatus";
import { getMediaUrl } from "../../utils/mediaUrl";
import CallHistory from "../Calls/CallHistory";
import RecordActivity from "../Activity/RecordActivity";
import RiderHistoryPanel from "../CustomerDetails/RiderHistoryPanel";
import { DeleteRiderModal, RiderStatusModal } from "../Customers/RiderStatusModal";
import { actionsFor, RIDER_ACTIONS, type RiderAction } from "../Customers/riderActions";
import { Badge, type Tone } from "../ui";
import CouponsTab from "./tabs/CouponsTab";
import OverviewTab from "./tabs/OverviewTab";
import RatingsTab from "./tabs/RatingsTab";
import SosTab from "./tabs/SosTab";
import TripsTab from "./tabs/TripsTab";
import WalletTab from "./tabs/WalletTab";
import { useInsight } from "./useInsight";
import { DRAWER_TABS, formatDate, inr, riderName, tripPath, type RiderProfileTab } from "./profileUtils";

interface Props {
  rider: Customer;
  variant: "drawer" | "page";
  tab: RiderProfileTab;
  onTabChange: (tab: RiderProfileTab) => void;
  /** Drawer: close button. Page: back button. */
  onClose: () => void;
  /** Drawer only: open the full profile page, at `tab` (default: the open one). */
  onExpand?: (tab?: RiderProfileTab) => void;
  /** After the account is deleted. */
  onDeleted: () => void;
}

const ACTION_ICON: Record<RiderAction, ReactNode> = {
  activate: <CheckCircle2 size={14} />,
  deactivate: <PowerOff size={14} />,
  suspend: <PauseCircle size={14} />,
  block: <Ban size={14} />,
};

const STATUS_TONE: Record<string, Tone> = { active: "green", blocked: "red", suspended: "amber", inactive: "gray", pending_verification: "sky" };

/** The rider's profile: header, quick facts, actions and tabs. Rendered in the drawer and on /riders/:id. */
const RiderProfileView = ({ rider, variant, tab, onTabChange, onClose, onExpand, onDeleted }: Props) => {
  const isSuperAdmin = useAppSelector((s) => s.auth.role) === "super_admin";
  const canUpdate = useHasPermission("customers", "update") || isSuperAdmin;
  const canDelete = useHasPermission("customers", "delete") || isSuperAdmin;
  const canSeeCalls = useHasPermission("support_tickets", "read");
  const canSeeActivity = useHasPermission("audit", "read");
  const canSeeTrips = useHasPermission("trips", "read");
  const [action, setAction] = useState<RiderAction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const overview = useInsight(rider.id, (signal) => getRiderOverview(rider.id, signal));

  const page = variant === "page";
  const name = riderName(rider);
  const status = String(rider.status || "").toLowerCase();
  const restricted = status === "blocked" || status === "suspended" || status === "inactive";
  const pic = getMediaUrl(rider.profile_url || undefined);
  const target = { id: rider.id, name: rider.full_name || "this rider" };

  const menu: MenuProps["items"] = [
    ...(rider.phone_number
      ? [
          { key: "call", icon: <Phone size={14} />, label: `Call ${rider.phone_number}`, onClick: () => (window.location.href = `tel:${rider.phone_number}`) },
          {
            key: "copy",
            icon: <Copy size={14} />,
            label: "Copy phone number",
            onClick: () => {
              navigator.clipboard.writeText(rider.phone_number);
              message.success("Phone number copied");
            },
          },
        ]
      : []),
    ...(canUpdate
      ? [
          { type: "divider" as const },
          ...actionsFor(rider.status).map((a) => ({
            key: a,
            icon: ACTION_ICON[a],
            label: `${RIDER_ACTIONS[a].title} rider`,
            danger: a === "block",
            style: a === "suspend" ? { color: "#d97706" } : undefined,
            onClick: () => setAction(a),
          })),
        ]
      : []),
    ...(canDelete
      ? [{ type: "divider" as const }, { key: "delete", icon: <Trash2 size={14} />, label: "Delete account", danger: true, onClick: () => setDeleting(true) }]
      : []),
  ];
  // No divider at the very top.
  while (menu.length && (menu[0] as { type?: string }).type === "divider") menu.shift();

  const o = overview.data;
  const all: { key: RiderProfileTab; label: string; icon: ReactNode; count?: number; alert?: boolean; content: () => ReactNode }[] = [
    {
      key: "overview",
      label: "Overview",
      icon: <UserRound size={15} />,
      content: () => <OverviewTab rider={rider} overview={o} onOpenTab={openTab} />,
    },
    { key: "trips", label: "Trips", icon: <Route size={15} />, content: () => <TripsTab riderId={rider.id} /> },
    { key: "wallet", label: page ? "Wallet & refunds" : "Wallet", icon: <Wallet size={15} />, alert: !!o?.outstanding_paise, content: () => <WalletTab riderId={rider.id} /> },
    { key: "coupons", label: "Coupons & referrals", icon: <Tag size={15} />, content: () => <CouponsTab riderId={rider.id} /> },
    { key: "ratings", label: "Ratings & complaints", icon: <Star size={15} />, count: o?.open_tickets, content: () => <RatingsTab riderId={rider.id} /> },
    { key: "sos", label: "SOS", icon: <Siren size={15} />, count: o?.open_sos, content: () => <SosTab riderId={rider.id} /> },
    ...(canSeeCalls
      ? [{ key: "calls" as const, label: "Calls", icon: <PhoneCall size={15} />, content: () => <CallHistory party="user" personId={rider.id} phone={rider.phone_number} /> }]
      : []),
    { key: "history", label: page ? "History & notes" : "Notes & history", icon: <History size={15} />, content: () => <RiderHistoryPanel key={rider.id} riderId={rider.id} /> },
    ...(canSeeActivity
      ? [{ key: "activity" as const, label: "Admin activity", icon: <ShieldCheck size={15} />, content: () => <RecordActivity key={rider.id} entityType="rider" entityId={rider.id} noun="rider" /> }]
      : []),
  ];
  const tabs = page ? all : all.filter((t) => DRAWER_TABS.includes(t.key));
  const current = tabs.find((t) => t.key === tab) || tabs[0];
  // The drawer lacks some tabs: links to them open the full profile there.
  function openTab(t: RiderProfileTab) {
    if (tabs.some((x) => x.key === t)) onTabChange(t);
    else onExpand?.(t);
  }

  const facts = [
    { label: "Trips", value: Number(rider.completed_trips ?? rider.total_trips ?? 0).toLocaleString("en-IN") },
    { label: "Cancel rate", value: rider.cancel_rate === null || rider.cancel_rate === undefined ? "—" : `${Math.round(rider.cancel_rate * 100)}%` },
    {
      label: "Rating",
      value: rider.rating ? (
        <span className="inline-flex items-center gap-1">
          <Star size={13} className="fill-amber-400 text-amber-400" />
          {Number(rider.rating).toFixed(1)}
        </span>
      ) : (
        "—"
      ),
    },
    { label: "Spent", value: inr(Math.round(Number(rider.total_spent || 0))) },
    { label: "Wallet", value: inr(rider.wallet_balance, 2) },
    { label: "Joined", value: formatDate(rider.created_at, "MMM YYYY") || "—" },
  ];

  const header = (
    <div className={`shrink-0 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 ${page ? "rounded-xl border mx-6 mt-5" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-5">
        <div className="flex items-center gap-4 min-w-0">
          {page && <Button type="text" aria-label="Back to riders" icon={<ArrowLeft size={18} />} onClick={onClose} />}
          <Avatar
            size={page ? 60 : 56}
            src={pic || undefined}
            className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 !text-[20px] font-semibold shrink-0"
          >
            {name.charAt(0).toUpperCase()}
          </Avatar>
          <div className="min-w-0">
            {page ? (
              <h1 className="!m-0 text-[20px] leading-7 font-bold text-gray-900 dark:text-gray-50 truncate">{name}</h1>
            ) : (
              <h2 className="!m-0 text-[20px] leading-7 font-bold text-gray-900 dark:text-gray-50 truncate">{name}</h2>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {rider.user_code && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(rider.user_code || "");
                    message.success("Rider ID copied");
                  }}
                  className="inline-flex items-center gap-1 p-0 border-0 bg-transparent cursor-pointer text-[12px] font-mono text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-300"
                  title="Copy rider ID"
                >
                  {rider.user_code}
                  <Copy size={11} />
                </button>
              )}
              <Badge tone={STATUS_TONE[status] || "gray"} dot>
                {formatStatusLabel(rider.status)}
              </Badge>
              {rider.on_trip &&
                (canSeeTrips && rider.current_trip_id ? (
                  <Link to={tripPath(rider.current_trip_id)} title={rider.current_trip_code || undefined}>
                    <Badge tone="sky">
                      <Navigation size={11} /> On a trip
                    </Badge>
                  </Link>
                ) : (
                  <Badge tone="sky">
                    <Navigation size={11} /> On a trip
                  </Badge>
                ))}
              {page && rider.phone_number && <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">{rider.phone_number}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {menu.length > 0 && (
            <Dropdown menu={{ items: menu }} trigger={["click"]} placement="bottomRight">
              <Button>
                <span className="inline-flex items-center gap-1.5">
                  Actions <ChevronDown size={14} />
                </span>
              </Button>
            </Dropdown>
          )}
          {onExpand && (
            <Tooltip title="Open full profile">
              <Button type="text" aria-label="Open full profile" icon={<Expand size={16} />} onClick={() => onExpand()} />
            </Tooltip>
          )}
          {!page && <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />}
        </div>
      </div>

      <div
        className={`flex flex-wrap gap-px mx-6 mt-4 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-100 dark:bg-gray-800 ${page ? "max-w-3xl" : ""}`}
      >
        {facts.map((f) => (
          <div key={f.label} className="flex-1 basis-24 min-w-0 bg-white dark:bg-gray-900 px-3 py-2">
            <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">{f.label}</p>
            <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 tabular-nums truncate">{f.value}</p>
          </div>
        ))}
      </div>

      <nav role="tablist" aria-label="Rider profile" className="flex gap-1 px-4 mt-3 overflow-x-auto">
        {tabs.map((t) => {
          const active = current.key === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onTabChange(t.key)}
              className={`relative inline-flex items-center gap-1.5 px-3 h-10 text-[13px] font-medium border-0 bg-transparent cursor-pointer whitespace-nowrap transition-colors ${
                active ? "text-brand-700 dark:text-brand-300" : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
              }`}
            >
              {t.icon}
              {t.label}
              {t.alert && <span aria-label="Needs attention" className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
              {!!t.count && (
                <span className="text-[10px] font-semibold px-1.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">{t.count}</span>
              )}
              {active && <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-brand-600 dark:bg-brand-300" />}
            </button>
          );
        })}
      </nav>
    </div>
  );

  const banner = restricted && (
    <div
      className={`mb-4 rounded-xl border px-4 py-3 flex items-start gap-3 text-[13px] ${status === "blocked" ? "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/25 dark:text-rose-300" : "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/25 dark:text-amber-300"}`}
    >
      <span className="mt-0.5 shrink-0">{status === "blocked" ? <Ban size={16} /> : status === "inactive" ? <PowerOff size={16} /> : <PauseCircle size={16} />}</span>
      <div className="min-w-0">
        <p className="m-0 font-semibold">
          This rider is {status === "inactive" ? "deactivated" : status} and can't book rides.
        </p>
        <p className="m-0 mt-0.5 text-[12px] opacity-90 break-words">
          {rider.status_note ? `Reason shown to them: ${rider.status_note}` : "No reason was recorded."}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {header}
      <div className={page ? "px-6 py-5" : "flex-1 overflow-y-auto custom-scrollbar bg-[#f6f7f9] dark:bg-[#0b1120] px-6 py-5"}>
        {banner}
        <div key={current.key} role="tabpanel" className="animate-in fade-in duration-200">
          {current.content()}
        </div>
      </div>

      <RiderStatusModal open={Boolean(action)} action={action} riders={[target]} onClose={() => setAction(null)} />
      {deleting && <DeleteRiderModal rider={target} onClose={() => setDeleting(false)} onDeleted={onDeleted} />}
    </>
  );
};

export default RiderProfileView;
