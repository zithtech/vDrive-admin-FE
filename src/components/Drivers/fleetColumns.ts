/** Columns of the fleet table an admin can show or hide. "driver" and the actions menu always show. */
export const FLEET_COLUMNS = [
  { key: "status", label: "Account status", defaultVisible: true },
  { key: "live", label: "Live status", defaultVisible: true },
  { key: "verification", label: "Verification", defaultVisible: false },
  { key: "source", label: "Signup source", defaultVisible: false },
  { key: "contact", label: "Contact", defaultVisible: true },
  { key: "city", label: "City", defaultVisible: false },
  { key: "plan", label: "Plan", defaultVisible: true },
  { key: "wallet", label: "Ride wallet", defaultVisible: true },
  { key: "rating", label: "Rating", defaultVisible: true },
  { key: "trips", label: "Trips", defaultVisible: true },
  { key: "earnings", label: "Earnings", defaultVisible: true },
  { key: "last_active", label: "Last active", defaultVisible: false },
  { key: "joined", label: "Joined", defaultVisible: true },
] as const;

export type FleetColumnKey = (typeof FLEET_COLUMNS)[number]["key"];

export const DEFAULT_FLEET_COLUMNS: FleetColumnKey[] = FLEET_COLUMNS.filter((c) => c.defaultVisible).map(
  (c) => c.key,
);

/** Columns that are never hidden. */
export const ALWAYS_VISIBLE_COLUMNS = ["driver", "action"];
