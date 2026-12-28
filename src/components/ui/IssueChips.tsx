import { Check } from "lucide-react";

interface IssueChipsProps<C extends string> {
  filters: { code: C; label: string }[];
  /** Picked codes; none picked shows everything in the view. */
  value: C[];
  /** How many match each code; a chip with none is disabled unless picked. */
  counts?: Partial<Record<C, number>>;
  onChange: (next: C[]) => void;
}

/** The "Issue:" toggle chips under a Needs attention tab (drivers and riders). */
export function IssueChips<C extends string>({ filters, value, counts, onChange }: IssueChipsProps<C>) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-b border-gray-100 dark:border-gray-800" role="group" aria-label="Filter by issue">
      <span className="text-[12px] text-gray-500 dark:text-gray-400 mr-1">Issue:</span>
      {filters.map(({ code, label }) => {
        const on = value.includes(code);
        const n = counts?.[code] ?? 0;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={on}
            disabled={!n && !on}
            onClick={() => onChange(on ? value.filter((c) => c !== code) : [...value, code])}
            className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12px]! font-medium border cursor-pointer transition-colors disabled:cursor-default disabled:opacity-45 ${
              on
                ? "bg-brand-50 border-brand-300 text-brand-700 dark:bg-brand-500/15 dark:border-brand-500/40 dark:text-brand-300"
                : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-300"
            }`}
          >
            {on && <Check size={12} />}
            {label}
            <span className="tabular-nums text-gray-400 dark:text-gray-500">{n}</span>
          </button>
        );
      })}
    </div>
  );
}
