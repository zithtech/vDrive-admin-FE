import React from "react";
import { Tag } from "antd";
import {
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleFilled,
  SyncOutlined,
  LockOutlined,
} from "@ant-design/icons";
import type { Driver } from "../../store/slices/driverSlice";
import {
  getDriverVerificationSummary,
  type VerificationStageState,
  type VerificationStageStatus,
} from "../../utils/driverOnboarding";

interface OnboardingStageStepperProps {
  driver: Driver;
  compact?: boolean;
}

const STAGE_STYLES: Record<
  VerificationStageState,
  {
    nodeBg: string;
    nodeBorder: string;
    textColor: string;
    tagColor: string;
  }
> = {
  verified: {
    nodeBg: "bg-emerald-500 text-white",
    nodeBorder: "border-emerald-500",
    textColor: "text-emerald-700 dark:text-emerald-400",
    tagColor: "green",
  },
  in_progress: {
    nodeBg: "bg-sky-500 text-white",
    nodeBorder: "border-sky-500",
    textColor: "text-sky-700 dark:text-sky-400",
    tagColor: "blue",
  },
  retest: {
    nodeBg: "bg-purple-500 text-white",
    nodeBorder: "border-purple-500",
    textColor: "text-purple-700 dark:text-purple-400",
    tagColor: "purple",
  },
  rejected: {
    nodeBg: "bg-rose-500 text-white",
    nodeBorder: "border-rose-500",
    textColor: "text-rose-700 dark:text-rose-400",
    tagColor: "red",
  },
  pending: {
    nodeBg: "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400",
    nodeBorder: "border-slate-300 dark:border-slate-700",
    textColor: "text-slate-500 dark:text-slate-400",
    tagColor: "default",
  },
};

function renderStageIcon(stage: VerificationStageStatus) {
  if (stage.state === "verified") return <CheckCircleFilled className="text-xs" />;
  if (stage.state === "rejected") return <CloseCircleFilled className="text-xs" />;
  if (stage.state === "retest") return <SyncOutlined className="text-xs" />;
  if (stage.state === "in_progress") return <ClockCircleFilled className="text-xs" />;
  if (stage.label === "Locked") return <LockOutlined className="text-[11px]" />;
  return <span className="text-[11px] font-bold">{stage.stepNumber}</span>;
}

const OnboardingStageStepper: React.FC<OnboardingStageStepperProps> = ({
  driver,
  compact = false,
}) => {
  const summary = getDriverVerificationSummary(driver);

  return (
    <div
      className={`${
        compact
          ? "bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5"
          : "content-card p-5 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Verification Pipeline
        </span>
        <Tag color={summary.overallColor} className="m-0 text-[10px] font-bold uppercase">
          {summary.overallLabel}
        </Tag>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
        {summary.stages.map((stage, idx) => {
          const style = STAGE_STYLES[stage.state];
          const prevVerified = idx > 0 && summary.stages[idx - 1].state === "verified";
          return (
            <div
              key={stage.key}
              className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg border bg-white dark:bg-slate-900/70 ${
                stage.state === "verified"
                  ? "border-emerald-200 dark:border-emerald-500/30"
                  : stage.state === "in_progress"
                    ? "border-sky-200 dark:border-sky-500/30"
                    : stage.state === "retest"
                      ? "border-purple-200 dark:border-purple-500/30"
                      : stage.state === "rejected"
                        ? "border-rose-200 dark:border-rose-500/30"
                        : prevVerified
                          ? "border-blue-200 dark:border-blue-500/30"
                          : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 border ${style.nodeBg} ${style.nodeBorder}`}
              >
                {renderStageIcon(stage)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                  {stage.stepNumber}. {compact ? stage.shortTitle : stage.title}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-[11px] font-semibold ${style.textColor}`}>
                    {stage.label}
                  </span>
                  {stage.detail && (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      • {stage.detail}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default OnboardingStageStepper;
