import React, { useState, useEffect, useCallback } from "react";
import {
  Pagination,
  Avatar,
  Table, Tag, Upload, message, Typography, Tooltip, DatePicker, Select, Button
} from "antd";
import {
  UserOutlined,
  CheckCircleFilled,
  ExclamationCircleFilled,
} from "@ant-design/icons";
import { CheckCircle2, Clock, Download, FileSpreadsheet, RefreshCcw, RefreshCw, Upload as UploadIcon, Users, X } from "lucide-react";
import { EmptyState, PageHeader, SearchInput, SegmentedTabs, StatCard } from "../components/ui";
import * as XLSX from "xlsx";
import axiosIns from "../api/axios";
import dayjs from "dayjs";
import { useHasPermission } from "../hooks/usePermission";

const { Text } = Typography;
const { RangePicker } = DatePicker;

interface DriverData {
  driver_name: string;
  phone: string;
  mail: string;
  address: string;
  pincode: string;
  district: string;
  state: string;
  country: string;
  status: string;
  onboarding_status?: string;
  has_account?: boolean;
  is_onboarded?: boolean;
  created_at: string;
  updated_at: string;
  joined_date: string;
}

export interface Filters {
  search: string;
  status: string[];
  state: string[];
  joined_range: [dayjs.Dayjs, dayjs.Dayjs] | null;
}

