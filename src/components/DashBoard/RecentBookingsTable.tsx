import React from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { ArrowRight, CalendarClock } from "lucide-react";
import { Badge, EmptyState, SectionCard, type Tone } from "../ui";
import { initialsOf } from "../../utils/initials";

interface Booking {
  id?: string;
  _id?: string;
  bookingId?: string;
  customerName: string;
  pickup: string;
  drop: string;
  time: string;
  status: string;
  fare: number;
}

interface RecentBookingsTableProps {
  bookings?: Booking[];
  loading?: boolean;
}

const STATUS_TONE: Record<string, Tone> = {
  Scheduled: "amber",
  Completed: "green",
  Cancelled: "red",
  Ongoing: "brand",
  "In Progress": "brand",
};

const RecentBookingsTable: React.FC<RecentBookingsTableProps> = ({ bookings, loading }) => {
  const navigate = useNavigate();
  const idOf = (r: Booking) => r.id || r._id || r.bookingId || "";

  const columns: ColumnsType<Booking> = [
    {
      title: "Booking",
      dataIndex: "bookingId",
      key: "bookingId",
      render: (text: string, r) => (
        <div className="min-w-0">
          <p className="m-0 font-mono text-[12px] font-semibold text-gray-900 dark:text-gray-100">{text || idOf(r).slice(-8)}</p>
          <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">{r.time || "—"}</p>
        </div>
      ),
    },
    {
      title: "Customer",
      dataIndex: "customerName",
      key: "customerName",
      render: (text: string) => (
        <div className="flex items-center gap-2 min-w-0">
          <Avatar size={24} className="!bg-gray-100 !text-gray-600 dark:!bg-white/10 dark:!text-gray-300 !text-[10px] !font-semibold shrink-0">
            {initialsOf(text)}
          </Avatar>
          <span className="text-[13px] text-gray-800 dark:text-gray-200 truncate">{text || "—"}</span>
        </div>
      ),
    },
    {
      title: "Route",
      key: "route",
      responsive: ["md"],
      render: (_, r) => (
        <div className="flex items-center gap-1.5 text-[12px] text-gray-600 dark:text-gray-400 min-w-0">
          <span className="truncate max-w-[140px]" title={r.pickup}>{r.pickup || "—"}</span>
          <ArrowRight size={12} className="shrink-0 text-gray-400" />
          <span className="truncate max-w-[140px]" title={r.drop}>{r.drop || "—"}</span>
        </div>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (s: string) => (
        <Badge tone={STATUS_TONE[s] || "gray"} dot>
          {s || "Unknown"}
        </Badge>
      ),
    },
    {
      title: "Fare",
      dataIndex: "fare",
      key: "fare",
      align: "right",
      render: (fare: number) => (
        <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">₹{Number(fare || 0).toLocaleString("en-IN")}</span>
      ),
    },
  ];

  return (
    <SectionCard
      title="Recent bookings"
      description="Latest rides across the platform"
      className="flex-1 min-h-0 flex flex-col"
      bodyClassName="flex-1 min-h-0 p-0 overflow-auto custom-scrollbar"
      action={
        <button
          type="button"
          onClick={() => navigate("/TripDetails")}
          className="text-[12px] font-medium text-brand-600 dark:text-brand-300 hover:underline bg-transparent border-0 cursor-pointer"
        >
          View all
        </button>
      }
    >
      {!loading && !bookings?.length ? (
        // Not inside the table: there the message took the table's width and height and made the card scroll.
        <div className="flex h-full items-center justify-center py-6">
          <EmptyState icon={<CalendarClock size={18} />} title="No bookings yet" description="New rides show up here as they're booked." />
        </div>
      ) : (
        <Table<Booking>
          className="vd-table"
          columns={columns}
          dataSource={bookings || []}
          loading={loading}
          pagination={false}
          size="small"
          rowKey={(r) => idOf(r) || `${r.customerName}-${r.time}`}
          scroll={{ x: 560 }}
          onRow={(r) => ({
            onClick: () => idOf(r) && navigate(`/TripDetails?selected=${idOf(r)}`),
            className: idOf(r) ? "cursor-pointer" : undefined,
          })}
        />
      )}
    </SectionCard>
  );
};

export default RecentBookingsTable;
