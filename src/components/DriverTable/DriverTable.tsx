// components/DriverTable/DriverTable.tsx
import { useRef, useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Table, Avatar, Tooltip, Button, Dropdown, message } from "antd";
import type { ColumnsType, TableProps } from "antd/es/table";
import type { SortOrder } from "antd/es/table/interface";
import type { Driver } from "../../store/slices/driverSlice";
import type { MenuProps } from "antd";
import {
  Ban,
  Check,
  CircleCheck,
  CirclePause,
  Clock,
  Copy,
  Eye,
  MapPinned,
  MoreHorizontal,
  Phone,
  PowerOff,
  RotateCcw,
  ShieldCheck,
  Star,
  Users,
  X,
  ShieldAlert,
} from "lucide-react";
import { ForceOfflineModal, StatusChangeModal, type StatusAction, type TargetDriver } from "../Drivers/StatusChangeModal";
import dayjs from "dayjs";

import DriverDetails, { getMediaUrl } from "../DriverDetails/DriverDetails";
import { actionable, issueText, worstSeverity } from "../../utils/compliance";
import { useGetHeight } from "../../utilities/customheightWidth";
import { useHasPermission } from "../../hooks/usePermission";
import { getSignupSourceBadge } from "../../utils/driverSource";
import { getDriverVerificationSummary, type VerificationStageState } from "../../utils/driverOnboarding";
import { isDriverOnline, DRIVER_STATUS_TONE, formatStatusLabel, getOnboardingStep } from "../../utils/driverStatus";
import { Badge, EmptyState, type Tone } from "../ui";
import { getDriverProfile, type LiveDriver } from "../../api/liveTrackingApi";
import type { FleetSort } from "../../api/driverFleetApi";
import { displayStatusOf, STATUS_META, shortId, timeAgo, type DisplayStatus } from "../LiveTracking/liveStatus";
import { ALWAYS_VISIBLE_COLUMNS } from "../Drivers/fleetColumns";
import { rowKeyOf } from "./rowKey";

/** Column key -> server sort key, for columns the server can sort by. */
const SERVER_SORT_KEYS: Record<string, FleetSort> = {
  driver: "name",
  status: "status",
  rating: "rating",
  earnings: "earnings",
  trips: "trips",
  wallet: "wallet",
  plan: "plan_expiry",
  city: "city",
  last_active: "last_active",
  joined: "joined",
};

