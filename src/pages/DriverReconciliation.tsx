import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Avatar, Button, DatePicker, Dropdown, Modal, Pagination, Select, Table, Tooltip, Upload, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import * as XLSX from "xlsx";
import {
  CalendarClock,
  ChevronDown,
  Copy,
  Download,
  FileDown,
  FileSpreadsheet,
  MessageCircle,
  MoreHorizontal,
  NotebookPen,
  Phone,
  PhoneOff,
  Plus,
  RefreshCcw,
  RefreshCw,
  Trash2,
  Upload as UploadIcon,
  UserCheck,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { Badge, EmptyState, PageHeader, SearchInput, SegmentedTabs, StatCard } from "../components/ui";
import { initialsOf } from "../utils/initials";
import { useHasPermission } from "../hooks/usePermission";
import { useAppSelector } from "../store/hooks";
import { errorText } from "../utils/apiError";
import {
  outreachApi,
  type ContactChannel,
  type FollowUpFilter,
  type Lead,
  type LeadListResult,
  type LeadQuery,
  type LeadSort,
  type OutreachStatus,
  type SignupStage,
} from "../api/outreachApi";
import { STAGE_META, STATUS_META, followUpInfo, leadName, stepLabel, waLink } from "../components/Outreach/outreachMeta";
import { ContactModal, LeadFormModal, StatusModal } from "../components/Outreach/LeadModals";
import LeadDrawer from "../components/Outreach/LeadDrawer";

dayjs.extend(relativeTime);
const { RangePicker } = DatePicker;

type TabKey = "all" | "new" | "contacted" | "interested" | "follow_up" | "not_reachable" | "closed" | "converted";
const TAB_STATUSES: Record<TabKey, OutreachStatus[]> = {
  all: [],
  new: ["new"],
  contacted: ["contacted"],
  interested: ["interested"],
  follow_up: ["follow_up"],
  not_reachable: ["not_reachable"],
  closed: ["not_interested", "invalid"],
  converted: ["converted"],
};
const TAB_LABEL: Record<TabKey, string> = {
  all: "All",
  new: "New",
  contacted: "Contacted",
  interested: "Interested",
  follow_up: "Follow-up",
  not_reachable: "Not reachable",
  closed: "Closed",
  converted: "Onboarded",
};
const isTab = (v: string | null): v is TabKey => !!v && v in TAB_STATUSES;

const SORT_OPTIONS: { value: LeadSort; label: string }[] = [
  { value: "recent", label: "Recently updated" },
  { value: "follow_up", label: "Follow-up due first" },
  { value: "joined", label: "Newest joined" },
  { value: "name", label: "Name A–Z" },
  { value: "attempts", label: "Most attempts" },
];

const TEMPLATE_HEADERS = ["Driver Name", "Phone", "Email", "Address", "Pincode", "District", "State", "Country", "Status", "Joined Date"];

const DriverReconciliation: React.FC = () => {
  const canRead = useHasPermission("drivers_outreach", "read");
  const canUpdate = useHasPermission("drivers_outreach", "update");
  const canCreate = useHasPermission("drivers_outreach", "create");
  const canDelete = useHasPermission("drivers_outreach", "delete");
  const canOnboard = useHasPermission("drivers", "create");
  const canViewDrivers = useHasPermission("drivers", "read");
  const meId = useAppSelector((s) => s.auth.currentUser?.id);
  const navigate = useNavigate();

  const [params, setParams] = useSearchParams();
  const tab: TabKey = isTab(params.get("tab")) ? (params.get("tab") as TabKey) : "all";
  const search = params.get("q") || "";
  const stage = (params.get("stage") || undefined) as SignupStage | undefined;
  const owner = params.get("owner") || undefined;
  const followUp = (params.get("followUp") || undefined) as FollowUpFilter | undefined;
  const states = useMemo(() => (params.get("state") ? (params.get("state") as string).split(",") : []), [params]);
  const joinedFrom = params.get("from") || undefined;
  const joinedTo = params.get("to") || undefined;
  const sort = (params.get("sort") || "recent") as LeadSort;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = Number(params.get("size")) || 25;
  const openLeadId = Number(params.get("lead")) || null;

  /** Changes filters (back to page 1 unless the page itself changes). */
  const update = useCallback(
    (patch: Record<string, string | number | null | undefined>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === null || v === "") next.delete(k);
            else next.set(k, String(v));
          }
          if (!("page" in patch) && !("lead" in patch)) next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const [result, setResult] = useState<LeadListResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ states: string[]; admins: { id: string; name: string }[] }>({ states: [], admins: [] });
  const [selected, setSelected] = useState<number[]>([]);
  const [importing, setImporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [contact, setContact] = useState<{ lead: Lead; channel: ContactChannel } | null>(null);
  const [statusFor, setStatusFor] = useState<{ leads: Lead[]; initial?: OutreachStatus } | null>(null);
  const requestId = useRef(0);

  const query: LeadQuery = useMemo(
    () => ({ page, limit: pageSize, search: search || undefined, status: TAB_STATUSES[tab], stage, owner, followUp, state: states, joinedFrom, joinedTo, sort }),
    [page, pageSize, search, tab, stage, owner, followUp, states, joinedFrom, joinedTo, sort],
  );

  const load = useCallback(async () => {
    if (!canRead) return;
    const id = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const r = await outreachApi.list(query);
      if (id === requestId.current) setResult(r);
    } catch (caught) {
      if (id === requestId.current) setLoadError(errorText(caught, "Could not load the leads"));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [query, canRead]);

  const loadMeta = useCallback(() => {
    outreachApi.meta().then(setMeta).catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadMeta();
  }, [loadMeta]);
  // Selection belongs to the rows on screen.
  useEffect(() => setSelected([]), [query]);

  const reloadAll = () => {
    load();
    loadMeta();
  };

  const leads = useMemo(() => result?.leads ?? [], [result]);
  const summary = result?.summary;
  const total = result?.pagination.total ?? 0;
  const counts = result?.counts ?? {};
  const tabCount = (k: TabKey) =>
    k === "all" ? Object.values(counts).reduce((a, b) => a + (b || 0), 0) : TAB_STATUSES[k].reduce((a, s) => a + (counts[s] || 0), 0);
  const selectedLeads = leads.filter((l) => selected.includes(l.id));

  const hasFilters = Boolean(search || stage || owner || followUp || states.length || joinedFrom || joinedTo);
  const clearFilters = () => update({ q: null, stage: null, owner: null, followUp: null, state: null, from: null, to: null });

  /* ─────────────── import / export / sync ─────────────── */

  const handleSync = async () => {
    setSyncing(true);
    try {
      const r = await outreachApi.sync();
      message.success(r.message);
      reloadAll();
    } catch (caught) {
      message.error(errorText(caught, "Could not sync with driver accounts"));
    } finally {
      setSyncing(false);
    }
  };

  const exportTemplate = useCallback(() => {
    const sample = {
      "Driver Name": "Ravi Kumar",
      Phone: "9876543210",
      Email: "ravi@example.com",
      Address: "12 MG Road",
      Pincode: "682001",
      District: "Ernakulam",
      State: "Kerala",
      Country: "India",
      Status: "pending",
      "Joined Date": dayjs().format("YYYY-MM-DD"),
    };
    const ws = XLSX.utils.json_to_sheet([sample], { header: TEMPLATE_HEADERS });
    ws["!cols"] = TEMPLATE_HEADERS.map(() => ({ wch: 20 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Drivers");
    XLSX.writeFile(wb, `Driver_Outreach_Template_${dayjs().format("YYYYMMDD")}.xlsx`);
  }, []);

  const handleImport = (file: File) => {
    const reader = new FileReader();
    setImporting(true);
    reader.onload = async (e) => {
      try {
        const workbook = XLSX.read(e.target?.result, { type: "binary" });
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]]);
        if (!rows.length) {
          message.error("The file is empty.");
          return;
        }
        try {
          const r = await outreachApi.importRows(file.name, rows);
          if (r.errors?.length) {
            Modal.warning({
              title: r.message,
              content: (
                <ul className="m-0 max-h-60 overflow-y-auto pl-4 text-[12.5px]">
                  {r.errors.slice(0, 50).map((x) => (
                    <li key={x.row_index}>
                      Row {x.row_index + 1}: {x.error_message}
                    </li>
                  ))}
                </ul>
              ),
            });
          } else message.success(r.message);
          reloadAll();
        } catch (caught) {
          message.error(errorText(caught, "Import failed"));
        }
      } catch {
        message.error("Could not read the file. Use an Excel or CSV file.");
      } finally {
        setImporting(false);
      }
    };
    reader.onerror = () => {
      message.error("Could not read the file.");
      setImporting(false);
    };
    reader.readAsBinaryString(file);
    return false;
  };

  /** Everything matching the filters (all pages), e.g. a calling list. */
  const exportList = async () => {
    setExporting(true);
    try {
      const all: Lead[] = [];
      for (let p = 1; p <= 50; p++) {
        const r = await outreachApi.list({ ...query, page: p, limit: 200 });
        all.push(...r.leads);
        if (all.length >= r.pagination.total || !r.leads.length) break;
      }
      if (!all.length) {
        message.info("Nothing to export for these filters");
        return;
      }
      const rows = all.map((l) => ({
        Name: l.driver_name || "",
        Phone: l.phone || "",
        Email: l.mail || "",
        "Outreach status": STATUS_META[l.outreach_status].label,
        "Closed reason": l.closed_reason || "",
        Owner: l.assigned_name || "",
        "Next follow-up": l.next_follow_up_at ? dayjs(l.next_follow_up_at).format("YYYY-MM-DD HH:mm") : "",
        Attempts: l.contact_attempts,
        "Last contact": l.last_contacted_at ? dayjs(l.last_contacted_at).format("YYYY-MM-DD HH:mm") : "",
        Signup: STAGE_META[l.stage].label,
        "Signup step": l.has_account ? stepLabel(l.onboarding_status) : "",
        "Driver ID": l.driver_code || "",
        District: l.district || "",
        State: l.state || "",
        Pincode: l.pincode || "",
        "Joined date": l.joined_date ? dayjs(l.joined_date).format("YYYY-MM-DD") : "",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws["!cols"] = Object.keys(rows[0]).map(() => ({ wch: 18 }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Outreach");
      XLSX.writeFile(wb, `Driver_Outreach_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`);
      message.success(`Exported ${rows.length} leads`);
    } catch (caught) {
      message.error(errorText(caught, "Export failed"));
    } finally {
      setExporting(false);
    }
  };

  // Alt+E: template, Alt+I: import, Alt+N: add a lead
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "e") {
        e.preventDefault();
        exportTemplate();
      } else if (k === "i" && canCreate) {
        e.preventDefault();
        (document.querySelector(".import-upload input") as HTMLInputElement | null)?.click();
      } else if (k === "n" && canCreate) {
        e.preventDefault();
        setAdding(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canCreate, exportTemplate]);

  /* ─────────────── bulk actions ─────────────── */

  const runBulk = async (fn: () => Promise<{ message: string; data: { failed: number; changed: number } }>) => {
    try {
      const r = await fn();
      if (r.data.failed && !r.data.changed) message.error(r.message);
      else if (r.data.failed) message.warning(r.message);
      else message.success(r.message);
      setSelected([]);
      load();
    } catch (caught) {
      message.error(errorText(caught, "Bulk action failed"));
    }
  };

  const bulkAssign = (adminId: string | null) => runBulk(() => outreachApi.bulk({ ids: selected, action: "assign", adminId }));
  const bulkWhatsApp = () =>
    Modal.confirm({
      title: `Log a WhatsApp message to ${selected.length} lead${selected.length === 1 ? "" : "s"}?`,
      content: "Use this after sending a broadcast. It counts as a contact attempt on each lead.",
      okText: "Log WhatsApp",
      onOk: () => runBulk(() => outreachApi.bulk({ ids: selected, action: "whatsapp_sent" })),
    });
  const bulkDelete = () =>
    Modal.confirm({
      title: `Delete ${selected.length} lead${selected.length === 1 ? "" : "s"}?`,
      content: "Their call history is removed too. Driver accounts are not touched.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: () => runBulk(() => outreachApi.bulkDelete(selected)),
    });

  const assignItems = (onPick: (id: string | null) => void) => [
    ...(meId ? [{ key: "me", icon: <UserCheck size={14} />, label: "Me", onClick: () => onPick(meId) }] : []),
    ...meta.admins.filter((a) => a.id !== meId).map((a) => ({ key: a.id, label: a.name, onClick: () => onPick(a.id) })),
    { type: "divider" as const },
    { key: "none", label: "Remove owner", onClick: () => onPick(null) },
  ];

  const quickAssign = async (lead: Lead, to: string | null) => {
    try {
      await outreachApi.assign(lead.id, to);
      message.success(to ? "Owner set" : "Owner removed");
      load();
    } catch (caught) {
      message.error(errorText(caught, "Could not change the owner"));
    }
  };

  const openLead = (id: number | null) => update({ lead: id });

  /* ─────────────── table ─────────────── */

  const copyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    message.success("Phone number copied");
  };

  const columns: ColumnsType<Lead> = [
    {
      title: "Lead",
      key: "name",
      width: 230,
      fixed: "left",
      render: (_, l) => (
        <button type="button" onClick={() => openLead(l.id)} className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-left" aria-label={`Open ${leadName(l)}`}>
          <Avatar size={32} className="!shrink-0 !bg-brand-50 !text-[12px] !font-semibold !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300">
            {initialsOf(l.driver_name || "") || <UserRound size={15} />}
          </Avatar>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold text-gray-900 hover:text-brand-700 dark:text-gray-50">{l.driver_name || "Unnamed"}</span>
            <span className="block truncate text-[12px] text-gray-500 dark:text-gray-400">
              {l.driver_code || l.mail || (l.source === "manual" ? "Added by hand" : "No e-mail")}
            </span>
          </span>
        </button>
      ),
    },
    {
      title: "Phone",
      key: "phone",
      width: 180,
      render: (_, l) =>
        l.phone ? (
          <div className="group flex items-center gap-1">
            <span className="font-mono text-[12.5px] text-gray-800 dark:text-gray-200">{l.phone}</span>
            <span className="flex items-center opacity-60 transition-opacity group-hover:opacity-100">
              <Tooltip title="Copy">
                <button type="button" aria-label={`Copy ${l.phone}`} onClick={() => copyPhone(l.phone as string)} className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
                  <Copy size={12} />
                </button>
              </Tooltip>
              <Tooltip title="Call">
                <a href={`tel:${l.phone}`} aria-label={`Call ${l.phone}`} className="flex h-6 w-6 items-center justify-center rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
                  <Phone size={12} />
                </a>
              </Tooltip>
              <Tooltip title="WhatsApp">
                <a href={waLink(l.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${l.phone}`} className="flex h-6 w-6 items-center justify-center rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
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
      title: "Status",
      key: "status",
      width: 150,
      render: (_, l) => {
        const m = STATUS_META[l.outreach_status];
        const badge = (
          <Badge tone={m.tone}>
            <span className="inline-flex items-center gap-1">
              {m.icon}
              {m.label}
            </span>
          </Badge>
        );
        return l.closed_reason ? <Tooltip title={l.closed_reason}>{badge}</Tooltip> : badge;
      },
    },
    {
      title: "Signup",
      key: "signup",
      width: 165,
      render: (_, l) => (
        <Badge tone={STAGE_META[l.stage].tone} dot>
          {l.stage === "in_progress" ? stepLabel(l.onboarding_status) || "Signing up" : STAGE_META[l.stage].label}
        </Badge>
      ),
    },
    {
      title: "Owner",
      key: "owner",
      width: 140,
      render: (_, l) =>
        l.assigned_name ? (
          <span className="truncate text-[12.5px] text-gray-800 dark:text-gray-200">{l.assigned_to === meId ? "You" : l.assigned_name}</span>
        ) : (
          <span className="text-[12px] text-gray-400">No owner</span>
        ),
    },
    {
      title: "Follow-up",
      key: "follow_up",
      width: 160,
      render: (_, l) => {
        const fu = followUpInfo(l.next_follow_up_at);
        return fu ? (
          <Tooltip title={dayjs(l.next_follow_up_at).format("D MMM YYYY, h:mm A")}>
            <span>
              <Badge tone={fu.tone} dot>
                {fu.label}
              </Badge>
            </span>
          </Tooltip>
        ) : (
          <span className="text-gray-400">—</span>
        );
      },
    },
    {
      title: "Last contact",
      key: "last",
      width: 130,
      render: (_, l) =>
        l.last_contacted_at ? (
          <Tooltip title={dayjs(l.last_contacted_at).format("D MMM YYYY, h:mm A")}>
            <span className="text-[12.5px] text-gray-700 dark:text-gray-300">
              {dayjs(l.last_contacted_at).fromNow()}
              <span className="block text-[11.5px] text-gray-400">
                {l.contact_attempts} attempt{l.contact_attempts === 1 ? "" : "s"}
              </span>
            </span>
          </Tooltip>
        ) : (
          <span className="text-[12px] text-gray-400">Never</span>
        ),
    },
    {
      title: "Location",
      key: "location",
      width: 160,
      render: (_, l) => (
        <Tooltip title={[l.address, l.district, l.state, l.pincode].filter(Boolean).join(", ") || undefined}>
          <span className="block truncate text-[12.5px] text-gray-700 dark:text-gray-300">{[l.district, l.state].filter(Boolean).join(", ") || "—"}</span>
        </Tooltip>
      ),
    },
    {
      title: <span className="sr-only">Actions</span>,
      key: "actions",
      width: 96,
      fixed: "right",
      render: (_, l) => (
        <div className="flex items-center justify-end gap-1">
          {canUpdate && (
            <Tooltip title="Log a call or message">
              <Button size="small" icon={<NotebookPen size={13} />} aria-label={`Log contact with ${leadName(l)}`} onClick={() => setContact({ lead: l, channel: "call" })} />
            </Tooltip>
          )}
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                { key: "open", label: "Open", onClick: () => openLead(l.id) },
                ...(canUpdate && l.outreach_status !== "converted"
                  ? [
                      { key: "status", label: "Change status", onClick: () => setStatusFor({ leads: [l] }) },
                      { key: "follow", icon: <CalendarClock size={14} />, label: l.next_follow_up_at ? "Reschedule follow-up" : "Set follow-up", onClick: () => setStatusFor({ leads: [l], initial: "follow_up" }) },
                    ]
                  : []),
                ...(canUpdate && meId && l.assigned_to !== meId ? [{ key: "me", icon: <UserCheck size={14} />, label: "Assign to me", onClick: () => quickAssign(l, meId) }] : []),
                ...(canOnboard && l.stage === "not_registered"
                  ? [{ key: "onboard", icon: <UserPlus size={14} />, label: "Onboard now", onClick: () => navigate(`/driver-offline-onboarding?lead=${l.id}`) }]
                  : []),
              ],
            }}
          >
            <Button size="small" type="text" icon={<MoreHorizontal size={15} />} aria-label={`More actions for ${leadName(l)}`} />
          </Dropdown>
        </div>
      ),
    },
  ];

  const pct = (n: number) => (summary?.total ? Math.round((n / summary.total) * 100) : 0);
  const statsLoading = loading && !result;
  const rangeStart = total ? (page - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(page * pageSize, total);

  return (
    <div className="vd-page">
      <PageHeader
        title="Driver outreach"
        description={
          summary?.last_updated_at
            ? `Work each lead from first call to onboarded · updated ${dayjs(summary.last_updated_at).format("D MMM, h:mm A")}`
            : "Work each lead from first call to onboarded"
        }
        icon={<FileSpreadsheet size={20} />}
        actions={
          <>
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  { key: "list", icon: <FileDown size={14} />, label: `Export this list (${total})`, onClick: exportList, disabled: !total },
                  { key: "template", icon: <FileSpreadsheet size={14} />, label: "Download import template · Alt+E", onClick: exportTemplate },
                ],
              }}
            >
              <Button icon={<Download size={15} />} loading={exporting}>
                <span className="inline-flex items-center gap-1">
                  Export <ChevronDown size={13} />
                </span>
              </Button>
            </Dropdown>
            {canCreate && (
              <Upload beforeUpload={handleImport} showUploadList={false} accept=".xlsx,.xls,.csv" className="import-upload">
                <Tooltip title="Import a spreadsheet (Alt+I)">
                  <Button icon={<UploadIcon size={15} />} loading={importing}>
                    Import
                  </Button>
                </Tooltip>
              </Upload>
            )}
            {canUpdate && (
              <Tooltip title="Match every lead with driver accounts and mark finished signups">
                <Button icon={<RefreshCcw size={15} className={syncing ? "animate-spin" : ""} />} onClick={handleSync} loading={syncing}>
                  Sync accounts
                </Button>
              </Tooltip>
            )}
            {canCreate && (
              <Tooltip title="Alt+N">
                <Button type="primary" icon={<Plus size={15} />} onClick={() => setAdding(true)}>
                  Add lead
                </Button>
              </Tooltip>
            )}
            <Tooltip title="Reload">
              <Button icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={reloadAll} aria-label="Reload" />
            </Tooltip>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Follow-ups due today"
            value={(summary?.due ?? 0).toLocaleString("en-IN")}
            icon={<CalendarClock size={18} />}
            tone={summary?.overdue ? "red" : "amber"}
            loading={statsLoading}
            hint={
              summary?.due ? (
                <button type="button" onClick={() => update({ followUp: "due", sort: "follow_up", tab: null })} className="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-brand-600 hover:underline dark:text-brand-300">
                  {summary.overdue ? `${summary.overdue} overdue · ` : ""}Show them
                </button>
              ) : (
                "Nothing due"
              )
            }
          />
          <StatCard
            label="My open leads"
            value={(summary?.mine_open ?? 0).toLocaleString("en-IN")}
            icon={<UserCheck size={18} />}
            tone="brand"
            loading={statsLoading}
            hint={
              <button type="button" onClick={() => update({ owner: "me" })} className="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-brand-600 hover:underline dark:text-brand-300">
                {summary?.mine_due ? `${summary.mine_due} due today · ` : ""}
                {summary?.unassigned_open ? `${summary.unassigned_open} without owner` : "Show mine"}
              </button>
            }
          />
          <StatCard
            label="Not signed up yet"
            value={(summary?.not_registered ?? 0).toLocaleString("en-IN")}
            icon={<UserPlus size={18} />}
            tone="sky"
            loading={statsLoading}
            hint={summary?.in_progress ? `${summary.in_progress} signing up now` : "Of all imported leads"}
          />
          <StatCard
            label="Onboarded"
            value={(summary?.onboarded ?? 0).toLocaleString("en-IN")}
            icon={<UserCheck size={18} />}
            tone="green"
            loading={statsLoading}
            hint={summary?.total ? `${pct(summary.onboarded)}% of ${summary.total.toLocaleString("en-IN")} leads` : undefined}
          />
        </div>

        <section className="vd-card flex min-h-[420px] flex-1 flex-col overflow-hidden">
          <div className="vd-toolbar flex flex-col gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <div className="flex flex-wrap items-center gap-2.5">
              <SegmentedTabs<TabKey>
                value={tab}
                onChange={(k) => update({ tab: k === "all" ? null : k })}
                items={(Object.keys(TAB_STATUSES) as TabKey[]).map((k) => ({ key: k, label: TAB_LABEL[k], count: tabCount(k) }))}
              />
              <SearchInput value={search} onChange={(q) => update({ q })} placeholder="Search name, phone, e-mail, driver ID…" className="w-full sm:w-80" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={owner ?? "any"}
                onChange={(v) => update({ owner: v === "any" ? null : v })}
                className="min-w-[150px]"
                aria-label="Owner"
                showSearch
                optionFilterProp="label"
                options={[
                  { value: "any", label: "Any owner" },
                  ...(meId ? [{ value: "me", label: "Mine" }] : []),
                  { value: "unassigned", label: "No owner" },
                  ...meta.admins.filter((a) => a.id !== meId).map((a) => ({ value: a.id, label: a.name })),
                ]}
              />
              <Select
                value={followUp ?? "any"}
                onChange={(v) => update({ followUp: v === "any" ? null : v })}
                className="min-w-[150px]"
                aria-label="Follow-up"
                options={[
                  { value: "any", label: "Any follow-up" },
                  { value: "due", label: "Due today" },
                  { value: "overdue", label: "Overdue" },
                  { value: "upcoming", label: "Later" },
                  { value: "none", label: "Open, none set" },
                ]}
              />
              <Select
                value={stage ?? "any"}
                onChange={(v) => update({ stage: v === "any" ? null : v })}
                className="min-w-[150px]"
                aria-label="Signup stage"
                options={[
                  { value: "any", label: "Any signup stage" },
                  { value: "not_registered", label: "Not registered" },
                  { value: "in_progress", label: "Signing up" },
                  { value: "onboarded", label: "Onboarded" },
                ]}
              />
              <Select
                mode="multiple"
                placeholder="State"
                className="min-w-[140px]"
                value={states}
                onChange={(v: string[]) => update({ state: v.join(",") })}
                options={meta.states.map((s) => ({ value: s, label: s }))}
                maxTagCount="responsive"
                allowClear
                aria-label="State"
              />
              <RangePicker
                value={joinedFrom && joinedTo ? [dayjs(joinedFrom), dayjs(joinedTo)] : null}
                placeholder={["Joined from", "to"]}
                onChange={(d) => update({ from: d?.[0]?.format("YYYY-MM-DD"), to: d?.[1]?.format("YYYY-MM-DD") })}
              />
              {hasFilters && (
                <Button type="text" icon={<X size={14} />} onClick={clearFilters}>
                  Clear
                </Button>
              )}
              <Select value={sort} onChange={(v) => update({ sort: v === "recent" ? null : v })} className="ml-auto min-w-[170px]" aria-label="Sort" options={SORT_OPTIONS} />
            </div>
          </div>

          {selected.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50/60 px-4 py-2 dark:border-brand-500/20 dark:bg-brand-500/10" role="region" aria-label="Bulk actions">
              <span className="text-[12.5px] font-medium text-brand-800 dark:text-brand-200">{selected.length} selected</span>
              {canUpdate && (
                <>
                  <Button size="small" onClick={() => setStatusFor({ leads: selectedLeads })}>
                    Change status
                  </Button>
                  <Dropdown trigger={["click"]} menu={{ items: assignItems(bulkAssign) }}>
                    <Button size="small">
                      <span className="inline-flex items-center gap-1">
                        Set owner <ChevronDown size={12} />
                      </span>
                    </Button>
                  </Dropdown>
                  <Button size="small" icon={<MessageCircle size={13} />} onClick={bulkWhatsApp}>
                    Log WhatsApp sent
                  </Button>
                </>
              )}
              {canDelete && (
                <Button size="small" danger icon={<Trash2 size={13} />} onClick={bulkDelete}>
                  Delete
                </Button>
              )}
              <Button size="small" type="text" onClick={() => setSelected([])}>
                Clear selection
              </Button>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-hidden">
            {loadError ? (
              <EmptyState icon={<X size={20} />} title="Could not load the leads" description={loadError} action={<Button onClick={load}>Retry</Button>} />
            ) : (
              <Table<Lead>
                columns={columns}
                dataSource={leads}
                loading={loading || importing}
                pagination={false}
                tableLayout="fixed"
                className="vd-table"
                scroll={{ x: 1420, y: "calc(100vh - 520px)" }}
                size="middle"
                rowKey="id"
                rowSelection={canUpdate || canDelete ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as number[]), columnWidth: 44 } : undefined}
                locale={{
                  emptyText: !result ? (
                    <span />
                  ) : hasFilters || tab !== "all" ? (
                      <EmptyState
                        icon={<UserRound size={20} />}
                        title="No leads match"
                        description="Try another tab or clear the filters."
                        action={hasFilters ? <Button onClick={clearFilters}>Clear filters</Button> : undefined}
                      />
                    ) : (
                      <EmptyState
                        icon={<FileSpreadsheet size={20} />}
                        title="No leads yet"
                        description={canCreate ? "Import a spreadsheet of drivers, or add a lead by hand." : "Ask an administrator to import leads."}
                        action={
                          canCreate ? (
                            <Button type="primary" icon={<Plus size={14} />} onClick={() => setAdding(true)}>
                              Add lead
                            </Button>
                          ) : undefined
                        }
                      />
                    ),
                }}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
            <span className="text-[12px] tabular-nums text-gray-500 dark:text-gray-400">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of <b className="text-gray-700 dark:text-gray-200">{total}</b> leads
            </span>
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              onChange={(p, size) => update(size !== pageSize ? { size, page: null } : { page: p === 1 ? null : p })}
              showSizeChanger
              pageSizeOptions={[10, 25, 50, 100]}
              size="small"
            />
          </div>
        </section>
      </div>

      <LeadDrawer
        leadId={openLeadId}
        admins={meta.admins}
        states={meta.states}
        meId={meId}
        can={{ update: canUpdate, delete: canDelete, onboard: canOnboard, viewDrivers: canViewDrivers }}
        onClose={() => openLead(null)}
        onChanged={load}
        onOpenLead={openLead}
      />
      <ContactModal
        lead={contact?.lead ?? null}
        channel={contact?.channel ?? "call"}
        onClose={() => setContact(null)}
        onDone={() => {
          setContact(null);
          load();
        }}
      />
      <StatusModal
        open={!!statusFor}
        leads={statusFor?.leads ?? []}
        initial={statusFor?.initial}
        onClose={() => setStatusFor(null)}
        onDone={() => {
          setStatusFor(null);
          setSelected([]);
          load();
        }}
      />
      <LeadFormModal
        open={adding}
        states={meta.states}
        onClose={() => setAdding(false)}
        onSaved={(lead) => {
          setAdding(false);
          reloadAll();
          openLead(lead.id);
        }}
        onOpenExisting={(id) => {
          setAdding(false);
          openLead(id);
        }}
      />
    </div>
  );
};

export default DriverReconciliation;
