import React from "react";
import { CheckCircle2, Circle, Smartphone } from "lucide-react";
import { inr0, multiplierLabel } from "./planUtils";

export interface PreviewPlan {
  id: number | "draft";
  plan_name: string;
  recharge_amount: number | string;
  ride_value: number | string;
  conversion_multiplier: number | string;
}

interface Props {
  plans: PreviewPlan[];
  selectedId: number | "draft" | null;
  highlightId?: number | "draft" | null;
  compact?: boolean;
}

/** One plan row, laid out like the driver app's recharge screen. */
export const AppPlanCard = ({ plan, selected, highlight }: { plan: PreviewPlan; selected: boolean; highlight?: boolean }) => (
  <div
    className={`flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 dark:bg-[#1F2937] ${
      selected ? "border-2 border-[#16A34A]" : "border border-gray-200 dark:border-gray-700"
    } ${highlight ? "ring-2 ring-brand-400/60 ring-offset-1 ring-offset-gray-50 dark:ring-offset-[#0b1120]" : ""}`}
  >
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="text-[9px] font-medium text-gray-500 dark:text-gray-400">You Pay</span>
        <span className="rounded-full bg-emerald-50 px-1.5 py-px text-[8px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          {multiplierLabel(plan.conversion_multiplier)} Ride Value
        </span>
      </div>
      <p className="text-[15px] font-bold leading-tight text-gray-900 dark:text-white">{inr0(plan.recharge_amount)}</p>
      <p className="truncate text-[9px] text-gray-500 dark:text-gray-400">{plan.plan_name || "Plan name"} • One-time payment</p>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <div className="text-right">
        <p className="text-[8px] font-medium text-emerald-600 dark:text-emerald-300">Wallet Receives</p>
        <p className="text-[14px] font-bold leading-tight text-[#16A34A]">{inr0(plan.ride_value)}</p>
      </div>
      {selected ? <CheckCircle2 size={16} className="text-[#16A34A]" /> : <Circle size={16} className="text-gray-300 dark:text-gray-600" />}
    </div>
  </div>
);

const PlanAppPreview: React.FC<Props> = ({ plans, selectedId, highlightId, compact }) => (
  <div className="flex flex-col items-center">
    <div className={`w-full ${compact ? "max-w-[300px]" : "max-w-[320px]"} rounded-[28px] border-[6px] border-gray-900 bg-gray-50 p-3 shadow-lg dark:border-gray-700 dark:bg-[#0b1120]`}>
      <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-gray-300 dark:bg-gray-700" />
      <p className="text-[13px] font-bold text-gray-900 dark:text-white">Recharge ride wallet</p>
      <p className="mb-3 text-[10px] text-gray-500 dark:text-gray-400">Get 10x ride value • Never expires</p>
      <p className="mb-1.5 text-[10px] font-semibold text-gray-700 dark:text-gray-300">Select Recharge Amount</p>
      <div className={`custom-scrollbar space-y-2 overflow-y-auto pr-0.5 ${compact ? "max-h-[260px]" : "max-h-[420px]"}`}>
        {plans.length ? (
          plans.map((p) => <AppPlanCard key={String(p.id)} plan={p} selected={p.id === selectedId} highlight={p.id === highlightId} />)
        ) : (
          <div className="rounded-xl border border-dashed border-gray-300 px-3 py-6 text-center text-[11px] text-gray-500 dark:border-gray-700 dark:text-gray-400">
            No recharge plans are currently active.
          </div>
        )}
      </div>
    </div>
    <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
      <Smartphone size={12} /> How drivers see it · green outline = picked by default
    </p>
  </div>
);

export default PlanAppPreview;
