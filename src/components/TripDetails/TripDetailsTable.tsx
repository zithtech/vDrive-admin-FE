import React from "react";
import { Avatar, Button, Dropdown, Table, Tooltip, type TableColumnsType } from "antd";
import { ArrowDown, BellRing, Copy, IndianRupee, MoreHorizontal, Phone, Route, UserPlus, XCircle } from "lucide-react";
import type { TripDetailsType } from "../../store/slices/tripSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import { initialsOf } from "../../utils/initials";
import { Badge, EmptyState } from "../ui";
import type { TripAction } from "./TripActionsModal";
import { PAYMENT_TONE, hasDriver, isClosed, km, minutes, money, rideTypeLabel, shortDateTime, statusMeta, titleCase } from "./tripUtils";

interface Props {
  data: TripDetailsType[];
  loading?: boolean;
  canUpdate: boolean;
  hasFilters: boolean;
  onClearFilters: () => void;
  onOpen: (trip: TripDetailsType) => void;
  onAction: (action: TripAction, trip: TripDetailsType) => void;
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

const copy = (text: string, what: string) => {
  navigator.clipboard?.writeText(text).then(
    () => messageApi?.success(`${what} copied`),
    () => messageApi?.error("Couldn't copy"),
  );
};

const Person = ({ name, phone, tone }: { name: string; phone?: string | null; tone: "gray" | "brand" }) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <Avatar
      size={30}
      className={`shrink-0 !text-[11px] !font-semibold ${
        tone === "brand" ? "!bg-brand-50 !text-brand-700 dark:!bg-brand-400/15 dark:!text-brand-300" : "!bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300"
      }`}
    >
      {initialsOf(name)}
    </Avatar>
    <div className="min-w-0">
      <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{name}</p>
      {phone ? (
        <a href={`tel:${phone}`} onClick={stop} className="inline-flex items-center gap-1 text-[12px] text-gray-500 hover:text-brand-700 dark:text-gray-400 dark:hover:text-brand-300 tabular-nums">
          <Phone size={10} /> {phone}
        </a>
      ) : (
        <span className="text-[12px] text-gray-400">No phone</span>
      )}
    </div>
  </div>
);

