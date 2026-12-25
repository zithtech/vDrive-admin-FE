/**
 * Shared UI building blocks for the redesigned admin screens.
 * Keep these small and presentational; screen-specific logic stays in pages.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Tooltip } from "antd";

/* ---------------- PageHeader ---------------- */

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  actions?: ReactNode;
}

export const PageHeader = ({ title, description, icon, actions }: PageHeaderProps) => (
  <header className="flex flex-wrap items-center justify-between gap-4 px-6 pt-5 pb-4">
    <div className="flex items-center gap-3 min-w-0">
      {icon && (
        <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <h1 className="!m-0 text-[20px] leading-7 font-bold text-gray-900 dark:text-gray-50 truncate">
          {title}
        </h1>
        {description && (
          <p className="m-0 text-[13px] text-gray-500 dark:text-gray-400 truncate">{description}</p>
        )}
      </div>
    </div>
    {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
  </header>
);

/* ---------------- StatCard ---------------- */

export type Tone = "brand" | "green" | "amber" | "red" | "gray" | "sky";

const toneIcon: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
  green: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
  red: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
  gray: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300",
  sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
};

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  hint?: ReactNode;
  loading?: boolean;
}

export const StatCard = ({ label, value, icon, tone = "brand", hint, loading }: StatCardProps) => (
  <div className="vd-card px-4 py-3.5 flex items-start gap-3 min-w-0">
    {icon && (
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${toneIcon[tone]}`}>
        {icon}
      </div>
    )}
    <div className="min-w-0 flex-1">
      <p className="m-0 text-[12px] font-medium text-gray-500 dark:text-gray-400 truncate" title={label}>{label}</p>
      {loading ? (
        <div className="mt-1.5 h-6 w-14 rounded bg-gray-100 dark:bg-gray-800 animate-pulse" />
      ) : (
        <p className="m-0 mt-0.5 text-[22px] leading-7 font-bold text-gray-900 dark:text-gray-50 tabular-nums">
          {value}
        </p>
      )}
      {hint && (
        <p className="m-0 mt-0.5 text-[11px] text-gray-400 dark:text-gray-500 truncate" title={typeof hint === "string" ? hint : undefined}>
          {hint}
        </p>
      )}
    </div>
  </div>
);

/* ---------------- Badge ---------------- */

const toneBadge: Record<Tone, { box: string; dot: string }> = {
  brand: { box: "bg-brand-50 text-brand-700 ring-brand-200/60 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/25", dot: "bg-brand-500" },
  green: { box: "bg-emerald-50 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/25", dot: "bg-emerald-500" },
  amber: { box: "bg-amber-50 text-amber-700 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/25", dot: "bg-amber-500" },
  red: { box: "bg-rose-50 text-rose-700 ring-rose-200/70 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/25", dot: "bg-rose-500" },
  gray: { box: "bg-gray-50 text-gray-600 ring-gray-200 dark:bg-gray-500/10 dark:text-gray-300 dark:ring-gray-500/25", dot: "bg-gray-400" },
  sky: { box: "bg-sky-50 text-sky-700 ring-sky-200/70 dark:bg-sky-500/10 dark:text-sky-400 dark:ring-sky-500/25", dot: "bg-sky-500" },
};

interface BadgeProps {
  tone?: Tone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

export const Badge = ({ tone = "gray", dot, children, className = "" }: BadgeProps) => (
  <span
    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${toneBadge[tone].box} ${className}`}
  >
    {dot && <span className={`w-1.5 h-1.5 rounded-full ${toneBadge[tone].dot}`} />}
    {children}
  </span>
);

/* ---------------- SegmentedTabs ---------------- */

interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
  /** Show a non-zero count in amber (something needs a look). */
  alert?: boolean;
}

interface SegmentedTabsProps<K extends string> {
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
}

export function SegmentedTabs<K extends string>({ items, value, onChange }: SegmentedTabsProps<K>) {
  return (
    <div
      role="tablist"
      className="inline-flex max-w-full overflow-x-auto [scrollbar-width:none] items-center gap-0.5 rounded-lg bg-gray-100 dark:bg-gray-800/70 p-0.5"
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(item.key)}
            className={`h-8 px-3 shrink-0 whitespace-nowrap rounded-md text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer border-0 ${
              active
                ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-50 shadow-sm"
                : "bg-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            {item.label}
            {item.count !== undefined && (
              <span
                className={`text-[11px] tabular-nums px-1.5 rounded-full ${
                  item.alert && item.count
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                    : active
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300"
                    : "bg-gray-200/70 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- SearchInput (with "/" and ⌘K focus shortcut) ---------------- */

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export const SearchInput = ({ value, onChange, placeholder = "Search…", className = "" }: SearchInputProps) => {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        ref.current?.focus();
        ref.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      className={`relative flex items-center h-9 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#0b1120] focus-within:border-brand-400 focus-within:ring-3 focus-within:ring-brand-500/15 transition-all ${className}`}
    >
      <Search size={15} className="absolute left-3 text-gray-400 pointer-events-none" />
      <input
        ref={ref}
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && (onChange(""), ref.current?.blur())}
        className="w-full h-full pl-9 pr-14 bg-transparent text-[13px] text-gray-800 dark:text-gray-100 placeholder-gray-400 border-0 outline-none"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-2 w-6 h-6 flex items-center justify-center rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 border-0 bg-transparent cursor-pointer"
        >
          <X size={14} />
        </button>
      ) : (
        <kbd className="absolute right-2.5 text-[10px] font-semibold text-gray-400 border border-gray-200 dark:border-gray-700 rounded px-1.5 py-px font-sans">
          ⌘K
        </kbd>
      )}
    </div>
  );
};

