import React, { useState } from "react";
import { Button, Select, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Ban } from "lucide-react";
import { Badge, EmptyState, SearchInput } from "../../components/ui";
import { financeApi, type CancellationRow, type Decision } from "../../api/financeApi";
import { DecisionBadge, Pager, PenaltyBadge, Pills, Toolbar } from "../../components/Finance/format";
import { BY_LABEL, rs, RULE_LABEL, STAGE_LABEL, titleCase, when } from "../../components/Finance/labels";
import { useDebounced, useFinanceList } from "./useFinanceList";

/**
 * Every cancellation and what the policy decided — including SHADOW mode,
 * where fees are worked out but nobody is charged.
 */
const CancellationsPanel: React.FC<{ onOpenPenalty: (id: string) => void; refreshKey: number }> = ({ onOpenPenalty, refreshKey }) => {
  const [decision, setDecision] = useState<"ALL" | Decision>("ALL");
  const [by, setBy] = useState("ALL");
  const [stage, setStage] = useState("ALL");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const list = useFinanceList(
    (page, limit) => financeApi.cancellations({ page, limit, decision, cancelled_by: by, stage, search: q || undefined }),
    [decision, by, stage, q, refreshKey],
  );

  const columns: ColumnsType<CancellationRow> = [
    { title: "Date", dataIndex: "created_at", width: 160, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    { title: "Trip", dataIndex: "trip_code", width: 120, render: (v) => <span className="font-mono text-[12px]">{v || "—"}</span> },
    {
      title: "Cancelled by",
      key: "by",
      width: 200,
      render: (_, r) => (
        <div className="min-w-0">
          <p className="m-0 text-[13px]">
            {BY_LABEL[r.cancelled_by] ?? r.cancelled_by}
            {!r.trip_cancelled && <span className="ml-1.5 text-[11px] text-gray-400">(re-assigned)</span>}
          </p>
          <p className="m-0 truncate text-[11.5px] text-gray-500">{titleCase(r.cancel_reason)}</p>
        </div>
      ),
    },
    {
      title: "Customer / driver",
      key: "people",
      width: 200,
      render: (_, r) => (
        <div className="min-w-0 text-[12px]">
          <p className="m-0 truncate">{r.customer_name || "—"}</p>
          <p className="m-0 truncate text-gray-500">{r.driver_name || "No driver"}</p>
        </div>
      ),
    },
    { title: "Stage", dataIndex: "stage", width: 190, render: (v) => <span className="text-[12px]">{STAGE_LABEL[v as keyof typeof STAGE_LABEL] ?? v}</span> },
    {
      title: "Decision",
      key: "decision",
      width: 210,
      render: (_, r) => (
        <Tooltip title={RULE_LABEL[r.evaluation?.rule || ""] ?? r.evaluation?.rule}>
          <div className="flex flex-wrap items-center gap-1">
            <DecisionBadge decision={r.decision} />
            {r.enforcement_mode !== "ENFORCE" && <Badge tone="gray">Record only</Badge>}
          </div>
        </Tooltip>
      ),
    },
    {
      title: "Fee",
      key: "fee",
      width: 120,
      align: "right",
      render: (_, r) =>
        Number(r.computed_fee_paise) > 0 ? (
          <div>
            <p className="m-0 tabular-nums">{rs(r.computed_fee_paise)}</p>
            <p className="m-0 text-[11px] text-gray-500">{r.fee_party === "DRIVER" ? "driver" : "customer"}</p>
          </div>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    {
      title: "Penalty",
      key: "penalty",
      width: 150,
      render: (_, r) =>
        r.penalty_id && r.penalty_status ? (
          <Button size="small" type="link" className="!px-0" onClick={() => onOpenPenalty(r.penalty_id!)}>
            <PenaltyBadge status={r.penalty_status} />
          </Button>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
  ];

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search trip code, customer or driver" className="w-full sm:w-72" />
        <Pills<"ALL" | Decision>
          value={decision}
          onChange={setDecision}
          options={[
            ["ALL", "All"],
            ["AUTO_APPROVED", "Fee charged"],
            ["NEEDS_REVIEW", "Sent for review"],
            ["NO_FEE", "No fee"],
          ]}
        />
        <Select
          value={by}
          onChange={setBy}
          style={{ width: 150 }}
          aria-label="Cancelled by"
          options={[{ value: "ALL", label: "Anyone" }, ...Object.entries(BY_LABEL).map(([value, label]) => ({ value, label: `By ${label.toLowerCase()}` }))]}
        />
        <Select
          value={stage}
          onChange={setStage}
          style={{ width: 210 }}
          aria-label="Stage"
          options={[{ value: "ALL", label: "Any stage" }, ...Object.entries(STAGE_LABEL).map(([value, label]) => ({ value, label }))]}
        />
      </Toolbar>
      <div className="min-h-0 flex-1">
        <Table
          className="vd-table"
          rowKey="id"
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          pagination={false}
          scroll={{ x: 1350, y: "calc(100vh - 480px)" }}
          locale={{ emptyText: <EmptyState icon={<Ban size={20} />} title="No cancellations" description="Cancellations are listed here with the policy's decision." /> }}
        />
      </div>
      <Pager page={list.page} size={list.size} total={list.total} onChange={list.onPage} />
    </>
  );
};

export default CancellationsPanel;
