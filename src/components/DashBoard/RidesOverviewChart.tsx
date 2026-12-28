import React, { useEffect, useState, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Segmented, Spin } from "antd";
import dayjs from "dayjs";
import axiosIns from "../../api/axios";
import { SectionCard } from "../ui";
import { useTheme } from "../../contexts/ThemeContext";
import { chartChrome } from "./chartTheme";

interface ChartDataItem {
  name: string;
  rides: number;
}

const defaultData: ChartDataItem[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => ({ name, rides: 0 }));

const ChartTooltip = ({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) =>
  active && payload?.length ? (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 shadow-lg">
      <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">{label}</p>
      <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 tabular-nums">{payload[0].value} rides</p>
    </div>
  ) : null;

const RidesOverviewChart: React.FC = () => {
  const { theme } = useTheme();
  const c = chartChrome(theme === "dark");
  const [period, setPeriod] = useState<"this_week" | "last_week">("this_week");
  const [chartData, setChartData] = useState<ChartDataItem[]>(defaultData);
  const [loading, setLoading] = useState(false);

  const fetchChartData = useCallback(async () => {
    setLoading(true);
    try {
      const base = period === "this_week" ? dayjs() : dayjs().subtract(1, "week");
      const response = await axiosIns.get("/api/drivers/dashboard-stats/rides-overview", {
        params: { startDate: base.startOf("week").format("YYYY-MM-DD"), endDate: base.endOf("week").format("YYYY-MM-DD") },
      });
      setChartData(response.data.success && response.data.data?.chartData ? response.data.data.chartData : defaultData);
    } catch (error) {
      console.error("Failed to fetch rides overview:", error);
      setChartData(defaultData);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    fetchChartData();
  }, [fetchChartData]);

  const total = chartData.reduce((sum, d) => sum + (d.rides || 0), 0);

  return (
    <SectionCard
      title="Rides this week"
      description={`${total.toLocaleString("en-IN")} rides ${period === "this_week" ? "so far" : "last week"}`}
      className="flex-1 min-h-0 flex flex-col"
      bodyClassName="flex-1 flex flex-col p-3"
      action={
        <Segmented
          size="small"
          value={period}
          onChange={(v) => setPeriod(v as "this_week" | "last_week")}
          options={[
            { value: "this_week", label: "This week" },
            { value: "last_week", label: "Last week" },
          ]}
        />
      }
    >
      <div className="relative flex-1 min-h-[220px]">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center z-10">
          <Spin size="small" />
        </div>
      )}
      <div className="absolute inset-0" role="img" aria-label={`Line chart of daily rides: ${chartData.map((d) => `${d.name} ${d.rides}`).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={c.grid} />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: c.axis, fontSize: 12 }} dy={8} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: c.axis, fontSize: 12 }} allowDecimals={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: c.axis, strokeWidth: 1, strokeDasharray: "4 4" }} />
            <Line
              type="monotone"
              dataKey="rides"
              stroke={c.line}
              strokeWidth={2}
              dot={{ r: 4, strokeWidth: 2, fill: c.surface, stroke: c.line }}
              activeDot={{ r: 6, strokeWidth: 2, stroke: c.surface, fill: c.line }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      </div>
    </SectionCard>
  );
};

export default RidesOverviewChart;