const LIVE_SHORT: Record<DisplayStatus, string> = {
  AVAILABLE: "Available",
  ON_RIDE: "On ride",
  ARRIVING_PICKUP: "Arriving",
  STALE: "Stale GPS",
  UNAVAILABLE: "GPS off",
  NO_LOCATION: "No GPS yet",
};

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** "3 days ago" style text for older timestamps; live updates use timeAgo instead. */
const sinceText = (iso: string | null | undefined, now: number) => {
  if (!iso) return null;
  const t = dayjs(iso);
  if (!t.isValid()) return null;
  const min = Math.max(0, Math.round((now - t.valueOf()) / 60000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days} d ago`;
  return t.format("DD MMM YYYY");
};

const driverKey = (d: Driver) => String(d.driverId || d.driver_id || d.id || "");

interface DriverTableProps {
  data: Driver[];
  onViewDetails?: (driver: Driver) => void;
  currentPage?: number;
  pageSize?: number;
  onPageChange?: (page: number, size: number) => void;
  /** "applications" swaps fleet metrics (rating, earnings, duty) for onboarding progress. */
  variant?: "fleet" | "applications";
  /** When set, sorting happens on the server: columns show this sort and report changes. */
  serverSort?: {
    sort: FleetSort;
    order: "asc" | "desc";
    onChange: (sort: FleetSort, order: "asc" | "desc") => void;
  };
  /** Shown instead of the default "No drivers found" text. */
  emptyDescription?: string;
  /**
   * Live positions by driver id (from the live map feed). When the prop is passed, the table shows a
   * Live status column and colours the avatar dot by it. Null means the feed isn't connected yet:
   * the column then falls back to the server's online flag and last-active time.
   */
  live?: Map<string, LiveDriver> | null;
  /** Server-aligned clock for "updated 8s ago" text. */
  liveNow?: number;
  /** Optional columns to show, by key (see FLEET_COLUMNS). Omit to show every column. */
  visibleColumns?: readonly string[];
  /** Checkbox selection that survives paging. Keys are `rowKeyOf(driver)`. */
  selection?: {
    keys: string[];
    onChange: (keys: string[], rows: (Driver | undefined)[]) => void;
  };
}



const DriverTable = ({
  data,
  onViewDetails,
  currentPage,
  pageSize,
  onPageChange,
  variant = "fleet",
  serverSort,
  emptyDescription,
  live,
  liveNow,
  visibleColumns,
  selection,
}: DriverTableProps) => {
  const now = liveNow ?? Date.now();
  /** The live map's entry for a driver, if their app is connected. */
  const liveOf = (d: Driver) => (live ? live.get(String(d.id)) || live.get(driverKey(d)) : undefined);
  /** Online by the best source we have: the live feed, then the server's flag, then the old field. */
  const onlineOf = (d: Driver) => (live ? Boolean(liveOf(d)) || d.online_now === true : d.online_now ?? isDriverOnline(d));
  const isApplications = variant === "applications";
  const contentRef = useRef<HTMLDivElement>(null);
  const tableHeight = useGetHeight(contentRef);
  // The open driver. Kept as an object (not looked up in `data`) so the drawer stays open when the
  // driver isn't on the current page, e.g. a deep link, or a status change moved them out of the view.
  const [pickedDriver, setPickedDriver] = useState<Driver | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);


  const canUpdateDriver = useHasPermission("drivers", "update");
  const [statusChange, setStatusChange] = useState<{ action: StatusAction; driver: TargetDriver } | null>(null);
  const [offlineTarget, setOfflineTarget] = useState<TargetDriver | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Deep links from other screens: navigate("/drivers", { state: { openDriverDrawer: id } }).
  const deepLinkId: string | undefined = location.state?.openDriverDrawer
    ? String(location.state.openDriverDrawer)
    : undefined;
  useEffect(() => {
    if (!deepLinkId) return;
    // Clear the state so a refresh doesn't reopen it.
    window.history.replaceState({}, document.title);
    // The fleet list has a full profile page; only Applications still uses the drawer.
    if (!isApplications) {
      navigate(`/drivers/${encodeURIComponent(deepLinkId)}`, { replace: true });
      return;
    }
    const found = data.find((d) => driverKey(d) === deepLinkId || String(d.id) === deepLinkId);
    if (found) {
      setPickedDriver(found);
      setDrawerOpen(true);
      return;
    }
    // Not on this page: load the driver on their own.
    let cancelled = false;
    getDriverProfile(deepLinkId)
      .then((driver) => {
        if (cancelled) return;
        setPickedDriver(driver);
        setDrawerOpen(true);
      })
      .catch(() => !cancelled && message.error("Couldn't open that driver."));
    return () => {
      cancelled = true;
    };
    // Only react to a new deep link, not to every data change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkId]);

  // Prefer the row from `data` so the drawer shows fresh values after a reload.
  const selectedDriver = pickedDriver
    ? data.find((d) => driverKey(d) === driverKey(pickedDriver)) || pickedDriver
    : null;

  /** Fleet: open the profile page (Ctrl/⌘-click opens it in a new tab). Applications: the drawer. */
  const openDrawer = (driver: Driver, newTab = false) => {
    if (onViewDetails) {
      onViewDetails(driver);
      return;
    }
    if (driverKey(driver) && !isApplications) {
      const path = `/drivers/${encodeURIComponent(driver.t2driver || driverKey(driver))}`;
      if (newTab) window.open(path, "_blank", "noopener");
      else navigate(path);
    } else if (driverKey(driver)) {
      setPickedDriver(driver);
      setDrawerOpen(true);
    } else {
      message.error("Driver ID missing.");
    }
  };

  const targetOf = (d: Driver): TargetDriver => ({ id: driverKey(d), name: d.full_name || "this driver" });

  const handleMenuClick = (key: string, record: Driver) => {
    switch (key) {
      case "view":
        openDrawer(record);
        break;
      case "call":
        if (record.phone_number) window.location.href = `tel:${record.phone_number}`;
        break;
      case "live":
        navigate(`/live-tracking?driver=${encodeURIComponent(String(record.id || driverKey(record)))}`);
        break;
      case "offline":
        setOfflineTarget(targetOf(record));
        break;
      case "activate":
      case "deactivate":
      case "suspend":
      case "block":
        setStatusChange({ action: key, driver: targetOf(record) });
        break;
      default:
        break;
    }
  };

  /** Row menu: what an admin can do with this driver right now. */
  const menuFor = (record: Driver): MenuProps["items"] => {
    const status = String(record.status || "").toLowerCase();
    const online = onlineOf(record);
    const items: MenuProps["items"] = [
      { key: "view", icon: <Eye size={14} />, label: "View details" },
      ...(record.phone_number ? [{ key: "call", icon: <Phone size={14} />, label: `Call ${record.phone_number}` }] : []),
      ...(!isApplications && online ? [{ key: "live", icon: <MapPinned size={14} />, label: "View on live map" }] : []),
    ];
    if (!canUpdateDriver) return items;

    const manage: MenuProps["items"] = [];
    if (!isApplications && online) manage.push({ key: "offline", icon: <PowerOff size={14} />, label: "Take offline" });
    // Applicants are activated through the approval flow, not from here.
    if (!isApplications && status !== "active") {
      manage.push({ key: "activate", icon: <CircleCheck size={14} />, label: "Activate", className: "text-emerald-600!" });
    }
    if (!isApplications && status === "active") {
      manage.push({ key: "deactivate", icon: <CirclePause size={14} />, label: "Deactivate" });
    }
    if (status !== "suspended" && status !== "blocked") {
      manage.push({ key: "suspend", icon: <Clock size={14} />, label: "Suspend", className: "text-amber-600!" });
    }
    if (status !== "blocked") manage.push({ key: "block", icon: <Ban size={14} />, label: "Block", danger: true });
    return manage.length ? [...items, { type: "divider" as const }, ...manage] : items;
  };

  const stageIcon: Record<VerificationStageState, React.ReactNode> = {
    verified: <Check size={10} strokeWidth={3} />,
    rejected: <X size={10} strokeWidth={3} />,
    retest: <RotateCcw size={9} strokeWidth={3} />,
    in_progress: <Clock size={9} strokeWidth={3} />,
    pending: null,
  };
  const stageStyle: Record<VerificationStageState, string> = {
    verified: "bg-emerald-500 text-white",
    in_progress: "bg-sky-500 text-white",
    retest: "bg-amber-500 text-white",
    rejected: "bg-red-500 text-white",
    pending: "border border-dashed border-gray-300 dark:border-gray-600",
  };
  const stageText: Record<VerificationStageState, string> = {
    verified: "text-gray-600 dark:text-gray-300",
    in_progress: "text-sky-700 dark:text-sky-300",
    retest: "text-amber-700 dark:text-amber-300",
    rejected: "text-red-700 dark:text-red-300",
    pending: "text-gray-400 dark:text-gray-500",
  };
  const STAGE_SHORT: Record<string, string> = { documents: "Docs", videoKyc: "KYC", drivingTest: "Test" };

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id);
    message.success("Driver ID copied");
  };

  const columns: ColumnsType<Driver> = [
    {
      title: "Driver",
      dataIndex: "full_name",
      key: "driver",
      width: 240,
      fixed: "left" as const,
      sorter: (a: Driver, b: Driver) => (a.full_name || "").localeCompare(b.full_name || ""),
      render: (_, record) => {
        const pic = record.profilePicUrl || record.profile_pic_url;
        const displayId = record.t2driver || record.driverId || record.driver_id || record.id || "";
        const online = onlineOf(record);
        const liveEntry = liveOf(record);
        const dotColor = liveEntry ? STATUS_META[displayStatusOf(liveEntry)].color : undefined;
        const dotLabel = liveEntry ? STATUS_META[displayStatusOf(liveEntry)].label : online ? "Online" : "Offline";
        return (
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <Avatar
                src={getMediaUrl(pic)}
                size={36}
                className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 font-semibold"
              >
                {record.full_name?.charAt(0)?.toUpperCase()}
              </Avatar>
              <Tooltip title={dotLabel}>
                <span
                  style={dotColor ? { backgroundColor: dotColor } : undefined}
                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-gray-900 ${online ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"}`}
                />
              </Tooltip>
            </div>
            <div className="min-w-0">
              <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50 flex items-center gap-1.5 min-w-0">
                <span className="truncate">{record.full_name || "Unnamed driver"}</span>
                {(() => {
                  const issues = actionable(record.compliance);
                  if (!issues.length) return null;
                  const critical = worstSeverity(issues) === "critical";
                  return (
                    <Tooltip
                      title={
                        <ul className="m-0 pl-4 text-[12px]">
                          {issues.slice(0, 6).map((i, k) => (
                            <li key={k}>{issueText(i)}</li>
                          ))}
                          {issues.length > 6 && <li>and {issues.length - 6} more</li>}
                        </ul>
                      }
                    >
                      <span
                        role="img"
                        aria-label={`${issues.length} compliance issue${issues.length === 1 ? "" : "s"}`}
                        className={`inline-flex items-center gap-0.5 shrink-0 text-[11px] font-semibold tabular-nums ${critical ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"}`}
                      >
                        <ShieldAlert size={13} />
                        {issues.length}
                      </span>
                    </Tooltip>
                  );
                })()}
              </p>
              {displayId && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    copyId(displayId);
                  }}
                  className="vd-copy group/copy inline-flex items-center gap-1 p-0 border-0 bg-transparent cursor-pointer text-[12px] font-mono text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-300"
                  title="Copy ID"
                >
                  <span className="truncate max-w-[150px]">{displayId}</span>
                  <Copy size={11} className="opacity-0 group-hover/copy:opacity-100 transition-opacity" />
                </button>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 130,
      sorter: (a: Driver, b: Driver) => (a.status || "").localeCompare(b.status || ""),
      render: (status: string, record) => (
        <div className="flex flex-col items-start gap-1">
          <Tooltip title={record.status_reason || undefined}>
            <span>
              <Badge tone={DRIVER_STATUS_TONE[status?.toLowerCase()] || "gray"} dot>
                {formatStatusLabel(status)}
              </Badge>
            </span>
          </Tooltip>
          {!isApplications && live === undefined && (
            <span className={`text-[11px] font-medium ${onlineOf(record) ? "text-emerald-600 dark:text-emerald-400" : "text-gray-400"}`}>
              {onlineOf(record) ? "On duty" : "Off duty"}
            </span>
          )}
        </div>
      ),
    },
    ...(!isApplications && live !== undefined
      ? ([
          {
            title: "Live",
            key: "live",
            width: 150,
            render: (_, record) => {
              const entry = liveOf(record);
              if (entry) {
                const status = displayStatusOf(entry);
                const meta = STATUS_META[status];
                const detail =
                  status === "ON_RIDE" || status === "ARRIVING_PICKUP"
                    ? entry.rideId
                      ? `Ride ${shortId(entry.rideId)}`
                      : null
                    : status === "STALE" || status === "AVAILABLE"
                      ? `GPS ${timeAgo(entry.lastLocationUpdate, now)}`
                      : null;
                return (
                  <Tooltip title={meta.label}>
                    <div className="flex flex-col items-start gap-0.5 min-w-0">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold text-gray-800 dark:text-gray-100">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                        {LIVE_SHORT[status]}
                      </span>
                      {detail && <span className="text-[11px] text-gray-400 truncate max-w-full tabular-nums">{detail}</span>}
                    </div>
                  </Tooltip>
                );
              }
              if (record.online_now) {
                return (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-gray-800 dark:text-gray-100">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Online
                  </span>
                );
              }
              const since = sinceText(record.last_active, now);
              return (
                <div className="flex flex-col items-start gap-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-gray-500 dark:text-gray-400">
                    <span className="w-2 h-2 rounded-full bg-gray-300 dark:bg-gray-600" />
                    Offline
                  </span>
                  {since && <span className="text-[11px] text-gray-400">Seen {since}</span>}
                </div>
              );
            },
          },
        ] as ColumnsType<Driver>)
      : []),
    {
      title: "Verification",
      key: "verification",
      width: 200,
      render: (_, record) => {
        const summary = getDriverVerificationSummary(record);
        const kycWaiting = record.onboarding_status === "VIDEO_KYC_WAITING";
        const kycInCall = record.onboarding_status === "VIDEO_KYC_IN_PROGRESS";
        const tip = (
          <div className="space-y-0.5 text-[12px]">
            {summary.stages.map((st) => (
              <div key={st.key}>
                {st.title}: <b>{st.label}</b>
                {st.detail ? ` · ${st.detail}` : ""}
              </div>
            ))}
          </div>
        );

        if (summary.allStagesVerified) {
          return (
            <Tooltip title={tip}>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-[12px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <ShieldCheck size={13} />
                Fully verified
              </span>
            </Tooltip>
          );
        }

        // The first stage that isn't done is what the team needs to act on.
        const next = summary.stages.find((st) => st.state !== "verified");
        // Document rows aren't always included in list data, so only show the count when it means something.
        const showDocCount = summary.docs.state !== "verified" && Array.isArray(record.documents) && record.documents.length > 0;
        return (
          <Tooltip title={tip}>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-2.5 whitespace-nowrap">
                {summary.stages.map((st) => (
                  <span key={st.key} className={`inline-flex items-center gap-1 text-[12px] font-medium ${stageText[st.state]}`}>
                    <span className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${stageStyle[st.state]}`}>{stageIcon[st.state]}</span>
                    {STAGE_SHORT[st.key] || st.shortTitle}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-1.5 truncate text-[11px] text-gray-500 dark:text-gray-400">
                {kycWaiting ? (
                  <Badge tone="sky" className="animate-pulse">KYC requested</Badge>
                ) : kycInCall ? (
                  <Badge tone="amber">In KYC call</Badge>
                ) : next ? (
                  <span className="truncate">
                    {next.shortTitle}: {next.label.toLowerCase()}
                    {showDocCount && next.key === "documents" ? ` · ${summary.docsVerifiedCount}/${summary.docsTotalCount}` : ""}
                  </span>
                ) : null}
              </div>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: "Source",
      key: "source",
      width: 120,
      render: (_, record) => {
        const source = getSignupSourceBadge(record.signup_source);
        if (!source) return <span className="text-[12px] text-gray-400">—</span>;
        const tone: Tone = source.source === "offline" ? "amber" : source.source === "web" ? "brand" : "sky";
        return <Badge tone={tone}>{source.label.replace(/^[^\p{L}]+/u, "")}</Badge>;
      },
    },
    {
      title: "Contact",
      key: "contact",
      width: 200,
      render: (_, record) => (
        <div className="min-w-0">
          <p className="m-0 text-[13px] text-gray-800 dark:text-gray-200 truncate tabular-nums">
            {record.phone_number || "—"}
          </p>
          <p className="m-0 text-[12px] text-gray-400 dark:text-gray-500 truncate">{record.email}</p>
        </div>
      ),
    },
    ...(isApplications
      ? ([
    {
      title: "Current step",
      key: "step",
      width: 210,
      sorter: (a: Driver, b: Driver) => (a.onboarding_status || "").localeCompare(b.onboarding_status || ""),
      render: (_, record) => {
        const step = getOnboardingStep(record.onboarding_status);
        return step ? <Badge tone={step.tone}>{step.label}</Badge> : <span className="text-[12px] text-gray-400">Not started</span>;
      },
    },
        ] as ColumnsType<Driver>)
      : ([
    {
      title: "City",
      key: "city",
      width: 120,
      render: (_, record) => (
        <span className="text-[12px] text-gray-700 dark:text-gray-300 truncate block">
          {record.address?.city?.trim() || <span className="text-gray-400">—</span>}
        </span>
      ),
    },
    {
      title: "Plan",
      key: "plan",
      width: 150,
      render: (_, record) => {
        const sub = record.active_subscription;
        if (!sub?.plan_name) return <span className="text-[12px] text-gray-400">No plan</span>;
        const expiry = sub.expiry_date ? dayjs(sub.expiry_date) : null;
        const daysLeft = expiry?.isValid() ? expiry.startOf("day").diff(dayjs().startOf("day"), "day") : null;
        const tone =
          daysLeft === null ? "text-gray-400" : daysLeft < 0 ? "text-red-600 dark:text-red-400" : daysLeft <= 3 ? "text-amber-600 dark:text-amber-400" : "text-gray-400";
        const left =
          daysLeft === null ? null : daysLeft < 0 ? "Expired" : daysLeft === 0 ? "Ends today" : `${daysLeft} d left`;
        return (
          <div className="min-w-0">
            <p className="m-0 text-[12px] font-medium text-gray-800 dark:text-gray-200 truncate">{sub.plan_name}</p>
            {left && (
              <Tooltip title={expiry ? `Ends ${expiry.format("DD MMM YYYY")}` : undefined}>
                <span className={`text-[11px] ${tone}`}>{left}</span>
              </Tooltip>
            )}
          </div>
        );
      },
    },
    {
      title: <Tooltip title="Ride wallet balance">Wallet</Tooltip>,
      key: "wallet",
      width: 120,
      align: "right" as const,
      render: (_, record) => {
        const raw = record.ride_wallet?.available_balance;
        if (raw === undefined || raw === null) return <span className="text-[12px] text-gray-400">—</span>;
        const balance = Number(raw) || 0;
        return (
          <span className={`text-[13px] font-semibold tabular-nums ${balance <= 0 ? "text-red-600 dark:text-red-400" : "text-gray-800 dark:text-gray-100"}`}>
            {inr(balance)}
          </span>
        );
      },
    },
    {
      title: "Rating",
      dataIndex: "rating",
      key: "rating",
      width: 90,
      sorter: (a: Driver, b: Driver) => (Number(a.rating) || 0) - (Number(b.rating) || 0),
      render: (rating: number | string | undefined) => {
        const value = Number(rating) || 0;
        return value > 0 ? (
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-gray-800 dark:text-gray-100 tabular-nums">
            <Star size={13} className="fill-amber-400 text-amber-400" />
            {value.toFixed(1)}
          </span>
        ) : (
          <span className="text-[12px] text-gray-400">New</span>
        );
      },
    },
    {
      title: "Trips",
      dataIndex: "total_trips",
      key: "trips",
      width: 80,
      align: "right" as const,
      sorter: (a: Driver, b: Driver) => (Number(a.total_trips) || 0) - (Number(b.total_trips) || 0),
      render: (trips: number | undefined) => (
        <span className="text-[13px] text-gray-800 dark:text-gray-100 tabular-nums">{(Number(trips) || 0).toLocaleString("en-IN")}</span>
      ),
    },
    {
      title: "Earnings",
      dataIndex: ["payments", "total_earnings"],
      key: "earnings",
      width: 120,
      align: "right" as const,
      sorter: (a: Driver, b: Driver) => (a.payments?.total_earnings || 0) - (b.payments?.total_earnings || 0),
      render: (earnings: number) => (
        <span className="text-[13px] font-semibold text-gray-800 dark:text-gray-100 tabular-nums">
          ₹{(earnings || 0).toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      title: "Last active",
      key: "last_active",
      width: 120,
      render: (_, record) => {
        const since = sinceText(record.last_active, now);
        return since ? (
          <Tooltip title={dayjs(record.last_active).format("DD MMM YYYY, h:mm A")}>
            <span className="text-[12px] text-gray-600 dark:text-gray-300">{since}</span>
          </Tooltip>
        ) : (
          <span className="text-[12px] text-gray-400">—</span>
        );
      },
    },
        ] as ColumnsType<Driver>)),
    {
      title: isApplications ? "Applied" : "Joined",
      dataIndex: "created_at",
      key: "joined",
      width: 110,
      sorter: (a: Driver, b: Driver) => dayjs(a.created_at || 0).valueOf() - dayjs(b.created_at || 0).valueOf(),
      render: (date?: string) =>
        date ? (
          <Tooltip title={dayjs(date).format("DD MMM YYYY, h:mm A")}>
            <span className="text-[12px] text-gray-600 dark:text-gray-300">{dayjs(date).format("DD MMM YYYY")}</span>
          </Tooltip>
        ) : (
          <span className="text-[12px] text-gray-400">—</span>
        ),
    },
    {
      title: "",
      key: "action",
      width: 56,
      fixed: "right" as const,
      align: "center" as const,
      render: (_, record) => {
        return (
          <Dropdown
            menu={{
              items: menuFor(record),
              onClick: ({ key, domEvent }) => {
                domEvent.stopPropagation();
                handleMenuClick(key, record);
              },
            }}
            trigger={["click"]}
            placement="bottomRight"
          >
            <Button
              type="text"
              size="small"
              aria-label="Driver actions"
              className="!text-gray-400 hover:!text-gray-700 dark:hover:!text-gray-200"
              icon={<MoreHorizontal size={16} />}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        );
      },
    },
  ];

  const shownColumns = visibleColumns
    ? columns.filter((col) => {
        const key = String(col.key ?? "");
        return ALWAYS_VISIBLE_COLUMNS.includes(key) || visibleColumns.includes(key);
      })
    : columns;
  const scrollX = shownColumns.reduce((sum, col) => sum + (Number(col.width) || 120), 0);

  // Server-sorted tables: sorters become controlled, and only one column sorts at a time.
  const tableColumns: ColumnsType<Driver> = serverSort
    ? shownColumns.map((col) => {
        const sortKey = col.key ? SERVER_SORT_KEYS[String(col.key)] : undefined;
        if (!sortKey) return { ...col, sorter: undefined };
        const sortOrder: SortOrder =
          serverSort.sort === sortKey ? (serverSort.order === "asc" ? "ascend" : "descend") : null;
        return { ...col, sorter: true, sortOrder, sortDirections: ["ascend", "descend", "ascend"] as SortOrder[] };
      })
    : shownColumns;

  const handleTableChange: TableProps<Driver>["onChange"] = (_pagination, _filters, sorter, extra) => {
    if (!serverSort || extra.action !== "sort" || Array.isArray(sorter)) return;
    const sortKey = sorter.columnKey ? SERVER_SORT_KEYS[String(sorter.columnKey)] : undefined;
    if (!sortKey) return;
    serverSort.onChange(sortKey, sorter.order === "ascend" ? "asc" : "desc");
  };

  return (
    <>
      <div ref={contentRef} className="h-full w-full flex flex-col">
        <Table
          key={tableHeight}
          columns={tableColumns}
          dataSource={data}
          rowKey={rowKeyOf}
          rowSelection={
            selection
              ? {
                  selectedRowKeys: selection.keys,
                  preserveSelectedRowKeys: true,
                  columnWidth: 44,
                  fixed: true,
                  onChange: (keys, rows) => selection.onChange(keys.map(String), rows),
                }
              : undefined
          }
          pagination={
            currentPage && pageSize && onPageChange
              ? {
                  current: currentPage,
                  pageSize: pageSize,
                  total: data.length,
                  position: ["none"],
                  onChange: onPageChange,
                }
              : false
          }
          locale={{
            emptyText: (
              <EmptyState
                icon={<Users size={20} />}
                title="No drivers found"
                description={emptyDescription || "Try a different search or clear some filters."}
              />
            ),
          }}
          showSorterTooltip={false}
          tableLayout="fixed"
          scroll={{ y: Math.floor(tableHeight ? tableHeight : 0), x: Math.max(scrollX, 960) }}
          onChange={handleTableChange}
          className="vd-table"
          onRow={(record) => ({
            onClick: (event) => {
              const target = event.target as HTMLElement;
              // Menus and modals are portals: React still bubbles their clicks to the row.
              if (!event.currentTarget.contains(target)) return;
              if (
                !target.closest(".ant-dropdown-trigger") &&
                !target.closest(".vd-copy") &&
                !target.closest(".ant-table-selection-column")
              ) {
                openDrawer(record, event.metaKey || event.ctrlKey);
              }
            },
            tabIndex: 0,
            onKeyDown: (event) => {
              // Only the row itself: Enter on a button or checkbox inside keeps its own meaning.
              if (event.key !== "Enter" || event.target !== event.currentTarget) return;
              event.preventDefault();
              openDrawer(record, event.metaKey || event.ctrlKey);
            },
          })}
        />
      </div>
      <DriverDetails
        driver={selectedDriver || null}
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setPickedDriver(null);
        }}
      />
      <StatusChangeModal
        open={Boolean(statusChange)}
        action={statusChange?.action ?? null}
        drivers={statusChange ? [statusChange.driver] : []}
        onClose={() => setStatusChange(null)}
      />
      <ForceOfflineModal driver={offlineTarget} onClose={() => setOfflineTarget(null)} />
    </>
  );
};

export default DriverTable;
