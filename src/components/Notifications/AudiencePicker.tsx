import React from "react";
import { Crown, TrendingDown, UserCheck, Users } from "lucide-react";
import { AUDIENCES, type Audience, type Target } from "./notificationUtils";

const ICONS: Record<Audience, React.ReactNode> = {
  ALL: <Users size={15} />,
  TOP_RIDE: <Crown size={15} />,
  LOW_RIDE: <TrendingDown size={15} />,
  SPECIFIC: <UserCheck size={15} />,
};

interface Props {
  target: Target;
  value?: Audience;
  onChange?: (v: Audience) => void;
  disabled?: boolean;
}

/** Radio cards for choosing the audience. Works as an antd Form control. */
const AudiencePicker: React.FC<Props> = ({ target, value, onChange, disabled }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Audience">
    {AUDIENCES.map((a) => {
      const on = value === a.value;
      return (
        <button
          key={a.value}
          type="button"
          role="radio"
          aria-checked={on}
          disabled={disabled}
          onClick={() => onChange?.(a.value)}
          className={`text-left flex items-start gap-2.5 rounded-lg border border-solid px-3 py-2.5 cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            on
              ? "border-brand-400 bg-brand-50 ring-1 ring-brand-400 dark:border-brand-400/60 dark:bg-brand-400/10 dark:ring-brand-400/60"
              : "border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-transparent"
          }`}
        >
          <span className={`mt-0.5 shrink-0 ${on ? "text-brand-700 dark:text-brand-300" : "text-gray-400"}`}>{ICONS[a.value]}</span>
          <span className="min-w-0">
            <span className={`block text-[13px] font-medium ${on ? "text-brand-800 dark:text-brand-100" : "text-gray-900 dark:text-gray-100"}`}>{a.label(target)}</span>
            <span className="block text-[12px] text-gray-500 dark:text-gray-400">{a.hint(target)}</span>
          </span>
        </button>
      );
    })}
  </div>
);

export default AudiencePicker;
