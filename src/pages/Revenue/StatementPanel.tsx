import React, { useEffect, useState } from "react";
import { Button, Select, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Download } from "lucide-react";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import { revenueApi, type Statement, type StatementMonth } from "../../api/revenueApi";
import { Toolbar } from "../../components/Finance/format";
import { rs } from "../../components/Finance/labels";
import { SOURCE_KEY, SOURCE_LABEL, SOURCE_ORDER, sourceColors } from "../../components/Revenue/revenueFormat";
import { useTheme } from "../../contexts/ThemeContext";

const FIRST_YEAR = 2024;
const r2 = (paise: number) => Math.round(paise) / 100;

/** Month-by-month revenue for one calendar year (India time), with credits given alongside. */
const StatementPanel: React.FC<{ canExport: boolean; refreshKey: number }> = ({ canExport, refreshKey }) => {
  const { theme } = useTheme();
  const colors = sourceColors(theme === "dark");
  const thisYear = dayjs().year();
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState<Statement | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    revenueApi
      .statement(year)
      .then((s) => live && setData(s))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [year, refreshKey]);

  // Months still to come this year are shown greyed out, not as ₹0 months.
  const future = (period: string) => dayjs(period).isAfter(dayjs(), "month");

  const doExport = () => {
    if (!data) return;
    const row = (label: string, m: Omit<StatementMonth, "period">) => ({
      Month: label,
      "Ride recharges (₹)": r2(m.ride_recharge_paise),
      "Driver top-ups (₹)": r2(m.driver_topup_paise),
      "Customer top-ups (₹)": r2(m.customer_topup_paise),
      "Total revenue (₹)": r2(m.total_paise),
      Payments: m.count,
      "Credits given, wallet money (₹)": r2(m.cash_credits_paise),
      "Credits given, ride value (₹)": r2(m.ride_value_credits_paise),
    });
    const rows = [...data.months.map((m) => row(dayjs(m.period).format("MMMM YYYY"), m)), row(`Total ${data.year}`, data.totals)];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), `Revenue ${data.year}`);
    XLSX.writeFile(wb, `T2Drive_Revenue_statement_${data.year}.xlsx`);
  };

  const money = (v: number, r: StatementMonth, strong = false) =>
    future(r.period) ? <span className="text-gray-300 dark:text-gray-600">—</span> : <span className={`tabular-nums ${strong ? "font-semibold" : ""}`}>{rs(v)}</span>;

  const columns: ColumnsType<StatementMonth> = [
    { title: "Month", dataIndex: "period", width: 140, fixed: "left", render: (v) => <span className={future(v) ? "text-gray-400" : ""}>{dayjs(v).format("MMMM")}</span> },
    ...SOURCE_ORDER.map((s) => ({
      title: (
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ background: colors[s] }} />
          {SOURCE_LABEL[s]}
        </span>
      ),
      dataIndex: SOURCE_KEY[s],
      align: "right" as const,
      width: 150,
      render: (v: number, r: StatementMonth) => money(v, r),
    })),
    { title: "Total revenue", dataIndex: "total_paise", align: "right", width: 150, render: (v, r) => money(v, r, true) },
    { title: "Payments", dataIndex: "count", align: "right", width: 100, render: (v, r) => (future(r.period) ? "" : v) },
    {
      title: "Credits given",
      key: "credits",
      align: "right",
      width: 170,
      render: (_, r) =>
        future(r.period) ? (
          ""
        ) : (
          <div className="tabular-nums text-gray-600 dark:text-gray-300">
            <p className="m-0">{rs(r.cash_credits_paise)}</p>
            {!!r.ride_value_credits_paise && <p className="m-0 text-[11px] text-gray-500">+{rs(r.ride_value_credits_paise)} ride value</p>}
          </div>
        ),
    },
  ];

  const t = data?.totals;
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);

  return (
    <>
      <Toolbar>
        <Select
          value={year}
          onChange={setYear}
          options={years.map((y) => ({ value: y, label: String(y) }))}
          className="w-28"
          aria-label="Year"
        />
        <span className="text-[12.5px] text-gray-500 dark:text-gray-400">
          Calendar months, January – December {year}, India time.
        </span>
        {canExport && (
          <Button className="ml-auto" icon={<Download size={14} />} disabled={!data} onClick={doExport}>
            Export
          </Button>
        )}
      </Toolbar>
      <div className="min-h-0 flex-1">
        <Table
          className="vd-table"
          rowKey="period"
          columns={columns}
          dataSource={data?.months ?? []}
          loading={loading}
          pagination={false}
          scroll={{ x: 1100, y: "calc(100vh - 470px)" }}
          summary={() =>
            t ? (
              <Table.Summary fixed>
                <Table.Summary.Row className="font-semibold">
                  <Table.Summary.Cell index={0}>Total {year}</Table.Summary.Cell>
                  {SOURCE_ORDER.map((s, i) => (
                    <Table.Summary.Cell key={s} index={i + 1} align="right">
                      <span className="tabular-nums">{rs(t[SOURCE_KEY[s] as keyof typeof t] as number)}</span>
                    </Table.Summary.Cell>
                  ))}
                  <Table.Summary.Cell index={4} align="right">
                    <span className="tabular-nums">{rs(t.total_paise)}</span>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} align="right">
                    {t.count}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={6} align="right">
                    <div className="tabular-nums">
                      <p className="m-0">{rs(t.cash_credits_paise)}</p>
                      {!!t.ride_value_credits_paise && <p className="m-0 text-[11px] font-normal text-gray-500">+{rs(t.ride_value_credits_paise)} ride value</p>}
                    </div>
                  </Table.Summary.Cell>
                </Table.Summary.Row>
              </Table.Summary>
            ) : null
          }
        />
      </div>
    </>
  );
};

export default StatementPanel;
