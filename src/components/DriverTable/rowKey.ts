import type { Driver } from "../../store/slices/driverSlice";

/** The driver table's row key; selections use it too. */
export const rowKeyOf = (d: Driver) => String(d.driver_id || d.id || "");
