import React, { useState, useEffect, useCallback } from "react";
import { Pagination, Avatar, Table, Upload, message, Tooltip, DatePicker, Select, Button, Dropdown } from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  ChevronDown,
  Copy,
  Download,
  FileDown,
  FileSpreadsheet,
  MessageCircle,
  Phone,
  PhoneOff,
  RefreshCcw,
  RefreshCw,
  Upload as UploadIcon,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Badge, EmptyState, PageHeader, SearchInput, SegmentedTabs, StatCard, type Tone } from "../components/ui";
import { initialsOf } from "../utils/initials";
import * as XLSX from "xlsx";
import axiosIns from "../api/axios";
import dayjs from "dayjs";
import { useHasPermission } from "../hooks/usePermission";

const { RangePicker } = DatePicker;

type SignupStage = "not_registered" | "in_progress" | "onboarded";

/** Where an imported lead is in the driver signup funnel. */
const signupStage = (d: { has_account?: boolean; is_onboarded?: boolean; onboarding_status?: string }): SignupStage => {
  if (!d.has_account) return "not_registered";
  if (d.is_onboarded || ["ACTIVE", "SUBSCRIPTION_ACTIVE"].includes(d.onboarding_status || "")) return "onboarded";
  return "in_progress";
};

const ONBOARDING_LABEL: Record<string, { label: string; tone: Tone }> = {
  PHONE_VERIFIED: { label: "Phone verified", tone: "sky" },
  PROFILE_COMPLETED: { label: "Profile done", tone: "sky" },
  ADDRESS_COMPLETED: { label: "Address done", tone: "sky" },
  DOCS_SUBMITTED: { label: "Docs submitted", tone: "brand" },
  DOCUMENTS_APPROVED: { label: "Docs approved", tone: "brand" },
  DOCS_REJECTED: { label: "Docs rejected", tone: "red" },
  ACTIVE: { label: "Onboarded", tone: "green" },
  SUBSCRIPTION_ACTIVE: { label: "Onboarded", tone: "green" },
};

const LEAD_STATUS_TONE: Record<string, Tone> = {
  active: "green",
  verified: "green",
  pending: "amber",
  inactive: "gray",
  suspended: "red",
};

