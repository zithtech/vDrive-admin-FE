import React, { lazy, Suspense } from "react";
import { Link, Navigate, type RouteObject } from "react-router-dom";
import type { MenuProps } from "antd";
import {
  BadgeIndianRupee,
  Bell,
  CarFront,
  ChartColumn,
  FileCheck2,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  MapPinned,
  Percent,
  PhoneCall,
  PhoneOutgoing,
  ReceiptText,
  Route,
  ShieldCheck,
  ShieldUser,
  Siren,
  Tags,
  TicketPercent,
  UserPlus,
  Users,
  Video,
  Wallet,
  WalletCards,
  History,
} from "lucide-react";

import DashBoard from "../pages/DashBoard";
import { ModuleProtectedRoute } from "../components/ModuleProtectedRoute";
import RouteLoadingFallback from "../components/RouteLoadingFallback";

// ── Lazy-loaded pages (moved here from App.tsx) ──────────────────────────────
const Profile = lazy(() => import("../pages/Profile"));
const Settings = lazy(() => import("../pages/Settings"));
const Customers = lazy(
  () => import("../pages/Customers") as Promise<{ default: React.ComponentType }>,
);
const Admins = lazy(
  () => import("../pages/Admins") as Promise<{ default: React.ComponentType }>,
);
const InvoiceTemplates = lazy(
  () => import("../pages/InvoiceTemplates") as Promise<{ default: React.ComponentType }>,
);
const TripDetails = lazy(
  () => import("../pages/TripDetails") as Promise<{ default: React.ComponentType }>,
);
const Drivers = lazy(
  () => import("../pages/Drivers") as Promise<{ default: React.ComponentType }>,
);
const LiveTracking = lazy(() => import("../pages/LiveTracking"));
const DriverProfile = lazy(() => import("../pages/DriverProfile"));
const RiderProfile = lazy(() => import("../pages/RiderProfile"));
const DriverApplications = lazy(
  () => import("../pages/DriverApplications") as Promise<{ default: React.ComponentType }>,
);
const DrivingTestManagement = lazy(
  () => import("../pages/DrivingTestManagement") as Promise<{ default: React.ComponentType }>,
);
const DriverOfflineOnboarding = lazy(
  () => import("../pages/DriverOfflineOnboarding") as Promise<{ default: React.ComponentType }>,
);
const DriverPricing = lazy(
  () => import("../pages/DriverPricing") as Promise<{ default: React.ComponentType }>,
);
const PricingAndFareRules = lazy(
  () => import("../pages/Pricing&FareRules") as Promise<{ default: React.ComponentType }>,
);
const RechargeLayout = lazy(
  () =>
    import("../pages/RechargePlans/RechargeLayout") as Promise<{
      default: React.ComponentType;
    }>,
);
const RideRechargePlansPage = lazy(
  () =>
    import("../pages/RideWallet/RideRechargePlansPage") as Promise<{
      default: React.ComponentType;
    }>,
);
const DriverRideWalletsPage = lazy(
  () =>
    import("../pages/RideWallet/DriverRideWalletsPage") as Promise<{
      default: React.ComponentType;
    }>,
);
const RideWalletTransactionsPage = lazy(
  () =>
    import("../pages/RideWallet/RideWalletTransactionsPage") as Promise<{
      default: React.ComponentType;
    }>,
);
const RideRechargePaymentsPage = lazy(
  () =>
    import("../pages/RideWallet/RideRechargePaymentsPage") as Promise<{
      default: React.ComponentType;
    }>,
);
const MainWalletPage = lazy(() => import("../pages/MainWallet/MainWalletPage"));
const FinancePage = lazy(() => import("../pages/Finance/FinancePage"));
const RevenuePage = lazy(() => import("../pages/Revenue/RevenuePage"));
const RideWalletSettingsPage = lazy(
  () =>
    import("../pages/RideWallet/RideWalletSettingsPage") as Promise<{
      default: React.ComponentType;
    }>,
);
const SubscriptionOffers = lazy(
  () => import("../pages/Promotions") as Promise<{ default: React.ComponentType }>,
);
const TripTransactions = lazy(
  () => import("../pages/TripTransactions") as Promise<{ default: React.ComponentType }>,
);
const Tax = lazy(() => import("../pages/Tax") as Promise<{ default: React.ComponentType }>);
const PricingCombinations = lazy(
  () => import("../pages/PricingCombinations") as Promise<{ default: React.ComponentType }>,
);
const Coupons = lazy(
  () => import("../pages/Coupons") as Promise<{ default: React.ComponentType }>,
);
const DriverReconciliation = lazy(
  () => import("../pages/DriverReconciliation") as Promise<{ default: React.ComponentType }>,
);
const TripVerifications = lazy(
  () => import("../pages/TripVerifications") as Promise<{ default: React.ComponentType }>,
);
const Notifications = lazy(() => import("../pages/Notifications"));
const SupportTickets = lazy(() => import("../pages/SupportTickets"));
const SosHandle = lazy(() => import("../pages/SosHandle"));
const SupportAnalytics = lazy(() => import("../pages/SupportAnalytics"));
const SupportCalls = lazy(() => import("../pages/SupportCalls"));
const ActivityLog = lazy(() => import("../pages/ActivityLog"));
const CustomerEnquiries = lazy(() => import("../pages/CustomerEnquiries"));
const SosHistory = lazy(() => import("../pages/SosHistory"));

