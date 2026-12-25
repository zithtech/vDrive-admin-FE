import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, InputNumber, Radio, Select, Skeleton, Switch, Tag } from "antd";
import { History, ShieldCheck } from "lucide-react";
import { SectionCard } from "../../components/ui";
import { financeApi, type FinanceConfig, type Policy, type PolicyRules } from "../../api/financeApi";
import ReasonModal, { type ReasonAction } from "../../components/Finance/ReasonModal";
import { rs, STAGE_LABEL, when } from "../../components/Finance/labels";
import { messageApi } from "../../utilities/antdStaticHolder";

const MODES: { value: FinanceConfig["enforcement_mode"]; title: string; text: string }[] = [
  { value: "OFF", title: "Off", text: "Cancellations are not looked at. Nobody is charged or blocked." },
  { value: "SHADOW", title: "Record only", text: "Fees are worked out and listed under Cancellations, but nobody is charged or blocked. Use this to check the policy first." },
  { value: "ENFORCE", title: "Charge", text: "Penalties are charged, customers with unpaid penalties can't book, drivers can't take rides, and paid trips that get cancelled are refunded to the wallet." },
];

const STAGES = ["BEFORE_ACCEPT", "AFTER_ACCEPT", "AFTER_ARRIVAL"] as const;
const label = (t: string) => <span className="mb-1 block text-[12px] font-medium text-gray-600 dark:text-gray-300">{t}</span>;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** Turn a reason code list into an editable tag box (codes are UPPER_SNAKE_CASE). */
const ReasonTags = ({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled: boolean }) => (
  <Select
    mode="tags"
    value={value}
    disabled={disabled}
    onChange={(v: string[]) => onChange([...new Set(v.map((x) => x.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_")).filter(Boolean))])}
    tokenSeparators={[","]}
    style={{ width: "100%" }}
    placeholder="Type a reason code and press Enter"
  />
);

const SettingsPanel: React.FC<{ canConfigure: boolean; onChanged: () => void }> = ({ canConfigure, onChanged }) => {
  const [config, setConfig] = useState<FinanceConfig | null>(null);
  const [draftCfg, setDraftCfg] = useState<FinanceConfig | null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [rules, setRules] = useState<PolicyRules | null>(null);
  const [action, setAction] = useState<ReasonAction | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([financeApi.config(), financeApi.policies()]);
      setConfig(c.config);
      setDraftCfg(c.config);
      setPolicies(p);
      const active = p.find((x) => x.is_active);
      setRules(active ? clone(active.rules) : null);
    } catch {
      // interceptor shows the error
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const active = policies.find((p) => p.is_active) || null;
  const cfgChanges = useMemo(() => {
    if (!config || !draftCfg) return {};
    const out: Partial<FinanceConfig> = {};
    (["enforcement_mode", "driver_min_balance_enabled", "driver_min_wallet_balance_paise", "admin_review_enabled"] as const).forEach((k) => {
      if (draftCfg[k] !== config[k]) Object.assign(out, { [k]: draftCfg[k] });
    });
    return out;
  }, [config, draftCfg]);
  const policyChanged = !!active && !!rules && JSON.stringify(active.rules) !== JSON.stringify(rules);

  const saveConfig = () => {
    const goingLive = cfgChanges.enforcement_mode === "ENFORCE";
    setAction({
      title: "Save finance settings",
      okText: goingLive ? "Start charging" : "Save",
      danger: goingLive,
      reasonRequired: true,
      effect: goingLive
        ? "From now on penalties are charged and people with unpaid penalties are blocked. Make sure the policy is right first (check Cancellations in Record-only mode)."
        : "The change applies within 30 seconds.",
      run: async (reason) => {
        await financeApi.updateConfig({ ...cfgChanges, reason });
        messageApi.success("Finance settings saved");
        load();
        onChanged();
      },
    });
  };

  const publish = () =>
    setAction({
      title: `Publish cancellation policy v${(policies[0]?.version ?? 0) + 1}`,
      okText: "Publish",
      reasonRequired: true,
      placeholder: "What changed and why, e.g. After-arrival fee raised to ₹80",
      effect: "It applies to cancellations from now on (within 30 seconds). Past cancellations keep the version they were judged by. You can't edit a published version; publish a new one instead.",
      run: async (note) => {
        await financeApi.publishPolicy(rules!, note);
        messageApi.success("New policy version published");
        load();
        onChanged();
      },
    });

  if (!config || !draftCfg) return <div className="p-4"><Skeleton active /></div>;
  const set = (fn: (r: PolicyRules) => void) => setRules((r) => (r ? (fn(r), clone(r)) : r));
  const fee = (side: "customer" | "driver", stage: (typeof STAGES)[number]) => (
    <div key={stage}>
      {label(STAGE_LABEL[stage])}
      <InputNumber
        value={(rules?.[side].fees_paise[stage] ?? 0) / 100}
        min={0}
        max={10000}
        precision={0}
        prefix="₹"
        disabled={!canConfigure}
        onChange={(v) => set((r) => (r[side].fees_paise[stage] = Math.round(Number(v || 0) * 100)))}
        style={{ width: "100%" }}
      />
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      {!canConfigure && (
        <Alert type="info" showIcon icon={<ShieldCheck size={16} />} message="You can view these settings. Changing them needs Finance → Configure on your role." />
      )}

      <SectionCard
        title="How cancellations are handled"
        action={canConfigure && Object.keys(cfgChanges).length > 0 && <Button type="primary" onClick={saveConfig}>Save changes</Button>}
      >
        <Radio.Group
          value={draftCfg.enforcement_mode}
          disabled={!canConfigure}
          onChange={(e) => setDraftCfg({ ...draftCfg, enforcement_mode: e.target.value })}
          className="!grid w-full gap-2 md:grid-cols-3"
        >
          {MODES.map((m) => (
            <Radio.Button key={m.value} value={m.value} className="!h-auto !rounded-lg !border !p-3 !leading-snug">
              <p className="m-0 text-[13px] font-semibold">{m.title}</p>
              <p className="m-0 mt-0.5 whitespace-normal text-[12px] text-gray-500">{m.text}</p>
            </Radio.Button>
          ))}
        </Radio.Group>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-gray-100 p-3 dark:border-gray-800">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="m-0 text-[13px] font-semibold">Driver minimum main-wallet balance</p>
                <p className="m-0 text-[12px] text-gray-500">Drivers below it can't take rides until they top up. Separate from the ride wallet.</p>
              </div>
              <Switch
                checked={draftCfg.driver_min_balance_enabled}
                disabled={!canConfigure}
                onChange={(v) => setDraftCfg({ ...draftCfg, driver_min_balance_enabled: v })}
              />
            </div>
            <InputNumber
              className="!mt-2"
              value={draftCfg.driver_min_wallet_balance_paise / 100}
              min={0}
              max={100000}
              precision={0}
              prefix="₹"
              disabled={!canConfigure || !draftCfg.driver_min_balance_enabled}
              onChange={(v) => setDraftCfg({ ...draftCfg, driver_min_wallet_balance_paise: Math.round(Number(v || 0) * 100) })}
            />
          </div>
          <div className="rounded-lg border border-gray-100 p-3 dark:border-gray-800">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="m-0 text-[13px] font-semibold">Admin approves automatic refunds</p>
                <p className="m-0 text-[12px] text-gray-500">When a paid trip is cancelled, the refund waits for an admin. Off: it goes into the customer wallet at once.</p>
              </div>
              <Switch
                checked={draftCfg.admin_review_enabled}
                disabled={!canConfigure}
                onChange={(v) => setDraftCfg({ ...draftCfg, admin_review_enabled: v })}
              />
            </div>
          </div>
        </div>
        <p className="m-0 mt-3 text-[12px] text-gray-500">
          Penalties are paid from the wallet only: if it's short, the person tops up first and then pays from the wallet. Customers never need money in the wallet to book their first ride.
        </p>
      </SectionCard>

      {rules && active && (
        <SectionCard
          title={`Cancellation policy · v${active.version}${policyChanged ? " (edited, not published)" : ""}`}
          description={`Active since ${when(active.effective_from)}${active.change_note ? ` — ${active.change_note}` : ""}`}
          action={
            canConfigure && (
              <>
                {policyChanged && <Button onClick={() => setRules(clone(active.rules))}>Discard</Button>}
                <Button type="primary" disabled={!policyChanged} onClick={publish}>
                  Publish as v{(policies[0]?.version ?? 0) + 1}
                </Button>
              </>
            )
          }
        >
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-3">
              <p className="m-0 text-[13px] font-semibold">When the customer cancels</p>
              <div className="grid grid-cols-3 gap-2">{STAGES.map((s) => fee("customer", s))}</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  {label("Free to cancel within (after the driver accepts)")}
                  <InputNumber
                    value={Math.round(rules.customer.free_window_seconds / 60)}
                    min={0}
                    max={60}
                    precision={0}
                    suffix="min"
                    disabled={!canConfigure}
                    onChange={(v) => set((r) => (r.customer.free_window_seconds = Number(v || 0) * 60))}
                    style={{ width: "100%" }}
                  />
                </div>
                <div>
                  {label("Cancelled during the trip")}
                  <Select
                    value={rules.customer.mid_trip}
                    disabled={!canConfigure}
                    onChange={(v) => set((r) => (r.customer.mid_trip = v))}
                    style={{ width: "100%" }}
                    options={[
                      { value: "REVIEW", label: "An admin decides" },
                      { value: "NO_FEE", label: "No fee" },
                    ]}
                  />
                </div>
              </div>
              <div>
                {label("Fee-free reasons (customer)")}
                <ReasonTags value={rules.penalty_free_reasons.customer} disabled={!canConfigure} onChange={(v) => set((r) => (r.penalty_free_reasons.customer = v))} />
              </div>
              <div>
                {label("Reasons an admin must review (customer)")}
                <ReasonTags value={rules.review_required_reasons.customer} disabled={!canConfigure} onChange={(v) => set((r) => (r.review_required_reasons.customer = v))} />
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="m-0 text-[13px] font-semibold">When the driver cancels</p>
              <div className="grid grid-cols-3 gap-2">{STAGES.map((s) => fee("driver", s))}</div>
              <div>
                {label("Cancelled during the trip")}
                <Select
                  value={rules.driver.mid_trip}
                  disabled={!canConfigure}
                  onChange={(v) => set((r) => (r.driver.mid_trip = v))}
                  style={{ width: "100%" }}
                  options={[
                    { value: "REVIEW", label: "An admin decides" },
                    { value: "NO_FEE", label: "No fee" },
                  ]}
                />
              </div>
              <div>
                {label("Fee-free reasons (driver)")}
                <ReasonTags value={rules.penalty_free_reasons.driver} disabled={!canConfigure} onChange={(v) => set((r) => (r.penalty_free_reasons.driver = v))} />
              </div>
              <div>
                {label("Reasons an admin must review (driver)")}
                <ReasonTags value={rules.review_required_reasons.driver} disabled={!canConfigure} onChange={(v) => set((r) => (r.review_required_reasons.driver = v))} />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-gray-100 p-3 lg:col-span-2 dark:border-gray-800">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="m-0 text-[13px] font-semibold">Pay the driver when the customer cancels</p>
                  <p className="m-0 text-[12px] text-gray-500">
                    Credited to the driver's main wallet as soon as the penalty is approved, before the customer pays. The driver keeps it if the penalty is later waived.
                  </p>
                </div>
                <Switch
                  checked={rules.driver_compensation.enabled}
                  disabled={!canConfigure}
                  onChange={(v) => set((r) => (r.driver_compensation.enabled = v))}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  {label("Share of the customer's fee")}
                  <InputNumber
                    value={rules.driver_compensation.percent}
                    min={0}
                    max={100}
                    precision={0}
                    suffix="%"
                    disabled={!canConfigure || !rules.driver_compensation.enabled}
                    onChange={(v) => set((r) => (r.driver_compensation.percent = Number(v || 0)))}
                    style={{ width: "100%" }}
                  />
                </div>
                <div>
                  {label("When it applies")}
                  <Select
                    mode="multiple"
                    value={rules.driver_compensation.stages}
                    disabled={!canConfigure || !rules.driver_compensation.enabled}
                    onChange={(v) => set((r) => (r.driver_compensation.stages = v))}
                    style={{ width: "100%" }}
                    options={[
                      { value: "AFTER_ACCEPT", label: STAGE_LABEL.AFTER_ACCEPT },
                      { value: "AFTER_ARRIVAL", label: STAGE_LABEL.AFTER_ARRIVAL },
                    ]}
                  />
                </div>
              </div>
              {rules.driver_compensation.enabled && rules.driver_compensation.stages.includes("AFTER_ARRIVAL") && (
                <p className="m-0 text-[12px] text-gray-500">
                  Example: customer cancels after the driver arrived → customer owes {rs(rules.customer.fees_paise.AFTER_ARRIVAL)}, driver gets{" "}
                  {rs(Math.floor((rules.customer.fees_paise.AFTER_ARRIVAL * rules.driver_compensation.percent) / 100))}.
                </p>
              )}
              <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                <div>
                  <p className="m-0 text-[13px] font-semibold">Charge automatically</p>
                  <p className="m-0 text-[12px] text-gray-500">Off: every fee waits in the review queue for an admin.</p>
                </div>
                <Switch checked={rules.auto_approve} disabled={!canConfigure} onChange={(v) => set((r) => (r.auto_approve = v))} />
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard title={<span className="inline-flex items-center gap-1.5"><History size={14} /> Policy versions</span>} bodyClassName="p-0">
        <ul className="m-0 list-none divide-y divide-gray-100 p-0 dark:divide-gray-800">
          {policies.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="m-0 text-[13px] font-medium">
                  v{p.version} {p.is_active && <Tag color="green">Active</Tag>}
                </p>
                <p className="m-0 truncate text-[12px] text-gray-500">{p.change_note || "—"}</p>
              </div>
              <span className="shrink-0 text-[12px] text-gray-500">{when(p.created_at)}</span>
            </li>
          ))}
        </ul>
      </SectionCard>

      <ReasonModal action={action} onClose={() => setAction(null)} onDone={() => setAction(null)} />
    </div>
  );
};

export default SettingsPanel;
