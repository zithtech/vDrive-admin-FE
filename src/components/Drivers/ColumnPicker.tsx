import { ColumnPicker as TableColumnPicker } from "../ui/ColumnPicker";
import { DEFAULT_FLEET_COLUMNS, FLEET_COLUMNS, type FleetColumnKey } from "./fleetColumns";

interface ColumnPickerProps {
  value: FleetColumnKey[];
  onChange: (next: FleetColumnKey[]) => void;
}

/** Column picker for the fleet table. */
export function ColumnPicker({ value, onChange }: ColumnPickerProps) {
  return (
    <TableColumnPicker
      columns={FLEET_COLUMNS}
      defaults={DEFAULT_FLEET_COLUMNS}
      value={value}
      onChange={onChange}
      note="Driver name and actions always show."
    />
  );
}
