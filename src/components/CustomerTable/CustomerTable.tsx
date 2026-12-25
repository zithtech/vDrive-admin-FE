import React, { useMemo, useRef } from "react";
import { Avatar, Button, Dropdown, Popover, Table, Tooltip, message } from "antd";
import type { TableColumnsType, TableProps } from "antd";
import type { SortOrder } from "antd/es/table/interface";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { Link } from "react-router-dom";
import { Ban, Car, CheckCircle2, Copy, Expand, Eye, MoreHorizontal, PauseCircle, Phone, PowerOff, Star, TriangleAlert } from "lucide-react";
import { useGetHeight } from "../../utilities/customheightWidth";
import type { Customer } from "../../pages/Customers";
import type { RiderSort } from "../../api/riderListApi";
import { Badge, EmptyState, type Tone } from "../ui";
import { formatStatusLabel } from "../../utils/driverStatus";
import { getMediaUrl } from "../../utils/mediaUrl";
import { ALWAYS_VISIBLE_RIDER_COLUMNS, type RiderColumnKey } from "./riderColumns";
import { actionsFor, RIDER_ACTIONS, type RiderAction } from "../Customers/riderActions";
import { actionable, worstSeverity } from "../../utils/compliance";
import { riderIssueText } from "../../utils/riderIssues";

const ACTION_ICON: Record<RiderAction, React.ReactNode> = {
  activate: <CheckCircle2 size={14} />,
  deactivate: <PowerOff size={14} />,
  suspend: <PauseCircle size={14} />,
  block: <Ban size={14} />,
};

dayjs.extend(relativeTime);

const STATUS_TONE: Record<string, Tone> = {
  active: "green",
  inactive: "gray",
  suspended: "amber",
  blocked: "red",
  pending_verification: "brand",
};

/** Table column key → the server's sort key. */
const SERVER_SORT_KEYS: Record<string, RiderSort> = {
  rider: "name",
  status: "status",
  trips: "trips",
  cancel_rate: "cancel_rate",
  rating: "rating",
  spent: "spent",
  wallet: "wallet",
  last_ride: "last_ride",
  last_booking: "last_booking",
  joined: "joined",
};

/** "DAY_HALT" → "Day halt". */
const tripStatusLabel = (s?: string | null) =>
  s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") : "In progress";

const when = (d?: string | null, empty = "Never") =>
  d ? (
    <Tooltip title={dayjs(d).format("DD MMM YYYY, h:mm A")}>
      <span className="text-[13px] text-gray-700 dark:text-gray-200">{dayjs(d).fromNow()}</span>
    </Tooltip>
  ) : (
    <span className="text-[12px] text-gray-400">{empty}</span>
  );

