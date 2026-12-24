import { useState, type ReactNode } from "react";
import { DatePicker } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { DUE_PRESETS } from "./callUtils";

export const Label = ({ children, hint }: { children: ReactNode; hint?: string }) => (
  <p className="m-0 mb-1.5 text-[12px] font-medium text-gray-700 dark:text-gray-300">
    {children}
    {hint && <span className="ml-1 font-normal text-gray-400">{hint}</span>}
  </p>
);

export const WhenPicker = ({ value, onChange }: { value: Dayjs | null; onChange: (d: Dayjs | null) => void }) => {
  const [preset, setPreset] = useState<string>("1h");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {DUE_PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => {
              setPreset(p.key);
              onChange(p.at());
            }}
            className={`rounded-lg border px-2.5 py-1 text-[12px] transition ${
              preset === p.key
                ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                : "border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-300"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <DatePicker
        showTime={{ format: "h:mm A", minuteStep: 5 }}
        format="D MMM YYYY, h:mm A"
        className="w-full"
        value={value}
        disabledDate={(d) => d.isBefore(dayjs().startOf("day"))}
        onChange={(d) => {
          setPreset("custom");
          onChange(d);
        }}
      />
    </div>
  );
};