type MenuItem = NonNullable<MenuProps["items"]>[number];

export type TopLevelGroup = "dashboard" | "users_drivers" | "trips" | "plans" | "revenue" | "support";

export const TOP_LEVEL_GROUPS: { key: TopLevelGroup; label: string; defaultPath: string }[] = [
  { key: "dashboard", label: "Dashboard", defaultPath: "/" },
  { key: "users_drivers", label: "Riders & Drivers", defaultPath: "/customers" },
  { key: "trips", label: "Trips", defaultPath: "/TripDetails" },
  { key: "plans", label: "Plans & Coupons", defaultPath: "/PricingAndFareRules" },
  { key: "revenue", label: "Revenue", defaultPath: "/revenue/overview" },
  { key: "support", label: "Support", defaultPath: "/support-tickets" },
];

export interface ModuleEntry {
  /** The top-level navigation group this module belongs to. */
  topGroup: TopLevelGroup;
  /** RBAC gate for both the route and the menu item (read access). */
  rbacModule: string | string[];
  /** The route this entry contributes to the layout's children. */
  route: RouteObject;
  /** Optional sidebar menu item; omit for routes with no nav entry. */
  menu?: MenuItem;
}

// Standard wrapper: Suspense + module guard around a lazy page.
const protect = (module: string | string[], node: React.ReactNode): React.ReactNode => (
  <Suspense fallback={<RouteLoadingFallback />}>
    <ModuleProtectedRoute module={module}>{node}</ModuleProtectedRoute>
  </Suspense>
);

/** Pages about the admin's own account: open to every signed-in admin, whatever their role. */
const ownAccount = (node: React.ReactNode): React.ReactNode => <Suspense fallback={<RouteLoadingFallback />}>{node}</Suspense>;

/**
 * Single source of truth for protected pages: each entry contributes a route and
 * (optionally) a sidebar item. Order = sidebar order. Adding a page = add one entry
 * here — no edits to App.tsx's router or menu.
 */
