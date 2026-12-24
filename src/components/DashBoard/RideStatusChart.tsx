import React from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { SectionCard } from "../ui";
import { useTheme } from "../../contexts/ThemeContext";
import { RIDE_STATUS_ORDER, chartChrome, rideStatusColors } from "./chartTheme";

interface RideStatusItem {
  name: string;
  value: number;
}

interface RideStatusChartProps {
  data?: RideStatusItem[];
}

const RideStatusChart: React.FC<RideStatusChartProps> = ({ data }) => {
  const dark = useTheme().theme === "dark";
  const colors = rideStatusColors(dark);
  const c = chartChrome(dark);

  // Fixed order (never by rank) so each status keeps its colour and green/red stay apart.
  const byName = new Map((data || []).map((d) => [d.name, Number(d.value) || 0]));
  const extra = (data || []).filter((d) => !RIDE_STATUS_ORDER.includes(d.name as (typeof RIDE_STATUS_ORDER)[number]));
  const rows = [
    ...RIDE_STATUS_ORDER.map((name) => ({ name, value: byName.get(name) || 0, color: colors[name] })),
    ...extra.map((d) => ({ name: d.name, value: Number(d.value) || 0, color: dark ? "#6b7280" : "#9ca3af" })),
  ];
  const total = rows.reduce((acc, r) => acc + r.value, 0);
  const pct = (v: number) => (total ? `${Math.round((v / total) * 100)}%` : "0%");

  return (
    <SectionCard title="Ride status" description="Share of all rides" className="flex-1 min-h-0 flex flex-col" bodyClassName="flex-1 p-4">
      <div className="flex flex-col sm:flex-row items-center gap-5 h-full justify-center">
        <div className="relative w-[140px] h-[140px] shrink-0" role="img" aria-label={`Ride status: ${rows.map((r) => `${r.name} ${r.value}`).join(", ")}`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={total ? rows.filter((r) => r.value > 0) : [{ name: "None", value: 1, color: c.empty }]}
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={68}
                paddingAngle={total ? 2 : 0}
                dataKey="value"
                stroke={c.surface}
                strokeWidth={2}
                isAnimationActive={total > 0}
              >
                {(total ? rows.filter((r) => r.value > 0) : [{ color: c.empty }]).map((r, i) => (
                  <Cell key={i} fill={r.color} />
                ))}
              </Pie>
              {total > 0 && (
                <Tooltip
                  formatter={(v, n) => [`${v} (${pct(Number(v) || 0)})`, String(n)]}
                  contentStyle={{ borderRadius: 8, border: `1px solid ${c.grid}`, background: c.surface, fontSize: 12, padding: "6px 10px" }}
                  itemStyle={{ color: dark ? "#f3f4f6" : "#111827", fontWeight: 600 }}
                />
              )}
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[18px] font-bold text-gray-900 dark:text-gray-50 leading-none tabular-nums">{total.toLocaleString("en-IN")}</span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">rides</span>
          </div>
        </div>

        <ul className="m-0 p-0 list-none flex-1 w-full space-y-2.5 min-w-0">
          {rows.map((r) => (
            <li key={r.name} className="flex items-center justify-between gap-2 text-[13px]">
              <span className="flex items-center gap-2 min-w-0 text-gray-700 dark:text-gray-300">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: r.color }} />
                <span className="truncate">{r.name}</span>
              </span>
              <span className="tabular-nums text-gray-900 dark:text-gray-100 font-semibold">
                {r.value.toLocaleString("en-IN")} <span className="font-normal text-gray-400 text-[12px]">{pct(r.value)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </SectionCard>
  );
};

export default RideStatusChart;
