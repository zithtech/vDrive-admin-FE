import React, { useCallback, useEffect, useState } from "react";
import { Button, Drawer, Skeleton, Timeline } from "antd";
import { financeApi, type PenaltyDetail } from "../../api/financeApi";
import { Field, MiniStat, SectionCard } from "../ui";
import ReasonModal, { type ReasonAction } from "./ReasonModal";
import { penaltyActions, type FinancePerms } from "./penaltyActions";
import { DecisionBadge, PenaltyBadge } from "./format";
import { BY_LABEL, RULE_LABEL, rs, STAGE_LABEL, titleCase, when } from "./labels";

const SOURCE_LABEL: Record<string, string> = { WALLET: "Paid from wallet", WAIVER: "Waived", REVERSAL: "Reversed (paid back)" };

/** One penalty: why it was charged, what's been paid, and every admin action on it. */
const PenaltyDrawer: React.FC<{
  penaltyId: string | null;
  perms: FinancePerms;
  onClose: () => void;
  onChanged: () => void;
}> = ({ penaltyId, perms, onClose, onChanged }) => {
  const [p, setP] = useState<PenaltyDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState<ReasonAction | null>(null);

  const load = useCallback(async () => {
    if (!penaltyId) return;
    setLoading(true);
    try {
      setP(await financeApi.penalty(penaltyId));
    } catch {
      setP(null);
    } finally {
      setLoading(false);
    }
  }, [penaltyId]);

  useEffect(() => {
    setP(null);
    load();
  }, [load]);

  const actions = p ? penaltyActions(p, perms) : [];
  const c = p?.cancellation;

  return (
    <Drawer
      open={!!penaltyId}
      onClose={onClose}
      width="min(560px, 100vw)"
      title={p ? `Penalty · ${p.trip_code || "trip"}` : "Penalty"}
      extra={p && <PenaltyBadge status={p.status} />}
      footer={
        actions.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {actions.map((a) => (
              <Button key={a.key} danger={a.danger} type={a.key === "approve" ? "primary" : "default"} onClick={() => setAction(a)}>
                {a.key === "approve" ? "Approve" : a.key === "reject" ? "Reject" : a.key === "waive" ? "Waive" : "Reverse"}
              </Button>
            ))}
          </div>
        )
      }
    >
      {loading && !p ? (
        <Skeleton active />
      ) : !p ? (
        <p className="text-gray-500">This penalty could not be loaded.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2">
            <MiniStat label="Charged" value={rs(p.amount_paise)} />
            <MiniStat label="Still owed" value={rs(p.outstanding_paise)} tone={Number(p.outstanding_paise) > 0 ? "red" : "green"} />
            <MiniStat
              label="Driver compensation"
              value={p.party_type === "CUSTOMER" && Number(p.compensation_paise) > 0 ? rs(p.compensation_paise) : "—"}
              hint={p.party_type === "CUSTOMER" && Number(p.compensation_paise) > 0 ? titleCase(p.compensation_status) : undefined}
              tone={p.compensation_status === "CREDITED" ? "green" : "gray"}
            />
          </div>

          <SectionCard title="Who owes it">
            <dl className="m-0 grid grid-cols-2 gap-3">
              <Field label={p.party_type === "DRIVER" ? "Driver" : "Customer"} value={p.party_name} />
              <Field label="Phone" value={p.party_phone} />
              <Field label={p.party_type === "DRIVER" ? "T2D ID" : "Customer code"} value={p.party_code} />
              <Field label="Trip" value={p.trip_code} />
            </dl>
          </SectionCard>

          {c && (
            <SectionCard title="The cancellation" description={`Judged by cancellation policy v${c.policy_version}`}>
              <dl className="m-0 grid grid-cols-2 gap-3">
                <Field label="Cancelled by" value={BY_LABEL[c.cancelled_by] ?? c.cancelled_by} />
                <Field label="Reason given" value={titleCase(c.cancel_reason)} />
                <Field label="When" value={STAGE_LABEL[c.stage] ?? c.stage} />
                <Field label="Decision" value={<DecisionBadge decision={c.decision} />} />
                <Field className="col-span-2" label="Why" value={RULE_LABEL[c.evaluation?.rule || ""] ?? titleCase(c.evaluation?.rule)} />
                <Field label="Cancelled at" value={when(c.created_at)} />
                {c.evaluation?.seconds_since_accept != null && (
                  <Field label="Time since the driver accepted" value={`${Math.round(c.evaluation.seconds_since_accept / 60)} min`} />
                )}
              </dl>
            </SectionCard>
          )}

          <SectionCard title="Payments" bodyClassName="p-0">
            {p.settlements.length === 0 ? (
              <p className="m-0 px-4 py-3 text-[13px] text-gray-500">Nothing paid yet.</p>
            ) : (
              <ul className="m-0 list-none divide-y divide-gray-100 p-0 dark:divide-gray-800">
                {p.settlements.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] text-gray-900 dark:text-gray-100">{SOURCE_LABEL[s.source] ?? s.source}</p>
                      <p className="m-0 truncate text-[11.5px] text-gray-500">
                        {when(s.created_at)}
                        {s.admin_name ? ` · ${s.admin_name}` : ""}
                        {s.note ? ` · ${s.note}` : ""}
                      </p>
                    </div>
                    <span className="tabular-nums text-[13px] font-semibold">{rs(Math.abs(Number(s.amount_paise)))}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="History">
            <Timeline
              items={[
                { children: <span className="text-[12.5px]">Created · {when(p.created_at)}</span> },
                ...p.audit.map((a) => ({
                  children: (
                    <div className="text-[12.5px]">
                      <p className="m-0 font-medium text-gray-900 dark:text-gray-100">
                        {titleCase(a.action.replace(/^PENALTY_/, ""))} by {a.admin_name || "an admin"}
                      </p>
                      <p className="m-0 text-gray-500">{when(a.created_at)}</p>
                      {a.reason && <p className="m-0 mt-0.5 text-gray-700 dark:text-gray-300">“{a.reason}”</p>}
                    </div>
                  ),
                })),
              ]}
            />
          </SectionCard>
        </div>
      )}

      <ReasonModal
        action={action}
        onClose={() => setAction(null)}
        onDone={() => {
          setAction(null);
          load();
          onChanged();
        }}
      />
    </Drawer>
  );
};

export default PenaltyDrawer;
