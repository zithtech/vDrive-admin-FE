import { useState, useEffect, useMemo } from "react";
import { Users, RefreshCw, X } from "lucide-react";
import { Button, Select, DatePicker, Spin, Pagination, Tooltip } from "antd";
import { useDispatch, useSelector } from "react-redux";
import dayjs from "dayjs";
import type { AppDispatch, RootState } from "../store";
import { fetchCustomers } from "../store/slices/customerSlice";
import CustomerTable from "../components/CustomerTable/CustomerTable";
import CustomerStats from "../components/Customers/CustomerStats";
import { PageHeader, SearchInput, SegmentedTabs } from "../components/ui";

export type CustomerStatus = "active" | "inactive" | "suspended" | "blocked";

export interface EmergencyContact {
  name: string;
  phone: string;
  relationship?: string;
}

export interface Customer {
  id: string;
  full_name: string;
  email: string;
  phone_number: string;
  status: CustomerStatus;
  updated_at: string;
  created_at: string;
  gender?: string;
  role?: string;
  emergency_contacts?: EmergencyContact[];
  user_code?: string;
  total_trips?: number;
}

export interface Filters {
  status: CustomerStatus[];
  updated_at: Date | null;
  created_at: Date | null;
}

const STATUSES = ["active", "inactive", "suspended", "blocked"];

const Customers = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { customers, loading } = useSelector((state: RootState) => state.customers);
  const { role } = useSelector((state: RootState) => state.auth);
  const isSuperAdmin = role === "super_admin";

  const [filters, setFilters] = useState<Filters>({
    status: [],
    updated_at: null,
    created_at: null,
  });

  const [globalSearch, setGlobalSearch] = useState("");
  const [currentView, setCurrentView] = useState<"all" | "active" | "inactive" | "restricted">("all");

  const [filteredData, setFilteredData] = useState<Customer[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    dispatch(fetchCustomers());
  }, [dispatch]);

  const customersArray = useMemo(() => {
    return Array.isArray(customers) ? customers : (customers as any)?.data || (customers as any)?.users || [];
  }, [customers]);

  useEffect(() => {
    let tempData = [...customersArray];
    if (filters?.status?.length > 0) {
      const selectedStatuses = Array.isArray(filters?.status) ? filters?.status : [filters?.status];
      tempData = tempData.filter((customer) => selectedStatuses.includes(customer?.status));
    }
    if (filters?.updated_at) {
      tempData = tempData.filter((customer) =>
        dayjs(customer?.updated_at).isSame(filters?.updated_at, "day"),
      );
    }
    if (filters?.created_at) {
      tempData = tempData.filter((customer) =>
        dayjs(customer?.created_at).isSame(filters?.created_at, "day"),
      );
    }

    if (globalSearch) {
      const searchLower = globalSearch.toLowerCase();
      tempData = tempData.filter((customer) =>
        customer?.full_name?.toLowerCase().includes(searchLower) ||
        customer?.email?.toLowerCase().includes(searchLower) ||
        customer?.phone_number?.toLowerCase().includes(searchLower) ||
        customer?.user_code?.toLowerCase().includes(searchLower)
      );
    }

    setFilteredData(tempData);
  }, [customersArray, filters, globalSearch]);

  const { allCustomers, activeCustomers, inactiveCustomers, restrictedCustomers } = useMemo(() => {
    return {
      allCustomers: filteredData,
      activeCustomers: filteredData.filter((d) => d.status === "active"),
      inactiveCustomers: filteredData.filter((d) => d.status === "inactive"),
      restrictedCustomers: filteredData.filter((d) => d.status === "suspended" || d.status === "blocked"),
    };
  }, [filteredData]);

  const displayedData = useMemo(() => {
    if (currentView === "active") return activeCustomers;
    if (currentView === "inactive") return inactiveCustomers;
    if (currentView === "restricted") return restrictedCustomers;
    return allCustomers;
  }, [currentView, allCustomers, activeCustomers, inactiveCustomers, restrictedCustomers]);

  const applyFilters = (values: Partial<Filters>) => {
    setCurrentPage(1);
    setFilters((prev) => ({ ...prev, ...values }));
  };

  const hasActiveFilters =
    filters.status.length > 0 ||
    filters.updated_at ||
    filters.created_at;

  const rangeStart = displayedData.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, displayedData.length);

  return (
    <div className="vd-page">
      <PageHeader
        title="Riders"
        description="Everyone who books rides on the platform"
        icon={<Users size={20} />}
        actions={
          <Tooltip title="Refresh">
            <Button
              icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />}
              onClick={() => dispatch(fetchCustomers())}
              aria-label="Refresh riders"
            />
          </Tooltip>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col gap-4 px-6 pb-5">
        <CustomerStats customers={customersArray} loading={loading} />

        <section className="vd-card flex-1 min-h-[420px] flex flex-col overflow-hidden">
          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <SegmentedTabs
              value={currentView}
              onChange={(k) => {
                setCurrentView(k);
                setCurrentPage(1);
              }}
              items={[
                { key: "all", label: "All", count: allCustomers.length },
                { key: "active", label: "Active", count: activeCustomers.length },
                { key: "inactive", label: "Inactive", count: inactiveCustomers.length },
                { key: "restricted", label: "Restricted", count: restrictedCustomers.length },
              ]}
            />
            <SearchInput
              value={globalSearch}
              onChange={(v) => {
                setGlobalSearch(v);
                setCurrentPage(1);
              }}
              placeholder="Search name, ID, phone or email…"
              className="w-full sm:w-64 lg:w-72"
            />
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <Select
                mode="multiple"
                placeholder="Status"
                className="min-w-[130px]"
                options={STATUSES.map((s) => ({ label: s.charAt(0).toUpperCase() + s.slice(1), value: s }))}
                value={filters.status}
                onChange={(val) => applyFilters({ status: val as CustomerStatus[] })}
                maxTagCount="responsive"
                allowClear
              />
              <DatePicker
                placeholder="Joined on"
                className="w-[140px]"
                value={filters.created_at ? dayjs(filters.created_at) : null}
                onChange={(date) => applyFilters({ created_at: date ? date.toDate() : null })}
              />
              <DatePicker
                placeholder="Updated on"
                className="w-[140px]"
                value={filters.updated_at ? dayjs(filters.updated_at) : null}
                onChange={(date) => applyFilters({ updated_at: date ? date.toDate() : null })}
              />
              {hasActiveFilters && (
                <Button type="text" icon={<X size={14} />} onClick={() => setFilters({ status: [], updated_at: null, created_at: null })}>
                  Clear
                </Button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {loading && displayedData.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <Spin size="large" />
              </div>
            ) : (
              <CustomerTable
                data={displayedData}
                isSuperAdmin={isSuperAdmin}
                currentPage={currentPage}
                pageSize={pageSize}
                onPageChange={(page, size) => {
                  setCurrentPage(page);
                  setPageSize(size);
                }}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of{" "}
              <b className="text-gray-700 dark:text-gray-200">{displayedData.length}</b> riders
            </span>
            <Pagination
              current={currentPage}
              pageSize={pageSize}
              total={displayedData.length}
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

export default Customers;
