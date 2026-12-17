import React, { useState, useEffect, useMemo } from "react";
import {
  Table,
  Button,
  Tag,
  Avatar,
  Badge,
  Tooltip,
  Input,
  Select,
  Space,
  Empty,
} from "antd";
import {
  VideoCameraOutlined,
  EyeOutlined,
  ClockCircleOutlined,
  UserOutlined,
  SearchOutlined,
  ReloadOutlined,
  CalendarOutlined,
  HistoryOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import type { Driver } from "../../store/slices/driverSlice";
import ScheduleKycAppointmentModal, {
  type TimeSlotOption,
  DEFAULT_TIME_SLOTS,
} from "./ScheduleKycAppointmentModal";
import AdminAvailabilityManager from "./AdminAvailabilityManager";
import VideoKycCallHistorySection from "./VideoKycCallHistorySection";
import { getMediaUrl } from "../DriverDetails/DriverDetails";
import {
  KYC_WAIT_PRESETS,
  computeDriverWaitState,
  formatClockDuration,
  formatHumanizedWait,
  type DriverWaitState,
  type KycWaitThresholds,
} from "../../utils/kycWaitTime";

dayjs.extend(relativeTime);

interface VideoKycQueueSectionProps {
  drivers: Driver[];
  loading?: boolean;
  onJoinCall: (driver: Driver) => void;
  onViewDetails: (driver: Driver) => void;
  onRefresh?: () => void;
  kycLoadingDriverId?: string | null;
}

const SOURCE_LABELS: Record<DriverWaitState["baseTimeSource"], string> = {
  kyc_requested_at: "KYC requested",
  updated_at: "Last status update",
  created_at: "Profile created",
  none: "Timestamp unavailable",
};

const LiveWaitTimer: React.FC<{ waitState: DriverWaitState }> = ({ waitState }) => {
  const {
    baseTimestamp,
    baseTimeSource,
    elapsedSeconds,
    remainingSeconds,
    timeoutSeconds,
    stage,
    isTimedOut,
  } = waitState;

  if (!baseTimestamp) {
    return <span className="text-xs text-slate-400">—</span>;
  }

  const formattedTimestamp = dayjs(baseTimestamp).format("DD MMM YYYY, hh:mm A");
  const timeoutMins = Math.round(timeoutSeconds / 60);
  const tooltipText = `${SOURCE_LABELS[baseTimeSource]}: ${formattedTimestamp} (${formatHumanizedWait(elapsedSeconds)} ago)`;

  if (isTimedOut) {
    return (
      <Tooltip title={tooltipText}>
        <div className="flex items-center gap-1.5 text-xs">
          <ClockCircleOutlined className="text-rose-500 flex-shrink-0" />
          <span className="font-mono font-bold px-1.5 py-0.5 rounded border text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800">
            {formatHumanizedWait(elapsedSeconds)}
          </span>
          <span className="text-[10px] text-slate-400 font-sans whitespace-nowrap">
            (Wait &gt; {timeoutMins}m)
          </span>
        </div>
      </Tooltip>
    );
  }

  const isRetrying = stage === "retrying";
  const clockFormatted = formatClockDuration(elapsedSeconds);
  const remainingLabel = `${formatHumanizedWait(remainingSeconds)} left`;

  return (
    <Tooltip title={tooltipText}>
      <div className="flex items-center gap-1.5 font-mono text-xs">
        <ClockCircleOutlined
          className={
            isRetrying
              ? "text-amber-500 animate-pulse flex-shrink-0"
              : "text-blue-500 flex-shrink-0"
          }
        />
        <span
          className={`font-bold px-1.5 py-0.5 rounded border ${
            isRetrying
              ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800"
              : "text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800"
          }`}
        >
          {clockFormatted}
        </span>
        <span className="text-[10px] text-slate-400 font-sans whitespace-nowrap">
          {isRetrying ? `Attempt 2 • ${remainingLabel}` : `Initial • ${remainingLabel}`}
        </span>
      </div>
    </Tooltip>
  );
};

export const VideoKycQueueSection: React.FC<VideoKycQueueSectionProps> = ({
  drivers,
  loading = false,
  onJoinCall,
  onViewDetails,
  onRefresh,
  kycLoadingDriverId,
}) => {
  const [activeTab, setActiveTab] = useState<
    "queue" | "needs_scheduling" | "scheduled" | "history" | "availability"
  >("queue");
  const [searchText, setSearchText] = useState("");
  const [slaPresetKey, setSlaPresetKey] = useState<string>(KYC_WAIT_PRESETS[0].value);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Scheduling Modal State
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [driverToSchedule, setDriverToSchedule] = useState<Driver | null>(null);

  // Time Slots & Double-Booking State
  const [timeSlots, setTimeSlots] = useState<TimeSlotOption[]>(DEFAULT_TIME_SLOTS);

  // Scheduled Appointments tracking state
  const [scheduledDriversMap, setScheduledDriversMap] = useState<
    Record<string, { date: string; slot: TimeSlotOption; officerName: string }>
  >({});

  const thresholds: KycWaitThresholds = useMemo(() => {
    return (
      KYC_WAIT_PRESETS.find((p) => p.value === slaPresetKey)?.thresholds ||
      KYC_WAIT_PRESETS[0].thresholds
    );
  }, [slaPresetKey]);

  const timeoutMins = Math.round(thresholds.timeoutSeconds / 60);

  // Compute dynamic wait states synchronized with shared clock
  const waitStateByDriverId = useMemo(() => {
    const map = new Map<string, DriverWaitState>();
    for (const d of drivers) {
      const id = d.driver_id || d.id || "";
      if (id) {
        map.set(id, computeDriverWaitState(d, nowMs, thresholds));
      }
    }
    return map;
  }, [drivers, nowMs, thresholds]);

  const { liveWaitingDrivers, needsSchedulingDrivers, scheduledDrivers } = useMemo(() => {
    const live: Driver[] = [];
    const needsScheduling: Driver[] = [];
    const scheduled: Driver[] = [];

    for (const d of drivers) {
      const driverId = d.driver_id || d.id || "";
      const isAlreadyScheduled =
        d.onboarding_status === "VIDEO_KYC_SCHEDULED" ||
        Boolean(scheduledDriversMap[driverId]);

      if (isAlreadyScheduled) {
        scheduled.push(d);
        continue;
      }

      const waitState = waitStateByDriverId.get(driverId) || computeDriverWaitState(d, nowMs, thresholds);
      const isPendingScheduleStatus =
        d.onboarding_status === "VIDEO_KYC_PENDING_SCHEDULING";
      const isWaitingStatus =
        d.onboarding_status === "VIDEO_KYC_WAITING" ||
        d.onboarding_status === "VIDEO_KYC_RETRYING" ||
        d.onboarding_status === "VIDEO_KYC_IN_PROGRESS";

      if (isPendingScheduleStatus) {
        needsScheduling.push(d);
      } else if (isWaitingStatus) {
        if (waitState.isTimedOut) {
          needsScheduling.push(d);
        } else {
          live.push(d);
        }
      }
    }

    // Sort live queue by longest waiting first (most urgent at top)
    live.sort((a, b) => {
      const wa = waitStateByDriverId.get(a.driver_id || a.id || "")?.elapsedSeconds ?? 0;
      const wb = waitStateByDriverId.get(b.driver_id || b.id || "")?.elapsedSeconds ?? 0;
      return wb - wa;
    });

    // Sort needs scheduling by most recently requested first so fresh timeouts appear at top
    needsScheduling.sort((a, b) => {
      const wa = waitStateByDriverId.get(a.driver_id || a.id || "")?.elapsedSeconds ?? 0;
      const wb = waitStateByDriverId.get(b.driver_id || b.id || "")?.elapsedSeconds ?? 0;
      return wa - wb;
    });

    return {
      liveWaitingDrivers: live,
      needsSchedulingDrivers: needsScheduling,
      scheduledDrivers: scheduled,
    };
  }, [drivers, scheduledDriversMap, waitStateByDriverId, nowMs, thresholds]);

  // Single shared clock: 1s tick when live waiting drivers exist, 15s tick for overdue scheduling queue
  const hasLiveWaiting = liveWaitingDrivers.length > 0;
  const hasOverdueWaiting = needsSchedulingDrivers.length > 0;

  useEffect(() => {
    if (!hasLiveWaiting && !hasOverdueWaiting) return;
    if (activeTab === "history" || activeTab === "availability") return;

    const tickMs = hasLiveWaiting ? 1000 : 15000;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, tickMs);

    return () => clearInterval(interval);
  }, [hasLiveWaiting, hasOverdueWaiting, activeTab]);

  // Handle opening schedule modal
  const handleOpenScheduleModal = (driver: Driver) => {
    setDriverToSchedule(driver);
    setScheduleModalOpen(true);
  };

  // Handle successful schedule
  const handleScheduleSuccess = (appointment: {
    driverId: string;
    date: string;
    slot: TimeSlotOption;
    officerName: string;
    notes?: string;
  }) => {
    setTimeSlots((prev) =>
      prev.map((s) => {
        if (s.id === appointment.slot.id) {
          return {
            ...s,
            isBooked: true,
            bookedDriverName:
              driverToSchedule?.full_name ||
              `${driverToSchedule?.first_name || ""} ${driverToSchedule?.last_name || ""}`.trim() ||
              appointment.driverId,
          };
        }
        return s;
      }),
    );

    setScheduledDriversMap((prev) => ({
      ...prev,
      [appointment.driverId]: {
        date: appointment.date,
        slot: appointment.slot,
        officerName: appointment.officerName,
      },
    }));

    setActiveTab("scheduled");
  };

  const getActiveData = () => {
    let list: Driver[] = [];
    if (activeTab === "queue") list = liveWaitingDrivers;
    else if (activeTab === "needs_scheduling") list = needsSchedulingDrivers;
    else if (activeTab === "scheduled") list = scheduledDrivers;

    if (!searchText) return list;
    const q = searchText.toLowerCase();
    return list.filter(
      (d) =>
        d.full_name?.toLowerCase().includes(q) ||
        d.phone_number?.includes(q) ||
        d.driver_id?.toLowerCase().includes(q) ||
        d.t2driver?.toLowerCase().includes(q) ||
        d.address?.city?.toLowerCase().includes(q),
    );
  };

  const columns = [
    {
      title: "DRIVER",
      key: "driver",
      width: 250,
      render: (_: unknown, record: Driver) => {
        const name =
          record.full_name ||
          `${record.first_name || ""} ${record.last_name || ""}`.trim() ||
          "Applicant";
        const phone = record.phone_number || "—";
        const driverId = record.t2driver || record.driver_id || record.id || "";
        const city = record.address?.city || (record as { city?: string }).city || "—";

        return (
          <div className="flex items-center gap-3">
            <Avatar
              size={40}
              src={getMediaUrl(record.profile_pic_url || record.profilePicUrl)}
              icon={<UserOutlined />}
              className="bg-blue-600 text-white font-bold flex-shrink-0"
            >
              {name[0]?.toUpperCase()}
            </Avatar>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                {name}
              </span>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono">{phone}</span>
                <span>•</span>
                <span>{city}</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                ID: {driverId}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      title: "REQUEST STATUS",
      key: "status",
      width: 190,
      render: (_: unknown, record: Driver) => {
        const driverId = record.driver_id || record.id || "";
        const waitState =
          waitStateByDriverId.get(driverId) ||
          computeDriverWaitState(record, nowMs, thresholds);
        const isScheduled =
          record.onboarding_status === "VIDEO_KYC_SCHEDULED" ||
          Boolean(scheduledDriversMap[driverId]);

        if (isScheduled) {
          const appointmentInfo = scheduledDriversMap[driverId];
          return (
            <div className="flex flex-col gap-0.5">
              <Tag color="green" icon={<CalendarOutlined />} className="font-bold text-xs uppercase m-0">
                Scheduled
              </Tag>
              {appointmentInfo && (
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                  {appointmentInfo.slot.label}
                </span>
              )}
            </div>
          );
        }

        if (
          record.onboarding_status === "VIDEO_KYC_PENDING_SCHEDULING" ||
          waitState.isTimedOut ||
          activeTab === "needs_scheduling"
        ) {
          return (
            <Tag color="orange" icon={<ClockCircleOutlined />} className="font-bold text-xs uppercase">
              Needs Scheduling (&gt;{Math.round(waitState.timeoutSeconds / 60)}m)
            </Tag>
          );
        }

        if (record.onboarding_status === "VIDEO_KYC_IN_PROGRESS") {
          return (
            <Tag color="processing" className="font-bold text-xs uppercase">
              Call in Progress
            </Tag>
          );
        }

        if (waitState.stage === "retrying") {
          return (
            <Tag color="warning" className="font-bold text-xs uppercase animate-pulse">
              Retrying (Attempt 2)
            </Tag>
          );
        }

        return (
          <Tag color="cyan" className="font-bold text-xs uppercase">
            Waiting for Admin
          </Tag>
        );
      },
    },
    {
      title: activeTab === "scheduled" ? "APPOINTMENT TIME" : "ELAPSED WAIT",
      key: "time",
      width: 240,
      render: (_: unknown, record: Driver) => {
        const driverId = record.driver_id || record.id || "";
        const appointmentInfo = scheduledDriversMap[driverId];

        if (activeTab === "scheduled" && appointmentInfo) {
          return (
            <div className="flex flex-col text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {appointmentInfo.date}
              </span>
              <span className="text-blue-600 dark:text-blue-400 font-semibold">
                {appointmentInfo.slot.label}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {appointmentInfo.officerName}
              </span>
            </div>
          );
        }

        const waitState =
          waitStateByDriverId.get(driverId) ||
          computeDriverWaitState(record, nowMs, thresholds);
        return <LiveWaitTimer waitState={waitState} />;
      },
    },
    {
      title: "ACTIONS",
      key: "actions",
      width: 220,
      align: "right" as const,
      render: (_: unknown, record: Driver) => {
        const driverId = record.driver_id || record.id || "";
        const waitState =
          waitStateByDriverId.get(driverId) ||
          computeDriverWaitState(record, nowMs, thresholds);
        const isScheduled =
          record.onboarding_status === "VIDEO_KYC_SCHEDULED" ||
          Boolean(scheduledDriversMap[driverId]);
        const isNeedsSchedule =
          record.onboarding_status === "VIDEO_KYC_PENDING_SCHEDULING" ||
          waitState.isTimedOut ||
          activeTab === "needs_scheduling";

        return (
          <Space size="small">
            <Tooltip title="View Driver Details">
              <Button
                size="small"
                icon={<EyeOutlined />}
                onClick={() => onViewDetails(record)}
              />
            </Tooltip>

            {isNeedsSchedule ? (
              <Button
                type="primary"
                size="small"
                icon={<CalendarOutlined />}
                className="bg-amber-600 hover:bg-amber-700 font-bold"
                onClick={() => handleOpenScheduleModal(record)}
              >
                Schedule Appointment
              </Button>
            ) : isScheduled ? (
              <Button
                type="primary"
                size="small"
                icon={<VideoCameraOutlined />}
                className="bg-emerald-600 hover:bg-emerald-700 font-bold"
                onClick={() => onJoinCall(record)}
              >
                Start Call
              </Button>
            ) : (
              <Button
                type="primary"
                size="small"
                icon={<VideoCameraOutlined />}
                loading={kycLoadingDriverId === driverId}
                className="bg-blue-600 hover:bg-blue-700 font-bold"
                onClick={() => onJoinCall(record)}
              >
                Accept &amp; Connect
              </Button>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-800 rounded-sm border border-slate-200 dark:border-slate-700 overflow-hidden shadow-xs">
      {/* Top Bar with Navigation Tabs */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/40">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setActiveTab("queue")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "queue"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-700"
            }`}
          >
            <VideoCameraOutlined />
            <span>Live Waiting Queue</span>
            <Badge
              count={liveWaitingDrivers.length}
              style={{
                backgroundColor: activeTab === "queue" ? "#fff" : "#2563eb",
                color: activeTab === "queue" ? "#2563eb" : "#fff",
              }}
              size="small"
            />
          </button>

          <button
            onClick={() => setActiveTab("needs_scheduling")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "needs_scheduling"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-700"
            }`}
          >
            <ClockCircleOutlined />
            <span>Needs Scheduling (&gt;{timeoutMins}m)</span>
            <Badge
              count={needsSchedulingDrivers.length}
              style={{
                backgroundColor: activeTab === "needs_scheduling" ? "#fff" : "#d97706",
                color: activeTab === "needs_scheduling" ? "#d97706" : "#fff",
              }}
              size="small"
            />
          </button>

          <button
            onClick={() => setActiveTab("scheduled")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "scheduled"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-700"
            }`}
          >
            <CalendarOutlined />
            <span>Scheduled Appointments</span>
            <Badge
              count={scheduledDrivers.length}
              style={{
                backgroundColor: activeTab === "scheduled" ? "#fff" : "#059669",
                color: activeTab === "scheduled" ? "#059669" : "#fff",
              }}
              size="small"
            />
          </button>

          <button
            onClick={() => setActiveTab("history")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "history"
                ? "bg-slate-700 dark:bg-slate-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-700"
            }`}
          >
            <HistoryOutlined />
            <span>Call History</span>
          </button>

          <button
            onClick={() => setActiveTab("availability")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "availability"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-700"
            }`}
          >
            <SettingOutlined />
            <span>Admin Availability &amp; Slots</span>
          </button>
        </div>

        {/* Search, SLA Threshold & Refresh */}
        {(activeTab === "queue" ||
          activeTab === "needs_scheduling" ||
          activeTab === "scheduled") && (
          <div className="flex items-center gap-2 flex-wrap">
            {activeTab !== "scheduled" && (
              <Tooltip title="Dynamic retry / scheduling escalation thresholds">
                <Select
                  size="small"
                  value={slaPresetKey}
                  onChange={setSlaPresetKey}
                  className="w-32"
                  options={KYC_WAIT_PRESETS.map((p) => ({
                    label: p.label,
                    value: p.value,
                  }))}
                />
              </Tooltip>
            )}
            <Input
              prefix={<SearchOutlined className="text-slate-400" />}
              placeholder="Search driver by name, phone, city..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              allowClear
              size="small"
              className="w-60"
            />
            {onRefresh && (
              <Tooltip title="Refresh Data">
                <Button
                  size="small"
                  icon={<ReloadOutlined className={loading ? "animate-spin" : ""} />}
                  onClick={() => {
                    setNowMs(Date.now());
                    onRefresh();
                  }}
                />
              </Tooltip>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto">
        {(activeTab === "queue" ||
          activeTab === "needs_scheduling" ||
          activeTab === "scheduled") && (
          <Table
            columns={columns}
            dataSource={getActiveData()}
            rowKey={(r) => r.driver_id || r.id || String(Math.random())}
            loading={loading}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              pageSizeOptions: ["10", "20", "50"],
              size: "small",
              className: "!px-4 !py-2",
            }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    activeTab === "queue" ? (
                      <div className="flex flex-col items-center gap-1.5 py-4">
                        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                          No drivers currently waiting in the live queue.
                        </span>
                        <p className="text-xs text-slate-400 max-w-sm text-center">
                          Drivers requesting Video KYC appear here with live countdowns and automatically escalate to Needs Scheduling after {timeoutMins} minutes.
                        </p>
                      </div>
                    ) : activeTab === "needs_scheduling" ? (
                      <div className="flex flex-col items-center gap-1.5 py-4">
                        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                          No pending scheduling requests.
                        </span>
                        <p className="text-xs text-slate-400 max-w-sm text-center">
                          Drivers whose live wait reaches {timeoutMins} minutes without connection automatically move here for appointment slot booking.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 py-4">
                        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                          No scheduled Video KYC appointments yet.
                        </span>
                      </div>
                    )
                  }
                />
              ),
            }}
          />
        )}

        {activeTab === "history" && <VideoKycCallHistorySection />}

        {activeTab === "availability" && (
          <AdminAvailabilityManager
            slots={timeSlots}
            onSlotsChange={(newSlots) => setTimeSlots(newSlots)}
          />
        )}
      </div>

      {/* SCHEDULE MODAL */}
      <ScheduleKycAppointmentModal
        open={scheduleModalOpen}
        driver={driverToSchedule}
        onClose={() => {
          setScheduleModalOpen(false);
          setDriverToSchedule(null);
        }}
        onSuccess={handleScheduleSuccess}
        availableSlots={timeSlots}
      />
    </div>
  );
};

export default VideoKycQueueSection;
