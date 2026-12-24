import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Button, DatePicker, Pagination, Select, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { ArrowLeft, History, RefreshCw, X } from "lucide-react";
import dayjs from "dayjs";
import * as sosApi from "../api/sosApi";
import { Badge, EmptyState, PageHeader } from "../components/ui";
import { initialsOf } from "../utils/initials";
import axiosIns from "../api/axios";
import SosActivity from "../components/SosHandle/SosActivity";
import { actionLabel, reasonLabel } from "../components/SosHandle/sosOptions";
import type { SosLog } from "../store/slices/sosSlice";

const { RangePicker } = DatePicker;

interface SosHistoryItem {
  id: string;
  user_id: string;
  user_type: string;
  trip_id?: string;
  status: string;
  created_at: string;
  resolved_at?: string;
  user_name?: string;
  user_phone?: string;
  user_code?: string;
  profile_pic?: string;
  trip_ref_id?: string;
  trip_code?: string;
  pickup_address?: string;
  drop_address?: string;
  trip_status?: string;
  // Handling (backend migration 20261223000001_sos_handling.sql)
  acknowledged_by?: string | null;
  acknowledged_by_name?: string | null;
  acknowledged_at?: string | null;
  reason?: string | null;
  actions_taken?: string[] | null;
  resolution_notes?: string | null;
  resolved_by?: string | null;
  resolved_by_type?: string | null;
  resolved_by_name?: string | null;
}

/** Who closed it, in words. */
const closedBy = (r: SosHistoryItem) =>
  r.resolved_by_type === "admin"
    ? r.resolved_by_name || "An admin"
    : r.resolved_by_type === "driver"
      ? "Driver (cancelled in app)"
      : r.resolved_by_type === "customer"
        ? "Rider (cancelled in app)"
        : null;

/** Expanded row: what happened, what was done, and the full timeline. */
const HistoryDetail: React.FC<{ item: SosHistoryItem }> = ({ item }) => {
  const [logs, setLogs] = useState<SosLog[] | undefined>();
  const [state, setState] = useState<{ loading: boolean; unavailable: boolean }>({ loading: true, unavailable: false });
  useEffect(() => {
    let alive = true;
    axiosIns
      .get(`/api/sos/${item.id}/logs`, { silent: true } as Parameters<typeof axiosIns.get>[1])
      .then((res) => alive && (setLogs(res.data?.data || []), setState({ loading: false, unavailable: false })))
      .catch(() => alive && setState({ loading: false, unavailable: true }));
    return () => {
      alive = false;
    };
  }, [item.id]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 py-2 pl-2">
      <div className="space-y-3 text-[12.5px]">
        <div>
          <p className="m-0 text-[11px] font-medium uppercase tracking-wide text-gray-400">What happened</p>
          <p className="m-0 mt-0.5 text-gray-900 dark:text-gray-100">{reasonLabel(item.reason) || (item.status === "RESOLVED" ? "Not recorded" : "Still active")}</p>
        </div>
        <div>
          <p className="m-0 text-[11px] font-medium uppercase tracking-wide text-gray-400">What was done</p>
          {item.actions_taken?.length ? (
            <ul className="m-0 mt-1 pl-4 space-y-0.5 text-gray-800 dark:text-gray-200">
              {item.actions_taken.map((a) => (
                <li key={a}>{actionLabel(a)}</li>
              ))}
            </ul>
          ) : (
            <p className="m-0 mt-0.5 text-gray-500 dark:text-gray-400">Not recorded</p>
          )}
        </div>
        <div>
          <p className="m-0 text-[11px] font-medium uppercase tracking-wide text-gray-400">Summary</p>
          <p className="m-0 mt-0.5 whitespace-pre-wrap text-gray-800 dark:text-gray-200">{item.resolution_notes || <span className="text-gray-500 dark:text-gray-400">No summary</span>}</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 pt-1 text-gray-600 dark:text-gray-300">
          {item.acknowledged_by_name && (
            <span>
              Picked up by <b className="font-medium">{item.acknowledged_by_name}</b>
              {item.acknowledged_at ? ` after ${duration(item.created_at, item.acknowledged_at)}` : ""}
            </span>
          )}
          {closedBy(item) && (
            <span>
              Closed by <b className="font-medium">{closedBy(item)}</b>
              {item.resolved_at ? ` · ${fmt(item.resolved_at)}` : ""}
            </span>
          )}
        </div>
      </div>
      <div>
        <p className="m-0 mb-2 text-[11px] font-medium uppercase tracking-wide text-gray-400">Activity</p>
        <SosActivity logs={logs} loading={state.loading} unavailable={state.unavailable} currentUserId={undefined} canWrite={false} readOnly />
      </div>
    </div>
  );
};

