import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Table } from "antd";
import dayjs from "dayjs";
import type { ColumnsType } from "antd/es/table";
import type { Group, SeriesPoint } from "../../api/revenueApi";
import { useTheme } from "../../contexts/ThemeContext";
import { chartChrome } from "../DashBoard/chartTheme";
import { rs } from "../Finance/labels";
import { periodLabel, rsShort, SOURCE_KEY, SOURCE_LABEL, SOURCE_ORDER, sourceColors } from "./revenueFormat";

interface TipProps {
  active?: boolean;
  payload?: { payload: SeriesPoint }[];
  group: Group;
  colors: ReturnType<typeof sourceColors>;
}
const ChartTip = ({ active, payload, group, colors }: TipProps) => {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="min-w-[200px] rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-lg dark:border-gray-700 dark:bg-gray-900">
      <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">{periodLabel(p.period, group, true)}</p>
      <p className="m-0 mb-1 text-[15px] font-semibold tabular-nums text-gray-900 dark:text-gray-50">
        {rs(p.total_paise)}
        <span className="ml-1.5 text-[11px] font-normal text-gray-500">{p.count} payments</span>
      </p>
      {SOURCE_ORDER.slice()
        .reverse()
        .map((s) => (
          <div key={s} className="flex items-center justify-between gap-4 text-[12px] text-gray-700 dark:text-gray-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[s] }} />
              {SOURCE_LABEL[s]}
            </span>
            <span className="tabular-nums">{rs(p[SOURCE_KEY[s]] as number)}</span>
          </div>
        ))}
    </div>
  );
};

export const RevenueLegend = ({ dark }: { dark: boolean }) => {
  const colors = sourceColors(dark);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {SOURCE_ORDER.map((s) => (
        <span key={s} className="flex items-center gap-1.5 text-[12px] text-gray-600 dark:text-gray-300">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[s] }} />
          {SOURCE_LABEL[s]}
        </span>
      ))}
    </div>
  );
};

/** Revenue per period, stacked by source. `view="table"` shows the same numbers as a table. */
const RevenueChart: React.FC<{ points: SeriesPoint[]; group: Group; view: "chart" | "table" }> = ({ points, group, view }) => {
  const { theme } = useTheme();
  const dark = theme === "dark";
  const c = chartChrome(dark);
  const colors = sourceColors(dark);

  if (view === "table") {
    const columns: ColumnsType<SeriesPoint> = [
      {
        title: group === "month" ? "Month" : group === "week" ? "Week of" : "Day",
        dataIndex: "period",
        width: 140,
        render: (v) => <span className="whitespace-nowrap">{group === "day" ? dayjs(v).format("ddd, D MMM") : periodLabel(v, group, true)}</span>,
      },
      ...SOURCE_ORDER.map((s) => ({
        title: SOURCE_LABEL[s],
        dataIndex: SOURCE_KEY[s],
        align: "right" as const,
        render: (v: number) => <span className="tabular-nums">{rs(v)}</span>,
      })),
      { title: "Total", dataIndex: "total_paise", align: "right", render: (v) => <span className="font-semibold tabular-nums">{rs(v)}</span> },
      { title: "Payments", dataIndex: "count", align: "right", width: 90 },
    ];
    return (
      <Table
        className="vd-table"
        size="small"
        rowKey="period"
        columns={columns}
        dataSource={[...points].reverse()}
        pagination={false}
        scroll={{ x: 760, y: 300 }}
      />
    );
  }

  const summary = points
    .filter((p) => p.total_paise > 0)
    .map((p) => `${periodLabel(p.period, group)} ${rs(p.total_paise)}`)
    .join(", ");
  // Thin bars, and fewer ticks when there are many periods.
  const tickEvery = Math.max(0, Math.ceil(points.length / 12) - 1);

  return (
    <div className="relative h-[300px]" role="img" aria-label={`Stacked bar chart of revenue by ${group}: ${summary || "no payments"}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, left: 4, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis
            dataKey="period"
            axisLine={false}
            tickLine={false}
            interval={tickEvery}
            tick={{ fill: c.axis, fontSize: 11 }}
            tickFormatter={(v) => periodLabel(v, group)}
            dy={6}
          />
          <YAxis axisLine={false} tickLine={false} width={56} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={rsShort} allowDecimals={false} />
          <Tooltip content={<ChartTip group={group} colors={colors} />} cursor={{ fill: dark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)" }} />
          {SOURCE_ORDER.map((s, i) => (
            <Bar
              key={s}
              dataKey={SOURCE_KEY[s] as string}
              name={SOURCE_LABEL[s]}
              stackId="rev"
              fill={colors[s]}
              stroke={c.surface}
              strokeWidth={1}
              maxBarSize={36}
              radius={i === SOURCE_ORDER.length - 1 ? [4, 4, 0, 0] : 0}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default RevenueChart;
