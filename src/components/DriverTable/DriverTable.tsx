// components/DriverTable/DriverTable.tsx
import { useRef, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  Table,
  Tag,
  Avatar,
  Tooltip,
  Button,
  Input,
  Dropdown,
  message,
  Modal,
} from "antd";
import { useAppDispatch } from "../../store/hooks";
import { updateDriverStatus } from "../../store/slices/driverSlice";
import type { ColumnsType } from "antd/es/table";
import type { Driver } from "../../store/slices/driverSlice";
import { EyeOutlined, EditOutlined, StopOutlined, ClockCircleOutlined } from "@ant-design/icons";
import { Copy, MoreHorizontal, Star, Users } from "lucide-react";
import dayjs from "dayjs";

import DriverDetails, { getMediaUrl } from "../DriverDetails/DriverDetails";
import { useGetHeight } from "../../utilities/customheightWidth";
import { useHasPermission } from "../../hooks/usePermission";
import { getSignupSourceBadge } from "../../utils/driverSource";
import { getDriverVerificationSummary, type VerificationStageState } from "../../utils/driverOnboarding";
import { isDriverOnline, DRIVER_STATUS_TONE, formatStatusLabel, getOnboardingStep } from "../../utils/driverStatus";
import { Badge, EmptyState, type Tone } from "../ui";

interface DriverTableProps {
  data: Driver[];
  onViewDetails?: (driver: Driver) => void;
  currentPage?: number;
  pageSize?: number;
  onPageChange?: (page: number, size: number) => void;
  /** "applications" swaps fleet metrics (rating, earnings, duty) for onboarding progress. */
  variant?: "fleet" | "applications";
}



