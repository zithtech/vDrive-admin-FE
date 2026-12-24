import React, { useEffect, useState } from "react";
import { Button, Drawer, InputNumber, Segmented, Switch } from "antd";
import { Gift, UserPlus, Users, X } from "lucide-react";
import { useAppDispatch } from "../../store/hooks";
import { addReferralConfig, updateReferralConfig, type ReferralConfig } from "../../store/slices/referralSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import { AUDIENCE_LABEL, TRIGGER_TEXT, rewardText, type Audience, type RewardType } from "./referralUtils";

interface Props {
  open: boolean;
  rule: ReferralConfig | null;
  defaultAudience: Audience;
  /** The rule currently on for each audience, to warn that saving this one as "on" replaces it. */
  activeRules: Partial<Record<Audience, ReferralConfig>>;
  canSave: boolean;
  onClose: () => void;
}

const Label = ({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) => (
  <div className="mb-1 flex items-baseline justify-between gap-2">
    <label className="text-xs font-medium text-gray-700 dark:text-gray-300">{children}</label>
    {hint && <span className="text-[11px] text-gray-400">{hint}</span>}
  </div>
);

const RewardInput = ({
  title,
  icon,
  type,
  value,
  onType,
  onValue,
  preview,
  error,
  disabled,
}: {
  title: string;
  icon: React.ReactNode;
  type: RewardType;
  value: number | null;
  onType: (t: RewardType) => void;
  onValue: (v: number | null) => void;
  preview: string;
  error: string;
  disabled: boolean;
}) => (
  <section className="space-y-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
    <h4 className="flex items-center gap-2 text-[13px] font-semibold text-gray-900 dark:text-white">
      <span className="text-gray-400">{icon}</span>
      {title}
    </h4>
    <div className="grid grid-cols-[auto_1fr] items-end gap-3">
      <div>
        <Label>Type</Label>
        <Segmented
          value={type}
          onChange={(v) => onType(v as RewardType)}
          options={[
            { label: "Fixed ₹", value: "FIXED" },
            { label: "%", value: "PERCENTAGE" },
          ]}
          disabled={disabled}
        />
      </div>
      <div>
        <Label hint="0 = no reward">Amount</Label>
        <InputNumber
          className="!w-full"
          min={0}
          max={type === "PERCENTAGE" ? 100 : undefined}
          precision={type === "PERCENTAGE" ? 0 : 2}
          value={value}
          onChange={(v) => onValue(v == null ? null : Number(v))}
          prefix={type === "FIXED" ? "₹" : undefined}
          suffix={type === "PERCENTAGE" ? "%" : undefined}
          status={error ? "error" : undefined}
          disabled={disabled}
        />
      </div>
    </div>
    {error ? <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p> : <p className="text-[12px] text-gray-600 dark:text-gray-300">Gets: <span className="font-semibold text-emerald-700 dark:text-emerald-400">{preview}</span></p>}
  </section>
);

const ReferralFormDrawer: React.FC<Props> = ({ open, rule, defaultAudience, activeRules, canSave, onClose }) => {
  const dispatch = useAppDispatch();
  const [audience, setAudience] = useState<Audience>(defaultAudience);
  const [referrerType, setReferrerType] = useState<RewardType>("FIXED");
  const [referrer, setReferrer] = useState<number | null>(100);
  const [refereeType, setRefereeType] = useState<RewardType>("FIXED");
  const [referee, setReferee] = useState<number | null>(50);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (rule) {
      setAudience(rule.user_type);
      setReferrerType(rule.referrer_reward_type);
      setReferrer(Number(rule.referrer_reward));
      setRefereeType(rule.referee_reward_type);
      setReferee(Number(rule.referee_reward));
      setActive(rule.is_active);
    } else {
      setAudience(defaultAudience);
      setReferrerType("FIXED");
      setReferrer(100);
      setRefereeType("FIXED");
      setReferee(50);
      setActive(true);
    }
  }, [open, rule, defaultAudience]);

  const check = (type: RewardType, v: number | null) => (v == null || v < 0 ? "Enter an amount (0 for none)" : type === "PERCENTAGE" && v > 100 ? "Keep it at 100% or less" : "");
  const errors = { referrer: check(referrerType, referrer), referee: check(refereeType, referee) };
  const bothZero = !errors.referrer && !errors.referee && !referrer && !referee;
  const valid = !errors.referrer && !errors.referee && !bothZero;

  const current = activeRules[audience];
  const replaces = active && current && current.id !== rule?.id ? current : null;

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    const data = {
      referrer_reward: referrer ?? 0,
      referrer_reward_type: referrerType,
      referee_reward: referee ?? 0,
      referee_reward_type: refereeType,
      is_active: active,
    };
    try {
      if (rule) {
        await dispatch(updateReferralConfig({ id: rule.id, data })).unwrap();
        messageApi.success("Referral rule saved");
      } else {
        await dispatch(addReferralConfig({ ...data, user_type: audience })).unwrap();
        messageApi.success(active ? `${AUDIENCE_LABEL[audience]} referral rule is now on` : "Referral rule saved (off)");
      }
      onClose();
    } catch {
      // the global API error toast explains what went wrong
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} width="min(520px, 100vw)" closable={false} destroyOnHidden styles={{ header: { display: "none" }, body: { padding: 0 } }}>
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          <div>
            <p className="text-base font-semibold text-gray-900 dark:text-white">{rule ? `Edit ${AUDIENCE_LABEL[rule.user_type].toLowerCase()} referral rule` : "New referral rule"}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">What people get when they invite someone</p>
          </div>
          <Button type="text" icon={<X size={16} />} onClick={onClose} aria-label="Close" />
        </div>

        <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto p-5">
          {!canSave && <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">You can view this rule but your role can't change it.</div>}

          <div>
            <Label hint={rule ? "can't be changed" : undefined}>For</Label>
            <Segmented
              value={audience}
              onChange={(v) => setAudience(v as Audience)}
              options={[
                { label: "Riders", value: "CUSTOMER" },
                { label: "Drivers", value: "DRIVER" },
              ]}
              disabled={!!rule || !canSave}
            />
            <p className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">{TRIGGER_TEXT[audience]}</p>
          </div>

          <RewardInput
            title={audience === "DRIVER" ? "Driver who invites" : "Rider who invites"}
            icon={<UserPlus size={15} />}
            type={referrerType}
            value={referrer}
            onType={setReferrerType}
            onValue={setReferrer}
            preview={rewardText(audience, "referrer", referrerType, referrer ?? 0)}
            error={errors.referrer}
            disabled={!canSave}
          />
          <RewardInput
            title={audience === "DRIVER" ? "New driver who joins" : "New rider who joins"}
            icon={<Gift size={15} />}
            type={refereeType}
            value={referee}
            onType={setRefereeType}
            onValue={setReferee}
            preview={rewardText(audience, "referee", refereeType, referee ?? 0)}
            error={errors.referee}
            disabled={!canSave}
          />
          {bothZero && <p className="-mt-2 text-[11px] text-red-600 dark:text-red-400">Give at least one side a reward.</p>}

          <div className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-700">
            <div className="flex items-start gap-2">
              <Users size={15} className="mt-0.5 text-gray-400" />
              <div>
                <p className="text-[13px] font-medium text-gray-900 dark:text-white">{active ? "On" : "Off"}</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Only one rule can be on for {AUDIENCE_LABEL[audience].toLowerCase()} at a time.</p>
              </div>
            </div>
            <Switch checked={active} onChange={setActive} disabled={!canSave} />
          </div>
          {replaces && (
            <p className="-mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              Saving turns off the current {AUDIENCE_LABEL[audience].toLowerCase()} rule (inviter {rewardText(audience, "referrer", replaces.referrer_reward_type, replaces.referrer_reward)}, friend{" "}
              {rewardText(audience, "referee", replaces.referee_reward_type, replaces.referee_reward)}).
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
          <Button onClick={onClose}>{canSave ? "Cancel" : "Close"}</Button>
          {canSave && (
            <Button type="primary" loading={saving} disabled={!valid} onClick={save}>
              {rule ? "Save changes" : "Create rule"}
            </Button>
          )}
        </div>
      </div>
    </Drawer>
  );
};

export default ReferralFormDrawer;
