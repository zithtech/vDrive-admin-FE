import { useState, useEffect, useMemo } from "react";
import { Users, RefreshCw, Star, X, AlertTriangle } from "lucide-react";
import { Select, DatePicker, Slider, Spin, Pagination, Button, Popover, Tooltip } from "antd";
import dayjs from "dayjs";
import DriverTable from "../components/DriverTable/DriverTable";
import DriverStats from "../components/Drivers/DriverStats";
import { PageHeader, SegmentedTabs, SearchInput, EmptyState } from "../components/ui";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchDrivers } from "../store/slices/driverSlice";
import type { Driver, DriverStatus } from "../store/slices/driverSlice";
import { isOnboardingCompleted } from "../utils/driverOnboarding";

export interface Filters {
  search: string;
  status: DriverStatus[];
  plan: string[];
  rating: [number, number];
  joined_at: Date | null;
}

const STATUSES: DriverStatus[] = ["active", "inactive", "suspended", "rejected", "blocked"];

const DEFAULT_FILTERS: Filters = { search: "", status: [], plan: [], rating: [0, 5], joined_at: null };

const Drivers = () => {
  const dispatch = useAppDispatch();
  const { drivers: DATA, loading, error } = useAppSelector((state) => state.drivers);
  const [filteredData, setFilteredData] = useState<Driver[]>(DATA);

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  const [currentView, setCurrentView] = useState<"all" | "active" | "restricted">("all");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);

  useEffect(() => {
    dispatch(fetchDrivers());
  }, [dispatch]);

  // Dynamic plan options from data
  const planOptions = useMemo(() => {
    const plans = new Set<string>();
    DATA.forEach((d) => {
      if (d.active_subscription?.plan_name) {
        plans.add(d.active_subscription.plan_name);
      }
    });
    return Array.from(plans)
      .sort()
      .map((p) => ({ value: p, label: p }));
  }, [DATA]);

  useEffect(() => {
    let tempData = Array.isArray(DATA) ? [...DATA] : [];

    // Show only drivers who have completed all verification stages (Docs + Video KYC + Driving Test)
    tempData = tempData.filter((d) => isOnboardingCompleted(d));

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

    // Subscription Plan Filter
    if (filters.plan.length > 0) {
      const selectedPlans = Array.isArray(filters.plan) ? filters.plan : [filters.plan];
      tempData = tempData.filter((driver) =>
        selectedPlans.includes(driver.active_subscription?.plan_name || ""),
      );
    }

    // Rating range filter
    if (filters.rating && (filters.rating[0] > 0 || filters.rating[1] < 5)) {
      const [min, max] = filters.rating;
      tempData = tempData.filter((item) => {
        const itemValue = Number(item.rating ?? 0);
        return itemValue >= min && itemValue <= max;
      });
    }

    if (filters.joined_at) {
      tempData = tempData.filter((driver) =>
        dayjs(driver.created_at).isSame(filters.joined_at, "day"),
      );
    }

    setCurrentPage(1);
    setFilteredData(tempData);
  }, [DATA, filters]);

  const { allFleetDrivers, activeDrivers, restrictedDrivers } = useMemo(() => {
    return {
      allFleetDrivers: filteredData.filter((d) => d.status !== "rejected"),
      activeDrivers: filteredData.filter((d) => d.status === "active"),
      restrictedDrivers: filteredData.filter(
        (d) => d.status !== "active" && isOnboardingCompleted(d),
      ),
    };
  }, [filteredData]);

  const onboardedDrivers = useMemo(
    () => (Array.isArray(DATA) ? DATA.filter((d) => isOnboardingCompleted(d)) : []),
    [DATA],
  );

  const ratingFiltered = filters.rating[0] > 0 || filters.rating[1] < 5;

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
    filters.plan.length > 0 ||
    filters.joined_at ||
    filters.rating[0] > 0 ||
    filters.rating[1] < 5;

  const viewData =
    currentView === "all" ? allFleetDrivers : currentView === "active" ? activeDrivers : restrictedDrivers;
  const rangeStart = viewData.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, viewData.length);

  return (
    <div className="vd-page">
      <PageHeader
        title="Drivers"
        description="Monitor and manage your onboarded fleet"
        icon={<Users size={20} />}
        actions={
          <Tooltip title="Refresh">
            <Button
              icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />}
              onClick={() => dispatch(fetchDrivers())}
              aria-label="Refresh drivers"
            />
          </Tooltip>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col gap-4 px-6 pb-5">
        <DriverStats drivers={onboardedDrivers} loading={loading} />

        <section className="vd-card flex-1 min-h-[420px] flex flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <SegmentedTabs
              value={currentView}
              onChange={(key) => {
                setCurrentView(key);
                setCurrentPage(1);
              }}
              items={[
                { key: "all", label: "All", count: allFleetDrivers.length },
                { key: "active", label: "Active", count: activeDrivers.length },
                { key: "restricted", label: "Restricted", count: restrictedDrivers.length },
              ]}
            />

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
                className="min-w-[130px]"
                options={STATUSES.map((s) => ({ label: s.charAt(0).toUpperCase() + s.slice(1), value: s }))}
                value={filters.status}
                onChange={(val) => applyFilters({ status: val })}
                maxTagCount="responsive"
                allowClear
              />
              <Select
                mode="multiple"
                placeholder="Plan"
                className="min-w-[130px]"
                options={planOptions}
                value={filters.plan}
                onChange={(val) => applyFilters({ plan: val })}
                maxTagCount="responsive"
                allowClear
                notFoundContent={<span className="text-xs text-gray-400">No plans</span>}
              />
              <DatePicker
                placeholder="Joined on"
                className="w-[140px]"
                value={filters.joined_at ? dayjs(filters.joined_at) : null}
                onChange={(date) => applyFilters({ joined_at: date ? date.toDate() : null })}
              />
              <Popover
                trigger="click"
                placement="bottomRight"
                content={
                  <div className="w-60 py-1">
                    <div className="flex justify-between text-[12px] text-gray-500 mb-1">
                      <span>Rating range</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-100">
                        {filters.rating[0].toFixed(1)} – {filters.rating[1].toFixed(1)} ★
                      </span>
                    </div>
                    <Slider
                      range
                      min={0}
                      max={5}
                      step={0.1}
                      value={filters.rating}
                      onChange={(val: number[]) => applyFilters({ rating: [val[0], val[1]] })}
                      tooltip={{ formatter: (v) => `${v}★` }}
                    />
                  </div>
                }
              >
                <Button icon={<Star size={14} />} type={ratingFiltered ? "primary" : "default"} ghost={!!ratingFiltered}>
                  {ratingFiltered ? `${filters.rating[0]}–${filters.rating[1]}★` : "Rating"}
                </Button>
              </Popover>
              {hasActiveFilters && (
                <Button type="text" icon={<X size={14} />} onClick={() => setFilters(DEFAULT_FILTERS)}>
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 min-h-0 overflow-hidden">
            {loading && DATA.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <Spin size="large" />
              </div>
            ) : error ? (
              <EmptyState
                icon={<AlertTriangle size={20} />}
                title="Couldn't load drivers"
                description={String(error)}
                action={<Button onClick={() => dispatch(fetchDrivers())}>Try again</Button>}
              />
            ) : (
              <DriverTable
                data={viewData}
                currentPage={currentPage}
                pageSize={pageSize}
                onPageChange={(page, size) => {
                  setCurrentPage(page);
                  setPageSize(size);
                }}
              />
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of{" "}
              <b className="text-gray-700 dark:text-gray-200">{viewData.length}</b> drivers
            </span>
            <Pagination
              current={currentPage}
              pageSize={pageSize}
              total={viewData.length}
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
      </div>
    </div>
  );
};

export default Drivers;
