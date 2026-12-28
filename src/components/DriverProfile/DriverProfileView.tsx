import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Button, Dropdown, Image, Input, Modal, Tooltip, message } from "antd";
import type { MenuProps } from "antd";
import dayjs from "dayjs";
import {
  ArrowLeft,
  Ban,
  BarChart3,
  ChevronDown,
  CircleCheck,
  CirclePause,
  CircleX,
  Clock,
  Copy,
  Expand,
  Eye,
  FileText,
  History,
  MapPinned,
  PauseCircle,
  Phone,
  PhoneCall,
  PowerOff,
  Route,
  Siren,
  Star,
  UserRound,
  Wallet,
  X,
  ShieldCheck,
} from "lucide-react";
import type { Driver } from "../../store/slices/driverSlice";
import { updateDriverStatus, verifyDriverAccount } from "../../store/slices/driverSlice";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { getDriverCompliance } from "../../api/driverProfileApi";
import { actionable, issueText, SEVERITY_TONE, worstSeverity, type ComplianceIssue } from "../../utils/compliance";
import ComplianceCard from "./ComplianceCard";
import { useHasPermission } from "../../hooks/usePermission";
import { getDriverVerificationSummary } from "../../utils/driverOnboarding";
import { DRIVER_STATUS_TONE, formatStatusLabel, isDriverOnline } from "../../utils/driverStatus";
import { getMediaUrl } from "../../utils/mediaUrl";
import { capitalize } from "../../utilities/capitalize";
import CallHistory from "../Calls/CallHistory";
import RecordActivity from "../Activity/RecordActivity";
import DriverHistoryPanel from "../DriverDetails/DriverHistoryPanel";
import { ForceOfflineModal, StatusChangeModal, type StatusAction } from "../Drivers/StatusChangeModal";
import { Badge } from "../ui";
import DocumentsTab from "./tabs/DocumentsTab";
import OverviewTab from "./tabs/OverviewTab";
import PerformanceTab from "./tabs/PerformanceTab";
import RatingsTab from "./tabs/RatingsTab";
import SosTab from "./tabs/SosTab";
import TripsTab from "./tabs/TripsTab";
import WalletTab from "./tabs/WalletTab";
import { useDriverRideWallet } from "./useDriverRideWallet";
import { driverIdOf, formatDate, fullNameOf, errText, inr, pendingDocCountOf, type ProfileTab } from "./profileUtils";

interface Props {
  driver: Driver;
  variant: "drawer" | "page";
  tab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  /** Drawer: close button. Page: back button. */
  onClose: () => void;
  /** Drawer only: open the full profile page. */
  onExpand?: () => void;
}

const isApplicant = (d: Driver) =>
  d.status === "pending" ||
  d.status === "pending_verification" ||
  d.onboarding_status === "DOCS_SUBMITTED" ||
  d.onboarding_status === "DOCS_REJECTED";