const titleCase = (v: string) => v.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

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
  const [signupFilter, setSignupFilter] = useState<SignupStage | "all">("all");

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

    if (signupFilter !== "all") {
      result = result.filter((d) => signupStage(d) === signupFilter);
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
  }, [drivers, filters, currentView, signupFilter]);

  const applyFilters = (values: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...values }));
    setCurrentPage(1);
  };

  const hasActiveFilters =
    filters.search || filters.status.length > 0 || filters.state.length > 0 || filters.joined_range || signupFilter !== "all";

  const clearFilters = () => {
    setFilters({ search: "", status: [], state: [], joined_range: null });
    setSignupFilter("all");
    setCurrentPage(1);
  };

  /** Export exactly what's on screen (all pages) — e.g. a calling list of leads who haven't signed up. */
  const exportCurrentList = () => {
    if (!filteredDrivers.length) {
      message.info("Nothing to export for the current filters");
      return;
    }
    const rows = filteredDrivers.map((d) => ({
      "Driver Name": d.driver_name,
      Phone: d.phone,
      Email: d.mail,
      Address: d.address,
      Pincode: d.pincode,
      District: d.district,
      State: d.state,
      "Lead Status": d.status,
      Signup: { not_registered: "Not registered", in_progress: "In progress", onboarded: "Onboarded" }[signupStage(d)],
      "Onboarding Step": d.has_account ? d.onboarding_status || "" : "",
      "Joined Date": d.joined_date ? dayjs(d.joined_date).format("YYYY-MM-DD") : "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = Object.keys(rows[0]).map(() => ({ wch: 20 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Outreach");
    XLSX.writeFile(wb, `Driver_Outreach_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`);
    message.success(`Exported ${rows.length} records`);
  };

  const copyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    message.success("Phone number copied");
  };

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

  const columns: ColumnsType<DriverData> = [
    {
      title: "Driver",
      dataIndex: "driver_name",
      key: "name",
      width: 240,
      fixed: "left",
      render: (text: string, record) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar size={32} className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 !text-[12px] !font-semibold shrink-0">
            {initialsOf(text)}
          </Avatar>
          <div className="min-w-0">
            <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{text || "Unnamed"}</p>
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 truncate">{record.mail || "No email"}</p>
          </div>
        </div>
      ),
    },
    {
      title: "Phone",
      dataIndex: "phone",
      key: "phone",
      width: 190,
      render: (phone: string) =>
        phone ? (
          <div className="flex items-center gap-1 group">
            <span className="font-mono text-[12.5px] text-gray-800 dark:text-gray-200">{phone}</span>
            <span className="flex items-center opacity-60 group-hover:opacity-100 transition-opacity">
              <Tooltip title="Copy">
                <button type="button" aria-label={`Copy ${phone}`} onClick={() => copyPhone(phone)} className="w-6 h-6 rounded flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
                  <Copy size={12} />
                </button>
              </Tooltip>
              <Tooltip title="Call">
                <a href={`tel:${phone}`} aria-label={`Call ${phone}`} className="w-6 h-6 rounded flex items-center justify-center text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
                  <Phone size={12} />
                </a>
              </Tooltip>
              <Tooltip title="WhatsApp">
                <a
                  href={`https://wa.me/${phone.replace(/\D/g, "").length === 10 ? "91" : ""}${phone.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`WhatsApp ${phone}`}
                  className="w-6 h-6 rounded flex items-center justify-center text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <MessageCircle size={12} />
                </a>
              </Tooltip>
            </span>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1 text-[12px] text-gray-400">
            <PhoneOff size={12} /> No phone
          </span>
        ),
    },
    {
      title: "Location",
      key: "location",
      width: 200,
      render: (_, record) => {
        const full = [record.address, record.district, record.state, record.pincode].filter(Boolean).join(", ");
        return (
          <Tooltip title={full || undefined}>
            <div className="min-w-0">
              <p className="m-0 text-[12.5px] text-gray-800 dark:text-gray-200 truncate">{[record.district, record.state].filter(Boolean).join(", ") || "—"}</p>
              <p className="m-0 text-[11.5px] text-gray-500 dark:text-gray-400 truncate">{record.pincode ? `PIN ${record.pincode}` : record.address}</p>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: "Signup",
      key: "signup",
      width: 170,
      render: (_, record) => {
        const stage = signupStage(record);
        if (stage === "not_registered") return <Badge tone="gray">Not registered</Badge>;
        const meta = ONBOARDING_LABEL[record.onboarding_status || "PHONE_VERIFIED"] || {
          label: titleCase(record.onboarding_status || "In progress"),
          tone: "sky" as Tone,
        };
        return (
          <Badge tone={meta.tone} dot>
            {meta.label}
          </Badge>
        );
      },
    },
    {
      title: "Lead status",
      dataIndex: "status",
      key: "status",
      width: 120,
      render: (status: string) => (status ? <Badge tone={LEAD_STATUS_TONE[status.toLowerCase()] || "gray"}>{titleCase(status)}</Badge> : <span className="text-gray-400">—</span>),
    },
    {
      title: "Joined",
      dataIndex: "joined_date",
      key: "joined",
      width: 120,
      sorter: (a, b) => dayjs(a.joined_date || 0).valueOf() - dayjs(b.joined_date || 0).valueOf(),
      render: (date: string) => <span className="text-[12.5px] text-gray-700 dark:text-gray-300">{date ? dayjs(date).format("D MMM YYYY") : "—"}</span>,
    },
    {
      title: "Updated",
      dataIndex: "updated_at",
      key: "updated",
      width: 120,
      sorter: (a, b) => dayjs(a.updated_at || 0).valueOf() - dayjs(b.updated_at || 0).valueOf(),
      render: (date: string) =>
        date ? (
          <Tooltip title={dayjs(date).format("D MMM YYYY, h:mm A")}>
            <span className="text-[12px] text-gray-500 dark:text-gray-400">{dayjs(date).format("D MMM YYYY")}</span>
          </Tooltip>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
  ];

  const countBy = (status: string) => drivers.filter((d) => d.status?.toLowerCase() === status).length;
  const funnel = drivers.reduce(
    (acc, d) => {
      acc[signupStage(d)] += 1;
      return acc;
    },
    { not_registered: 0, in_progress: 0, onboarded: 0 } as Record<SignupStage, number>,
  );
  const pct = (n: number) => (drivers.length ? Math.round((n / drivers.length) * 100) : 0);
  const statsLoading = loading && drivers.length === 0;
  const rangeStart = filteredDrivers.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, filteredDrivers.length);

  return (
    <>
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
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    { key: "list", icon: <FileDown size={14} />, label: `Export current list (${filteredDrivers.length})`, onClick: exportCurrentList },
                    { key: "template", icon: <FileSpreadsheet size={14} />, label: "Download import template  ·  Alt+E", onClick: exportTemplate },
                  ],
                }}
              >
                <Button icon={<Download size={15} />}>
                  <span className="inline-flex items-center gap-1">
                    Export <ChevronDown size={13} />
                  </span>
                </Button>
              </Dropdown>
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
                  Sync accounts
                </Button>
              </Tooltip>
              <Tooltip title="Reload">
                <Button icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={loadData} aria-label="Reload" />
              </Tooltip>
            </>
          }
        />

        <div className="flex-1 min-h-0 flex flex-col gap-4 px-6 pb-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <StatCard label="Imported leads" value={drivers.length.toLocaleString("en-IN")} icon={<Users size={18} />} tone="brand" loading={statsLoading} hint="From uploaded sheets" />
            <StatCard
              label="Not signed up yet"
              value={funnel.not_registered.toLocaleString("en-IN")}
              icon={<UserPlus size={18} />}
              tone="amber"
              loading={statsLoading}
              hint={funnel.not_registered ? <button type="button" onClick={() => { setSignupFilter("not_registered"); setCurrentPage(1); }} className="p-0 border-0 bg-transparent cursor-pointer text-brand-600 dark:text-brand-300 hover:underline text-[12px]">Show calling list</button> : "Everyone has an account"}
            />
            <StatCard label="Signing up" value={funnel.in_progress.toLocaleString("en-IN")} icon={<RefreshCcw size={18} />} tone="sky" loading={statsLoading} hint="Account created, onboarding open" />
            <StatCard label="Onboarded" value={funnel.onboarded.toLocaleString("en-IN")} icon={<UserCheck size={18} />} tone="green" loading={statsLoading} hint={drivers.length ? `${pct(funnel.onboarded)}% conversion` : undefined} />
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
                  value={signupFilter}
                  onChange={(v) => {
                    setSignupFilter(v);
                    setCurrentPage(1);
                  }}
                  className="min-w-[160px]"
                  aria-label="Filter by signup progress"
                  options={[
                    { value: "all", label: "Any signup stage" },
                    { value: "not_registered", label: `Not registered (${funnel.not_registered})` },
                    { value: "in_progress", label: `Signing up (${funnel.in_progress})` },
                    { value: "onboarded", label: `Onboarded (${funnel.onboarded})` },
                  ]}
                />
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
                  <Button type="text" icon={<X size={14} />} onClick={clearFilters}>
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
                scroll={{ x: 1160, y: "calc(100vh - 470px)" }}
                size="middle"
                rowKey={(record, index) => (record?.phone || index || 0).toString() + (index || 0)}
                locale={{
                  emptyText: hasActiveFilters && drivers.length ? (
                    <EmptyState
                      icon={<Users size={20} />}
                      title="No records match these filters"
                      description="Try a different search or clear the filters."
                      action={<Button onClick={clearFilters}>Clear filters</Button>}
                    />
                  ) : (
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
