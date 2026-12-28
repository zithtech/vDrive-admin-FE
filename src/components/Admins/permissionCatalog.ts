/**
 * Plain-language names for permission modules, and the groups they're shown in.
 * Purely presentational — the list of modules/actions always comes from the
 * backend catalog; anything not listed here still appears (under "Other").
 */
export const MODULE_INFO: Record<string, { label: string; hint: string }> = {
  dashboard: { label: "Dashboard & finance", hint: "Home page, earnings, wallet, subscriptions, SOS alerts, settings" },
  customers: { label: "Riders", hint: "Rider profiles and accounts" },
  drivers: { label: "Drivers", hint: "Driver profiles, applications, documents, video KYC, driving tests, offline onboarding" },
  drivers_outreach: { label: "Driver outreach", hint: "Follow up with drivers who haven't finished signing up" },
  user_referrals: { label: "Rider referrals", hint: "Referral codes and rewards for riders" },
  driver_referrals: { label: "Driver referrals", hint: "Referral codes and rewards for drivers" },
  trips: { label: "Trips", hint: "All trips and trip verifications" },
  trip_transaction: { label: "Trip transactions", hint: "Payments recorded against trips" },
  deductions: { label: "Deductions", hint: "Deductions taken from drivers" },
  pricing: { label: "Pricing & fare rules", hint: "Fares, driver pricing and pricing combinations" },
  recharge: { label: "Ride wallet & plans", hint: "Recharge plans, driver wallets, ledger, payments and offers" },
  taxes: { label: "Taxes", hint: "Tax rates applied to fares" },
  coupons: { label: "Coupons", hint: "Discount coupons" },
  promos: { label: "Promotions", hint: "Promo campaigns" },
  notifications: { label: "Notifications", hint: "Send push notifications to riders and drivers" },
  support_tickets: { label: "Support tickets", hint: "Tickets and support analytics" },
  enquiries: { label: "Enquiries", hint: "Customer enquiries" },
  admins: { label: "Admins", hint: "Add, edit and remove admin accounts" },
  roles: { label: "Roles & permissions", hint: "Change what each role can do" },
};

export const MODULE_GROUPS: { key: string; label: string; modules: string[] }[] = [
  { key: "overview", label: "Overview", modules: ["dashboard"] },
  { key: "people", label: "Riders & drivers", modules: ["customers", "drivers", "drivers_outreach", "user_referrals", "driver_referrals"] },
  { key: "trips", label: "Trips", modules: ["trips", "trip_transaction", "deductions"] },
  { key: "money", label: "Pricing & money", modules: ["pricing", "recharge", "taxes", "coupons", "promos"] },
  { key: "support", label: "Support & messaging", modules: ["support_tickets", "enquiries", "notifications"] },
  { key: "admin", label: "Administration", modules: ["admins", "roles"] },
];

export const moduleLabel = (m: string) =>
  MODULE_INFO[m]?.label ?? m.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** The four standard columns, in display order. */
export const STANDARD_ACTIONS = ["read", "create", "update", "delete"] as const;

export const COLUMN_LABEL: Record<string, { label: string; hint: string }> = {
  read: { label: "View", hint: "Can open the pages and see the data" },
  create: { label: "Add", hint: "Can add new records" },
  update: { label: "Edit", hint: "Can change existing records (approve, update, etc.)" },
  delete: { label: "Delete", hint: "Can remove records" },
};
