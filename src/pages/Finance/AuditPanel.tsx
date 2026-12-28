import React, { useState } from "react";
import { Button, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { ScaleIcon, ScrollText } from "lucide-react";
import { Badge, EmptyState } from "../../components/ui";
import { financeApi, type AuditEntry } from "../../api/financeApi";
import { Pager, Pills, Toolbar } from "../../components/Finance/format";
import { rs, titleCase, when } from "../../components/Finance/labels";
import { useFinanceList } from "./useFinanceList";
import ReconciliationModal from "../../components/Finance/ReconciliationModal";

type Entity = "ALL" | "penalty" | "refund" | "config" | "policy";
const ENTITY_LABEL: Record<string, string> = { penalty: "Penalty", refund: "Refund", config: "Settings", policy: "Policy" };

/** Short summary of what changed, from the before/after snapshots. */
const summary = (a: AuditEntry) => {
  const after = (a.after_state || {}) as Record<string, unknown>;
  if (a.entity_type === "policy") return `Cancellation policy v${String(after.version ?? "?")}`;
  if (a.entity_type === "config") {
    const before = (a.before_state || {}) as Record<string, unknown>;
    const changed = Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
    return changed.length ? changed.map((k) => `${titleCase(k)}: ${String(before[k])} → ${String(after[k])}`).join(", ") : "No change";
  }
  if (a.entity_type === "refund") return after.refund_paise != null ? `${rs(after.refund_paise as number)} ${after.party_type === "DRIVER" ? "to driver" : "to customer"}` : "";
  if (a.entity_type === "penalty") return after.amount_paise != null ? `${rs(after.amount_paise as number)} · now ${titleCase(after.status as string)}` : "";
  return "";
};

/** Every finance action by an admin: who, when, what and why. Read-only and permanent. */
const AuditPanel: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [entity, setEntity] = useState<Entity>("ALL");
  const [reconOpen, setReconOpen] = useState(false);
  const list = useFinanceList((page, limit) => financeApi.audit({ page, limit, entity_type: entity }), [entity, refreshKey]);

  const columns: ColumnsType<AuditEntry> = [
    { title: "When", dataIndex: "created_at", width: 170, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    { title: "Admin", dataIndex: "admin_name", width: 170, render: (v) => v || "System" },
    {
      title: "Action",
      key: "action",
      width: 240,
      render: (_, a) => (
        <div className="flex items-center gap-1.5">
          <Badge tone="gray">{ENTITY_LABEL[a.entity_type || ""] ?? a.entity_type}</Badge>
          <span className="text-[13px]">{titleCase(a.action.replace(/^(PENALTY|REFUND|FINANCE|POLICY)_/, ""))}</span>
        </div>
      ),
    },
    { title: "What", key: "what", ellipsis: true, render: (_, a) => <Tooltip title={summary(a)}><span className="text-[12.5px]">{summary(a) || "—"}</span></Tooltip> },
    { title: "Reason", dataIndex: "reason", ellipsis: true, render: (v) => (v ? <Tooltip title={v}><span className="text-[12.5px]">“{v}”</span></Tooltip> : "—") },
  ];

  return (
    <>
      <Toolbar>
        <Pills<Entity>
          value={entity}
          onChange={setEntity}
          options={[
            ["ALL", "Everything"],
            ["penalty", "Penalties"],
            ["refund", "Refunds"],
            ["config", "Settings"],
            ["policy", "Policy"],
          ]}
        />
        <div className="ml-auto">
          <Button icon={<ScaleIcon size={14} />} onClick={() => setReconOpen(true)}>
            Check balances
          </Button>
        </div>
      </Toolbar>
      <ReconciliationModal open={reconOpen} onClose={() => setReconOpen(false)} />
      <div className="min-h-0 flex-1">
        <Table
          className="vd-table"
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          pagination={false}
          scroll={{ x: 1000, y: "calc(100vh - 480px)" }}
          locale={{ emptyText: <EmptyState icon={<ScrollText size={20} />} title="No admin actions yet" /> }}
        />
      </div>
      <Pager page={list.page} size={list.size} total={list.total} onChange={list.onPage} />
    </>
  );
};

export default AuditPanel;