const inr = (n?: number | null) =>
  `₹${Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const copy = (text: string, what: string) => {
  navigator.clipboard.writeText(text);
  message.success(`${what} copied`);
};

interface CustomerTableProps {
  data: Customer[];
  /** drawer: quick look; page: the full profile; tab: the full profile in a new tab (Ctrl/⌘-click). */
  onOpen: (rider: Customer, mode?: "drawer" | "page" | "tab") => void;
  /** Optional columns to show; the rider name and actions always show. */
  visibleColumns: RiderColumnKey[];
  /** Row status actions; left out when the admin can't change riders. */
  onAction?: (rider: Customer, action: RiderAction) => void;
  /** Checkbox selection for bulk actions; left out when the admin can't change riders. */
  selection?: { keys: string[]; onChange: (keys: string[], rows: (Customer | undefined)[]) => void };
  serverSort: { sort: RiderSort; order: "asc" | "desc"; onChange: (sort: RiderSort, order: "asc" | "desc") => void };
  emptyDescription?: string;
}

/** One server page of riders. Sorting is done by the server; paging is the page's footer. */
const CustomerTable = ({ data, onOpen, visibleColumns, onAction, selection, serverSort, emptyDescription }: CustomerTableProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const tableHeight = useGetHeight(contentRef);

  const columns: TableColumnsType<Customer> = useMemo(() => {
    const cols: TableColumnsType<Customer> = [
      {
        title: "Rider",
        key: "rider",
        width: 230,
        fixed: "left",
        render: (_, r) => {
          const photo = getMediaUrl(r.profile_url);
          return (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <Avatar
                  size={34}
                  src={photo || undefined}
                  className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 font-semibold"
                >
                  {r.full_name?.charAt(0)?.toUpperCase() || "R"}
                </Avatar>
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-gray-900 dark:text-gray-50 flex items-center gap-1.5 min-w-0">
                  <span className="truncate">{r.full_name || "Unnamed rider"}</span>
                  {(() => {
                    const issues = actionable(r.issues);
                    if (!issues.length) return null;
                    const critical = worstSeverity(issues) === "critical";
                    return (
                      <Tooltip
                        title={
                          <ul className="m-0 pl-4 text-[12px]">
                            {issues.slice(0, 6).map((i) => (
                              <li key={i.code}>{riderIssueText(i)}</li>
                            ))}
                            {issues.length > 6 && <li>and {issues.length - 6} more</li>}
                          </ul>
                        }
                      >
                        <span
                          role="img"
                          aria-label={`Needs attention: ${issues.length} issue${issues.length === 1 ? "" : "s"}`}
                          className={`inline-flex items-center gap-0.5 shrink-0 text-[11px] font-semibold tabular-nums ${critical ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"}`}
                        >
                          <TriangleAlert size={13} />
                          {issues.length}
                        </span>
                      </Tooltip>
                    );
                  })()}
                </div>
                <div className="flex items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400">
                  <span className="font-mono">{r.user_code || "—"}</span>
                  {r.user_code && (
                    <Tooltip title="Copy rider ID">
                      <button
                        type="button"
                        aria-label="Copy rider ID"
                        className="vd-copy p-0 border-0 bg-transparent cursor-pointer text-gray-400 hover:text-brand-600"
                        onClick={(e) => {
                          e.stopPropagation();
                          copy(r.user_code || "", "Rider ID");
                        }}
                      >
                        <Copy size={11} />
                      </button>
                    </Tooltip>
                  )}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        title: "Status",
        key: "status",
        width: 150,
        render: (_, r) => {
          const badge = (
            <Badge tone={STATUS_TONE[r.status] ?? "gray"} dot>
              {formatStatusLabel(r.status)}
            </Badge>
          );
          return (
            <div className="flex flex-col items-start gap-1">
              {r.status_note && r.status !== "active" ? (
                <Tooltip title={<>Reason: {r.status_note}</>}>
                  <span tabIndex={0} aria-label={`${formatStatusLabel(r.status)}. Reason: ${r.status_note}`}>
                    {badge}
                  </span>
                </Tooltip>
              ) : (
                badge
              )}
              {r.on_trip &&
                (r.current_trip_id ? (
                  <Tooltip
                    title={
                      <>
                        {r.current_trip_code || "Trip"} · {tripStatusLabel(r.current_trip_status)}
                        <br />
                        {r.current_trip_driver ? `Driver: ${r.current_trip_driver}` : "No driver assigned"}
                      </>
                    }
                  >
                    <Link
                      to={`/TripDetails?selected=${encodeURIComponent(r.current_trip_id)}`}
                      onClick={(e) => e.stopPropagation()}
                      className="vd-copy inline-flex items-center gap-1 text-[11px] font-medium text-sky-700! dark:text-sky-300! hover:underline"
                    >
                      <Car size={12} /> On a trip · {tripStatusLabel(r.current_trip_status)}
                    </Link>
                  </Tooltip>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    <Car size={12} /> On a trip
                  </span>
                ))}
            </div>
          );
        },
      },
      {
        title: "Contact",
        key: "contact",
        width: 200,
        render: (_, r) => (
          <div className="min-w-0">
            <div className="text-[13px] text-gray-800 dark:text-gray-100 tabular-nums">{r.phone_number || "—"}</div>
            <div className="text-[12px] text-gray-400 truncate">{r.email || ""}</div>
          </div>
        ),
      },
      {
        title: "Trips",
        key: "trips",
        width: 120,
        render: (_, r) => (
          <div className="tabular-nums">
            <div className="text-[13px] font-semibold text-gray-900 dark:text-gray-50">{r.completed_trips ?? 0}</div>
            <div className="text-[11px] text-gray-400">
              of {r.booked_trips ?? 0} booking{r.booked_trips === 1 ? "" : "s"}
            </div>
          </div>
        ),
      },
      {
        title: "Cancel rate",
        key: "cancel_rate",
        width: 130,
        render: (_, r) =>
          r.cancel_rate === null || r.cancel_rate === undefined ? (
            <span className="text-[12px] text-gray-400">No bookings</span>
          ) : (
            <Tooltip title={`${r.rider_cancellations ?? 0} of ${r.booked_trips ?? 0} bookings cancelled by the rider`}>
              <div className="tabular-nums">
                <div className="text-[13px] font-semibold text-gray-900 dark:text-gray-50">
                  {Math.round(r.cancel_rate * 100)}%
                </div>
                <div className="text-[11px] text-gray-400">{r.rider_cancellations ?? 0} cancelled</div>
              </div>
            </Tooltip>
          ),
      },
      {
        title: "Rating",
        key: "rating",
        width: 110,
        render: (_, r) =>
          r.rating === null || r.rating === undefined ? (
            <span className="text-[12px] text-gray-400">Not rated</span>
          ) : (
            <Tooltip title={`Average from ${r.rated_trips ?? 0} driver rating${r.rated_trips === 1 ? "" : "s"}`}>
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-gray-900 dark:text-gray-50 tabular-nums">
                <Star size={13} className="text-amber-400 fill-amber-400" />
                {r.rating.toFixed(1)}
              </span>
            </Tooltip>
          ),
      },
      {
        title: "Spent",
        key: "spent",
        width: 120,
        align: "right",
        render: (_, r) => <span className="text-[13px] tabular-nums text-gray-800 dark:text-gray-100">{inr(r.total_spent)}</span>,
      },
      {
        title: "Wallet",
        key: "wallet",
        width: 110,
        align: "right",
        render: (_, r) => (
          <span
            className={`text-[13px] tabular-nums ${
              (r.wallet_balance ?? 0) < 0 ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-800 dark:text-gray-100"
            }`}
          >
            {inr(r.wallet_balance)}
          </span>
        ),
      },
      {
        title: "Last ride",
        key: "last_ride",
        width: 130,
        render: (_, r) => when(r.last_ride_at),
      },
      {
        title: "Last booking",
        key: "last_booking",
        width: 130,
        render: (_, r) => when(r.last_booking_at),
      },
      {
        title: "Emergency contacts",
        key: "emergency",
        width: 180,
        render: (_, r) => {
          const contacts = r.emergency_contacts || [];
          if (!contacts.length) return <span className="text-[12px] text-gray-400">None</span>;
          const [first, ...rest] = contacts;
          return (
            <div className="flex items-center gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[13px] text-gray-800 dark:text-gray-100 truncate">{first.name}</div>
                <div className="text-[11px] text-gray-400 tabular-nums">{first.phone}</div>
              </div>
              {rest.length > 0 && (
                <Popover
                  trigger="click"
                  title="Emergency contacts"
                  content={
                    <ul className="m-0 p-0 list-none space-y-1.5">
                      {contacts.map((c, i) => (
                        <li key={i} className="text-[13px]">
                          <b>{c.name}</b> <span className="text-gray-500 tabular-nums">{c.phone}</span>
                        </li>
                      ))}
                    </ul>
                  }
                >
                  <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    className="vd-copy shrink-0 px-2 rounded-full border-0 cursor-pointer text-[11px] font-semibold bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                  >
                    +{rest.length}
                  </button>
                </Popover>
              )}
            </div>
          );
        },
      },
      {
        title: "Referrals",
        key: "referrals",
        width: 130,
        render: (_, r) => (
          <div>
            <div className="text-[13px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">{r.referral_count ?? 0}</div>
            {r.referral_code && <div className="text-[11px] font-mono text-gray-400">{r.referral_code}</div>}
          </div>
        ),
      },
      {
        title: "Gender",
        key: "gender",
        width: 100,
        render: (_, r) => (
          <span className="text-[13px] text-gray-700 dark:text-gray-200">{r.gender ? formatStatusLabel(r.gender) : "—"}</span>
        ),
      },
      {
        title: "Joined",
        key: "joined",
        width: 120,
        render: (_, r) => (
          <span className="text-[13px] text-gray-700 dark:text-gray-200">
            {r.created_at ? dayjs(r.created_at).format("DD MMM YYYY") : "—"}
          </span>
        ),
      },
      {
        title: "",
        key: "actions",
        width: 56,
        fixed: "right",
        render: (_, r) => (
          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            menu={{
              items: [
                { key: "view", icon: <Eye size={14} />, label: "Quick view", onClick: () => onOpen(r) },
                { key: "profile", icon: <Expand size={14} />, label: "Open full profile", onClick: () => onOpen(r, "page") },
                ...(r.phone_number
                  ? [{ key: "phone", icon: <Phone size={14} />, label: "Copy phone number", onClick: () => copy(r.phone_number, "Phone number") }]
                  : []),
                ...(onAction
                  ? [
                      { type: "divider" as const },
                      ...actionsFor(r.status).map((a) => ({
                        key: a,
                        icon: ACTION_ICON[a],
                        label: RIDER_ACTIONS[a].title,
                        danger: a === "block",
                        style: a === "suspend" ? { color: "#d97706" } : undefined,
                        onClick: () => onAction(r, a),
                      })),
                    ]
                  : []),
              ],
            }}
          >
            <Button
              type="text"
              aria-label={`Actions for ${r.full_name || "rider"}`}
              icon={<MoreHorizontal size={16} />}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        ),
      },
    ];

    const shown = new Set<string>([...ALWAYS_VISIBLE_RIDER_COLUMNS, ...visibleColumns]);
    return cols.filter((col) => shown.has(String(col.key))).map((col) => {
      const sortKey = col.key ? SERVER_SORT_KEYS[String(col.key)] : undefined;
      if (!sortKey) return col;
      const sortOrder: SortOrder =
        serverSort.sort === sortKey ? (serverSort.order === "asc" ? "ascend" : "descend") : null;
      // Never back to "unsorted": the server always sorts by something.
      return { ...col, sorter: true, sortOrder, sortDirections: ["ascend", "descend", "ascend"] as SortOrder[] };
    });
  }, [onOpen, onAction, visibleColumns, serverSort.sort, serverSort.order]);

  const scrollX = columns.reduce((sum, c) => sum + (Number(c.width) || 120), 0) + (selection ? 44 : 0);

  const handleTableChange: TableProps<Customer>["onChange"] = (_p, _f, sorter, extra) => {
    if (extra.action !== "sort" || Array.isArray(sorter)) return;
    const sortKey = sorter.columnKey ? SERVER_SORT_KEYS[String(sorter.columnKey)] : undefined;
    if (!sortKey) return;
    serverSort.onChange(sortKey, sorter.order === "ascend" ? "asc" : "desc");
  };

  return (
    <div ref={contentRef} className="h-full w-full flex flex-col">
      <Table
        key={tableHeight}
        columns={columns}
        dataSource={data}
        rowKey="id"
        rowSelection={
          selection
            ? {
                selectedRowKeys: selection.keys,
                preserveSelectedRowKeys: true,
                columnWidth: 44,
                fixed: true,
                onChange: (keys, rows) => selection.onChange(keys.map(String), rows),
              }
            : undefined
        }
        pagination={false}
        showSorterTooltip={false}
        tableLayout="fixed"
        scroll={{ y: Math.floor(tableHeight || 0), x: Math.max(scrollX, 900) }}
        className="vd-table"
        onChange={handleTableChange}
        locale={{
          emptyText: (
            <EmptyState
              title="No riders found"
              description={emptyDescription || "Try a different search or clear some filters."}
            />
          ),
        }}
        onRow={(record) => ({
          onClick: (event) => {
            const target = event.target as HTMLElement;
            // Menus and modals are portals: React still bubbles their clicks to the row.
            if (!event.currentTarget.contains(target)) return;
            if (
              !target.closest(".ant-dropdown-trigger") &&
              !target.closest(".vd-copy") &&
              !target.closest(".ant-table-selection-column")
            ) {
              onOpen(record, event.metaKey || event.ctrlKey ? "tab" : "drawer");
            }
          },
          tabIndex: 0,
          onKeyDown: (event) => {
            // Only the row itself: Enter on a button inside keeps its own meaning.
            if (event.key !== "Enter" || event.target !== event.currentTarget) return;
            event.preventDefault();
            onOpen(record, event.metaKey || event.ctrlKey ? "tab" : "drawer");
          },
        })}
      />
    </div>
  );
};

export default CustomerTable;