/** The driver's profile: header, quick facts, actions and tabs. Rendered in the drawer and on /drivers/:id. */
const DriverProfileView = ({ driver, variant, tab, onTabChange, onClose, onExpand }: Props) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const canUpdate = useHasPermission("drivers", "update");
  const canSeeCalls = useHasPermission("support_tickets", "read");
  const canSeeActivity = useHasPermission("audit", "read");
  const wallet = useDriverRideWallet(driver);
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);
  const fleetVersion = useAppSelector((s) => s.drivers.fleetVersion);
  const [compliance, setCompliance] = useState<ComplianceIssue[] | null>(null);
  const [complianceLoading, setComplianceLoading] = useState(true);

  const page = variant === "page";
  const id = driverIdOf(driver);

  // Reloads after any status, profile or document change made in this app (expiry dates included).
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setComplianceLoading(true);
    getDriverCompliance(id)
      .then((issues) => {
        if (alive) setCompliance(issues);
      })
      .catch(() => {
        if (alive) setCompliance(null);
      })
      .finally(() => {
        if (alive) setComplianceLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id, fleetVersion]);
  const toFix = actionable(compliance);
  const worst = worstSeverity(toFix);
  const name = fullNameOf(driver);
  const displayId = driver.t2driver || id;
  const status = String(driver.status || "").toLowerCase();
  const online = isDriverOnline(driver) || driver.online_now === true;
  const applicant = isApplicant(driver);
  const restricted = status === "blocked" || status === "suspended";
  const totalTrips = driver.total_trips ?? driver.performance?.total_trips ?? 0;
  const pic = getMediaUrl(driver.profilePicUrl || driver.profile_pic_url);
  const target = { id, name };

  const approve = () => {
    const summary = getDriverVerificationSummary(driver);
    Modal.confirm({
      title: summary.allStagesVerified ? "Activate driver account" : "Approve driver documents",
      content: summary.allStagesVerified
        ? "All verification stages (Documents, Video KYC, and Driving Test) are complete. Activate this driver account?"
        : "This verifies all documents and keeps the driver in onboarding until Video KYC and the Driving Test are done. Continue?",
      onOk: async () => {
        try {
          const updated = await dispatch(verifyDriverAccount(id)).unwrap();
          message.success(
            updated?.status === "active"
              ? "Driver account approved and activated"
              : "Documents approved. Video KYC and Driving Test remain required before activation.",
          );
        } catch (err) {
          message.error(errText(err, "Failed to approve account"));
        }
      },
    });
  };

  const rejectProfile = async () => {
    setBusy(true);
    try {
      await dispatch(updateDriverStatus({ driver_id: id, status: "rejected", status_reason: rejectReason.trim() })).unwrap();
      message.success("Driver profile rejected");
      setRejectOpen(false);
      setRejectReason("");
    } catch (err) {
      message.error(errText(err, "Failed to reject driver"));
    } finally {
      setBusy(false);
    }
  };

  const menu: MenuProps["items"] = (() => {
    const items: MenuProps["items"] = [
      ...(driver.phone_number ? [{ key: "call", icon: <Phone size={14} />, label: `Call ${driver.phone_number}` }] : []),
      ...(online ? [{ key: "live", icon: <MapPinned size={14} />, label: "View on live map" }] : []),
    ];
    if (!canUpdate) return items;
    const manage: MenuProps["items"] = [];
    if (applicant) {
      manage.push({ key: "approve", icon: <CircleCheck size={14} />, label: "Approve driver", className: "text-emerald-600!" });
      manage.push({ key: "reject", icon: <CircleX size={14} />, label: "Reject profile", danger: true });
    } else {
      if (online) manage.push({ key: "offline", icon: <PowerOff size={14} />, label: "Take offline" });
      if (status !== "active") manage.push({ key: "activate", icon: <CircleCheck size={14} />, label: "Activate", className: "text-emerald-600!" });
      if (status === "active") manage.push({ key: "deactivate", icon: <CirclePause size={14} />, label: "Deactivate" });
      if (status !== "suspended" && status !== "blocked")
        manage.push({ key: "suspend", icon: <Clock size={14} />, label: "Suspend", className: "text-amber-600!" });
      if (status !== "blocked") manage.push({ key: "block", icon: <Ban size={14} />, label: "Block", danger: true });
    }
    return manage.length ? [...items, ...(items.length ? [{ type: "divider" as const }] : []), ...manage] : items;
  })();

  const onMenu: MenuProps["onClick"] = ({ key }) => {
    if (key === "call") window.location.href = `tel:${driver.phone_number}`;
    else if (key === "live") navigate(`/live-tracking?driver=${encodeURIComponent(id)}`);
    else if (key === "offline") setOfflineOpen(true);
    else if (key === "approve") approve();
    else if (key === "reject") {
      setRejectReason("");
      setRejectOpen(true);
    } else setStatusAction(key as StatusAction);
  };

  const tabs: { key: ProfileTab; label: string; icon: ReactNode; count?: number; content: () => ReactNode }[] = [
    { key: "overview", label: "Overview", icon: <UserRound size={15} />, content: () => (
        <OverviewTab
          driver={driver}
          showLive={page && !applicant}
          top={<ComplianceCard issues={compliance} loading={complianceLoading} tabs={tabs.map((t) => t.key)} onOpenTab={onTabChange} />}
        />
      ),
    },
    { key: "documents", label: "Documents", icon: <FileText size={15} />, count: compliance ? toFix.filter((i) => i.code.startsWith("DOC_")).length : pendingDocCountOf(driver),
      content: () => <DocumentsTab driver={driver} />,
    },
    { key: "performance", label: "Performance", icon: <BarChart3 size={15} />, content: () => <PerformanceTab driver={driver} /> },
    { key: "trips", label: "Trips", icon: <Route size={15} />, content: () => <TripsTab driver={driver} /> },
    { key: "wallet", label: page ? "Earnings & wallet" : "Wallet", icon: <Wallet size={15} />, content: () => <WalletTab driver={driver} wallet={wallet} /> },
    // The drawer is a quick look; ratings and SOS live on the full page.
    ...(page
      ? [
          { key: "ratings" as const, label: "Ratings & complaints", icon: <Star size={15} />, content: () => <RatingsTab driverId={id} /> },
          { key: "sos" as const, label: "SOS", icon: <Siren size={15} />, content: () => <SosTab driverId={id} /> },
        ]
      : []),
    ...(canSeeCalls
      ? [{ key: "calls" as const, label: "Calls", icon: <PhoneCall size={15} />, content: () => <CallHistory party="driver" personId={id} phone={driver.phone_number} /> }]
      : []),
    {
      key: "history",
      label: page ? "History & notes" : "History",
      icon: <History size={15} />,
      content: () => <DriverHistoryPanel key={id} driverId={id} />,
    },
    ...(page && canSeeActivity
      ? [{ key: "activity" as const, label: "Admin activity", icon: <ShieldCheck size={15} />, content: () => <RecordActivity key={id} entityType="driver" entityId={id} noun="driver" /> }]
      : []),
  ];
  const current = tabs.find((t) => t.key === tab) || tabs[0];

  const facts = [
    {
      label: "Rating",
      value: (
        <span className="inline-flex items-center gap-1">
          <Star size={13} className="fill-amber-400 text-amber-400" />
          {Number(driver.rating || 0) > 0 ? Number(driver.rating).toFixed(1) : "New"}
        </span>
      ),
    },
    { label: "Trips", value: Number(totalTrips).toLocaleString("en-IN") },
    { label: "Earnings", value: inr(driver.payments?.total_earnings) },
    { label: "Ride wallet", value: inr(wallet.summary.available_balance) },
    { label: "Joined", value: formatDate(driver.created_at, "MMM YYYY") || "—" },
  ];

  const header = (
    <div className={`shrink-0 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 ${page ? "rounded-xl border mx-6 mt-5" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-5">
        <div className="flex items-center gap-4 min-w-0">
          {page && <Button type="text" aria-label="Back to drivers" icon={<ArrowLeft size={18} />} onClick={onClose} />}
          <div className="relative shrink-0">
            {pic ? (
              <Image
                width={60}
                height={60}
                src={pic}
                rootClassName="rounded-full overflow-hidden"
                style={{ objectFit: "cover", borderRadius: "50%" }}
                preview={{ mask: <Eye size={16} /> }}
              />
            ) : (
              <Avatar size={60} className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 !text-[22px] font-semibold">
                {name.charAt(0).toUpperCase()}
              </Avatar>
            )}
            <span
              className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full ring-2 ring-white dark:ring-gray-900 ${online ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"}`}
            />
          </div>
          <div className="min-w-0">
            {page ? (
              <h1 className="!m-0 text-[20px] leading-7 font-bold text-gray-900 dark:text-gray-50 truncate">{name}</h1>
            ) : (
              <h2 className="!m-0 text-[20px] leading-7 font-bold text-gray-900 dark:text-gray-50 truncate">{name}</h2>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {displayId && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(displayId);
                    message.success("Driver ID copied");
                  }}
                  className="inline-flex items-center gap-1 p-0 border-0 bg-transparent cursor-pointer text-[12px] font-mono text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-300"
                  title="Copy driver ID"
                >
                  {displayId}
                  <Copy size={11} />
                </button>
              )}
              <Badge tone={DRIVER_STATUS_TONE[status] || "gray"} dot>
                {formatStatusLabel(driver.status)}
              </Badge>
              <Badge tone={online ? "green" : "gray"}>{online ? "Online" : "Offline"}</Badge>
              <Badge tone="brand">{capitalize(driver.role || "normal")}</Badge>
              {worst && (
                <Tooltip
                  title={
                    <ul className="m-0 pl-4 text-[12px]">
                      {toFix.slice(0, 6).map((i, k) => (
                        <li key={k}>{issueText(i)}</li>
                      ))}
                    </ul>
                  }
                >
                  <button type="button" className="p-0 border-0 bg-transparent cursor-pointer" onClick={() => onTabChange("overview")}>
                    <Badge tone={SEVERITY_TONE[worst]} dot>
                      {toFix.length} issue{toFix.length === 1 ? "" : "s"}
                    </Badge>
                  </button>
                </Tooltip>
              )}
              {page && driver.phone_number && <span className="text-[12px] text-gray-500 dark:text-gray-400">{driver.phone_number}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {menu && menu.length > 0 && (
            <Dropdown menu={{ items: menu, onClick: onMenu }} trigger={["click"]} placement="bottomRight">
              <Button>
                <span className="inline-flex items-center gap-1.5">
                  Actions <ChevronDown size={14} />
                </span>
              </Button>
            </Dropdown>
          )}
          {onExpand && (
            <Tooltip title="Open full profile">
              <Button type="text" aria-label="Open full profile" icon={<Expand size={16} />} onClick={onExpand} />
            </Tooltip>
          )}
          {!page && <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />}
        </div>
      </div>

      <div
        className={`flex flex-wrap gap-px mx-6 mt-4 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-100 dark:bg-gray-800 ${page ? "max-w-3xl" : ""}`}
      >
        {facts.map((f) => (
          <div key={f.label} className="flex-1 basis-28 min-w-0 bg-white dark:bg-gray-900 px-3 py-2">
            <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">{f.label}</p>
            <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 tabular-nums truncate">{f.value}</p>
          </div>
        ))}
      </div>

      <nav role="tablist" aria-label="Driver profile" className="flex gap-1 px-4 mt-3 overflow-x-auto">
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
              {!!t.count && (
                <span className="text-[10px] font-semibold px-1.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                  {t.count}
                </span>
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
      className={`mb-4 rounded-xl border px-4 py-3 flex gap-3 ${status === "blocked" ? "bg-rose-50 border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/25" : "bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/25"}`}
    >
      <span className={status === "blocked" ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"}>
        {status === "blocked" ? <Ban size={18} /> : <PauseCircle size={18} />}
      </span>
      <div className="min-w-0">
        <p className={`m-0 text-[13px] font-semibold ${status === "blocked" ? "text-rose-800 dark:text-rose-300" : "text-amber-800 dark:text-amber-300"}`}>
          Account {status}
          {driver.status_updated_at && <span className="font-normal opacity-75"> · {dayjs(driver.status_updated_at).format("DD MMM YYYY, h:mm A")}</span>}
        </p>
        <p className={`m-0 mt-0.5 text-[13px] ${status === "blocked" ? "text-rose-700 dark:text-rose-300/90" : "text-amber-700 dark:text-amber-300/90"}`}>
          {driver.status_reason || "No reason was recorded."}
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

      <StatusChangeModal open={!!statusAction} action={statusAction} drivers={[target]} onClose={() => setStatusAction(null)} />
      <ForceOfflineModal driver={offlineOpen ? target : null} onClose={() => setOfflineOpen(false)} />
      <Modal
        open={rejectOpen}
        title={`Reject ${name}'s profile`}
        onCancel={() => setRejectOpen(false)}
        onOk={rejectProfile}
        okText="Reject profile"
        okButtonProps={{ danger: true, disabled: rejectReason.trim().length < 3, loading: busy }}
        destroyOnHidden
        className="vd-modal"
      >
        <p className="m-0 mb-3 text-[13px] text-gray-500 dark:text-gray-400">The driver is notified with this reason.</p>
        <Input.TextArea
          rows={3}
          maxLength={500}
          showCount
          placeholder="Why is this profile being rejected?"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </Modal>
    </>
  );
};

export default DriverProfileView;
