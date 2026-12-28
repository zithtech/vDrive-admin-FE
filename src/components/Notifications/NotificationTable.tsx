import React from "react";
import { Button, Dropdown, Table, Tooltip, type TableColumnsType } from "antd";
import { Bell, Copy, MoreHorizontal, Pencil, Send, Tag, Trash2 } from "lucide-react";
import dayjs from "dayjs";
import type { Notification } from "../../store/slices/notificationSlice";
import { Badge, EmptyState } from "../ui";
import { DELIVERY, audienceLabel, deliveryOf, offerCode, type Target } from "./notificationUtils";

interface Props {
  data: Notification[];
  loading?: boolean;
  target: Target;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  hasFilters: boolean;
  onOpen: (n: Notification) => void;
  onSend: (n: Notification) => void;
  onDuplicate: (n: Notification) => void;
  onDelete: (n: Notification) => void;
  onCreate: () => void;
  onClearFilters: () => void;
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

const NotificationTable: React.FC<Props> = ({ data, loading, target, canCreate, canUpdate, canDelete, hasFilters, onOpen, onSend, onDuplicate, onDelete, onCreate, onClearFilters }) => {
  const columns: TableColumnsType<Notification> = [
    {
      title: "Message",
      key: "message",
      render: (_, r) => (
        <div className="min-w-0">
          <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{r.title}</p>
          <p className="m-0 text-[12.5px] text-gray-500 dark:text-gray-400 line-clamp-2">{r.body}</p>
        </div>
      ),
    },
    {
      title: "Audience",
      key: "audience",
      width: 170,
      render: (_, r) => <span className="text-[12.5px] text-gray-700 dark:text-gray-300">{audienceLabel(r, target)}</span>,
    },
    {
      title: "Offer",
      key: "offer",
      width: 130,
      render: (_, r) => {
        const code = offerCode(r);
        return code ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 px-1.5 py-0.5 text-[11.5px] font-mono font-semibold">
            <Tag size={10} /> {code}
          </span>
        ) : (
          <span className="text-[12px] text-gray-400">—</span>
        );
      },
    },
    {
      title: "Delivery",
      key: "delivery",
      width: 180,
      render: (_, r) => {
        const d = DELIVERY[deliveryOf(r)];
        return (
          <div>
            <Badge tone={d.tone} dot>
              {d.label}
            </Badge>
            {(r.notify_sent_at || Number(r.notify_count) > 0) && (
              <p className="m-0 mt-1 text-[11.5px] text-gray-500 dark:text-gray-400 tabular-nums">
                {Number(r.notify_count) > 0 && `${Number(r.notify_count).toLocaleString("en-IN")} reached`}
                {Number(r.notify_count) > 0 && r.notify_sent_at && " · "}
                {r.notify_sent_at && dayjs(r.notify_sent_at).format("D MMM, h:mm A")}
              </p>
            )}
          </div>
        );
      },
    },
    {
      title: "Created",
      dataIndex: "created_at",
      key: "created_at",
      width: 130,
      render: (d: string) => (
        <span className="text-[12.5px] text-gray-500 dark:text-gray-400 tabular-nums" title={dayjs(d).format("D MMM YYYY, h:mm A")}>
          {dayjs(d).format("D MMM YYYY")}
        </span>
      ),
    },
    {
      title: <span className="sr-only">Actions</span>,
      key: "actions",
      width: 128,
      align: "right",
      render: (_, r) => {
        const queued = deliveryOf(r) === "QUEUED";
        const items = [
          { key: "edit", icon: <Pencil size={14} />, label: canUpdate ? "Edit" : "View" },
          ...(canCreate ? [{ key: "duplicate", icon: <Copy size={14} />, label: "Duplicate" }] : []),
          ...(canDelete ? [{ type: "divider" as const }, { key: "delete", icon: <Trash2 size={14} />, label: "Delete", danger: true }] : []),
        ];
        return (
          <div className="flex items-center justify-end gap-1" onClick={stop}>
            {canUpdate && (
              <Tooltip title={queued ? "Already sending" : undefined}>
                <Button size="small" icon={<Send size={13} />} disabled={queued} onClick={() => onSend(r)}>
                  {deliveryOf(r) === "COMPLETED" ? "Resend" : "Send"}
                </Button>
              </Tooltip>
            )}
            <Dropdown
              trigger={["click"]}
              placement="bottomRight"
              menu={{
                items,
                onClick: ({ key }) => {
                  if (key === "edit") onOpen(r);
                  if (key === "duplicate") onDuplicate(r);
                  if (key === "delete") onDelete(r);
                },
              }}
            >
              <Button type="text" size="small" aria-label={`More actions for ${r.title}`} icon={<MoreHorizontal size={16} />} />
            </Dropdown>
          </div>
        );
      },
    },
  ];

  return (
    <Table
      columns={columns}
      dataSource={data}
      rowKey="id"
      loading={loading}
      pagination={false}
      tableLayout="fixed"
      className="vd-table"
      scroll={{ x: 1000, y: "calc(100vh - 470px)" }}
      onRow={(r) => ({ onClick: () => onOpen(r), className: "cursor-pointer" })}
      locale={{
        emptyText: hasFilters ? (
          <EmptyState icon={<Bell size={20} />} title="No notifications match" description="Try another status, date or search." action={<Button onClick={onClearFilters}>Clear filters</Button>} />
        ) : (
          <EmptyState
            icon={<Bell size={20} />}
            title={`No notifications for ${target === "CUSTOMER" ? "riders" : "drivers"} yet`}
            description="Write one, preview it, then send it when you're ready."
            action={canCreate && <Button type="primary" onClick={onCreate}>New notification</Button>}
          />
        ),
      }}
    />
  );
};

export default NotificationTable;
