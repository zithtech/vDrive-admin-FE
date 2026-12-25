import React, { useEffect, useState } from "react";
import { Modal, Table, Alert, Spin } from "antd";
import type { ColumnsType } from "antd/es/table";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { Badge } from "../ui";
import { financeApi, type ReconciliationIssue, type ReconciliationReport } from "../../api/financeApi";
import { rs, when } from "./labels";

const CHECKS: { key: ReconciliationIssue["check"]; label: string; hint: string; paise: boolean }[] = [
  { key: "wallet_vs_ledger", label: "Wallet = ledger", hint: "Each wallet balance equals the sum of its transactions", paise: true },
  { key: "ledger_row_math", label: "Ledger row math", hint: "Balance after − before equals the amount, row by row", paise: false },
  { key: "penalty_outstanding", label: "Penalty owed", hint: "Owed = amount − wallet payments − waivers", paise: true },
  { key: "blocked_flag", label: "Blocked flag", hint: "Booking / ride block matches unpaid penalties", paise: false },
  { key: "refund_credit", label: "Refund credited", hint: "Every credited refund has exactly one wallet credit", paise: true },
];

const fmt = (issue: ReconciliationIssue, v: ReconciliationIssue["expected"]) => {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Blocked" : "Not blocked";
  const paise = CHECKS.find((c) => c.key === issue.check)?.paise;
  return paise ? rs(Number(v)) : `₹${Number(v).toFixed(2)}`;
};

/** Runs the read-only finance checks on demand and lists any mismatch. */
const ReconciliationModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setLoading(true);
    setError(null);
    financeApi
      .reconciliation()
      .then((r) => live && setReport(r))
      .catch((e: { response?: { data?: { message?: string } } }) => live && setError(e?.response?.data?.message || "Could not run the checks"))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [open]);

  const columns: ColumnsType<ReconciliationIssue> = [
    { title: "Check", dataIndex: "check", width: 150, render: (v) => CHECKS.find((c) => c.key === v)?.label ?? v },
    {
      title: "Who",
      key: "who",
      width: 230,
      render: (_, i) => (
        <div className="text-[12px]">
          {i.party_type && <Badge tone={i.party_type === "DRIVER" ? "sky" : "brand"}>{i.party_type === "DRIVER" ? "Driver" : "Customer"}</Badge>}
          <div className="mt-0.5 font-mono text-[11px] text-gray-500">{i.party_id}</div>
        </div>
      ),
    },
    { title: "Expected", key: "exp", width: 110, render: (_, i) => fmt(i, i.expected) },
    { title: "Actual", key: "act", width: 110, render: (_, i) => <span className="font-semibold text-red-600">{fmt(i, i.actual)}</span> },
    { title: "Detail", dataIndex: "detail", ellipsis: true, render: (v, i) => <span className="text-[12px] text-gray-500">{v}{i.entity_id ? ` · ${i.entity_id.slice(0, 8)}` : ""}</span> },
  ];

  return (
    <Modal open={open} onCancel={onClose} footer={null} width="min(960px, 100vw)" title="Balance reconciliation" destroyOnHidden>
      {loading && (
        <div className="flex justify-center py-10">
          <Spin />
        </div>
      )}
      {error && <Alert type="error" showIcon message={error} />}
      {report && !loading && (
        <div className="space-y-3">
          <div className="text-[12px] text-gray-500">Checked {when(report.ran_at)}. Read-only: nothing is changed. Runs automatically every night at 3 AM.</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {CHECKS.map((c) => {
              const n = report.counts[c.key] || 0;
              return (
                <div key={c.key} title={c.hint} className={`rounded-lg border p-2.5 ${n ? "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30" : "border-gray-200 dark:border-gray-700"}`}>
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                    {n ? <AlertTriangle size={14} className="text-red-600" /> : <CheckCircle2 size={14} className="text-green-600" />}
                    {c.label}
                  </div>
                  <div className={`mt-1 text-[12px] ${n ? "text-red-700" : "text-gray-500"}`}>{n ? `${n} mismatch${n > 1 ? "es" : ""}` : "OK"}</div>
                </div>
              );
            })}
          </div>
          {report.ok ? (
            <Alert type="success" showIcon message="Everything agrees: wallets, penalties and refunds match their ledgers." />
          ) : (
            <>
              {report.truncated && <Alert type="warning" showIcon message="Only the first 200 mismatches per check are shown." />}
              <Table className="vd-table" size="small" rowKey={(i) => `${i.check}:${i.party_id}:${i.entity_id ?? ""}`} columns={columns} dataSource={report.issues} pagination={{ pageSize: 20 }} scroll={{ x: 760 }} />
            </>
          )}
        </div>
      )}
    </Modal>
  );
};

export default ReconciliationModal;