const DriverTable = ({ data, onViewDetails, currentPage, pageSize, onPageChange, variant = "fleet" }: DriverTableProps) => {
  const isApplications = variant === "applications";
  const contentRef = useRef<HTMLDivElement>(null);
  const tableHeight = useGetHeight(contentRef);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);


  const dispatch = useAppDispatch();
  const canUpdateDriver = useHasPermission("drivers", "update");
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusAction, setStatusAction] = useState<"blocked" | "suspended" | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [selectedDriverForStatus, setSelectedDriverForStatus] = useState<Driver | null>(null);
  const location = useLocation();

  useEffect(() => {
    if (location.state?.openDriverDrawer && data.length > 0) {
      const targetDriverId = location.state.openDriverDrawer;
      const foundDriver = data.find(
        (d) => String(d.driverId || d.driver_id || d.id || "") === String(targetDriverId),
      );

      if (foundDriver) {
        setSelectedDriverId(targetDriverId);
        setDrawerOpen(true);
        // Clear state to avoid reopening on refresh
        window.history.replaceState({}, document.title);
      }
    }
  }, [location.state, data]);

  const selectedDriver = selectedDriverId
    ? data.find(
      (d) =>
        String(d.driverId || d.driver_id || "") === selectedDriverId ||
        (d.id && String(d.id) === selectedDriverId),
    )
    : null;

  const openDrawer = (driver: Driver) => {
    if (onViewDetails) {
      onViewDetails(driver);
      return;
    }
    const id = String(driver.driverId || driver.driver_id || driver.id || "");
    if (id) {
      setSelectedDriverId(id);
      setDrawerOpen(true);
    } else {
      message.error("Driver ID missing.");
    }
  };

  const handleMenuClick = (key: string, record: Driver) => {
    switch (key) {
      case "view":
      case "edit":
        openDrawer(record);
        break;
      case "block":
        setSelectedDriverForStatus(record);
        setStatusAction("blocked");
        setStatusReason("");
        setStatusModalOpen(true);
        break;
      case "suspend":
        setSelectedDriverForStatus(record);
        setStatusAction("suspended");
        setStatusReason("");
        setStatusModalOpen(true);
        break;
      default:
        break;
    }
  };

  const handleStatusSubmit = async () => {
    if (!statusReason.trim()) {
      message.error("Please provide a reason for this action.");
      return;
    }
    if (selectedDriverForStatus && statusAction) {
      const driverId = String(
        selectedDriverForStatus.driverId ||
        selectedDriverForStatus.driver_id ||
        selectedDriverForStatus.id,
      );
      try {
        await dispatch(
          updateDriverStatus({
            driver_id: driverId,
            status: statusAction as any,
            status_reason: statusReason,
          }),
        ).unwrap();
        message.success(`Driver ${statusAction} successfully.`);
        setStatusModalOpen(false);
        setStatusReason("");
      } catch (err) {
        message.error("Failed to update driver status.");
      }
    }
  };

  const BLOCK_REASONS = [
    "Serious safety violation or physical altercation.",
    "Fraudulent activity or trip manipulation detected.",
    "Sharing account with unauthorized persons.",
    "Repeat offenses after multiple suspensions.",
  ];

  const SUSPEND_REASONS = [
    "Pending investigation of a recent customer complaint.",
    "Low completion rate consistently below threshold.",
    "Vehicle maintenance or document audit required.",
    "Inappropriate behavior reported by passenger.",
  ];

  const stageIcon: Record<VerificationStageState, string> = {
    verified: "✓",
    rejected: "✕",
    retest: "↻",
    in_progress: "•",
    pending: "○",
  };
  const stageStyle: Record<VerificationStageState, string> = {
    verified: "bg-emerald-500 text-white",
    in_progress: "bg-sky-500 text-white",
    retest: "bg-purple-500 text-white",
    rejected: "bg-rose-500 text-white",
    pending: "bg-gray-200 text-gray-500 dark:bg-gray-700 dark:text-gray-400",
  };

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
        const online = isDriverOnline(record);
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
              <Tooltip title={online ? "Online" : "Offline"}>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-gray-900 ${online ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"}`}
                />
              </Tooltip>
            </div>
            <div className="min-w-0">
              <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">
                {record.full_name || "Unnamed driver"}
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
          {!isApplications && (
            <span className={`text-[11px] font-medium ${isDriverOnline(record) ? "text-emerald-600 dark:text-emerald-400" : "text-gray-400"}`}>
              {isDriverOnline(record) ? "On duty" : "Off duty"}
            </span>
          )}
        </div>
      ),
    },
    {
      title: "Verification",
      key: "verification",
      width: 210,
      render: (_, record) => {
        const summary = getDriverVerificationSummary(record);
        const kycWaiting = record.onboarding_status === "VIDEO_KYC_WAITING";
        const kycInCall = record.onboarding_status === "VIDEO_KYC_IN_PROGRESS";
        return (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              {summary.stages.map((stage) => (
                <Tooltip
                  key={stage.key}
                  title={`${stage.title}: ${stage.label}${stage.detail ? ` (${stage.detail})` : ""}`}
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-600 dark:text-gray-300">
                    <span
                      className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[9px] font-bold ${stageStyle[stage.state]}`}
                    >
                      {stageIcon[stage.state]}
                    </span>
                    {stage.shortTitle}
                  </span>
                </Tooltip>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
              <span>
                {summary.docsVerifiedCount}/{summary.docsTotalCount} docs
              </span>
              {kycWaiting && <Badge tone="sky" className="animate-pulse">KYC requested</Badge>}
              {kycInCall && <Badge tone="amber">In KYC call</Badge>}
            </div>
          </div>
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
        const menuItems = [
          { key: "view", icon: <EyeOutlined />, label: "View details" },
          ...(canUpdateDriver
            ? [
                { key: "edit", icon: <EditOutlined />, label: "Edit profile" },
                { type: "divider" as const },
                { key: "suspend", icon: <ClockCircleOutlined />, label: "Suspend driver", style: { color: "#d97706" } },
                { key: "block", icon: <StopOutlined />, label: "Block driver", danger: true },
              ]
            : []),
        ];
        return (
          <Dropdown
            menu={{ items: menuItems, onClick: ({ key }) => handleMenuClick(key, record) }}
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

  return (
    <>
      <div ref={contentRef} className="h-full w-full flex flex-col">
        <Table
          key={tableHeight}
          columns={columns}
          dataSource={data}
          rowKey={(record) => record.driver_id || record.id || ""}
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
                description="Try a different search or clear some filters."
              />
            ),
          }}
          showSorterTooltip={false}
          tableLayout="fixed"
          scroll={{ y: Math.floor(tableHeight ? tableHeight : 0), x: 1280 }}
          className="vd-table"
          onRow={(record) => ({
            onClick: (event) => {
              const target = event.target as HTMLElement;
              if (!target.closest(".ant-dropdown-trigger") && !target.closest(".vd-copy")) {
                openDrawer(record);
              }
            },
          })}
        />
      </div>
      <DriverDetails
        driver={selectedDriver || null}
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedDriverId(null);
        }}
      />
      <Modal
        title={statusAction === "blocked" ? "Block Driver Account" : "Suspend Driver Account"}
        open={statusModalOpen}
        onOk={handleStatusSubmit}
        onCancel={() => setStatusModalOpen(false)}
        okText={statusAction === "blocked" ? "Block Driver" : "Suspend Driver"}
        okButtonProps={{
          danger: statusAction === "blocked",
          className: statusAction === "suspended" ? "bg-orange-500 hover:bg-orange-600" : "",
        }}
      >
        <div className="py-4">
          <p className="mb-4 text-slate-600">
            You are about to{" "}
            {statusAction === "blocked" ? "permanently block" : "temporarily suspend"}{" "}
            <span className="font-bold text-slate-800">{selectedDriverForStatus?.full_name}</span>.
            The driver will be notified immediately.
          </p>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-semibold text-slate-700">
              Reason <span className="text-red-500">*</span>
            </label>
            <Input.TextArea
              rows={3}
              placeholder={`Enter the reason for ${statusAction}...`}
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              className="rounded-xl"
            />
            <div className="flex flex-wrap gap-1 mt-2">
              {(statusAction === "blocked" ? BLOCK_REASONS : SUSPEND_REASONS).map((reason, idx) => (
                <Tag
                  key={idx}
                  className="cursor-pointer hover:border-blue-400 transition-all m-0 px-2 py-0.5 text-[10px] rounded-md bg-slate-50 text-slate-500 font-medium"
                  onClick={() => setStatusReason(reason)}
                >
                  {reason}
                </Tag>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default DriverTable;
