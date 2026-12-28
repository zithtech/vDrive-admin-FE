import React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { StatCard as BaseStatCard, type Tone } from "../ui";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  tone?: Tone;
  /** Percentage change; omit to hide the comparison line. */
  trend?: number;
  trendText?: string;
  hint?: string;
  loading?: boolean;
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon, tone = "brand", trend, trendText, hint, loading }) => {
  const trendLine =
    trend !== undefined ? (
      <span className="inline-flex items-center gap-1">
        <span className={`inline-flex items-center font-semibold ${trend >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
          {trend >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
          {Math.abs(trend)}%
        </span>
        {trendText}
      </span>
    ) : (
      hint
    );
  return <BaseStatCard label={title} value={value} icon={icon} tone={tone} hint={trendLine} loading={loading} />;
};

export default StatCard;