export const MODULE_REGISTRY: ModuleEntry[] = [
  // Dashboard (DashBoard is eager-loaded, so no Suspense on the index route)
  {
    topGroup: "dashboard",
    rbacModule: "dashboard",
    route: {
      index: true,
      element: (
        <ModuleProtectedRoute module="dashboard">
          <DashBoard />
        </ModuleProtectedRoute>
      ),
    },
    menu: { label: <Link to="/">Dashboard</Link>, key: "/", icon: <LayoutDashboard size={16} strokeWidth={1.9} /> },
  },
  {
    topGroup: "dashboard",
    rbacModule: "dashboard",
    route: { path: "InvoiceTemplates", element: protect("dashboard", <InvoiceTemplates />) },
  },
  {
    topGroup: "dashboard",
    rbacModule: "dashboard",
    route: { path: "profile", element: ownAccount(<Profile />) },
  },
  {
    topGroup: "dashboard",
    rbacModule: "dashboard",
    route: { path: "settings", element: ownAccount(<Settings />) },
  },

  // Riders
  {
    topGroup: "users_drivers",
    rbacModule: "customers",
    route: { path: "customers", element: protect("customers", <Customers />) },
    menu: { label: <Link to="/customers">Riders</Link>, key: "/customers", icon: <Users size={16} strokeWidth={1.9} /> },
  },
  {
    topGroup: "users_drivers",
    rbacModule: "customers",
    route: { path: "riders", element: protect("customers", <Customers />) },
  },
  {
    // Full rider profile. No menu entry: opened from the riders list and from links across the app.
    topGroup: "users_drivers",
    rbacModule: "customers",
    route: { path: "riders/:id", element: protect("customers", <RiderProfile />) },
  },
  {
    topGroup: "users_drivers",
    rbacModule: "customers",
    route: { path: "users", element: protect("customers", <Customers />) },
  },

  // Pricing & Fare Rules
  {
    topGroup: "plans",
    rbacModule: "pricing",
    route: {
      path: "PricingAndFareRules",
      element: protect("pricing", <PricingAndFareRules />),
      children: [{ path: "pricing/:id?", element: protect("pricing", <DriverPricing />) }],
    },
    menu: {
      label: <Link to="/PricingAndFareRules">Pricing & fare rules</Link>,
      key: "/PricingAndFareRules",
      icon: <Tags size={16} strokeWidth={1.9} />,
    },
  },
  {
    topGroup: "plans",
    rbacModule: "pricing",
    route: { path: "pricing-combinations", element: protect("pricing", <PricingCombinations />) },
  },

  // Drivers (two menu items, both gated by `drivers`)
  {
    topGroup: "users_drivers",
    rbacModule: "drivers",
    route: { path: "drivers", element: protect("drivers", <Drivers />) },
    menu: { label: <Link to="/drivers">Drivers</Link>, key: "/drivers", icon: <CarFront size={16} strokeWidth={1.9} /> },
  },
  {
    // Full driver profile. No menu entry: opened from the drivers list and from links across the app.
    topGroup: "users_drivers",
    rbacModule: "drivers",
    route: { path: "drivers/:id", element: protect("drivers", <DriverProfile />) },
  },
  {
    topGroup: "users_drivers",
    rbacModule: "drivers",
    route: { path: "driver-applications", element: protect("drivers", <DriverApplications />) },
    menu: {
      label: <Link to="/driver-applications">Applications</Link>,
      key: "/driver-applications",
      icon: <FileCheck2 size={16} strokeWidth={1.9} />,
    },
  },
  {
    topGroup: "users_drivers",
    rbacModule: "drivers",
    route: { path: "driving-tests", element: protect("drivers", <DrivingTestManagement />) },
    menu: {
      label: <Link to="/driving-tests">Driving tests</Link>,
      key: "/driving-tests",
      icon: <Gauge size={16} strokeWidth={1.9} />,
    },
  },
  {
    topGroup: "users_drivers",
    rbacModule: "drivers",
    route: {
      path: "driver-video-kyc",
      element: <Navigate to="/driver-applications?view=video_kyc" replace />,
    },
    menu: {
      label: <Link to="/driver-applications?view=video_kyc">Video KYC</Link>,
      key: "/driver-video-kyc",
      icon: <Video size={16} strokeWidth={1.9} />,
    },
  },
  {
    topGroup: "users_drivers",
    rbacModule: "drivers",
    route: { path: "driver-offline-onboarding", element: protect("drivers", <DriverOfflineOnboarding />) },
    menu: {
      label: <Link to="/driver-offline-onboarding">Offline onboarding</Link>,
      key: "/driver-offline-onboarding",
      icon: <UserPlus size={16} strokeWidth={1.9} />,
    },
  },

  // Driver Outreach
  {
    topGroup: "users_drivers",
    rbacModule: "drivers_outreach",
    route: {
      path: "driver-reconciliation",
      element: protect("drivers_outreach", <DriverReconciliation />),
    },
    menu: {
      label: <Link to="/driver-reconciliation">Driver outreach</Link>,
      key: "/driver-reconciliation",
      icon: <PhoneOutgoing size={16} strokeWidth={1.9} />,
    },
  },

  // Admins
  {
    topGroup: "dashboard",
    rbacModule: "admins",
    route: { path: "admins", element: protect("admins", <Admins />) },
    menu: { label: <Link to="/admins">Admins</Link>, key: "/admins", icon: <ShieldUser size={16} strokeWidth={1.9} /> },
  },

  // Activity log: every admin action (audit.read)
  {
    topGroup: "dashboard",
    rbacModule: "audit",
    route: { path: "activity-log", element: protect("audit", <ActivityLog />) },
    menu: { label: <Link to="/activity-log">Activity log</Link>, key: "/activity-log", icon: <History size={16} strokeWidth={1.9} /> },
  },

  // Trip Details
  {
    topGroup: "trips",
    rbacModule: "trips",
    route: { path: "TripDetails", element: protect("trips", <TripDetails />) },
    menu: { label: <Link to="/TripDetails">All trips</Link>, key: "/TripDetails", icon: <Route size={16} strokeWidth={1.9} /> },
  },

  // Live driver map (data needs drivers.read on the backend)
  {
    topGroup: "trips",
    rbacModule: "drivers",
    route: { path: "live-tracking", element: protect("drivers", <LiveTracking />) },
    menu: { label: <Link to="/live-tracking">Live map</Link>, key: "/live-tracking", icon: <MapPinned size={16} strokeWidth={1.9} /> },
  },

  // Trip Transactions
  {
    topGroup: "trips",
    rbacModule: "trip_transaction",
    route: { path: "trip-transactions", element: protect("trip_transaction", <TripTransactions />) },
    menu: {
      label: <Link to="/trip-transactions">Transactions</Link>,
      key: "/trip-transactions",
      icon: <ReceiptText size={16} strokeWidth={1.9} />,
    },
  },

  // Trip Verifications (also gated by `trips`)
  {
    topGroup: "trips",
    rbacModule: "trips",
    route: { path: "trip-verifications", element: protect("trips", <TripVerifications />) },
    menu: {
      label: <Link to="/trip-verifications">Verifications</Link>,
      key: "/trip-verifications",
      icon: <ShieldCheck size={16} strokeWidth={1.9} />,
    },
  },

  // The old Deductions page was removed; ride-wallet deductions are in the ride wallet's transactions.
  {
    topGroup: "plans",
    rbacModule: "recharge",
    route: { path: "Deductions", element: <Navigate to="/ride-wallet/transactions" replace /> },
  },

  // 1. Recharge plans: what drivers buy (10x ride-wallet plans, offers, their payments)
  {
    topGroup: "plans",
    rbacModule: "recharge",
    route: {
      path: "recharge-plans",
      element: protect("recharge", <RechargeLayout />),
      children: [
        { index: true, element: <Navigate to="manage" replace /> },
        { path: "manage", element: (
            <Suspense fallback={<RouteLoadingFallback />}>
              <RideRechargePlansPage />
            </Suspense>
          ) },
        { path: "offers", element: (
            <Suspense fallback={<RouteLoadingFallback />}>
              <SubscriptionOffers />
            </Suspense>
          ) },
        { path: "payments", element: (
            <Suspense fallback={<RouteLoadingFallback />}>
              <RideRechargePaymentsPage />
            </Suspense>
          ) },
        // The old subscriptions list was removed; old links land on Plans.
        { path: "subscriptions", element: <Navigate to="/recharge-plans/manage" replace /> },
        // Moved to the Ride wallet section; old links keep working.
        { path: "wallets", element: <Navigate to="/ride-wallet/wallets" replace /> },
        { path: "transactions", element: <Navigate to="/ride-wallet/transactions" replace /> },
        { path: "settings", element: <Navigate to="/ride-wallet/settings" replace /> },
      ],
    },
    menu: {
      label: "Recharge plans",
      key: "/recharge-plans",
      icon: <ReceiptText size={16} strokeWidth={1.9} />,
      children: [
        { label: <Link to="/recharge-plans/manage">Plans</Link>, key: "/recharge-plans/manage" },
        { label: <Link to="/recharge-plans/offers">Offers</Link>, key: "/recharge-plans/offers" },
        { label: <Link to="/recharge-plans/payments">Recharge payments</Link>, key: "/recharge-plans/payments" },
      ],
    },
  },

  // 2. Ride wallet: the 10x ride-value wallet (balances, ledger, deduction rules)
  {
    topGroup: "plans",
    rbacModule: "recharge",
    route: {
      path: "ride-wallet",
      element: protect("recharge", <RechargeLayout />),
      children: [
        { index: true, element: <Navigate to="wallets" replace /> },
        { path: "wallets", element: (
            <Suspense fallback={<RouteLoadingFallback />}>
              <DriverRideWalletsPage />
            </Suspense>
          ) },
        { path: "transactions", element: (
            <Suspense fallback={<RouteLoadingFallback />}>
              <RideWalletTransactionsPage />
            </Suspense>
          ) },
        { path: "settings", element: (
            <Suspense fallback={<RouteLoadingFallback />}>
              <RideWalletSettingsPage />
            </Suspense>
          ) },
      ],
    },
    menu: {
      label: "Ride wallet",
      key: "/ride-wallet",
      icon: <WalletCards size={16} strokeWidth={1.9} />,
      children: [
        { label: <Link to="/ride-wallet/wallets">Driver ride wallets</Link>, key: "/ride-wallet/wallets" },
        { label: <Link to="/ride-wallet/transactions">Ride wallet ledger</Link>, key: "/ride-wallet/transactions" },
        { label: <Link to="/ride-wallet/settings">Wallet rules</Link>, key: "/ride-wallet/settings" },
      ],
    },
  },

  // 3. Main wallet: the drivers' cash wallet (separate from the ride wallet)
  {
    topGroup: "plans",
    rbacModule: "recharge",
    route: { path: "main-wallet", element: protect("recharge", (
            <Suspense fallback={<RouteLoadingFallback />}>
              <MainWalletPage />
            </Suspense>
          )) },
    menu: {
      label: <Link to="/main-wallet">Main wallet</Link>,
      key: "/main-wallet",
      icon: <Wallet size={16} strokeWidth={1.9} />,
    },
  },

  // Finance: cancellation penalties, refunds (into wallets), cancellation policy
  {
    topGroup: "plans",
    rbacModule: "finance",
    route: {
      path: "finance",
      children: [
        { index: true, element: <Navigate to="review" replace /> },
        { path: ":tab", element: protect("finance", <FinancePage />) },
      ],
    },
    menu: {
      label: "Finance",
      key: "/finance",
      icon: <BadgeIndianRupee size={16} strokeWidth={1.9} />,
      children: [
        { label: <Link to="/finance/review">Review queue</Link>, key: "/finance/review" },
        { label: <Link to="/finance/penalties">Penalties</Link>, key: "/finance/penalties" },
        { label: <Link to="/finance/refunds">Refunds</Link>, key: "/finance/refunds" },
        { label: <Link to="/finance/cancellations">Cancellations</Link>, key: "/finance/cancellations" },
        { label: <Link to="/finance/settings">Settings &amp; policy</Link>, key: "/finance/settings" },
        { label: <Link to="/finance/audit">Audit log</Link>, key: "/finance/audit" },
      ],
    },
  },

  // Revenue: money T2Drive received (ride recharges + driver and customer wallet top-ups)
  {
    topGroup: "revenue",
    rbacModule: "revenue",
    route: {
      path: "revenue",
      children: [
        { index: true, element: <Navigate to="overview" replace /> },
        { path: ":tab", element: protect("revenue", <RevenuePage />) },
      ],
    },
    menu: {
      label: "Revenue",
      key: "/revenue",
      icon: <ChartColumn size={16} strokeWidth={1.9} />,
      children: [
        { label: <Link to="/revenue/overview">Overview</Link>, key: "/revenue/overview" },
        { label: <Link to="/revenue/recharges">Ride recharges</Link>, key: "/revenue/recharges" },
        { label: <Link to="/revenue/topups">Wallet top-ups</Link>, key: "/revenue/topups" },
        { label: <Link to="/revenue/credits">Credits given</Link>, key: "/revenue/credits" },
        { label: <Link to="/revenue/reports">Yearly statement</Link>, key: "/revenue/reports" },
      ],
    },
  },

  // Taxes
  {
    topGroup: "plans",
    rbacModule: "taxes",
    route: { path: "taxes", element: protect("taxes", <Tax />) },
    menu: { label: <Link to="/taxes">Taxes</Link>, key: "/taxes", icon: <Percent size={16} strokeWidth={1.9} /> },
  },

  // Coupons (read access on any of these modules)
  {
    topGroup: "plans",
    rbacModule: ["coupons", "promos", "user_referrals", "driver_referrals"],
    route: {
      path: "coupons",
      element: protect(["coupons", "promos", "user_referrals", "driver_referrals"], <Coupons />),
    },
    menu: { label: <Link to="/coupons">Coupons</Link>, key: "/coupons", icon: <TicketPercent size={16} strokeWidth={1.9} /> },
  },

  // Notifications
  {
    topGroup: "support",
    rbacModule: "notifications",
    route: { path: "notifications", element: protect("notifications", <Notifications />) },
    menu: {
      label: <Link to="/notifications">Notifications</Link>,
      key: "/notifications",
      icon: <Bell size={16} strokeWidth={1.9} />,
    },
  },

  // Support Tickets
  {
    topGroup: "support",
    rbacModule: "support_tickets",
    route: { path: "support-tickets", element: protect("support_tickets", <SupportTickets />) },
    menu: {
      label: <Link to="/support-tickets">Tickets</Link>,
      key: "/support-tickets",
      icon: <LifeBuoy size={16} strokeWidth={1.9} />,
    },
  },

  // Support Calls (phone desk, gated by `support_tickets`)
  {
    topGroup: "support",
    rbacModule: "support_tickets",
    route: { path: "support-calls", element: protect("support_tickets", <SupportCalls />) },
    menu: {
      label: <Link to="/support-calls">Calls</Link>,
      key: "/support-calls",
      icon: <PhoneCall size={16} strokeWidth={1.9} />,
    },
  },

  // SOS Handle
  {
    topGroup: "dashboard",
    rbacModule: "dashboard",
    route: { path: "sos-handle", element: protect("dashboard", <SosHandle />) },
    menu: {
      label: <Link to="/sos-handle">SOS alerts</Link>,
      key: "/sos-handle",
      icon: <Siren size={16} strokeWidth={1.9} />,
    },
  },
  // SOS History
  {
    topGroup: "dashboard",
    rbacModule: "dashboard",
    route: { path: "sos-history", element: protect("dashboard", <SosHistory />) },
  },

  // Support Analytics (also gated by `support_tickets`)
  {
    topGroup: "support",
    rbacModule: "support_tickets",
    route: { path: "support-analytics", element: protect("support_tickets", <SupportAnalytics />) },
    menu: {
      label: <Link to="/support-analytics">Analytics</Link>,
      key: "/support-analytics",
      icon: <ChartColumn size={16} strokeWidth={1.9} />,
    },
  },

  // Customer Enquiries
  {
    topGroup: "support",
    rbacModule: "enquiries",
    route: { path: "customer-enquiries", element: protect("enquiries", <CustomerEnquiries />) },
    menu: {
      label: <Link to="/customer-enquiries">Enquiries</Link>,
      key: "/customer-enquiries",
      icon: <Mail size={16} strokeWidth={1.9} />,
    },
  },
];

/** 
 * Returns the topGroup for a given path.
 */
export const getTopGroupByPath = (pathname: string): TopLevelGroup => {
  // Find the module entry whose route path matches the current pathname
  const entry = MODULE_REGISTRY.find(e => {
    if (e.route.index && pathname === "/") return true;
    if (!e.route.path) return false;
    // Check if the pathname starts with the route path (e.g. /PricingAndFareRules)
    return pathname.startsWith(`/${e.route.path}`);
  });
  
  return entry ? entry.topGroup : "dashboard";
};

/** The layout route's `children` array, derived from the registry. */
export const buildModuleRoutes = (): RouteObject[] => MODULE_REGISTRY.map((e) => e.route);
