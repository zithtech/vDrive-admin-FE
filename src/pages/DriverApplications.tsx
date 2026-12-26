import { useState, useEffect, useMemo } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { ClipboardCheck, RefreshCw, X, AlertTriangle, Info, Car } from "lucide-react";
import { Button, Select, DatePicker, Spin, Pagination, Tooltip, message } from "antd";
import dayjs from "dayjs";
import DriverTable from "../components/DriverTable/DriverTable";
import axiosIns from "../api/axios";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchDrivers } from "../store/slices/driverSlice";
import type { Driver, DriverStatus } from "../store/slices/driverSlice";
import DriverApprovalModal from "../components/DriverApplications/DriverApprovalModal";
import ApplicationStats from "../components/DriverApplications/ApplicationStats";
import VideoKycQueueSection from "../components/DriverApplications/VideoKycQueueSection";
import VideoKycModal, { type KycSessionData } from "../components/VideoKycModal/VideoKycModal";
import { PageHeader, SearchInput, EmptyState } from "../components/ui";
import { isVideoKycQueueDriver } from "../utils/kycWaitTime";
import { isOnboardingCompleted, isDrivingTestStageDriver } from "../utils/driverOnboarding";
import { ONBOARDING_STEPS, formatStatusLabel } from "../utils/driverStatus";
import { asApiError } from "../utils/apiError";

export interface Filters {
  search: string;
  status: DriverStatus[];
  joined_at: Date | null;
  onboarding_status: string[];
}

const STATUSES: DriverStatus[] = ["pending", "pending_verification"];

const DEFAULT_FILTERS: Filters = { search: "", status: [], joined_at: null, onboarding_status: [] };


type ApplicationViewType = "pending" | "video_kyc" | "driving_test" | "doc_rejected" | "rejected";

