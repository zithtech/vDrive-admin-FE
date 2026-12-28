import React, { useState } from "react";
import { Button, Table, Tooltip, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Download, ReceiptIndianRupee } from "lucide-react";
import * as XLSX from "xlsx";
import { EmptyState, SearchInput } from "../../components/ui";
import { revenueApi, type DayRange, type PaymentRow } from "../../api/revenueApi";
import { Pager, Person, Pills, Toolbar } from "../../components/Finance/format";
import { rs, when } from "../../components/Finance/labels";
import { rangeLabel, SOURCE_LABEL } from "../../components/Revenue/revenueFormat";
import { useDebounced, useFinanceList } from "../Finance/useFinanceList";

type Kind = "recharges" | "topups";
type Who = "ALL" | "CUSTOMER" | "DRIVER";

const TOPUP_SOURCE: Record<Who, string> = {
  ALL: "DRIVER_TOPUP,CUSTOMER_TOPUP",
  CUSTOMER: "CUSTOMER_TOPUP",
  DRIVER: "DRIVER_TOPUP",
};

const Mono = ({ v }: { v?: string | null }) =>
  v ? (
    <Tooltip title={v}>
      <span className="font-mono text-[11.5px] text-gray-600 dark:text-gray-300">{v}</span>
    </Tooltip>
  ) : (
    <span className="text-gray-400">—</span>
  );

const rupees = (paise?: number | null) => (paise == null ? null : Math.round(paise) / 100);

/** Excel rows: plain labels, amounts as rupee numbers so they add up in a spreadsheet. */
const sheetRows = (kind: Kind, rows: PaymentRow[]) =>
  rows.map((r) => ({
    "Paid on": when(r.paid_at),
    Source: SOURCE_LABEL[r.source],
    [kind === "recharges" ? "Driver" : "Name"]: r.party_name || "",
    ...(kind === "topups" && { Type: r.party_type === "DRIVER" ? "Driver" : "Customer" }),
    "T2D ID": r.party_code || "",
    Phone: r.party_phone || "",
    "Amount (₹)": rupees(r.amount_paise),
    ...(kind === "recharges" && {
      Plan: r.plan_name || "",
      "Ride value (₹)": rupees(r.ride_value_paise),
      "Bonus ride value (₹)": rupees(r.bonus_ride_value_paise),
      "Promo code": r.promo_code || "",
      "Razorpay payment id": r.payment_ref || "",
    }),
    "Razorpay order id": r.order_ref || "",
  }));

