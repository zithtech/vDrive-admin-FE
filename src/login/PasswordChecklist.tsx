import { Check, Circle } from "lucide-react";
import { PASSWORD_RULES, passwordStrength } from "./passwordRules";

interface Props {
  password: string;
  /** "dark" on the sign-in screens, "light" inside the app (follows dark mode). */
  surface?: "dark" | "light";
}

const BAR = ["", "bg-rose-500", "bg-amber-500", "bg-emerald-500"];

/** Live list of the password rules, ticked as they are met, with a small strength meter. */
const PasswordChecklist = ({ password, surface = "light" }: Props) => {
  const strength = passwordStrength(password);
  const dark = surface === "dark";
  const idle = dark ? "text-slate-400" : "text-gray-500 dark:text-gray-400";
  const done = dark ? "text-emerald-300" : "text-emerald-600 dark:text-emerald-400";

  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1" aria-hidden>
          {[1, 2, 3].map((n) => (
            <span key={n} className={`h-1 flex-1 rounded-full ${strength.score >= n ? BAR[strength.score] : dark ? "bg-white/10" : "bg-gray-200 dark:bg-gray-700"}`} />
          ))}
        </div>
        <span className={`w-16 text-right text-[11px] font-medium ${idle}`}>{strength.label}</span>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-1 p-0 sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(password);
          return (
            <li key={r.key} className={`flex items-center gap-1.5 text-[12px] ${ok ? done : idle}`}>
              {ok ? <Check size={13} strokeWidth={3} /> : <Circle size={11} />}
              <span>{r.label}</span>
              <span className="sr-only">{ok ? "(done)" : "(missing)"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default PasswordChecklist;
