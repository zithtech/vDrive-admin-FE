import type { ReactNode } from "react";
import { Button, Spin } from "antd";
import { AlertOctagon, AlertTriangle, ChevronRight, Info, ShieldCheck } from "lucide-react";
import { issueText, type ComplianceIssue, type IssueCode, type IssueSeverity } from "../../utils/compliance";
import { SectionCard } from "../ui";
import type { ProfileTab } from "./profileUtils";

const ICON: Record<IssueSeverity, ReactNode> = {
  critical: <AlertOctagon size={15} className="text-rose-600 dark:text-rose-400" />,
  warning: <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400" />,
  info: <Info size={15} className="text-gray-400" />,
};

/** Where an admin fixes each issue. */
const TAB_FOR: Record<IssueCode, ProfileTab> = {
  DOC_EXPIRED: "documents",
  DOC_EXPIRING: "documents",
  DOC_MISSING: "documents",
  DOC_REJECTED: "documents",
  DOC_PENDING: "documents",
  LICENSE_EXPIRY_UNKNOWN: "documents",
  OPEN_SOS: "sos",
  LOW_RATING: "ratings",
  WALLET_EMPTY: "wallet",
};
const TAB_LABEL: Partial<Record<ProfileTab, string>> = { documents: "Documents", sos: "SOS", ratings: "Ratings", wallet: "Wallet" };

interface Props {
  issues: ComplianceIssue[] | null;
  loading: boolean;
  /** Tabs this view has; issues pointing elsewhere get no button. */
  tabs: ProfileTab[];
  onOpenTab: (tab: ProfileTab) => void;
}

/** What needs fixing on this driver, worst first, each with a shortcut to where it's fixed. */
const ComplianceCard = ({ issues, loading, tabs, onOpenTab }: Props) => {
  if (loading && !issues) {
    return (
      <SectionCard title="Compliance">
        <div className="flex justify-center py-3">
          <Spin size="small" />
        </div>
      </SectionCard>
    );
  }
  if (!issues) return null;
  if (issues.length === 0) {
    return (
      <div className="vd-card px-4 py-3 flex items-center gap-2.5 text-[13px] text-emerald-700 dark:text-emerald-400">
        <ShieldCheck size={16} />
        All compliance checks pass: documents valid, no open SOS, rating fine.
      </div>
    );
  }
  const actionableCount = issues.filter((i) => i.severity !== "info").length;
  return (
    <SectionCard
      title="Compliance"
      description={actionableCount ? `${actionableCount} thing${actionableCount === 1 ? "" : "s"} to sort out` : "Only notes, nothing urgent"}
      bodyClassName=""
    >
      <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
        {issues.map((i, k) => {
          const tab = TAB_FOR[i.code];
          const canOpen = tabs.includes(tab);
          return (
            <li key={`${i.code}-${i.doc_type || ""}-${k}`} className="flex items-center gap-3 px-4 py-2.5">
              <span className="shrink-0">{ICON[i.severity]}</span>
              <span
                className={`flex-1 min-w-0 text-[13px] ${i.severity === "info" ? "text-gray-500 dark:text-gray-400" : "text-gray-800 dark:text-gray-100"}`}
              >
                {issueText(i)}
              </span>
              {canOpen && (
                <Button size="small" type="text" onClick={() => onOpenTab(tab)}>
                  <span className="inline-flex items-center gap-0.5 text-[12px]">
                    {TAB_LABEL[tab]} <ChevronRight size={13} />
                  </span>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
};

export default ComplianceCard;
