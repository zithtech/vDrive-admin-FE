import React from "react";
import { Button, Dropdown, type MenuProps } from "antd";
import { ChevronDown, UserCheck, UserMinus, UserPlus } from "lucide-react";
import type { Agent, SupportTicket } from "./supportUtils";

interface Props {
  ticket: SupportTicket;
  agents: Agent[];
  meId?: string;
  disabled?: boolean;
  loading?: boolean;
  size?: "small" | "middle";
  onAssign: (adminId: string | null) => void;
}

const AssignMenu: React.FC<Props> = ({ ticket, agents, meId, disabled, loading, size = "middle", onAssign }) => {
  const current = ticket.assigned_to || null;
  const mine = !!meId && current === meId;

  const items: MenuProps["items"] = [
    ...(!mine && meId ? [{ key: "me", icon: <UserCheck size={14} />, label: current ? "Take over (assign to me)" : "Assign to me" }] : []),
    ...(agents.length ? [{ type: "divider" as const }] : []),
    ...agents
      .filter((a) => a.id !== meId)
      .map((a) => ({
        key: a.id,
        icon: <UserPlus size={14} />,
        disabled: a.id === current,
        label: (
          <span className="flex items-center justify-between gap-4">
            <span>{a.name}</span>
            <span className="text-[11px] text-gray-400">{a.open_count ? `${a.open_count} open` : "free"}</span>
          </span>
        ),
      })),
    ...(current ? [{ type: "divider" as const }, { key: "none", icon: <UserMinus size={14} />, danger: true, label: "Unassign" }] : []),
  ];

  const label = mine ? "You" : current ? ticket.assigned_name || "Teammate" : "Unassigned";

  return (
    <Dropdown
      disabled={disabled}
      trigger={["click"]}
      menu={{
        items,
        onClick: ({ key }) => onAssign(key === "me" ? (meId as string) : key === "none" ? null : key),
      }}
    >
      <Button size={size} loading={loading} className={current ? "" : "!border-dashed"}>
        <span className="inline-flex items-center gap-1.5">
          <span className="max-w-[120px] truncate">{label}</span>
          <ChevronDown size={13} className="text-gray-400" />
        </span>
      </Button>
    </Dropdown>
  );
};

export default AssignMenu;