const DriverApplications = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { drivers: DATA, loading, error } = useAppSelector((state) => state.drivers);
  const [filteredData, setFilteredData] = useState<Driver[]>([]);
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [selectedDriverForApproval, setSelectedDriverForApproval] = useState<Driver | null>(null);

  // Video KYC Direct Call Modal State
  const [videoKycOpen, setVideoKycOpen] = useState(false);
  const [videoKycSession, setVideoKycSession] = useState<KycSessionData | null>(null);
  const [kycLoadingDriverId, setKycLoadingDriverId] = useState<string | null>(null);

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  const [currentView, setCurrentView] = useState<ApplicationViewType>(() => {
    const viewParam = searchParams.get("view") || searchParams.get("tab");
    if (viewParam === "video_kyc" || viewParam === "video-kyc") return "video_kyc";
    if (viewParam === "driving_test" || viewParam === "driving-test") return "driving_test";
    if (viewParam === "doc_rejected") return "doc_rejected";
    if (viewParam === "rejected") return "rejected";
    return "pending";
  });

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);

  useEffect(() => {
    dispatch(fetchDrivers());
  }, [dispatch]);

  // Synchronize view from URL params if changed externally
  useEffect(() => {
    const viewParam = searchParams.get("view") || searchParams.get("tab");
    if (viewParam === "video_kyc" || viewParam === "video-kyc") {
      setCurrentView("video_kyc");
    } else if (viewParam === "driving_test" || viewParam === "driving-test") {
      setCurrentView("driving_test");
    } else if (viewParam === "doc_rejected") {
      setCurrentView("doc_rejected");
    } else if (viewParam === "rejected") {
      setCurrentView("rejected");
    }
  }, [searchParams]);

  const handleViewChange = (view: ApplicationViewType) => {
    setCurrentView(view);
    setCurrentPage(1);
    setSearchParams({ view });
  };

  useEffect(() => {
    let tempData = Array.isArray(DATA) ? [...DATA] : [];

    // Keep all drivers in onboarding until every stage (including Driving Test) completes
    tempData = tempData.filter((d) => !isOnboardingCompleted(d));

    // Search by Name, System ID, or T2Drive ID
    if (filters.search) {
      const searchText = filters.search.toLowerCase();
      tempData = tempData.filter(
        (d) =>
          d.full_name?.toLowerCase().includes(searchText) ||
          d.driver_id?.toLowerCase().includes(searchText) ||
          d.t2driver?.toLowerCase().includes(searchText) ||
          d.id?.toLowerCase().includes(searchText) ||
          d.phone_number?.toLowerCase().includes(searchText),
      );
    }

    if (filters.status.length > 0) {
      const selectedStatuses = Array.isArray(filters.status) ? filters.status : [filters.status];
      tempData = tempData.filter((driver) => selectedStatuses.includes(driver.status));
    }

    if (filters.onboarding_status.length > 0) {
      const selectedOnboardingStatuses = Array.isArray(filters.onboarding_status)
        ? filters.onboarding_status
        : [filters.onboarding_status];
      tempData = tempData.filter(
        (driver) =>
          driver.onboarding_status && selectedOnboardingStatuses.includes(driver.onboarding_status),
      );
    }

    if (filters.joined_at) {
      tempData = tempData.filter((driver) =>
        dayjs(driver.created_at).isSame(filters.joined_at, "day"),
      );
    }

    setCurrentPage(1);
    setFilteredData(tempData);
  }, [DATA, filters]);

  const {
    pendingApplications,
    drivingTestApplications,
    docRejectedApplications,
    rejectedApplications,
    allTrackedApplications,
  } = useMemo(() => {
    const allTracked = DATA.filter((d) => !isOnboardingCompleted(d));

    return {
      allTrackedApplications: allTracked,
      drivingTestApplications: filteredData.filter(
        (d) => !isVideoKycQueueDriver(d) && isDrivingTestStageDriver(d),
      ),
      pendingApplications: filteredData.filter(
        (d) =>
          d.status !== "rejected" &&
          d.onboarding_status !== "DOCS_REJECTED" &&
          !isVideoKycQueueDriver(d) &&
          !isDrivingTestStageDriver(d),
      ),
      docRejectedApplications: filteredData.filter(
        (d) => d.status !== "rejected" && d.onboarding_status === "DOCS_REJECTED",
      ),
      rejectedApplications: filteredData.filter((d) => d.status === "rejected"),
    };
  }, [DATA, filteredData]);

  const applyFilters = (values: Partial<Filters>) => {
    setCurrentPage(1);
    setFilters((prev) => ({
      ...prev,
      ...values,
    }));
  };

  const hasActiveFilters =
    filters.search ||
    filters.status.length > 0 ||
    filters.joined_at ||
    filters.onboarding_status.length > 0;

  // Direct Start / Join Live Video KYC
  const handleStartVideoKyc = async (driver: Driver) => {
    try {
      const driverId = driver.driver_id || driver.id || "";
      setKycLoadingDriverId(driverId);
      const res = await axiosIns.post(`/api/kyc/video/request/${driverId}`);
      const data = res.data?.data || res.data;

      const sessionPayload: KycSessionData = {
        sessionId: data.sessionId,
        driverId,
        channelName: data.channelName,
        token: data.token,
        adminToken: data.adminToken || data.token,
        adminUid: data.adminUid,
        callDirection: "DRIVER_TO_ADMIN",
        t2driver: driver.t2driver,
        driver: {
          id: driverId,
          first_name: driver.first_name || driver.full_name?.split(" ")[0] || "Driver",
          last_name: driver.last_name || driver.full_name?.split(" ").slice(1).join(" ") || "",
          phone_number: driver.phone_number,
          profile_pic_url: driver.profile_pic_url,
          city: (driver as any).city,
        },
        documents: (driver.documents || []).map((d: any) => ({
          id: d.id || d.document_id,
          document_type: d.document_type,
          document_url: d.document_url || d.document_path || d.url,
          document_number: d.document_number,
          status: d.license_status || d.status || "pending",
        })),
      };

      setVideoKycSession(sessionPayload);
      setVideoKycOpen(true);
    } catch (caught) {
      const err = asApiError(caught);
      message.error(err?.response?.data?.message || err.message || "Failed to initiate Video KYC session");
    } finally {
      setKycLoadingDriverId(null);
    }
  };

  const openApproval = (driver: Driver) => {
    setSelectedDriverForApproval(driver);
    setApprovalModalOpen(true);
  };

  const tableViewData =
    currentView === "pending"
      ? pendingApplications
      : currentView === "driving_test"
        ? drivingTestApplications
        : currentView === "doc_rejected"
          ? docRejectedApplications
          : rejectedApplications;
  const rangeStart = tableViewData.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, tableViewData.length);
  const isKycView = currentView === "video_kyc";

  return (
    <>
      <div className="vd-page">
        <PageHeader
          title="Driver Applications"
          description={`${allTrackedApplications.length} drivers in onboarding · review documents, video KYC and driving tests`}
          icon={<ClipboardCheck size={20} />}
          actions={
            <Tooltip title="Refresh">
              <Button
                icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />}
                onClick={() => dispatch(fetchDrivers())}
                aria-label="Refresh applications"
              />
            </Tooltip>
          }
        />

        <div className="flex-1 min-h-0 flex flex-col gap-4 px-6 pb-5">
          <ApplicationStats
            drivers={allTrackedApplications}
            loading={loading}
            onSelectView={handleViewChange}
            activeView={currentView}
          />

          {loading && allTrackedApplications.length === 0 ? (
            <div className="vd-card flex-1 flex items-center justify-center">
              <Spin size="large" />
            </div>
          ) : error ? (
            <div className="vd-card flex-1">
              <EmptyState
                icon={<AlertTriangle size={20} />}
                title="Couldn't load applications"
                description={String(error)}
                action={<Button onClick={() => dispatch(fetchDrivers())}>Try again</Button>}
              />
            </div>
          ) : isKycView ? (
            <div className="flex-1 min-h-0">
              <VideoKycQueueSection
                drivers={filteredData}
                loading={loading}
                onJoinCall={handleStartVideoKyc}
                onViewDetails={openApproval}
                onRefresh={() => dispatch(fetchDrivers())}
                kycLoadingDriverId={kycLoadingDriverId}
              />
            </div>
          ) : (
            <section className="vd-card flex-1 min-h-[420px] flex flex-col overflow-hidden">
              {/* Toolbar */}
              <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                <SearchInput
                  value={filters.search}
                  onChange={(search) => applyFilters({ search })}
                  placeholder="Search name, ID or phone…"
                  className="w-full sm:w-64 lg:w-72"
                />
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <Select
                    mode="multiple"
                    placeholder="Status"
                    className="min-w-[140px]"
                    options={STATUSES.map((s) => ({ label: formatStatusLabel(s), value: s }))}
                    value={filters.status}
                    onChange={(val) => applyFilters({ status: val })}
                    maxTagCount="responsive"
                    allowClear
                  />
                  <Select
                    mode="multiple"
                    placeholder="Onboarding step"
                    className="min-w-[190px]"
                    options={ONBOARDING_STEPS.map((s) => ({ label: s.label, value: s.value }))}
                    value={filters.onboarding_status}
                    onChange={(val) => applyFilters({ onboarding_status: val })}
                    maxTagCount="responsive"
                    allowClear
                  />
                  <DatePicker
                    placeholder="Applied on"
                    className="w-[140px]"
                    value={filters.joined_at ? dayjs(filters.joined_at) : null}
                    onChange={(date) => applyFilters({ joined_at: date ? date.toDate() : null })}
                  />
                  {hasActiveFilters && (
                    <Button type="text" icon={<X size={14} />} onClick={() => setFilters(DEFAULT_FILTERS)}>
                      Clear
                    </Button>
                  )}
                </div>
              </div>

              {currentView === "driving_test" && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-brand-50/60 dark:bg-brand-500/10 border-b border-brand-100 dark:border-brand-500/20">
                  <span className="text-[13px] text-brand-800 dark:text-brand-200 flex items-center gap-2">
                    <Info size={15} className="shrink-0" />
                    These drivers passed documents and video KYC. They move to Drivers once their driving test is approved.
                  </span>
                  <Button size="small" type="primary" icon={<Car size={14} />} onClick={() => navigate("/driving-tests")}>
                    Open driving tests
                  </Button>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-hidden">
                <DriverTable
                  data={tableViewData}
                  variant="applications"
                  currentPage={currentPage}
                  pageSize={pageSize}
                  onPageChange={(page, size) => {
                    setCurrentPage(page);
                    setPageSize(size);
                  }}
                  onViewDetails={openApproval}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
                <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
                  Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of{" "}
                  <b className="text-gray-700 dark:text-gray-200">{tableViewData.length}</b> applications
                </span>
                <Pagination
                  current={currentPage}
                  pageSize={pageSize}
                  total={tableViewData.length}
                  onChange={(page, size) => {
                    setCurrentPage(page);
                    setPageSize(size);
                  }}
                  showSizeChanger
                  pageSizeOptions={[10, 15, 20, 50, 100]}
                  size="small"
                />
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Driver Details & Document Review Modal */}
      <DriverApprovalModal
        driver={selectedDriverForApproval}
        open={approvalModalOpen}
        onClose={() => {
          setApprovalModalOpen(false);
          setTimeout(() => setSelectedDriverForApproval(null), 300);
        }}
      />

      {/* Live Video KYC Call Modal */}
      {videoKycOpen && (
        <VideoKycModal
          open={videoKycOpen}
          sessionData={videoKycSession}
          onClose={() => {
            setVideoKycOpen(false);
            setVideoKycSession(null);
          }}
          onSessionComplete={() => {
            setVideoKycOpen(false);
            setVideoKycSession(null);
            dispatch(fetchDrivers());
          }}
        />
      )}
    </>
  );
};

export default DriverApplications;
