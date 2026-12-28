import React, { useMemo, useState } from "react";
import { App as AntdApp, Button, Switch, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { AlertTriangle, Car, Gift, Pencil, Plus, Trash2, User, UserPlus } from "lucide-react";
import dayjs from "dayjs";
import { useAppDispatch } from "../../store/hooks";
import { deleteReferralConfig, updateReferralConfig, type ReferralConfig } from "../../store/slices/referralSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import { Badge, EmptyState } from "../ui";
import { AUDIENCE_LABEL, NO_RULE_TEXT, TRIGGER_TEXT, rewardText, shortReward, type Audience } from "./referralUtils";

interface Props {
  configs: ReferralConfig[];
  loading: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onEdit: (rule: ReferralConfig) => void;
  onNew: (audience: Audience) => void;
}

type Filter = "all" | Audience;

const AUDIENCE_ICON: Record<Audience, React.ReactNode> = { CUSTOMER: <User size={16} />, DRIVER: <Car size={16} /> };

const ReferralRulesPanel: React.FC<Props> = ({ configs, loading, canCreate, canUpdate, canDelete, onEdit, onNew }) => {
  const dispatch = useAppDispatch();
  const { modal } = AntdApp.useApp();
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const active = useMemo(() => {
    const m: Partial<Record<Audience, ReferralConfig>> = {};
    configs.forEach((c) => {
      if (c.is_active && !m[c.user_type]) m[c.user_type] = c;
    });
    return m;
  }, [configs]);

  const counts = useMemo(
    () => ({ all: configs.length, CUSTOMER: configs.filter((c) => c.user_type === "CUSTOMER").length, DRIVER: configs.filter((c) => c.user_type === "DRIVER").length }),
    [configs],
  );
  const shown = filter === "all" ? configs : configs.filter((c) => c.user_type === filter);

  const setOn = async (rule: ReferralConfig, next: boolean) => {
    setBusyId(rule.id);
    try {
      await dispatch(updateReferralConfig({ id: rule.id, data: { is_active: next } })).unwrap();
      messageApi.success(next ? `${AUDIENCE_LABEL[rule.user_type]} rule turned on` : `${AUDIENCE_LABEL[rule.user_type]} rule turned off`);
    } catch {
      // the global API error toast explains what went wrong
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (rule: ReferralConfig, next: boolean) => {
    const label = AUDIENCE_LABEL[rule.user_type].toLowerCase();
    const current = active[rule.user_type];
    if (next && current && current.id !== rule.id) {
      modal.confirm({
        title: `Switch the ${label} referral rule?`,
        content: `Only one rule can be on for ${label}. Turning this on turns off the one in use now (inviter ${shortReward(current.referrer_reward_type, current.referrer_reward)}, friend ${shortReward(current.referee_reward_type, current.referee_reward)}).`,
        okText: "Switch rule",
        onOk: () => setOn(rule, true),
      });
      return;
    }
    if (!next) {
      modal.confirm({
        title: `Turn off the ${label} referral rule?`,
        content: NO_RULE_TEXT[rule.user_type],
        okText: "Turn off",
        okButtonProps: { danger: true },
        onOk: () => setOn(rule, false),
      });
      return;
    }
    setOn(rule, next);
  };

  const remove = (rule: ReferralConfig) => {
    modal.confirm({
      title: "Delete this referral rule?",
      content: rule.is_active ? `It's the rule in use for ${AUDIENCE_LABEL[rule.user_type].toLowerCase()}. ${NO_RULE_TEXT[rule.user_type]}` : "This can't be undone.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await dispatch(deleteReferralConfig(rule.id)).unwrap();
          messageApi.success("Referral rule deleted");
        } catch {
          // the global API error toast explains what went wrong
        }
      },
    });
  };

  const columns: ColumnsType<ReferralConfig> = [
    {
      title: "For",
      key: "for",
      width: 120,
      render: (_, r) => (
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-gray-900 dark:text-white">
          <span className="text-gray-400">{AUDIENCE_ICON[r.user_type]}</span>
          {AUDIENCE_LABEL[r.user_type]}
        </span>
      ),
    },
    { title: "Inviter gets", key: "referrer", render: (_, r) => <span className="text-[13px] text-gray-700 dark:text-gray-300">{rewardText(r.user_type, "referrer", r.referrer_reward_type, r.referrer_reward)}</span> },
    { title: "Friend gets", key: "referee", render: (_, r) => <span className="text-[13px] text-gray-700 dark:text-gray-300">{rewardText(r.user_type, "referee", r.referee_reward_type, r.referee_reward)}</span> },
    {
      title: "Status",
      key: "status",
      width: 110,
      render: (_, r) =>
        r.is_active ? (
          <Badge tone="green" dot>
            In use
          </Badge>
        ) : (
          <Badge tone="gray">Off</Badge>
        ),
    },
    { title: "Last changed", key: "updated", width: 140, render: (_, r) => <span className="text-[12px] text-gray-500 dark:text-gray-400">{dayjs(r.updated_at || r.created_at).format("D MMM YYYY")}</span> },
    {
      title: "",
      key: "actions",
      width: 120,
      render: (_, r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Tooltip title={canUpdate ? (r.is_active ? "Turn off" : "Use this rule") : "You can't change referral rules"}>
            <Switch size="small" checked={r.is_active} loading={busyId === r.id} disabled={!canUpdate} onChange={(v) => toggle(r, v)} aria-label="Rule on" />
          </Tooltip>
          <Tooltip title={canUpdate ? "Edit" : "View"}>
            <Button type="text" size="small" aria-label="Edit rule" icon={<Pencil size={14} />} onClick={() => onEdit(r)} />
          </Tooltip>
          {canDelete && (
            <Tooltip title="Delete">
              <Button type="text" size="small" danger aria-label="Delete rule" icon={<Trash2 size={14} />} onClick={() => remove(r)} />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <div className="grid shrink-0 gap-3 lg:grid-cols-2">
        {(["CUSTOMER", "DRIVER"] as Audience[]).map((aud) => {
          const rule = active[aud];
          return (
            <section key={aud} className="vd-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">{AUDIENCE_ICON[aud]}</span>
                  <div>
                    <p className="text-[14px] font-semibold text-gray-900 dark:text-white">{AUDIENCE_LABEL[aud]} referrals</p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">{TRIGGER_TEXT[aud]}</p>
                  </div>
                </div>
                {rule ? (
                  <Badge tone="green" dot>
                    On
                  </Badge>
                ) : (
                  <Badge tone="amber">No rule on</Badge>
                )}
              </div>

              {loading && !configs.length ? (
                <div className="mt-4 h-[74px] animate-pulse rounded-lg bg-gray-100 dark:bg-white/5" />
              ) : rule ? (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-white/5">
                      <p className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                        <UserPlus size={12} /> Inviter gets
                      </p>
                      <p className="mt-0.5 text-[13px] font-semibold text-gray-900 dark:text-white">{rewardText(aud, "referrer", rule.referrer_reward_type, rule.referrer_reward)}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-white/5">
                      <p className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                        <Gift size={12} /> Friend gets
                      </p>
                      <p className="mt-0.5 text-[13px] font-semibold text-gray-900 dark:text-white">{rewardText(aud, "referee", rule.referee_reward_type, rule.referee_reward)}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button size="small" icon={<Pencil size={13} />} onClick={() => onEdit(rule)}>
                      {canUpdate ? "Change rewards" : "View"}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-4 flex gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    {NO_RULE_TEXT[aud]}
                  </p>
                  {canCreate && (
                    <div className="mt-3 flex justify-end">
                      <Button size="small" type="primary" icon={<Plus size={13} />} onClick={() => onNew(aud)}>
                        Set up a rule
                      </Button>
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>

      <section className="vd-card flex min-h-[320px] flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-3 pt-3 dark:border-gray-800">
          <div className="no-scrollbar flex gap-1 overflow-x-auto" role="tablist" aria-label="Rule audience">
            {(
              [
                { key: "all", label: "All rules" },
                { key: "CUSTOMER", label: "Riders" },
                { key: "DRIVER", label: "Drivers" },
              ] as { key: Filter; label: string }[]
            ).map((t) => {
              const on = filter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setFilter(t.key)}
                  className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-3 text-[13px] transition-colors ${
                    on ? "font-semibold text-brand-700 dark:text-brand-300" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  {t.label}
                  <span
                    className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                      on ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-200" : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                    }`}
                  >
                    {counts[t.key]}
                  </span>
                  {on && <span className="absolute -bottom-px left-2 right-2 h-[2px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                </button>
              );
            })}
          </div>
          <p className="pb-2 pr-1 text-[11px] text-gray-400">Old rules stay here so you can switch back</p>
        </div>
        <Table
          columns={columns}
          dataSource={shown}
          rowKey="id"
          loading={loading}
          pagination={false}
          tableLayout="fixed"
          className="vd-table"
          scroll={{ x: 820 }}
          onRow={(r) => ({ onClick: () => onEdit(r), className: "cursor-pointer" })}
          locale={{
            emptyText: (
              <EmptyState
                icon={<Gift size={20} />}
                title="No referral rules yet"
                description="A rule sets what the inviter and the new person get."
                action={
                  canCreate ? (
                    <Button type="primary" icon={<Plus size={14} />} onClick={() => onNew(filter === "DRIVER" ? "DRIVER" : "CUSTOMER")}>
                      New rule
                    </Button>
                  ) : undefined
                }
              />
            ),
          }}
        />
      </section>
    </div>
  );
};

export default ReferralRulesPanel;
