import React from "react";
import { Avatar, Button, Dropdown, Table, Tooltip, type TableColumnsType } from "antd";
import { AlertTriangle, ArrowDown, BellRing, CheckCircle2, Copy, IndianRupee, MoreHorizontal, Phone, Route, UserPlus, XCircle } from "lucide-react";
import type { TripListItem } from "../../api/tripsApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { initialsOf } from "../../utils/initials";
import { Badge, EmptyState } from "../ui";
import { ACTION_KEY, type TripAction } from "./tripUtils";
import { hasDriver, isClosed, isStarted, issueMeta, km, minutes, money, paymentStateMeta, rideTypeLabel, shortDateTime, statusMeta, titleCase } from "./tripUtils";

interface Props {
  data: TripListItem[];
  loading?: boolean;
  /** False until the first page arrives, so "No trips" doesn't flash while loading. */
  ready: boolean;
  canUpdate: boolean;
  hasFilters: boolean;
  onClearFilters: () => void;
  onOpen: (trip: TripListItem) => void;
  onAction: (action: TripAction, trip: TripListItem) => void;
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

const TripDetailsTable: React.FC<Props> = ({ data, loading, ready, canUpdate, hasFilters, onClearFilters, onOpen, onAction }) => {
  const columns: TableColumnsType<TripListItem> = [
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
      width: 180,
      render: (_, r) => <Person name={r.user_name || "Unknown rider"} phone={r.user_phone} tone="gray" />,
    },
    {
      title: "Driver",
      key: "driver",
      width: 190,
      render: (_, r) =>
        hasDriver(r) ? (
          <Person name={r.driver_name as string} phone={r.driver_phone} tone="brand" />
        ) : isClosed(r) ? (
          <span className="text-[12.5px] text-gray-400">No driver</span>
        ) : String(r.trip_status).toUpperCase() !== "REQUESTED" ? (
          <span className="text-[12.5px] text-gray-400">Driver details missing</span>
        ) : (
          <div className="flex flex-col items-start gap-1.5">
            <Badge tone="amber" dot>
              Needs driver
            </Badge>
            {canUpdate && r.actions?.assign?.ok !== false && (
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
      width: 240,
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
      width: 170,
      render: (_, r) => {
        const m = statusMeta(r.trip_status);
        return (
          <div>
            <Tooltip title={m.hint || undefined}>
              <span>
                <Badge tone={m.tone} dot>
                  {m.label}
                </Badge>
              </span>
            </Tooltip>
            {r.cancel_by && isClosed(r) && String(r.trip_status).toUpperCase() !== "COMPLETED" && (
              <p className="m-0 mt-1 text-[11.5px] text-gray-400">By {r.cancel_by === "USER" ? "rider" : titleCase(r.cancel_by).toLowerCase()}</p>
            )}
            {r.issues?.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {r.issues.map((i) => {
                  const im = issueMeta(i.code);
                  return (
                    <Tooltip key={i.code} title={im.label}>
                      <span>
                        <Badge tone={im.tone}>
                          <AlertTriangle size={10} aria-hidden />
                          {im.short}
                        </Badge>
                      </span>
                    </Tooltip>
                  );
                })}
              </div>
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
      render: (_, r) => {
        const pm = paymentStateMeta(r.payment_state);
        return (
          <div className="text-right">
            <p className="m-0 text-[13px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(r.fare ?? r.total_fare)}</p>
            <div className="mt-1 flex justify-end">
              <Tooltip title={pm.hint}>
                <span>
                  <Badge tone={pm.tone}>{pm.label}</Badge>
                </span>
              </Tooltip>
            </div>
          </div>
        );
      },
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
        // Each item follows what the server says this trip allows now; a disabled one says why.
        const item = (key: TripAction, icon: React.ReactNode, label: string, danger?: boolean) => {
          const state = r.actions?.[ACTION_KEY[key]];
          const off = state?.ok === false;
          return {
            key,
            icon,
            danger: danger && !off,
            disabled: off,
            label: off ? (
              <Tooltip title={state?.why} placement="left">
                <span>{label}</span>
              </Tooltip>
            ) : (
              label
            ),
          };
        };
        const started = isStarted(r);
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
                item("ASSIGN_DRIVER", <UserPlus size={14} />, hasDriver(r) ? "Move to another driver" : "Assign driver"),
                item("TRIGGER_DRIVER", <BellRing size={14} />, "Notify nearby drivers"),
                item("ADJUST_FARE", <IndianRupee size={14} />, "Change fare"),
                ...(started ? [item("COMPLETE_TRIP", <CheckCircle2 size={14} />, "Mark completed")] : []),
                { type: "divider" as const },
                item("CANCEL_TRIP", <XCircle size={14} />, started ? "Stop trip" : "Cancel trip", true),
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
      scroll={{ x: 1144, y: "calc(100vh - 470px)" }}
      onRow={(r) => ({
        onClick: () => onOpen(r),
        onKeyDown: (e) => {
          if (e.key === "Enter") onOpen(r);
        },
        tabIndex: 0,
        className: "cursor-pointer",
      })}
      locale={{
        emptyText: !ready ? (
          <span />
        ) : hasFilters ? (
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