const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—");

/** How long it took to resolve, e.g. "4 min" / "1 h 20 min". */
const duration = (from: string, to?: string) => {
  if (!to) return null;
  const m = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

const SosHistory: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SosHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: pageSize };
      if (statusFilter !== "all") params.status = statusFilter;
      if (typeFilter !== "all") params.user_type = typeFilter;
      if (dateRange && dateRange[0]) params.from_date = dateRange[0].startOf("day").toISOString();
      if (dateRange && dateRange[1]) params.to_date = dateRange[1].endOf("day").toISOString();

      const response = await sosApi.getSosHistory(params);
      if (response.success && response.data) {
        setData(response.data.data || []);
        setTotal(response.data.total || 0);
      }
    } catch (error) {
      // The global API error toast already reports the failure.
      console.error("Failed to fetch SOS history:", error);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, typeFilter, dateRange]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const hasFilters = statusFilter !== "all" || typeFilter !== "all" || !!dateRange;

  const columns: ColumnsType<SosHistoryItem> = [
    {
      title: "Raised by",
      key: "person",
      width: 240,
      render: (_, r) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar size={32} src={r.profile_pic || undefined} className="shrink-0 !bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300 !text-[11px] !font-semibold">
            {initialsOf(r.user_name || "?")}
          </Avatar>
          <div className="min-w-0">
            <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{r.user_name || "Unknown"}</p>
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 truncate">
              {r.user_type?.toLowerCase() === "driver" ? "Driver" : "Rider"}
              {r.user_code ? ` · ${r.user_code}` : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      title: "Phone",
      dataIndex: "user_phone",
      key: "phone",
      width: 150,
      render: (v?: string) =>
        v ? (
          <a href={`tel:${v}`} className="font-mono text-[12.5px] text-gray-800 dark:text-gray-200 hover:text-brand-600 dark:hover:text-brand-300">
            {v}
          </a>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    {
      title: "Raised",
      dataIndex: "created_at",
      key: "time",
      width: 170,
      render: (v: string) => <span className="text-[12.5px] text-gray-800 dark:text-gray-200">{fmt(v)}</span>,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (s: string) =>
        s?.toUpperCase() === "ACTIVE" ? (
          <Badge tone="red" dot>
            Active
          </Badge>
        ) : s?.toUpperCase() === "RESOLVED" ? (
          <Badge tone="green" dot>
            Resolved
          </Badge>
        ) : (
          <Badge tone="gray">{s || "—"}</Badge>
        ),
    },
    {
      title: "Response time",
      key: "response",
      width: 130,
      render: (_, r) => {
        const d = duration(r.created_at, r.resolved_at);
        return d ? (
          <Tooltip title={`Resolved ${fmt(r.resolved_at)}`}>
            <span className="text-[12.5px] tabular-nums text-gray-800 dark:text-gray-200">{d}</span>
          </Tooltip>
        ) : (
          <span className="text-gray-400">—</span>
        );
      },
    },
    {
      title: "What happened",
      dataIndex: "reason",
      key: "reason",
      width: 170,
      render: (v?: string | null, r?: SosHistoryItem) =>
        v ? (
          <span className={`text-[12.5px] ${v === "false_alarm" ? "text-gray-500 dark:text-gray-400" : "text-gray-900 dark:text-gray-100 font-medium"}`}>{reasonLabel(v) || v}</span>
        ) : (
          <span className="text-[12px] text-gray-400">{r?.status === "RESOLVED" ? "Not recorded" : "—"}</span>
        ),
    },
    {
      title: "Handled by",
      key: "handler",
      width: 180,
      render: (_, r) => {
        const closer = closedBy(r);
        const handler = r.acknowledged_by_name;
        if (!closer && !handler) return <span className="text-[12px] text-gray-400">{r.status === "ACTIVE" ? "Not picked up" : "—"}</span>;
        return (
          <div className="min-w-0">
            <p className="m-0 text-[12.5px] text-gray-900 dark:text-gray-100 truncate">{closer || handler}</p>
            {handler && closer && handler !== closer && <p className="m-0 text-[11.5px] text-gray-500 dark:text-gray-400 truncate">Picked up by {handler}</p>}
          </div>
        );
      },
    },
    {
      title: "Trip",
      key: "trip",
      width: 130,
      render: (_, r) =>
        r.trip_code || r.trip_ref_id ? (
          <span className="font-mono text-[12px] text-gray-700 dark:text-gray-300">{r.trip_code || r.trip_ref_id?.substring(0, 8)}</span>
        ) : (
          <span className="text-[12px] text-gray-400">No trip</span>
        ),
    },
    {
      title: "Pickup location",
      dataIndex: "pickup_address",
      key: "location",
      ellipsis: { showTitle: false },
      render: (v?: string) =>
        v ? (
          <Tooltip title={v} placement="topLeft">
            <span className="text-[12.5px] text-gray-700 dark:text-gray-300">{v}</span>
          </Tooltip>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
  ];

  const rangeStart = total ? (page - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(page * pageSize, total);

  return (
    <div className="vd-page">
      <PageHeader
        title="SOS history"
        description="Every SOS raised, and how quickly it was resolved"
        icon={<History size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={fetchHistory} />
            </Tooltip>
            <Button icon={<ArrowLeft size={15} />} onClick={() => navigate("/sos-handle")}>
              Live alerts
            </Button>
          </>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col px-4 md:px-6 pb-5">
        <section className="vd-card flex-1 min-h-[380px] flex flex-col overflow-hidden">
          <div className="vd-toolbar flex flex-wrap items-center gap-2.5 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
            <RangePicker
              value={dateRange as [dayjs.Dayjs, dayjs.Dayjs] | null}
              onChange={(dates) => {
                setDateRange(dates as [dayjs.Dayjs | null, dayjs.Dayjs | null] | null);
                setPage(1);
              }}
              disabledDate={(d) => d.isAfter(dayjs().endOf("day"))}
            />
            <Select
              value={statusFilter}
              className="min-w-[140px]"
              aria-label="Status"
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={[
                { value: "all", label: "Any status" },
                { value: "ACTIVE", label: "Active" },
                { value: "RESOLVED", label: "Resolved" },
              ]}
            />
            <Select
              value={typeFilter}
              className="min-w-[150px]"
              aria-label="Raised by"
              onChange={(v) => {
                setTypeFilter(v);
                setPage(1);
              }}
              options={[
                { value: "all", label: "Riders & drivers" },
                { value: "driver", label: "Drivers" },
                { value: "customer", label: "Riders" },
              ]}
            />
            {hasFilters && (
              <Button
                type="text"
                icon={<X size={14} />}
                onClick={() => {
                  setStatusFilter("all");
                  setTypeFilter("all");
                  setDateRange(null);
                  setPage(1);
                }}
              >
                Clear
              </Button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            <Table
              columns={columns}
              dataSource={data}
              rowKey="id"
              loading={loading}
              pagination={false}
              tableLayout="fixed"
              className="vd-table"
              scroll={{ x: 1400, y: "calc(100vh - 360px)" }}
              expandable={{
                expandedRowRender: (r) => <HistoryDetail item={r} />,
                expandRowByClick: true,
                columnWidth: 44,
              }}
              rowClassName={() => "cursor-pointer"}
              locale={{
                emptyText: hasFilters ? (
                  <EmptyState icon={<History size={20} />} title="No alerts match" description="Try a different date range or clear the filters." />
                ) : (
                  <EmptyState icon={<History size={20} />} title="No SOS alerts yet" description="Alerts appear here once they're raised." />
                ),
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 dark:border-gray-800">
            <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
              Showing <b className="text-gray-700 dark:text-gray-200">{rangeStart}–{rangeEnd}</b> of <b className="text-gray-700 dark:text-gray-200">{total}</b> alerts
            </span>
            <Pagination
              current={page}
              pageSize={pageSize}
              total={total}
              size="small"
              showSizeChanger
              pageSizeOptions={[10, 20, 50]}
              onChange={(p, ps) => {
                setPage(ps !== pageSize ? 1 : p);
                setPageSize(ps);
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
};

export default SosHistory;
