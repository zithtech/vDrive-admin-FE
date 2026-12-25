import React, { useState } from "react";
import { Button, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Undo2 } from "lucide-react";
import { EmptyState, SearchInput } from "../../components/ui";
import { financeApi, type PartyType, type RefundRow, type RefundStatus } from "../../api/financeApi";
import ReasonModal, { type ReasonAction } from "../../components/Finance/ReasonModal";
import { Pager, Person, Pills, RefundBadge, Toolbar } from "../../components/Finance/format";
import { rs, when } from "../../components/Finance/labels";
import type { FinancePerms } from "../../components/Finance/penaltyActions";
import { useDebounced, useFinanceList } from "./useFinanceList";

/** Refunds: always credited to the customer wallet or the driver's main wallet. */
const RefundsPanel: React.FC<{ perms: FinancePerms; refreshKey: number; onChanged: () => void }> = ({ perms, refreshKey, onChanged }) => {
  const [status, setStatus] = useState<"ALL" | RefundStatus>("PENDING");
  const [party, setParty] = useState<"ALL" | PartyType>("ALL");
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<ReasonAction | null>(null);
  const q = useDebounced(search);
  const list = useFinanceList(
    (page, limit) =>
      financeApi.refunds({ page, limit, status, party_type: party === "ALL" ? undefined : party, search: q || undefined }),
    [status, party, q, refreshKey],
  );

  const wallet = (r: RefundRow) => (r.party_type === "DRIVER" ? "the driver's main wallet" : "the customer's wallet");
  const approve = (r: RefundRow): ReasonAction => ({
    title: "Approve refund",
    okText: `Add ${rs(r.refund_paise)} to wallet`,
    reasonRequired: false,
    effect: `${rs(r.refund_paise)} goes into ${wallet(r)} (${r.party_name || "—"}) now. This can't be undone from here.`,
    run: (note) => financeApi.approveRefund(r.id, note || undefined),
  });
  const reject = (r: RefundRow): ReasonAction => ({
    title: "Reject refund",
    okText: "Reject",
    danger: true,
    reasonRequired: true,
    effect: "No money moves. A new refund can be created for the trip afterwards if needed.",
    run: (reason) => financeApi.rejectRefund(r.id, reason),
  });

  const columns: ColumnsType<RefundRow> = [
    { title: "Date", dataIndex: "created_at", width: 160, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    {
      title: "To",
      key: "who",
      width: 220,
      render: (_, r) => <Person name={r.party_name} type={r.party_type} sub={[r.party_code, r.party_phone].filter(Boolean).join(" · ")} />,
    },
    { title: "Trip", dataIndex: "trip_code", width: 120, render: (v) => <span className="font-mono text-[12px]">{v || "—"}</span> },
    {
      title: "Reason",
      dataIndex: "reason",
      ellipsis: true,
      render: (v, r) => (
        <Tooltip title={r.failure_reason ? `${v} — rejected: ${r.failure_reason}` : v}>
          <span>{v || "—"}</span>
        </Tooltip>
      ),
    },
    {
      title: "Refund",
      key: "amount",
      width: 150,
      align: "right",
      render: (_, r) => (
        <div>
          <p className="m-0 tabular-nums font-semibold">{rs(r.refund_paise)}</p>
          {r.trip_id && Number(r.charge_paise) > 0 && (
            <p className="m-0 text-[11px] text-gray-500 tabular-nums">of {rs(r.paid_paise)} paid</p>
          )}
        </div>
      ),
    },
    {
      title: "Status",
      key: "status",
      width: 190,
      render: (_, r) => (
        <div>
          <RefundBadge status={r.status} />
          {r.approved_by_name && <p className="m-0 mt-0.5 text-[11px] text-gray-500">by {r.approved_by_name}</p>}
        </div>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 170,
      align: "right",
      render: (_, r) =>
        r.status === "PENDING" ? (
          <div className="flex justify-end gap-1">
            {perms.manage && (
              <Button size="small" type="primary" onClick={() => setAction(approve(r))}>
                Approve
              </Button>
            )}
            {perms.update && (
              <Button size="small" onClick={() => setAction(reject(r))}>
                Reject
              </Button>
            )}
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, T2D ID or trip code" className="w-full sm:w-80" />
        <Pills<"ALL" | RefundStatus>
          value={status}
          onChange={setStatus}
          options={[
            ["PENDING", "Waiting for approval"],
            ["CREDITED", "Credited"],
            ["REJECTED", "Rejected"],
            ["ALL", "All"],
          ]}
        />
        <Pills<"ALL" | PartyType>
          value={party}
          onChange={setParty}
          options={[
            ["ALL", "Customers & drivers"],
            ["CUSTOMER", "Customers"],
            ["DRIVER", "Drivers"],
          ]}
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
          scroll={{ x: 1150, y: "calc(100vh - 480px)" }}
          locale={{
            emptyText: (
              <EmptyState
                icon={<Undo2 size={20} />}
                title={status === "PENDING" && !search ? "No refunds waiting" : "Nothing matches"}
                description="Refunds always go into the customer's wallet or the driver's main wallet."
              />
            ),
          }}
        />
      </div>
      <Pager page={list.page} size={list.size} total={list.total} onChange={list.onPage} />
      <ReasonModal
        action={action}
        onClose={() => setAction(null)}
        onDone={() => {
          setAction(null);
          list.reload();
          onChanged();
        }}
      />
    </>
  );
};

export default RefundsPanel;