const DriverReconciliation: React.FC = () => {
  const canUpdate = useHasPermission("drivers_outreach", "update");
  const canCreate = useHasPermission("drivers_outreach", "create");

  const [drivers, setDrivers] = useState<DriverData[]>([]);
  const [filteredDrivers, setFilteredDrivers] = useState<DriverData[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [filters, setFilters] = useState<Filters>({
    search: "",
    status: [],
    state: [],
    joined_range: null,
  });

  const [currentView, setCurrentView] = useState<"all" | "active" | "verified" | "pending" | "inactive">("all");

  const [pageSize, setPageSize] = useState(15);
  const [currentPage, setCurrentPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const rowsResponse = await axiosIns.get("/api/driver-reconciliation/rows?limit=1000");
      const rows = rowsResponse.data?.data?.rows || [];
      setDrivers(rows);

      if (rows.length > 0 && !lastSyncedAt) {
        const latestUpdate = rows.reduce(
          (max: string, r: any) => (r.updated_at > max ? r.updated_at : max),
          rows[0].updated_at,
        );
        setLastSyncedAt(latestUpdate);
      }
    } catch (err: any) {
      console.error("Failed to load reconciliation data:", err);
      message.error("Failed to load driver data");
    } finally {
      setLoading(false);
    }
  }, [lastSyncedAt]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const response = await axiosIns.post("/api/driver-reconciliation/sync");
      if (response.data.success) {
        message.success(response.data.message);
        setLastSyncedAt(dayjs().toISOString());
        loadData();
      }
    } catch (err: any) {
      console.error("Sync failed:", err);
      message.error("Failed to sync driver records");
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    let result = [...drivers];

    // View Filtering
    if (currentView !== "all") {
      result = result.filter((d) => d.status?.toLowerCase() === currentView);
    }

    if (filters.search) {
      const search = filters.search.toLowerCase();
      result = result.filter(
        (d) =>
          d.driver_name?.toLowerCase().includes(search) ||
          d.phone?.includes(search) ||
          d.mail?.toLowerCase().includes(search),
      );
    }

    if (filters.status && filters.status.length > 0) {
      result = result.filter((d) => filters.status.includes(d.status?.toLowerCase()));
    }

    if (filters.state && filters.state.length > 0) {
      result = result.filter((d) => filters.state.includes(d.state));
    }

    if (filters.joined_range) {
      const [start, end] = filters.joined_range;
      result = result.filter((d) => {
        if (!d.joined_date) return false;
        const jDate = dayjs(d.joined_date);
        return (jDate.isAfter(start.startOf("day")) || jDate.isSame(start.startOf("day"))) &&
          (jDate.isBefore(end.endOf("day")) || jDate.isSame(end.endOf("day")));
      });
    }

    setFilteredDrivers(result);
  }, [drivers, filters, currentView]);

  const applyFilters = (values: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...values }));
  };

  const hasActiveFilters =
    filters.search || filters.status.length > 0 || filters.state.length > 0 || filters.joined_range;

  // Keyboard Shortcuts: Alt+E for Export, Alt+I for Import
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        exportTemplate();
      }
      if (e.altKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        if (canCreate) {
          const uploadEl = document.querySelector(".import-upload input") as HTMLInputElement;
          uploadEl?.click();
        } else {
          message.warning("You do not have permission to import data.");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canCreate]);

  const exportTemplate = () => {
    const headers = [
      "Driver Name",
      "Phone",
      "Email",
      "Address",
      "Pincode",
      "District",
      "State",
      "Country",
      "Status",
      "Created At",
      "Updated At",
      "Joined Date",
    ];

    const sampleRow = {
      "Driver Name": "John Doe",
      Phone: "9876543210",
      Email: "john@example.com",
      Address: "123 Main St",
      Pincode: "110001",
      District: "Central Delhi",
      State: "Delhi",
      Country: "India",
      Status: "active",
      "Created At": dayjs().format("YYYY-MM-DD"),
      "Updated At": dayjs().format("YYYY-MM-DD"),
      "Joined Date": dayjs().format("YYYY-MM-DD"),
    };

    const ws = XLSX.utils.json_to_sheet([sampleRow], { header: headers });

    const wscols = headers.map(() => ({ wch: 20 }));
    ws["!cols"] = wscols;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Drivers");
    XLSX.writeFile(wb, `Driver_Template_${dayjs().format("YYYYMMDD")}.xlsx`);
    message.success("Template exported successfully!");
  };

  const handleImport = (file: File) => {
    const reader = new FileReader();
    setImporting(true);
    reader.onload = async (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json<DriverData>(worksheet);

        if (jsonData.length === 0) {
          message.error("The uploaded file is empty.");
          return;
        }

        try {
          const payload = {
            filename: file.name,
            data: jsonData,
          };
          await axiosIns.post("/api/driver-reconciliation/process", payload);
          message.success(`${jsonData.length} driver records imported successfully!`);
          loadData();
        } catch (err: any) {
          console.error("Backend import failed:", err);
          message.warning("Import failed: " + (err.response?.data?.message || err.message));
        }
      } catch (error) {
        message.error("Failed to parse the file. Please ensure it's a valid Excel/CSV.");
      } finally {
        setImporting(false);
      }
    };
    reader.onerror = () => {
      message.error("File reading failed.");
      setImporting(false);
    };
    reader.readAsBinaryString(file);
    return false;
  };

  const columns = [
    {
      title: "Driver Name",
      dataIndex: "driver_name",
      key: "name",
      width: 200,
      render: (text: string, record: DriverData) => (
        <div className="reconciliation-driver-wrapper">
          <Avatar
            icon={<UserOutlined />}
            size={32}
            className="driver-avatar"
          >
            {text?.charAt(0)}
          </Avatar>
          <div className="driver-name-wrapper">
            <Text className="driver-name-text">
              {text}
            </Text>
            <div className="driver-id-wrapper group/copy">
              <Text className="driver-id-text">
                {record.phone || "NEW"}
              </Text>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Contact Info",
      key: "contact",
      width: 160,
      render: (_: any, record: DriverData) => (
        <div className="flex flex-col gap-[0.125rem]">
          <Text className="text-[13px] font-semibold text-[#475569] dark:text-[#cbd5e1]">
            {record.phone}
          </Text>
          <Text className="text-[12px] font-black text-[#94a3b8] dark:text-[#64748b]">
            {record.mail}
          </Text>
        </div>
      ),
    },
    {
      title: "Location",
      key: "location",
      render: (_: any, record: DriverData) => (
        <Tooltip
          title={`${record.address}, ${record.district}, ${record.state}, ${record.pincode}`}
        >
          <div className="max-w-[200px] truncate text-[12px] text-slate-500 dark:text-slate-400">
            {record.address}, {record.state}
          </div>
        </Tooltip>
      ),
    },
    {
      title: "District",
      dataIndex: "district",
      key: "district",
      render: (text: string) => (
        <Text className="text-[12px] text-slate-600 dark:text-slate-300 font-medium">{text}</Text>
      ),
    },
    {
      title: "Onboarding Status",
      key: "onboarding",
      render: (_: any, record: DriverData) => {
        if (!record.has_account) {
          return (
            <Tag color="default" className="rounded-full px-3 text-[10px] font-bold uppercase">
              Not Registered
            </Tag>
          );
        }

        const status = record.onboarding_status || "PHONE_VERIFIED";
        let color = "cyan";

        if (["ACTIVE", "SUBSCRIPTION_ACTIVE"].includes(status)) color = "green";
        else if (["DOCUMENTS_APPROVED", "DOCS_SUBMITTED"].includes(status)) color = "blue";
        else if (status === "DOCS_REJECTED") color = "red";
        else if (["PROFILE_COMPLETED", "ADDRESS_COMPLETED"].includes(status)) color = "cyan";
        else color = "geekblue";

        return (
          <Tag
            color={color}
            className="rounded-full px-3 text-[10px] font-bold uppercase border-none"
          >
            {status.replace(/_/g, " ")}
          </Tag>
        );
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status: string) => {
        let color = "default";
        let icon = null;
        if (status?.toLowerCase() === "active" || status?.toLowerCase() === "verified") {
          color = "success";
          icon = <CheckCircleFilled />;
        } else if (status?.toLowerCase() === "inactive" || status?.toLowerCase() === "suspended") {
          color = "error";
          icon = <ExclamationCircleFilled />;
        } else if (status?.toLowerCase() === "pending") {
          color = "processing";
        }
        return (
          <Tag
            icon={icon}
            color={color}
            className="rounded-full px-3 py-0.5 font-bold uppercase text-[10px]"
          >
            {status}
          </Tag>
        );
      },
    },
    {
      title: "Joined Date",
      dataIndex: "joined_date",
      key: "joined",
      render: (date: string) => (
        <Text className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
          {date ? dayjs(date).format("MMM DD, YYYY") : "N/A"}
        </Text>
      ),
    },
    {
      title: "Last Update",
      dataIndex: "updated_at",
      key: "updated",
      render: (date: string) => (
        <Text type="secondary" className="text-[11px]">
          {date ? dayjs(date).format("DD/MM/YYYY") : "N/A"}
        </Text>
      ),
    },
  ];

  const countBy = (status: string) => drivers.filter((d) => d.status?.toLowerCase() === status).length;
  const rangeStart = filteredDrivers.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, filteredDrivers.length);

  return (
    <>
      <style>
        {`
          .reconciliation-driver-wrapper { display: flex; align-items: center; gap: 0.625rem; }
          .driver-avatar { flex-shrink: 0; background: #eef1fb; color: #263474; font-weight: 600; }
          .dark .driver-avatar { background: rgba(63, 83, 173, 0.15); color: #8f9fdc; }
          .driver-name-wrapper { display: flex; flex-direction: column; justify-content: center; gap: 0.125rem; min-width: 0; }
          .driver-name-text { font-weight: 600; color: #111827; font-size: 13px; line-height: 1.2; }
          .dark .driver-name-text { color: #f9fafb; }
          .driver-id-wrapper { display: flex; align-items: center; gap: 0.375rem; }
          .driver-id-text { font-size: 12px; font-family: ui-monospace, monospace; line-height: 1.2; color: #6b7280; }
          .dark .driver-id-text { color: #9ca3af; }
        `}
      </style>

      <div className="vd-page">
        <PageHeader
          title="Driver outreach"
          description={
            lastSyncedAt
              ? `Imported driver leads · last synced ${dayjs(lastSyncedAt).format("DD MMM, h:mm A")}`
              : "Imported driver leads and their signup progress"
          }
          icon={<FileSpreadsheet size={20} />}
          actions={
            <>
              <Tooltip title="Download the import template (Alt + E)">
                <Button icon={<Download size={15} />} onClick={exportTemplate}>
                  Template
                </Button>
              </Tooltip>
              <Tooltip title={canCreate ? "Import a spreadsheet (Alt + I)" : "You don't have permission to import"}>
                <span>
                  <Upload
                    beforeUpload={handleImport}
                    showUploadList={false}
                    accept=".xlsx,.xls,.csv"
                    className="import-upload"
                    disabled={!canCreate}
                  >
                    <Button type="primary" icon={<UploadIcon size={15} />} loading={importing} disabled={!canCreate}>
                      Import
                    </Button>
                  </Upload>
                </span>
              </Tooltip>
              <Tooltip title={canUpdate ? "Match records with driver accounts" : "You don't have permission to sync"}>
                <Button icon={<RefreshCcw size={15} className={syncing ? "animate-spin" : ""} />} onClick={handleSync} loading={syncing} disabled={!canUpdate}>
                  Sync
                </Button>
              </Tooltip>
              <Tooltip title="Reload">
                <Button icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={loadData} aria-label="Reload" />
              </Tooltip>
            </>
          }
        />

        <div className="flex-1 min-h-0 flex flex-col gap-4 px-6 pb-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatCard label="Imported records" value={drivers.length} icon={<Users size={18} />} tone="brand" loading={loading && drivers.length === 0} />
            <StatCard
              label="Active / verified"
              value={drivers.filter((d) => ["active", "verified"].includes(d.status?.toLowerCase())).length}
              icon={<CheckCircle2 size={18} />}
              tone="green"
              loading={loading && drivers.length === 0}
            />
            <StatCard label="Pending review" value={countBy("pending")} icon={<Clock size={18} />} tone="amber" loading={loading && drivers.length === 0} />
          </div>

          <section className="vd-card flex-1 min-h-[420px] flex flex-col overflow-hidden">
            <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
              <SegmentedTabs
                value={currentView}
                onChange={(k) => {
                  setCurrentView(k);
                  setCurrentPage(1);
                }}
                items={[
                  { key: "all", label: "All", count: drivers.length },
                  { key: "active", label: "Active", count: countBy("active") },
                  { key: "verified", label: "Verified", count: countBy("verified") },
                  { key: "pending", label: "Pending", count: countBy("pending") },
                  { key: "inactive", label: "Inactive", count: countBy("inactive") },
                ]}
              />
              <SearchInput
                value={filters.search}
                onChange={(search) => applyFilters({ search })}
                placeholder="Search name, phone or email…"
                className="w-full sm:w-64"
              />
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <Select
                  mode="multiple"
                  placeholder="State"
                  className="min-w-[150px]"
                  value={filters.state}
                  onChange={(val) => applyFilters({ state: val })}
                  options={Array.from(new Set(drivers.map((d) => d.state))).filter(Boolean).map((s) => ({ value: s, label: s }))}
                  maxTagCount="responsive"
                  allowClear
                />
                <RangePicker
                  value={filters.joined_range}
                  placeholder={["Joined from", "to"]}
                  onChange={(dates) => applyFilters({ joined_range: dates as [dayjs.Dayjs, dayjs.Dayjs] | null })}
                />
                {hasActiveFilters && (
                  <Button type="text" icon={<X size={14} />} onClick={() => setFilters({ search: "", status: [], state: [], joined_range: null })}>
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
              <Table
                columns={columns}
                dataSource={filteredDrivers}
                loading={importing || loading}
                pagination={{ position: ["none"], current: currentPage, pageSize: pageSize }}
                tableLayout="fixed"
                className="vd-table"
                scroll={{ x: 1200, y: "calc(100vh - 440px)" }}
                rowKey={(record, index) => (record?.phone || index || 0).toString() + (index || 0)}
                locale={{
                  emptyText: (
                    <EmptyState
                      icon={<FileSpreadsheet size={20} />}
                      title="No outreach records"
                      description={
                        canCreate
                          ? "Download the template, fill it in, then import it to get started."
                          : "No records yet. Ask an administrator to import data."
                      }
                    />
                  ),
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
              <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
                Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of{" "}
                <b className="text-gray-700 dark:text-gray-200">{filteredDrivers.length}</b> records
              </span>
              <Pagination
                current={currentPage}
                pageSize={pageSize}
                total={filteredDrivers.length}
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
    </>
  );
};

export default DriverReconciliation;