/* ---------------- EmptyState ---------------- */

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export const EmptyState = ({ icon, title, description, action }: EmptyStateProps) => (
  <div className="flex flex-col items-center justify-center text-center py-16 px-6">
    {icon && (
      <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-400 flex items-center justify-center mb-3">
        {icon}
      </div>
    )}
    <p className="m-0 text-[14px] font-semibold text-gray-800 dark:text-gray-100">{title}</p>
    {description && <p className="m-0 mt-1 text-[13px] text-gray-500 dark:text-gray-400 max-w-sm">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

/* ---------------- SectionCard ---------------- */

interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export const SectionCard = ({ title, description, action, children, className = "", bodyClassName = "p-4" }: SectionCardProps) => (
  <section className={`vd-card ${className}`}>
    {(title || action) && (
      <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-3 border-b border-gray-100 dark:border-gray-800">
        <div className="min-w-0">
          {title && <h3 className="!m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">{title}</h3>}
          {description && <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{description}</p>}
        </div>
        {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
      </div>
    )}
    <div className={bodyClassName}>{children}</div>
  </section>
);

/* ---------------- Field (label / value pair) ---------------- */

interface FieldProps {
  label: string;
  value?: ReactNode;
  className?: string;
}

export const Field = ({ label, value, className = "" }: FieldProps) => {
  const empty = value === undefined || value === null || value === "";
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-[12px] text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className={`m-0 mt-0.5 text-[13px] font-medium break-words ${empty ? "text-gray-400" : "text-gray-900 dark:text-gray-100"}`}>
        {empty ? "—" : value}
      </dd>
    </div>
  );
};

/* ---------------- MiniStat (compact metric inside a card) ---------------- */

const toneText: Record<Tone, string> = {
  brand: "text-brand-700 dark:text-brand-300",
  green: "text-emerald-600 dark:text-emerald-400",
  amber: "text-amber-600 dark:text-amber-400",
  red: "text-rose-600 dark:text-rose-400",
  gray: "text-gray-900 dark:text-gray-50",
  sky: "text-sky-600 dark:text-sky-400",
};

interface MiniStatProps {
  label: string;
  value: ReactNode;
  tone?: Tone;
  hint?: ReactNode;
}

export const MiniStat = ({ label, value, tone = "gray", hint }: MiniStatProps) => (
  <div className="rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 px-3 py-2.5 min-w-0">
    <p className="m-0 text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">{label}</p>
    <p className={`m-0 mt-0.5 text-[16px] font-bold tabular-nums truncate ${toneText[tone]}`}>{value}</p>
    {hint && <p className="m-0 text-[11px] text-gray-400 truncate">{hint}</p>}
  </div>
);

/* ---------------- StatTab (metric card that also acts as a view tab) ---------------- */

const statTabTone: Record<Tone, { icon: string; ring: string; bar: string }> = {
  brand: { icon: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300", ring: "ring-brand-500", bar: "bg-brand-600" },
  amber: { icon: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400", ring: "ring-amber-500", bar: "bg-amber-500" },
  sky: { icon: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400", ring: "ring-sky-500", bar: "bg-sky-500" },
  green: { icon: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400", ring: "ring-emerald-500", bar: "bg-emerald-500" },
  red: { icon: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400", ring: "ring-rose-500", bar: "bg-rose-500" },
  gray: { icon: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300", ring: "ring-gray-400", bar: "bg-gray-400" },
};

export interface StatTabProps {
  label: string;
  hint?: string;
  value: ReactNode;
  icon: ReactNode;
  tone: Tone;
  active?: boolean;
  live?: boolean;
  loading?: boolean;
  onClick?: () => void;
}

export const StatTab = ({ label, hint, value, icon, tone, active, live, loading, onClick }: StatTabProps) => (
  <button
    type="button"
    role="tab"
    aria-selected={active}
    onClick={onClick}
    className={`vd-card relative overflow-hidden text-left px-4 py-3.5 flex items-start gap-3 cursor-pointer transition-all hover:-translate-y-px hover:shadow-md ${
      active ? `ring-2 ${statTabTone[tone].ring} !border-transparent` : ""
    }`}
  >
    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${statTabTone[tone].icon}`}>{icon}</div>
    <div className="min-w-0 flex-1">
      <p className="m-0 text-[12px] font-medium text-gray-500 dark:text-gray-400 truncate flex items-center gap-1.5">
        {label}
        {live && (
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
          </span>
        )}
      </p>
      {loading ? (
        <div className="mt-1.5 h-6 w-10 rounded bg-gray-100 dark:bg-gray-800 animate-pulse" />
      ) : (
        <p className="m-0 mt-0.5 text-[22px] leading-7 font-bold text-gray-900 dark:text-gray-50 tabular-nums">{value}</p>
      )}
      {hint && <p className="m-0 mt-0.5 text-[11px] text-gray-400 dark:text-gray-500 truncate">{hint}</p>}
    </div>
    {active && <span className={`absolute left-0 right-0 bottom-0 h-0.5 ${statTabTone[tone].bar}`} />}
  </button>
);


/* ---------------- HeaderIconButton (top bar shortcut with optional count) ---------------- */

interface HeaderIconButtonProps {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  count?: number;
  countClassName?: string;
}

export const HeaderIconButton = ({ label, icon, onClick, count = 0, countClassName = "bg-brand-600" }: HeaderIconButtonProps) => (
  <Tooltip title={count > 0 ? `${label} (${count})` : label}>
    <button
      type="button"
      aria-label={count > 0 ? `${label}, ${count} pending` : label}
      onClick={onClick}
      className="relative w-9 h-9 flex items-center justify-center rounded-lg border-0 bg-transparent cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
    >
      {icon}
      {count > 0 && (
        <span
          className={`absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[10px] font-semibold leading-4 text-center ring-2 ring-white dark:ring-gray-900 ${countClassName}`}
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  </Tooltip>
);
