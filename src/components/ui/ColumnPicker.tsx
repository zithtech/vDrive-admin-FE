import { Button, Checkbox, Popover, Tooltip } from "antd";
import { Columns3 } from "lucide-react";

interface ColumnPickerProps<K extends string> {
  /** Every column the admin may show or hide, in table order. */
  columns: readonly { key: K; label: string }[];
  defaults: readonly K[];
  value: K[];
  onChange: (next: K[]) => void;
  /** Says which columns always show, e.g. "Driver name and actions always show." */
  note?: string;
}

/** "Show columns" popover for a table; the parent keeps (and stores) the choice. */
export function ColumnPicker<K extends string>({
  columns,
  defaults,
  value,
  onChange,
  note,
}: ColumnPickerProps<K>) {
  const isDefault = value.length === defaults.length && defaults.every((k) => value.includes(k));

  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      content={
        <div className="w-52">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-semibold text-gray-700 dark:text-gray-200">
              Show columns
            </span>
            <Button
              type="link"
              size="small"
              className="px-0! text-[12px]!"
              disabled={isDefault}
              onClick={() => onChange([...defaults])}
            >
              Reset
            </Button>
          </div>
          <Checkbox.Group
            className="flex! flex-col gap-1.5"
            value={value}
            onChange={(checked) =>
              // Keep the table's column order, whatever order they were ticked in.
              onChange(columns.map((c) => c.key).filter((k) => checked.includes(k)))
            }
            options={columns.map((c) => ({ label: c.label, value: c.key }))}
          />
          {note && <p className="m-0! mt-2! text-[11px] text-gray-400">{note}</p>}
        </div>
      }
    >
      <Tooltip title="Columns">
        <Button icon={<Columns3 size={15} />} aria-label="Choose columns" />
      </Tooltip>
    </Popover>
  );
}
