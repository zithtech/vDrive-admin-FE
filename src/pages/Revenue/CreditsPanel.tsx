import React, { useState } from "react";
import { Button, Table, Tooltip, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Download, Gift } from "lucide-react";
import * as XLSX from "xlsx";
import { Badge, EmptyState, SearchInput } from "../../components/ui";
import { revenueApi, type CreditRow, type CreditUnit, type DayRange } from "../../api/revenueApi";
import type { PartyType } from "../../api/financeApi";
import { Pager, Person, Pills, Toolbar } from "../../components/Finance/format";
import { rs, when } from "../../components/Finance/labels";
import { creditLabel, rangeLabel } from "../../components/Revenue/revenueFormat";
import { useDebounced, useFinanceList } from "../Finance/useFinanceList";

type Unit = "ALL" | CreditUnit;
type Who = "ALL" | PartyType;

const UNIT_NOTE: Record<CreditUnit, string> = {
  CASH: "Wallet money",
  RIDE_VALUE: "Ride-wallet value",
};

/**
 * Credits given: money or ride value added to a wallet with nothing paid in
 * (refunds, cancellation pay to drivers, admin, referral and promo credits). Not revenue.
 */
const CreditsPanel: React.FC<{ range: DayRange; canExport: boolean; refreshKey: number }> = ({ range, canExport, refreshKey }) => {
  const [unit, setUnit] = useState<Unit>("ALL");
  const [who, setWho] = useState<Who>("ALL");
  const [type, setType] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const q = useDebounced(search);
  const filter = {
    ...range,
    unit: unit === "ALL" ? undefined : unit,
    party_type: who === "ALL" ? undefined : who,
    type,
    search: q || undefined,
  };
  const list = useFinanceList((page, limit) => revenueApi.credits({ ...filter, page, limit }), [range.from, range.to, unit, who, type, q, refreshKey]);
  const byType = list.data?.by_type ?? [];

  const doExport = async () => {
    setExporting(true);
    try {
      const all = await revenueApi.exportCredits(filter);
      if (!all.items.length) {
        message.info("Nothing to export for these filters");
        return;
      }
      const rows = all.items.map((r) => ({
        "Credited on": when(r.credited_at),
        Type: creditLabel(r.type),
        Kind: UNIT_NOTE[r.unit],
        "Customer or driver": r.party_type === "DRIVER" ? "Driver" : "Customer",
        Name: r.party_name || "",
        "T2D ID": r.party_code || "",
        Phone: r.party_phone || "",
        "Amount (₹)": Math.round(r.amount_paise) / 100,
        Note: r.description || "",
      }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Credits given");
      XLSX.writeFile(wb, `T2Drive_Credits_given_${range.from}_to_${range.to}.xlsx`);
      if (all.total > all.items.length) message.warning(`Exported the newest ${all.items.length.toLocaleString("en-IN")} of ${all.total.toLocaleString("en-IN")}. Pick fewer days for the rest.`);
    } catch {
      // interceptor shows the error
    } finally {
      setExporting(false);
    }
  };

  const columns: ColumnsType<CreditRow> = [
    { title: "Credited on", dataIndex: "credited_at", width: 170, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    {
      title: "To",
      key: "who",
      width: 230,
      render: (_, r) => <Person name={r.party_name} type={r.party_type} sub={[r.party_code, r.party_phone].filter(Boolean).join(" · ")} />,
    },
    {
      title: "Type",
      key: "type",
      width: 210,
      render: (_, r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13px]">{creditLabel(r.type)}</span>
          {r.unit === "RIDE_VALUE" && <Badge tone="sky">Ride value</Badge>}
        </div>
      ),
    },
    {
      title: "Note",
      dataIndex: "description",
      ellipsis: true,
      render: (v) =>
        v ? (
          <Tooltip title={v}>
            <span className="text-[12.5px] text-gray-600 dark:text-gray-300">{v}</span>
          </Tooltip>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    { title: "Amount", dataIndex: "amount_paise", width: 130, align: "right", render: (v) => <span className="font-semibold tabular-nums">{rs(v)}</span> },
  ];

  const filtered = !!q || unit !== "ALL" || who !== "ALL" || !!type;
  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, T2D ID or note" className="w-full sm:w-72" />
        <Pills<Unit>
          value={unit}
          onChange={(v) => {
            setUnit(v);
            setType(undefined);
          }}
          options={[
            ["ALL", "All credits"],
            ["CASH", "Wallet money"],
            ["RIDE_VALUE", "Ride value"],
          ]}
        />
        <Pills<Who>
          value={who}
          onChange={setWho}
          options={[
            ["ALL", "Customers & drivers"],
            ["CUSTOMER", "Customers"],
            ["DRIVER", "Drivers"],
          ]}
        />
        {canExport && (
          <Button className="ml-auto" icon={<Download size={14} />} loading={exporting} disabled={!list.total} onClick={doExport}>
            Export
          </Button>
        )}
      </Toolbar>

      {/* Totals by type for the filters above; click one to see only that type. */}
      {(byType.length > 0 || type) && (
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
          {type && !byType.some((b) => b.type === type) && (
            <button type="button" className="h-8 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-[12px] text-gray-600 dark:border-gray-700 dark:bg-transparent dark:text-gray-300" onClick={() => setType(undefined)}>
              Show all types
            </button>
          )}
          {byType.map((b) => {
            const on = type === b.type;
            return (
              <button
                key={`${b.type}:${b.unit}`}
                type="button"
                aria-pressed={on}
                onClick={() => setType(on ? undefined : b.type)}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-left transition ${
                  on
                    ? "border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-500/15"
                    : "border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-transparent"
                }`}
              >
                <p className="m-0 text-[11.5px] text-gray-500 dark:text-gray-400">
                  {creditLabel(b.type)}
                  {b.unit === "RIDE_VALUE" ? " · ride value" : ""}
                </p>
                <p className="m-0 text-[14px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">
                  {rs(b.amount_paise)} <span className="text-[11px] font-normal text-gray-500">× {b.count}</span>
                </p>
              </button>
            );
          })}
        </div>
      )}

      <div className="min-h-0 flex-1">
        <Table
          className="vd-table"
          rowKey={(r) => `${r.type}:${r.id}`}
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          pagination={false}
          scroll={{ x: 1000, y: "calc(100vh - 500px)" }}
          locale={{
            emptyText: (
              <EmptyState
                icon={<Gift size={20} />}
                title={filtered ? "Nothing matches" : "No credits given in this period"}
                description={`Refunds, cancellation pay to drivers, admin, referral and promo credits for ${rangeLabel(range)} appear here. They are not revenue.`}
              />
            ),
          }}
        />
      </div>
      <Pager page={list.page} size={list.size} total={list.total} onChange={list.onPage} />
    </>
  );
};

export default CreditsPanel;
