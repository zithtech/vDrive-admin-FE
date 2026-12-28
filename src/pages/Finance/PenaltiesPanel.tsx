import React, { useState } from "react";
import { Button, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Gavel } from "lucide-react";
import { EmptyState, SearchInput } from "../../components/ui";
import { financeApi, type PartyType, type PenaltyRow } from "../../api/financeApi";
import { Pager, PenaltyBadge, Person, Pills, Toolbar } from "../../components/Finance/format";
import { rs, STAGE_LABEL, titleCase, when } from "../../components/Finance/labels";
import { useDebounced, useFinanceList } from "./useFinanceList";

type Status = "OUTSTANDING" | "PENDING_REVIEW" | "PAID" | "WAIVED" | "ALL";

/** Every cancellation penalty, unpaid and review cases first. */
const PenaltiesPanel: React.FC<{ initialStatus?: Status; onOpen: (id: string) => void; refreshKey: number }> = ({
  initialStatus = "OUTSTANDING",
  onOpen,
  refreshKey,
}) => {
  const [status, setStatus] = useState<Status>(initialStatus);
  const [party, setParty] = useState<"ALL" | PartyType>("ALL");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const list = useFinanceList(
    (page, limit) =>
      financeApi.penalties({ page, limit, status, party_type: party === "ALL" ? undefined : party, search: q || undefined }),
    [status, party, q, refreshKey],
  );

  const columns: ColumnsType<PenaltyRow> = [
    { title: "Date", dataIndex: "created_at", width: 160, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    {
      title: "Who",
      key: "who",
      width: 220,
      render: (_, r) => <Person name={r.party_name} type={r.party_type} sub={[r.party_code, r.party_phone].filter(Boolean).join(" · ")} />,
    },
    { title: "Trip", dataIndex: "trip_code", width: 120, render: (v) => <span className="font-mono text-[12px]">{v || "—"}</span> },
    {
      title: "Why",
      key: "why",
      ellipsis: true,
      render: (_, r) => (
        <Tooltip title={r.reason}>
          <div className="min-w-0">
            <p className="m-0 truncate text-[13px]">{titleCase(r.cancel_reason) || r.reason}</p>
            <p className="m-0 truncate text-[11.5px] text-gray-500">{r.stage ? STAGE_LABEL[r.stage] : ""}</p>
          </div>
        </Tooltip>
      ),
    },
    { title: "Charged", dataIndex: "amount_paise", width: 110, align: "right", render: (v) => <span className="tabular-nums">{rs(v)}</span> },
    {
      title: "Owed",
      dataIndex: "outstanding_paise",
      width: 110,
      align: "right",
      render: (v) => <span className={`tabular-nums font-semibold ${Number(v) > 0 ? "text-rose-600 dark:text-rose-400" : "text-gray-400"}`}>{rs(v)}</span>,
    },
    { title: "Status", dataIndex: "status", width: 140, render: (v) => <PenaltyBadge status={v} /> },
    {
      title: "",
      key: "open",
      width: 90,
      align: "right",
      render: (_, r) => (
        <Button size="small" type={r.status === "PENDING_REVIEW" ? "primary" : "text"} onClick={(e) => (e.stopPropagation(), onOpen(r.id))}>
          {r.status === "PENDING_REVIEW" ? "Review" : "Open"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, T2D ID or trip code" className="w-full sm:w-80" />
        <Pills<Status>
          value={status}
          onChange={setStatus}
          options={[
            ["OUTSTANDING", "Unpaid"],
            ["PENDING_REVIEW", "Needs review"],
            ["PAID", "Paid"],
            ["WAIVED", "Waived"],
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
          scroll={{ x: 1100, y: "calc(100vh - 480px)" }}
          onRow={(r) => ({ onClick: () => onOpen(r.id), className: "cursor-pointer" })}
          locale={{
            emptyText: (
              <EmptyState
                icon={<Gavel size={20} />}
                title={search || status !== "ALL" || party !== "ALL" ? "Nothing matches" : "No penalties yet"}
                description="Penalties appear here when a cancellation is charged under the cancellation policy."
              />
            ),
          }}
        />
      </div>
      <Pager page={list.page} size={list.size} total={list.total} onChange={list.onPage} />
    </>
  );
};

export default PenaltiesPanel;
