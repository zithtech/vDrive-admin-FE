import { Pagination } from "antd";
import type { ReactNode } from "react";
import { Badge, type Tone } from "../ui";
import type { Decision, PenaltyStatus, RefundStatus } from "../../api/financeApi";

const PENALTY: Record<PenaltyStatus, [string, Tone]> = {
  PENDING_REVIEW: ["Needs review", "amber"],
  APPROVED: ["Unpaid", "red"],
  PARTIALLY_PAID: ["Partly paid", "red"],
  PAID: ["Paid", "green"],
  WAIVED: ["Waived", "sky"],
  REJECTED: ["Rejected", "gray"],
  REVERSED: ["Reversed", "gray"],
};
export const PenaltyBadge = ({ status }: { status: PenaltyStatus }) => (
  <Badge tone={PENALTY[status]?.[1] ?? "gray"} dot>
    {PENALTY[status]?.[0] ?? status}
  </Badge>
);

const REFUND: Record<RefundStatus, [string, Tone]> = {
  PENDING: ["Waiting for approval", "amber"],
  CREDITED: ["Credited to wallet", "green"],
  REJECTED: ["Rejected", "gray"],
  FAILED: ["Failed", "red"],
};
export const RefundBadge = ({ status }: { status: RefundStatus }) => (
  <Badge tone={REFUND[status]?.[1] ?? "gray"} dot>
    {REFUND[status]?.[0] ?? status}
  </Badge>
);

const DECISION: Record<Decision, [string, Tone]> = {
  NO_FEE: ["No fee", "gray"],
  AUTO_APPROVED: ["Fee charged", "red"],
  NEEDS_REVIEW: ["Sent for review", "amber"],
};
export const DecisionBadge = ({ decision }: { decision: Decision }) => (
  <Badge tone={DECISION[decision]?.[1] ?? "gray"}>{DECISION[decision]?.[0] ?? decision}</Badge>
);

export const Person = ({ name, sub, type }: { name?: string | null; sub?: ReactNode; type?: string }) => (
  <div className="min-w-0">
    <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">
      {name || "—"}
      {type && <span className="ml-1.5 text-[11px] font-normal text-gray-400">{type === "DRIVER" ? "Driver" : "Customer"}</span>}
    </p>
    {sub && <p className="m-0 text-[11.5px] text-gray-500 truncate">{sub}</p>}
  </div>
);

export const Pager = ({
  page,
  size,
  total,
  onChange,
}: {
  page: number;
  size: number;
  total: number;
  onChange: (page: number, size: number) => void;
}) =>
  total > 0 ? (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 dark:border-gray-800">
      <span className="text-[12px] text-gray-500 dark:text-gray-400">
        {(page - 1) * size + 1}–{Math.min(page * size, total)} of {total.toLocaleString("en-IN")}
      </span>
      <Pagination
        current={page}
        pageSize={size}
        total={total}
        size="small"
        showSizeChanger
        pageSizeOptions={[10, 20, 50, 100]}
        onChange={(p, s) => onChange(s !== size ? 1 : p, s)}
      />
    </div>
  ) : null;

export function Pills<K extends string>({ value, options, onChange }: { value: K; options: [K, string][]; onChange: (v: K) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`h-8 cursor-pointer rounded-full border px-3 text-[12px] transition ${
            value === v
              ? "border-brand-500 bg-brand-50 font-medium text-brand-700 dark:border-brand-400 dark:bg-brand-500/15 dark:text-brand-200"
              : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:bg-transparent dark:text-gray-300"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export const Toolbar = ({ children }: { children: ReactNode }) => (
  <div className="vd-toolbar flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">{children}</div>
);