/** Ride-wallet recharges or wallet top-ups for the chosen dates, newest first. */
const PaymentsPanel: React.FC<{ kind: Kind; range: DayRange; canExport: boolean; refreshKey: number }> = ({ kind, range, canExport, refreshKey }) => {
  const [who, setWho] = useState<Who>("ALL");
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const q = useDebounced(search);
  const source = kind === "recharges" ? "RIDE_RECHARGE" : TOPUP_SOURCE[who];
  const filter = { ...range, source, search: q || undefined };
  const list = useFinanceList(
    (page, limit) => revenueApi.payments({ ...filter, page, limit }),
    [range.from, range.to, source, q, refreshKey],
  );

  const doExport = async () => {
    setExporting(true);
    try {
      const all = await revenueApi.exportPayments(filter);
      if (!all.items.length) {
        message.info("Nothing to export for these filters");
        return;
      }
      const wb = XLSX.utils.book_new();
      const name = kind === "recharges" ? "Ride recharges" : "Wallet top-ups";
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows(kind, all.items)), name);
      XLSX.writeFile(wb, `T2Drive_${name.replace(/\s+/g, "_")}_${range.from}_to_${range.to}.xlsx`);
      if (all.total > all.items.length) message.warning(`Exported the newest ${all.items.length.toLocaleString("en-IN")} of ${all.total.toLocaleString("en-IN")}. Pick fewer days for the rest.`);
    } catch {
      // interceptor shows the error
    } finally {
      setExporting(false);
    }
  };

  const columns: ColumnsType<PaymentRow> = [
    { title: "Paid on", dataIndex: "paid_at", width: 170, render: (v) => <span className="text-[12px] text-gray-600 dark:text-gray-300">{when(v)}</span> },
    {
      title: kind === "recharges" ? "Driver" : "Who",
      key: "who",
      width: 230,
      render: (_, r) => (
        <Person name={r.party_name} type={kind === "topups" ? r.party_type : undefined} sub={[r.party_code, r.party_phone].filter(Boolean).join(" · ")} />
      ),
    },
    ...(kind === "recharges"
      ? ([
          { title: "Plan", dataIndex: "plan_name", width: 170, ellipsis: true, render: (v: string | null) => v || <span className="text-gray-400">—</span> },
          {
            title: "Ride value",
            key: "value",
            width: 150,
            align: "right",
            render: (_: unknown, r: PaymentRow) => (
              <div className="tabular-nums">
                <p className="m-0 text-[13px]">{rs(r.ride_value_paise)}</p>
                {!!r.bonus_ride_value_paise && <p className="m-0 text-[11px] text-emerald-600 dark:text-emerald-400">+{rs(r.bonus_ride_value_paise)} bonus</p>}
              </div>
            ),
          },
          { title: "Promo", dataIndex: "promo_code", width: 110, render: (v: string | null) => (v ? <span className="font-mono text-[12px]">{v}</span> : <span className="text-gray-400">—</span>) },
          { title: "Razorpay payment", dataIndex: "payment_ref", width: 200, ellipsis: true, render: (v: string | null) => <Mono v={v} /> },
        ] as ColumnsType<PaymentRow>)
      : ([
          { title: "Wallet", dataIndex: "source", width: 140, render: (v: PaymentRow["source"]) => (v === "DRIVER_TOPUP" ? "Driver main wallet" : "Customer wallet") },
          { title: "Razorpay order", dataIndex: "order_ref", width: 220, ellipsis: true, render: (v: string | null) => <Mono v={v} /> },
        ] as ColumnsType<PaymentRow>)),
    {
      title: "Amount paid",
      dataIndex: "amount_paise",
      width: 130,
      align: "right",
      fixed: "right",
      render: (v) => <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-50">{rs(v)}</span>,
    },
  ];

  const filtered = !!q || who !== "ALL";
  return (
    <>
      <Toolbar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={kind === "recharges" ? "Search driver, phone, T2D ID or Razorpay id" : "Search name, phone, T2D ID or Razorpay order"}
          className="w-full sm:w-80"
        />
        {kind === "topups" && (
          <Pills<Who>
            value={who}
            onChange={setWho}
            options={[
              ["ALL", "Customers & drivers"],
              ["CUSTOMER", "Customers"],
              ["DRIVER", "Drivers"],
            ]}
          />
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[12.5px] text-gray-500 dark:text-gray-400">
            {list.total.toLocaleString("en-IN")} payment{list.total === 1 ? "" : "s"} ·{" "}
            <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-50">{rs(list.data?.amount_paise)}</span>
          </span>
          {canExport && (
            <Button icon={<Download size={14} />} loading={exporting} disabled={!list.total} onClick={doExport}>
              Export
            </Button>
          )}
        </div>
      </Toolbar>
      <div className="min-h-0 flex-1">
        <Table
          className="vd-table"
          rowKey={(r) => `${r.source}:${r.id}`}
          columns={columns}
          dataSource={list.rows}
          loading={list.loading}
          pagination={false}
          scroll={{ x: kind === "recharges" ? 1200 : 960, y: "calc(100vh - 420px)" }}
          locale={{
            emptyText: (
              <EmptyState
                icon={<ReceiptIndianRupee size={20} />}
                title={filtered ? "Nothing matches" : "No payments in this period"}
                description={`${kind === "recharges" ? "Paid ride-wallet recharges" : "Wallet top-ups paid through Razorpay"} for ${rangeLabel(range)} appear here.`}
              />
            ),
          }}
        />
      </div>
      <Pager page={list.page} size={list.size} total={list.total} onChange={list.onPage} />
    </>
  );
};

export default PaymentsPanel;
