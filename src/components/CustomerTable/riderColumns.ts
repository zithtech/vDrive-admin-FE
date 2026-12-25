/** Columns of the riders table an admin can show or hide. "rider" and the actions menu always show. */
export const RIDER_COLUMNS = [
  { key: "status", label: "Account status", defaultVisible: true },
  { key: "contact", label: "Contact", defaultVisible: true },
  { key: "trips", label: "Trips", defaultVisible: true },
  { key: "cancel_rate", label: "Cancel rate", defaultVisible: true },
  { key: "rating", label: "Rating from drivers", defaultVisible: true },
  { key: "spent", label: "Spent", defaultVisible: true },
  { key: "wallet", label: "Wallet", defaultVisible: true },
  { key: "last_ride", label: "Last ride", defaultVisible: true },
  { key: "last_booking", label: "Last booking", defaultVisible: false },
  { key: "emergency", label: "Emergency contacts", defaultVisible: false },
  { key: "referrals", label: "Referrals", defaultVisible: false },
  { key: "gender", label: "Gender", defaultVisible: false },
  { key: "joined", label: "Joined", defaultVisible: true },
] as const;

export type RiderColumnKey = (typeof RIDER_COLUMNS)[number]["key"];

export const RIDER_COLUMN_KEYS: RiderColumnKey[] = RIDER_COLUMNS.map((c) => c.key);

export const DEFAULT_RIDER_COLUMNS: RiderColumnKey[] = RIDER_COLUMNS.filter(
  (c) => c.defaultVisible,
).map((c) => c.key);

/** Columns that are never hidden. */
export const ALWAYS_VISIBLE_RIDER_COLUMNS = ["rider", "actions"];
