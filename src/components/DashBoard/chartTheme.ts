/**
 * Chart colours for the dashboard, per theme.
 * Ride-status hues are ordered so green and red never touch in the donut
 * (validated for colour-vision deficiency with the dataviz palette checker;
 * remaining near-pairs are covered by slice gaps + a labelled legend).
 */
export const RIDE_STATUS_ORDER = ["Completed", "Ongoing", "Cancelled", "Scheduled"] as const;

export const rideStatusColors = (dark: boolean): Record<string, string> =>
  dark
    ? { Completed: "#10b981", Ongoing: "#60a5fa", Cancelled: "#f43f5e", Scheduled: "#d68a0c" }
    : { Completed: "#059669", Ongoing: "#3b82f6", Cancelled: "#e11d48", Scheduled: "#d97706" };

export const chartChrome = (dark: boolean) => ({
  line: dark ? "#93c5fd" : "#3b82f6",
  grid: dark ? "#1f2937" : "#eef0f3",
  axis: dark ? "#6b7280" : "#9ca3af",
  surface: dark ? "#111827" : "#ffffff",
  empty: dark ? "#1f2937" : "#e5e7eb",
});
