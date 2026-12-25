import { useStoredColumns } from "../../hooks/useStoredColumns";
import { DEFAULT_FLEET_COLUMNS, FLEET_COLUMNS } from "./fleetColumns";

const KNOWN = FLEET_COLUMNS.map((c) => c.key);

/** The fleet table's visible columns, remembered in this browser. */
export const useFleetColumns = () => useStoredColumns("vd.drivers.columns.v1", KNOWN, DEFAULT_FLEET_COLUMNS);