const TripDetailsTable: React.FC<Props> = ({ data, loading, canUpdate, hasFilters, onClearFilters, onOpen, onAction }) => {
  const columns: TableColumnsType<TripDetailsType> = [
    {
      title: "Trip",
      key: "trip",
      width: 170,
      fixed: "left",
      render: (_, r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <span className="font-mono text-[12.5px] font-semibold text-gray-900 dark:text-gray-50">{r.trip_code || r.trip_id.slice(0, 8)}</span>
            <Tooltip title="Copy trip code">
              <button
                type="button"
                aria-label="Copy trip code"
                onClick={(e) => {
                  stop(e);
                  copy(r.trip_code || r.trip_id, "Trip code");
                }}
                className="w-6 h-6 inline-flex items-center justify-center rounded-md border-0 bg-transparent text-gray-400 hover:text-gray-700 hover:bg-gray-100 dark:hover:bg-white/5 dark:hover:text-gray-200 cursor-pointer"
              >
                <Copy size={12} />
              </button>
            </Tooltip>
          </div>
          <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">{shortDateTime(r.scheduled_start_time || r.created_at)}</p>
          <p className="m-0 text-[11.5px] text-gray-400">
            {String(r.booking_type).toUpperCase() === "SCHEDULED" ? "Scheduled" : "Ride now"} · {rideTypeLabel(r.ride_type)}
          </p>
        </div>
      ),
    },
    {
      title: "Rider",
      key: "rider",
      width: 190,
      render: (_, r) => <Person name={r.user_name || "Unknown rider"} phone={r.user_phone} tone="gray" />,
    },
    {
      title: "Driver",
      key: "driver",
      width: 200,
      render: (_, r) =>
        hasDriver(r) ? (
          <Person name={r.driver_name as string} phone={r.driver_phone} tone="brand" />
        ) : isClosed(r) ? (
          <span className="text-[12.5px] text-gray-400">No driver</span>
        ) : (
          <div className="flex items-center gap-2">
            <Badge tone="amber" dot>
              Needs driver
            </Badge>
            {canUpdate && (
              <Button
                size="small"
                type="primary"
                ghost
                icon={<UserPlus size={13} />}
                onClick={(e) => {
                  stop(e);
                  onAction("ASSIGN_DRIVER", r);
                }}
              >
                Assign
              </Button>
            )}
          </div>
        ),
    },
    {
      title: "Route",
      key: "route",
      width: 300,
      render: (_, r) => (
        <div className="min-w-0">
          <div className="flex gap-2 min-w-0">
            <div className="flex flex-col items-center pt-1 shrink-0" aria-hidden>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="w-px flex-1 bg-gray-200 dark:bg-gray-700 my-0.5 min-h-[10px]" />
              <span className="w-2 h-2 rounded-full bg-rose-500" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <Tooltip title={r.pickup_address} placement="topLeft">
                <p className="m-0 text-[12.5px] text-gray-800 dark:text-gray-200 truncate">
                  <span className="sr-only">From </span>
                  {r.pickup_address || "—"}
                </p>
              </Tooltip>
              <Tooltip title={r.drop_address} placement="topLeft">
                <p className="m-0 text-[12.5px] text-gray-800 dark:text-gray-200 truncate">
                  <span className="sr-only">To </span>
                  {r.drop_address || "—"}
                </p>
              </Tooltip>
            </div>
          </div>
          {(Number(r.distance_km || r.Estimate_km) > 0 || Number(r.trip_duration_minutes) > 0) && (
            <p className="m-0 mt-1 pl-4 inline-flex items-center gap-1 text-[11.5px] text-gray-400 tabular-nums">
              <Route size={11} /> {km(r.distance_km || r.Estimate_km)}
              {Number(r.trip_duration_minutes) > 0 && ` · ${minutes(r.trip_duration_minutes)}`}
            </p>
          )}
        </div>
      ),
    },
    {
      title: "Status",
      key: "status",
      width: 150,
      render: (_, r) => {
        const m = statusMeta(r.trip_status);
        return (
          <div>
            <Badge tone={m.tone} dot>
              {m.label}
            </Badge>
            {r.cancel_by && isClosed(r) && String(r.trip_status).toUpperCase() !== "COMPLETED" && (
              <p className="m-0 mt-1 text-[11.5px] text-gray-400">By {r.cancel_by === "USER" ? "rider" : titleCase(r.cancel_by).toLowerCase()}</p>
            )}
          </div>
        );
      },
    },
    {
      title: "Fare",
      key: "fare",
      width: 130,
      align: "right",
      render: (_, r) => (
        <div className="text-right">
          <p className="m-0 text-[13px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(r.total_fare)}</p>
          <div className="mt-1 flex justify-end items-center gap-1">
            <span className="text-[11px] text-gray-400">{titleCase(r.payment_method)}</span>
            {r.payment_status && <Badge tone={PAYMENT_TONE[r.payment_status] ?? "gray"}>{titleCase(r.payment_status)}</Badge>}
          </div>
        </div>
      ),
    },
    {
      title: <span className="sr-only">Actions</span>,
      key: "actions",
      width: 64,
      fixed: "right",
      align: "center",
      render: (_, r) => {
        const closed = isClosed(r);
        if (!canUpdate || closed) return null;
        return (
          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            menu={{
              onClick: ({ key, domEvent }) => {
                domEvent.stopPropagation();
                onAction(key as TripAction, r);
              },
              items: [
                { key: "ASSIGN_DRIVER", icon: <UserPlus size={14} />, label: hasDriver(r) ? "Reassign driver" : "Assign driver" },
                { key: "TRIGGER_DRIVER", icon: <BellRing size={14} />, label: "Notify nearby drivers" },
                { key: "ADJUST_FARE", icon: <IndianRupee size={14} />, label: "Change fare" },
                { type: "divider" },
                { key: "CANCEL_TRIP", icon: <XCircle size={14} />, label: "Cancel trip", danger: true },
              ],
            }}
          >
            <Button type="text" size="small" aria-label={`Actions for trip ${r.trip_code}`} icon={<MoreHorizontal size={16} />} onClick={stop} />
          </Dropdown>
        );
      },
    },
  ];

  return (
    <Table
      columns={columns}
      dataSource={data}
      rowKey="trip_id"
      loading={loading}
      pagination={false}
      tableLayout="fixed"
      className="vd-table"
      scroll={{ x: 1210, y: "calc(100vh - 430px)" }}
      onRow={(r) => ({
        onClick: () => onOpen(r),
        onKeyDown: (e) => {
          if (e.key === "Enter") onOpen(r);
        },
        tabIndex: 0,
        className: "cursor-pointer",
      })}
      locale={{
        emptyText: hasFilters ? (
          <EmptyState
            icon={<ArrowDown size={20} />}
            title="No trips match"
            description="Try a different date range, status or search."
            action={<Button onClick={onClearFilters}>Clear filters</Button>}
          />
        ) : (
          <EmptyState icon={<Route size={20} />} title="No trips yet" description="Trips show up here as soon as riders book them." />
        ),
      }}
    />
  );
};

export default TripDetailsTable;
