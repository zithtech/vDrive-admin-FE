import React, { useState, useEffect, lazy, Suspense, useCallback, useMemo, useRef } from "react";
import { logger } from "./utils/logger";
import axiosIns from "./api/axios";
import { supportApi } from "./api/supportApi";
import { Moon, Sun, UserPlus, ShieldCheck, Headphones, ChevronDown, ChevronsLeft, LayoutDashboard, Users, Route, Tags, ChartColumn, LifeBuoy, Menu as MenuIcon, X } from "lucide-react";
import { HeaderIconButton } from "./components/ui";

import {
  // TeamOutlined,
  UserOutlined,
  LogoutOutlined,
  EnvironmentOutlined,
  ArrowRightOutlined,
  CheckCircleOutlined,
  SettingOutlined,
  // CustomerServiceOutlined,
} from "@ant-design/icons";
import type { MenuProps } from "antd";
import { Layout, Menu, Avatar, ConfigProvider, Button, Drawer, App as AntdApp, theme, Dropdown, Tooltip } from "antd";
import logoDark from "./assets/logo.png";
import logoLight from "./assets/logo-light.png";
import {
  createBrowserRouter,
  RouterProvider,
  useLocation,
  useNavigate,
  Outlet,
} from "react-router-dom";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import { logoutAsync, fetchCurrentUser } from "./store/slices/authSlice";
import { fetchDrivers } from "./store/slices/driverSlice";
import ErrorBoundary from "./components/ErrorBoundary";
import { AntdStaticHolder, notificationApi } from "./utilities/antdStaticHolder";
import { getPreferences } from "./utils/preferences";
import { useSocket } from "./hooks/useSocket";
import { notification } from "antd";
import { useAdminTripAlert } from "./hooks/useAdminTripAlert";
import { useUserAlert } from "./hooks/useUserAlert";
import { useTripVerificationAlert } from "./hooks/useTripVerificationAlert";
import SosMonitor from "./components/SosMonitor/SosMonitor";
import VideoKycModal, { type KycSessionData } from "./components/VideoKycModal/VideoKycModal";
import VideoKycCallBanner, { type IncomingKycCallItem } from "./components/VideoKycModal/VideoKycCallBanner";
import { useTheme } from "./contexts/ThemeContext";
import { hasModuleAccess, useHasPermission } from "./hooks/usePermission";
import { MODULE_REGISTRY, buildModuleRoutes, TOP_LEVEL_GROUPS, getTopGroupByPath } from "./config/moduleRegistry";
import RouteLoadingFallback from "./components/RouteLoadingFallback";


const SignUp = lazy(
  () => import("./signup/Signup") as Promise<{ default: React.ComponentType }>,
);
const Login = lazy(() => import("./login/Login") as Promise<{ default: React.ComponentType }>);
const ResetPassword = lazy(
  () => import("./login/ResetPassword") as Promise<{ default: React.ComponentType }>,
);
const VerifyEmail = lazy(
  () => import("./pages/VerifyEmail") as Promise<{ default: React.ComponentType }>,
);

/** Socket payloads the shell reacts to. Only the fields read here are typed. */
interface DriverSocketEvent {
  eventType?: string;
  message?: string;
}
interface KycCallEvent {
  sessionId?: string;
  action?: string;
}
type TripPlace = string | { address?: string };
interface NewTripAlert {
  id?: string | number;
  pickupLocation?: TripPlace;
  dropoffLocation?: TripPlace;
}
type NewUserAlert = {
  id?: string | number;
  full_name?: string;
  fullName?: string;
  phone_number?: string;
  phoneNumber?: string;
};
interface VerificationAlert {
  tripId?: string | number;
  driverId?: string | number;
}
const placeText = (place?: TripPlace) =>
  (typeof place === "string" ? place : place?.address) || "N/A";

const { Content, Sider, Header } = Layout;

const Logo: React.FC<{ collapsed: boolean; onToggle: () => void; isDarkMode?: boolean }> = ({ collapsed, onToggle, isDarkMode }) =>
  collapsed ? (
    <div className="flex items-center justify-center h-[64px] border-b border-gray-200 dark:border-gray-800">
      <Tooltip title="Expand sidebar" placement="right">
        <button
          type="button"
          onClick={onToggle}
          aria-label="Expand sidebar"
          className="w-10 h-10 rounded-lg flex items-center justify-center border-0 bg-transparent cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <img src={isDarkMode ? logoLight : logoDark} alt="T2Drive" className="w-8 h-8 object-contain" />
        </button>
      </Tooltip>
    </div>
  ) : (
    <div className="flex items-center justify-between gap-2 h-[64px] px-4 border-b border-gray-200 dark:border-gray-800">
      <div className="flex items-center gap-2.5 min-w-0">
        <img src={isDarkMode ? logoLight : logoDark} alt="" className="w-8 h-8 object-contain shrink-0" />
        <span className="flex flex-col min-w-0">
          <span className="font-bold text-[15px] leading-tight text-gray-900 dark:text-gray-50 truncate">T2Drive</span>
          <span className="text-[11px] leading-tight text-gray-500 dark:text-gray-400">Admin console</span>
        </span>
      </div>
      <Tooltip title="Collapse sidebar" placement="right">
        <button
          type="button"
          aria-label="Collapse sidebar"
          onClick={onToggle}
          className="w-7 h-7 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-400 hover:text-gray-700 hover:bg-gray-100 dark:hover:text-gray-200 dark:hover:bg-gray-800 shrink-0 transition-colors"
        >
          <ChevronsLeft size={16} />
        </button>
      </Tooltip>
    </div>
  );

const siderStyle: React.CSSProperties = {
  height: "100vh",
  position: "fixed",
  left: 0,
  top: 0,
  bottom: 0,
  zIndex: 100,
  transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
};
const TOP_GROUP_ICONS: Record<string, React.ReactNode> = {
  dashboard: <LayoutDashboard size={16} strokeWidth={1.9} />,
  users_drivers: <Users size={16} strokeWidth={1.9} />,
  trips: <Route size={16} strokeWidth={1.9} />,
  plans: <Tags size={16} strokeWidth={1.9} />,
  revenue: <ChartColumn size={16} strokeWidth={1.9} />,
  support: <LifeBuoy size={16} strokeWidth={1.9} />,
};

const initialsOf = (name?: string) =>
  (name || "A")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "A";

const RootLayout: React.FC = () => {
  const dispatch = useAppDispatch();
  const { isAuthenticated, loading, currentUser, role } = useAppSelector((state) => state.auth);
  const { drivers } = useAppSelector((state) => state.drivers);
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  const { isDarkMode, toggleTheme } = useTheme();

  const activeTopGroup = useMemo(() => getTopGroupByPath(location.pathname), [location.pathname]);

  const awaitingCount = useMemo(() => {
    if (!drivers || !Array.isArray(drivers)) return 0;
    return drivers.filter(
      (d) =>
        d.status === "pending" ||
        d.status === "pending_verification" ||
        d.onboarding_status === "DOCS_SUBMITTED" ||
        d.onboarding_status === "DOCS_REJECTED"
    ).length;
  }, [drivers]);

  const [openTicketsCount, setOpenTicketsCount] = useState(0);
  const refreshTicketCountRef = useRef<() => void>(() => undefined);
  const [pendingVerificationsCount, setPendingVerificationsCount] = useState(0);
  const [videoKycModalOpen, setVideoKycModalOpen] = useState(false);
  const [activeKycSession, setActiveKycSession] = useState<KycSessionData | null>(null);
  const [incomingKycCalls, setIncomingKycCalls] = useState<IncomingKycCallItem[]>([]);

  // These header badges poll permission-gated endpoints — only fetch them if the user
  // can actually read that data, otherwise the call 403s for no reason.
  const canReadSupportTickets = useHasPermission("support_tickets", "read");
  const canReadTripVerifications = useHasPermission("trips", "read");
  const canReadDrivers = useHasPermission("drivers", "read");

  useEffect(() => {
    if (!isAuthenticated) return;

    const fetchTicketCount = async () => {
      if (!canReadSupportTickets) return;
      try {
        const counts = await supportApi.counts();
        if (counts) setOpenTicketsCount(counts.driver.active + counts.user.active);
      } catch (e) {
        console.error("Failed to fetch support ticket count", e);
      }
    };
    refreshTicketCountRef.current = fetchTicketCount;

    const fetchPendingVerifications = async () => {
      if (!canReadTripVerifications) return;
      try {
        const { data: verifications } = await axiosIns.get("/api/trip-verification/pending", {
          silent: true,
        });
        if (verifications?.success) {
          setPendingVerificationsCount(verifications.data.length || 0);
        }
      } catch (e) {
        console.error("Failed to fetch pending verifications count", e);
      }
    };

    fetchTicketCount();
    fetchPendingVerifications();
  }, [isAuthenticated, canReadSupportTickets, canReadTripVerifications]);


  useEffect(() => {
    if (isAuthenticated && !currentUser) {
      dispatch(fetchCurrentUser());
    }
  }, [isAuthenticated, currentUser, dispatch]);
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  useEffect(() => {
    if (!socket) return;

    const handleDriverEvent = (data: DriverSocketEvent) => {
      if (
        data.eventType === "TRIP_VERIFICATION_APPROVED" ||
        data.eventType === "TRIP_VERIFICATION_REJECTED"
      ) {
        setPendingVerificationsCount((prev) => Math.max(0, prev - 1));
      }

      // Ignore SOS events as they are handled by SosMonitor component
      if (
        data.eventType === "SOS_TRIGGERED" ||
        data.eventType === "SOS_RESOLVED" ||
        data.eventType === "SOS_LOCATION_UPDATE"
      ) {
        return;
      }

      let title = "Driver Notification";
      if (data.eventType === "NEW_DRIVER") title = "New Driver Registered";
      else if (data.eventType === "DRIVER_PROFILE_COMPLETED") title = "Profile Completed";
      else if (data.eventType === "SUBSCRIPTION_ACTIVATED") title = "New Subscription";
      else if (data.eventType === "SUBSCRIPTION_RENEWED") title = "Subscription Renewed";

      if (!getPreferences().alertDriverActivity) return; // turned off in Settings
      notificationApi?.info({
        message: title,
        description: data.message,
        placement: "topRight",
        duration: 5,
      });
    };

    socket.on("driver_event", handleDriverEvent);

    // Support: keep the badge honest and toast new messages unless the inbox is already open.
    let countTimer: ReturnType<typeof setTimeout> | undefined;
    const refreshTicketCount = () => {
      clearTimeout(countTimer);
      countTimer = setTimeout(() => refreshTicketCountRef.current(), 800);
    };
    const onSupportMessage = (data: { message?: string; ticketId?: string; ticket_id?: string }) => {
      if (pathnameRef.current.startsWith("/support-tickets") || !getPreferences().alertSupport) return;
      notificationApi?.info({
        message: "New support message",
        description: data?.message,
        placement: "bottomRight",
        duration: 4,
        onClick: () => navigate(`/support-tickets?ticketId=${data?.ticketId ?? data?.ticket_id}`),
      });
    };
    socket.on("ADMIN_SUPPORT_MESSAGE_NOTIFICATION", onSupportMessage);
    socket.on("ADMIN_USER_SUPPORT_MESSAGE_NOTIFICATION", onSupportMessage);
    socket.on("ADMIN_SUPPORT_TICKET_UPDATED", refreshTicketCount);

    socket.on("ADMIN_TRIP_VERIFICATION_REQUESTED", () => {
      setPendingVerificationsCount((prev) => prev + 1);
    });

    socket.on("ADMIN_SUPPORT_TICKET_CLOSED", refreshTicketCount);
    socket.on("ADMIN_USER_SUPPORT_TICKET_CLOSED", refreshTicketCount);

    const onNewTicket = (who: "driver" | "rider") => (newTicket: { id?: string; subject?: string }) => {
      refreshTicketCount();
      if (!getPreferences().alertSupport) return;
      notificationApi?.info({
        message: who === "driver" ? "Driver needs support" : "Rider needs support",
        description: newTicket?.subject || `A ${who} asked to talk to an agent.`,
        placement: "topRight",
        duration: 5,
        onClick: () => navigate(`/support-tickets?ticketId=${newTicket?.id}`),
      });
    };
    const onDriverTicket = onNewTicket("driver");
    const onRiderTicket = onNewTicket("rider");
    socket.on("ADMIN_SUPPORT_TICKET_ALERT", onDriverTicket);
    socket.on("ADMIN_SUPPORT_USER_TICKET_ALERT", onRiderTicket);

    socket.on("ADMIN_NEW_VIDEO_KYC_REQUEST", (kycData: IncomingKycCallItem) => {
      logger.info("📹 [Socket] Incoming Video KYC Request:", kycData);
      dispatch(fetchDrivers());
      if (kycData?.sessionId) {
        setIncomingKycCalls((prev) => {
          const nextItem: IncomingKycCallItem = {
            ...kycData,
            callDirection: "DRIVER_TO_ADMIN",
            receivedAtMs: Date.now(),
          };
          const filtered = prev.filter((item) => item.sessionId !== kycData.sessionId);
          return [nextItem, ...filtered];
        });
      }
    });

    const removeIncomingCall = (sessionId?: string) => {
      if (!sessionId) return;
      setIncomingKycCalls((prev) => prev.filter((item) => item.sessionId !== sessionId));
    };

    socket.on("ADMIN_VIDEO_KYC_CANCELLED", (data: KycCallEvent) => {
      dispatch(fetchDrivers());
      removeIncomingCall(data?.sessionId);
      if (data?.action !== "HANGUP" && data?.action !== "TIMEOUT") {
        notificationApi?.warning({
          message: "Video KYC Cancelled",
          description: "Driver cancelled the video verification request.",
          placement: "topRight",
          duration: 4,
        });
      }
    });

    socket.on("VIDEO_KYC_CALL_ACCEPTED", (data: KycCallEvent) => {
      removeIncomingCall(data?.sessionId);
      dispatch(fetchDrivers());
    });

    socket.on("VIDEO_KYC_CALL_TIMEOUT", (data: KycCallEvent) => {
      removeIncomingCall(data?.sessionId);
      dispatch(fetchDrivers());
    });

    return () => {
      socket.off("driver_event", handleDriverEvent);
      clearTimeout(countTimer);
      socket.off("ADMIN_SUPPORT_MESSAGE_NOTIFICATION", onSupportMessage);
      socket.off("ADMIN_USER_SUPPORT_MESSAGE_NOTIFICATION", onSupportMessage);
      socket.off("ADMIN_SUPPORT_TICKET_UPDATED", refreshTicketCount);
      socket.off("ADMIN_TRIP_VERIFICATION_REQUESTED");
      // Named handlers: a bare off() here would also strip the Support page's own listeners.
      socket.off("ADMIN_SUPPORT_TICKET_CLOSED", refreshTicketCount);
      socket.off("ADMIN_USER_SUPPORT_TICKET_CLOSED", refreshTicketCount);
      socket.off("ADMIN_SUPPORT_TICKET_ALERT", onDriverTicket);
      socket.off("ADMIN_SUPPORT_USER_TICKET_ALERT", onRiderTicket);
      socket.off("ADMIN_NEW_VIDEO_KYC_REQUEST");
      socket.off("ADMIN_VIDEO_KYC_CANCELLED");
      socket.off("VIDEO_KYC_CALL_ACCEPTED");
      socket.off("VIDEO_KYC_CALL_TIMEOUT");
    };
  }, [socket]);

  const handleNewTrip = useCallback(
    (newTrip: NewTripAlert) => {
      logger.info("New trip received", newTrip);

      const key = `trip-${newTrip.id}`; // unique key per notification

      notification.info({
        key,
        message: (
          <span style={{ fontWeight: 600, fontSize: 14 }}>
            🚗 New Trip Requested — #{newTrip.id}
          </span>
        ),
        description: (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
            {/* Pickup */}
            <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
              <EnvironmentOutlined style={{ color: "#22c55e", marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 11, color: "#888", fontWeight: 500 }}>PICKUP</div>
                <div style={{ fontSize: 13, color: "#000" }}>
                  {placeText(newTrip.pickupLocation)}
                </div>
              </div>
            </div>

            {/* Dropoff */}
            <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
              <EnvironmentOutlined style={{ color: "#ef4444", marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 11, color: "#888", fontWeight: 500 }}>DROP-OFF</div>
                <div style={{ fontSize: 13, color: "#000" }}>
                  {placeText(newTrip.dropoffLocation)}
                </div>
              </div>
            </div>

            {/* CTA */}
            <div
              onClick={() => {
                notification.destroy(key); // close this notification
                navigate(`/TripDetails?selected=${newTrip.id}`); // ✅ redirect with trip selected
              }}
              style={{
                marginTop: 6,
                cursor: "pointer",
                color: "#3b82f6",
                fontWeight: 600,
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              View Trip Details <ArrowRightOutlined />
            </div>
          </div>
        ),
        placement: "topRight",
        duration: 8, // stays longer so admin can read it
        style: {
          background: "#fff",
          border: "1px solid #ccc",
          borderRadius: 10,
        },
      });
    },
    [navigate],
  );

  useAdminTripAlert(handleNewTrip);

  const handleNewUser = useCallback(
    (newUser: NewUserAlert) => {
      logger.info("New user registered", newUser);

      const key = `user-${newUser.id || Date.now()}`;

      notification.success({
        key,
        message: <span style={{ fontWeight: 600, fontSize: 14 }}>👤 New User Registered!</span>,
        description: (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
            {/* User Detail */}
            <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
              <UserOutlined style={{ color: "#3b82f6", marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 13, color: "#000", fontWeight: 500 }}>
                  {newUser.full_name || newUser.fullName || "Unknown User"}
                </div>
                <div style={{ fontSize: 11, color: "#888" }}>
                  {newUser.phone_number || newUser.phoneNumber || "N/A"}
                </div>
              </div>
            </div>

            {/* CTA */}
            <div
              onClick={() => {
                notification.destroy(key);
                navigate(`/customers`);
              }}
              style={{
                marginTop: 6,
                cursor: "pointer",
                color: "#3b82f6",
                fontWeight: 600,
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              Manage Users <ArrowRightOutlined />
            </div>
          </div>
        ),
        placement: "topRight",
        duration: 8,
        style: {
          background: "#fff",
          border: "1px solid #ccc",
          borderRadius: 10,
        },
      });
    },
    [navigate],
  );

  useUserAlert(handleNewUser);

  const handleNewVerification = useCallback(
    (data: VerificationAlert) => {
      logger.info("New trip verification requested", data);

      const key = `verify-${data.tripId || Date.now()}`;

      notification.warning({
        key,
        message: (
          <span style={{ fontWeight: 600, fontSize: 14 }}>
            📸 Action Required: Trip Verification
          </span>
        ),
        description: (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
              <CheckCircleOutlined style={{ color: "#fa8c16", marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 13, color: "#000", fontWeight: 500 }}>
                  Trip #{data.tripId || "Unknown"} requires photo verification.
                </div>
                <div style={{ fontSize: 11, color: "#888" }}>
                  Driver #{data.driverId || "N/A"} is waiting to start.
                </div>
              </div>
            </div>

            {/* CTA */}
            <div
              onClick={() => {
                notification.destroy(key);
                navigate(`/trip-verifications`);
              }}
              style={{
                marginTop: 6,
                cursor: "pointer",
                color: "#3b82f6",
                fontWeight: 600,
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              Review Photos <ArrowRightOutlined />
            </div>
          </div>
        ),
        placement: "topRight",
        duration: 0, // Keep open until action taken
        style: {
          background: "#fff",
          border: "1px solid #fa8c16",
          borderRadius: 10,
        },
      });
    },
    [navigate],
  );

  useTripVerificationAlert(handleNewVerification);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const showDrawer = () => {
    setDrawerVisible(true);
  };

  useEffect(() => {
    if (!loading && !isAuthenticated && location.pathname !== "/login") {
      navigate("/login");
    }
  }, [isAuthenticated, loading, location, navigate]);

  const onCloseDrawer = () => {
    setDrawerVisible(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > 50;
    if (isLeftSwipe) {
      onCloseDrawer();
    }
  };

  const activeGroupLabel = TOP_LEVEL_GROUPS.find((g) => g.key === activeTopGroup)?.label;
  const selectedMenuKeys = location.pathname.startsWith("/PricingAndFareRules")
    ? ["/PricingAndFareRules"]
    : location.pathname === "/driver-applications" && location.search.includes("view=video_kyc")
      ? ["/driver-video-kyc"]
      : location.pathname.startsWith("/drivers/")
        ? ["/drivers"]
        : location.pathname.startsWith("/riders/")
          ? ["/customers"]
          : [location.pathname];
  const roleLabel = role === "super_admin" ? "Super admin" : "Admin";
  const handleLogout = async () => {
    await dispatch(logoutAsync());
    navigate("/login");
  };

  // Sidebar items are derived from the module registry — one place to add a page.
  const menuItems = React.useMemo<MenuProps["items"]>(
    () =>
      MODULE_REGISTRY.filter(
        (entry) => entry.topGroup === activeTopGroup && entry.menu && hasModuleAccess(currentUser, entry.rbacModule),
      ).map((entry) => entry.menu!),
    [currentUser, activeTopGroup],
  );
  return (
    <ConfigProvider
      theme={{
        algorithm: isDarkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: isDarkMode ? "#60a5fa" : "#2563eb",
          colorLink: isDarkMode ? "#93c5fd" : "#2563eb",
          colorSuccess: "#059669",
          colorWarning: "#d97706",
          colorError: "#e11d48",
          borderRadius: 8,
          borderRadiusLG: 12,
          colorBgLayout: isDarkMode ? "#0b1120" : "#f6f7f9",
          colorBgContainer: isDarkMode ? "#111827" : "#ffffff",
          colorBgElevated: isDarkMode ? "#161f30" : "#ffffff",
          colorBorder: isDarkMode ? "#1f2937" : "#e2e5ea",
          colorBorderSecondary: isDarkMode ? "#1a2333" : "#eef0f3",
          controlHeight: 34,
          fontFamily:
            "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        },
        components: {
          Layout: {
            siderBg: "transparent",
            bodyBg: isDarkMode ? "#0b1120" : "#f6f7f9",
            headerBg: isDarkMode ? "#111827" : "#ffffff",
          },
          Menu: {
            itemBg: "transparent",
            itemSelectedBg: isDarkMode ? "rgba(96,165,250,0.16)" : "#eff6ff",
            itemSelectedColor: isDarkMode ? "#bfdbfe" : "#1d4ed8",
            itemColor: isDarkMode ? "#9ca3af" : "#4b5563",
            itemHoverColor: isDarkMode ? "#f3f4f6" : "#111827",
            itemHoverBg: isDarkMode ? "rgba(255,255,255,0.04)" : "#f3f4f6",
            itemBorderRadius: 8,
            itemMarginInline: 10,
            iconSize: 16,
            itemHeight: 36,
            horizontalItemSelectedColor: isDarkMode ? "#bfdbfe" : "#1d4ed8",
            horizontalItemHoverColor: isDarkMode ? "#f3f4f6" : "#111827",
            activeBarHeight: 2,
          },
          Typography: {
            titleMarginBottom: 0,
            titleMarginTop: 0,
          },
          Segmented: {
            trackBg: isDarkMode ? "#0b1120" : "#f1f3f5",
            itemColor: isDarkMode ? "#9ca3af" : "#4b5563",
            itemSelectedColor: isDarkMode ? "#f9fafb" : "#111827",
            itemSelectedBg: isDarkMode ? "#273244" : "#ffffff",
          },
          Card: {
            borderRadiusLG: 12,
          },
          Modal: {
            borderRadiusLG: 14,
          },
          Table: {
            headerBg: isDarkMode ? "#0f1729" : "#f9fafb",
            headerColor: isDarkMode ? "#8b95a7" : "#6b7280",
            rowHoverBg: isDarkMode ? "#162033" : "#f8f9fc",
            borderColor: isDarkMode ? "#1a2333" : "#f1f3f5",
          },
        },
      }}
    >
      <AntdApp>
        <AntdStaticHolder />
        <Layout hasSider={!isMobile && isAuthenticated && location.pathname !== "/login"}>
          {!isMobile && isAuthenticated && location.pathname !== "/login" && (
            <Sider
              style={siderStyle}
              className="bg-white dark:bg-gray-900"
              collapsed={collapsed}
              collapsedWidth={72}
              width={248}
            >
              <div className="flex flex-col h-full bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800">
                <div className="flex-shrink-0">
                  <Logo collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} isDarkMode={isDarkMode} />
                </div>

                <nav aria-label={activeGroupLabel || "Section"} className="flex-grow overflow-y-auto overflow-x-hidden pt-3 pb-6 custom-scrollbar">
                  {!collapsed && activeGroupLabel && (
                    <p className="m-0 px-5 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-gray-400 dark:text-gray-500">
                      {activeGroupLabel}
                    </p>
                  )}
                  <Menu
                    mode="inline"
                    inlineIndent={14}
                    style={{ borderRight: 0 }}
                    selectedKeys={selectedMenuKeys}
                    items={menuItems}
                    className="vd-side-menu"
                  />
                </nav>
              </div>
            </Sider>
          )}

          <Layout
            style={{
              marginLeft:
                isMobile || !isAuthenticated || location.pathname === "/login"
                  ? 0
                  : collapsed
                    ? 72
                    : 248,
              transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
            }}
            className="bg-[#f6f7f9] dark:bg-[#0b1120]"
          >
            {isAuthenticated && location.pathname !== "/login" && (
              <Header
                style={{
                  padding: isMobile ? "0 12px" : "0 20px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  position: isMobile ? "fixed" : "static",
                  top: 0,
                  left: 0,
                  right: 0,
                  zIndex: 1000,
                  height: isMobile ? 56 : 64,
                }}
                className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800"
              >
                <div className="flex-1 flex items-center h-full">
                  {isMobile && (
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        aria-label="Open menu"
                        onClick={showDrawer}
                        className="w-9 h-9 rounded-lg flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        <MenuIcon size={20} />
                      </button>
                      <img src={isDarkMode ? logoLight : logoDark} alt="T2Drive" className="w-7 h-7 object-contain" />
                      {activeGroupLabel && (
                        <span className="text-[14px] font-semibold text-gray-900 dark:text-gray-50 truncate">{activeGroupLabel}</span>
                      )}
                    </div>
                  )}

                  {!isMobile && (
                    <nav aria-label="Modules" className="flex items-center gap-1 h-full overflow-x-auto no-scrollbar">
                      {TOP_LEVEL_GROUPS.map((group) => {
                        const active = activeTopGroup === group.key;
                        return (
                          <button
                            key={group.key}
                            type="button"
                            aria-current={active ? "page" : undefined}
                            onClick={() => navigate(group.defaultPath)}
                            className={`relative h-9 px-3 rounded-lg flex items-center gap-2 border-0 cursor-pointer whitespace-nowrap text-[13px] transition-colors ${
                              active
                                ? "bg-brand-50 text-brand-700 font-semibold dark:bg-brand-500/15 dark:text-brand-200"
                                : "bg-transparent text-gray-600 font-medium hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
                            }`}
                          >
                            <span className={active ? "text-brand-600 dark:text-brand-300" : "text-gray-400 dark:text-gray-500"}>
                              {TOP_GROUP_ICONS[group.key]}
                            </span>
                            {group.label}
                          </button>
                        );
                      })}
                    </nav>
                  )}
                </div>

                <div className="flex items-center gap-2 pl-3 shrink-0">
                  {!isMobile && (
                    <div className="flex items-center gap-0.5">
                      <HeaderIconButton
                        label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
                        onClick={toggleTheme}
                        icon={isDarkMode ? <Sun size={18} strokeWidth={2} /> : <Moon size={18} strokeWidth={2} />}
                      />
                      {canReadDrivers && (
                        <HeaderIconButton
                          label="Driver applications"
                          onClick={() => navigate("/driver-applications")}
                          icon={<UserPlus size={18} strokeWidth={2} />}
                          count={awaitingCount}
                          countClassName="bg-brand-600"
                        />
                      )}
                      {canReadTripVerifications && (
                        <HeaderIconButton
                          label="Trip verifications"
                          onClick={() => navigate("/trip-verifications")}
                          icon={<ShieldCheck size={18} strokeWidth={2} />}
                          count={pendingVerificationsCount}
                          countClassName="bg-amber-500"
                        />
                      )}
                      {canReadSupportTickets && (
                        <HeaderIconButton
                          label="Open support tickets"
                          onClick={() => navigate("/support-tickets")}
                          icon={<Headphones size={18} strokeWidth={2} />}
                          count={openTicketsCount}
                          countClassName="bg-rose-500"
                        />
                      )}
                    </div>
                  )}

                  {!isMobile && <span aria-hidden className="w-px h-6 bg-gray-200 dark:bg-gray-800 ml-1" />}
                  {!isMobile && (
                    <Dropdown
                      menu={{
                        items: [
                          {
                            key: "profile",
                            label: <span className="text-[14px]">Profile</span>,
                            icon: <UserOutlined className="text-[16px]" />,
                            onClick: () => navigate("/profile"),
                          },
                          {
                            key: "settings",
                            label: <span className="text-[14px]">Settings</span>,
                            icon: <SettingOutlined className="text-[16px]" />,
                            onClick: () => navigate("/settings"),
                          },
                          {
                            type: "divider",
                          },
                          {
                            key: "logout",
                            label: <span className="text-[14px]">Logout</span>,
                            icon: <LogoutOutlined className="text-[16px]" />,
                            danger: true,
                            onClick: handleLogout,
                          },
                        ],
                      }}
                      trigger={["click"]}
                      placement="bottomRight"
                    >
                      <button
                        type="button"
                        aria-label="Account menu"
                        className="flex items-center gap-2.5 cursor-pointer border-0 bg-transparent ml-2 pl-1.5 pr-2 py-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                      >
                        <Avatar size={32} className="!bg-brand-600 !text-white dark:!bg-brand-500 !text-[12px] !font-semibold">
                          {initialsOf(currentUser?.name)}
                        </Avatar>
                        <span className="hidden lg:flex flex-col text-left max-w-[160px]">
                          <span className="font-semibold text-[13px] text-gray-900 dark:text-gray-50 leading-tight truncate">
                            {currentUser?.name || "Admin"}
                          </span>
                          <span className="text-[11px] text-gray-500 dark:text-gray-400 leading-tight mt-[1px]">{roleLabel}</span>
                        </span>
                        <ChevronDown size={14} className="text-gray-400" />
                      </button>
                    </Dropdown>
                  )}

                  {isMobile && (
                    <HeaderIconButton
                      label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
                      onClick={toggleTheme}
                      icon={isDarkMode ? <Sun size={18} strokeWidth={2} /> : <Moon size={18} strokeWidth={2} />}
                    />
                  )}
                </div>
              </Header>
            )}
            <Content>
              <div
                className={`w-full bg-[#f6f7f9] dark:bg-[#0b1120] overflow-y-auto ${isAuthenticated && location.pathname !== "/login"
                    ? isMobile
                      ? "pt-14 h-[100dvh]"
                      : "h-[calc(100dvh-64px)]"
                    : "h-[100dvh]"
                  }`}
              >
                <Outlet />
              </div>
            </Content>
          </Layout>

          {isAuthenticated && (
            <Drawer
              placement="left"
              closable={false}
              onClose={onCloseDrawer}
              open={drawerVisible}
              width={280}
              styles={{ body: { padding: 0 }, header: { display: "none" } }}
              className="vd-nav-drawer"
            >
              <div
                className="flex flex-col h-full bg-white dark:bg-gray-900"
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
              >
                <div className="flex items-center justify-between gap-2 h-14 px-4 border-b border-gray-200 dark:border-gray-800 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img src={isDarkMode ? logoLight : logoDark} alt="" className="w-8 h-8 object-contain" />
                    <span className="flex flex-col min-w-0">
                      <span className="font-bold text-[15px] leading-tight text-gray-900 dark:text-gray-50">T2Drive</span>
                      <span className="text-[11px] leading-tight text-gray-500 dark:text-gray-400">Admin console</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close menu"
                    onClick={onCloseDrawer}
                    className="w-8 h-8 rounded-lg flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="px-3 pt-3 pb-2 shrink-0">
                  <div className="grid grid-cols-2 gap-1.5">
                    {TOP_LEVEL_GROUPS.map((group) => {
                      const active = activeTopGroup === group.key;
                      return (
                        <button
                          key={group.key}
                          type="button"
                          onClick={() => {
                            navigate(group.defaultPath);
                            onCloseDrawer();
                          }}
                          className={`flex items-center gap-2 px-2.5 h-9 rounded-lg border-0 cursor-pointer text-[12.5px] text-left transition-colors ${
                            active
                              ? "bg-brand-50 text-brand-700 font-semibold dark:bg-brand-500/15 dark:text-brand-200"
                              : "bg-gray-50 text-gray-700 font-medium hover:bg-gray-100 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10"
                          }`}
                        >
                          <span className={active ? "text-brand-600 dark:text-brand-300" : "text-gray-400"}>{TOP_GROUP_ICONS[group.key]}</span>
                          <span className="truncate">{group.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <nav className="flex-1 overflow-y-auto pt-2 pb-4 border-t border-gray-100 dark:border-gray-800 custom-scrollbar">
                  {activeGroupLabel && (
                    <p className="m-0 px-5 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-gray-400 dark:text-gray-500">
                      {activeGroupLabel}
                    </p>
                  )}
                  <Menu
                    mode="inline"
                    inlineIndent={14}
                    style={{ borderRight: 0 }}
                    selectedKeys={selectedMenuKeys}
                    items={menuItems}
                    className="vd-side-menu"
                    onClick={onCloseDrawer}
                  />
                </nav>

                <div className="shrink-0 border-t border-gray-200 dark:border-gray-800 p-3">
                  <div className="flex items-center gap-3 px-1">
                    <Avatar size={36} className="!bg-brand-600 !text-white dark:!bg-brand-500 !text-[12px] !font-semibold shrink-0">
                      {initialsOf(currentUser?.name)}
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{currentUser?.name || "Admin"}</p>
                      <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400 truncate">{currentUser?.email || roleLabel}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 mt-3">
                    <Button size="small" icon={<UserOutlined />} onClick={() => { navigate("/profile"); onCloseDrawer(); }}>Profile</Button>
                    <Button size="small" icon={<SettingOutlined />} onClick={() => { navigate("/settings"); onCloseDrawer(); }}>Settings</Button>
                    <Button size="small" danger icon={<LogoutOutlined />} onClick={handleLogout}>Logout</Button>
                  </div>
                </div>
              </div>
            </Drawer>
          )}

          {/* SOS Monitor — only for users who can access SOS (gated under drivers) */}
          {isAuthenticated && canReadDrivers && <SosMonitor />}

          {/* Global Top Big Incoming / Active Video KYC Call Banner */}
          {isAuthenticated && canReadDrivers && (
            <VideoKycCallBanner
              incomingCalls={incomingKycCalls}
              activeSession={activeKycSession}
              isModalOpen={videoKycModalOpen}
              onAcceptIncoming={(call) => {
                setIncomingKycCalls((prev) =>
                  prev.filter((item) => item.sessionId !== call.sessionId)
                );
                setActiveKycSession({ ...call, callDirection: "DRIVER_TO_ADMIN" });
                setVideoKycModalOpen(true);
              }}
              onDismissIncoming={(sessionId) => {
                setIncomingKycCalls((prev) =>
                  prev.filter((item) => item.sessionId !== sessionId)
                );
              }}
              onOpenQueue={() => navigate("/driver-applications?view=video_kyc")}
              onRestoreActiveCall={() => setVideoKycModalOpen(true)}
            />
          )}

          {/* Live Video KYC Verification Modal */}
          {isAuthenticated && videoKycModalOpen && activeKycSession && (
            <VideoKycModal
              open={videoKycModalOpen}
              sessionData={activeKycSession}
              onClose={() => {
                setVideoKycModalOpen(false);
                setActiveKycSession(null);
              }}
              onSessionComplete={() => {
                setVideoKycModalOpen(false);
                setActiveKycSession(null);
                dispatch(fetchDrivers());
              }}
              onRequestSchedule={() => {
                navigate("/driver-applications?view=video_kyc");
              }}
            />
          )}
        </Layout>
      </AntdApp>
    </ConfigProvider>
  );
};

const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: buildModuleRoutes(),
  },
  {
    path: "/login",
    element: (
      <Suspense fallback={<RouteLoadingFallback />}>
        <Login />
      </Suspense>
    ),
  },
  {
    path: "/reset-password",
    element: (
      <Suspense fallback={<RouteLoadingFallback />}>
        <ResetPassword />
      </Suspense>
    ),
  },
  {
    path: "/signup",
    element: (
      <Suspense fallback={<RouteLoadingFallback />}>
        <SignUp />
      </Suspense>
    ),
  },
  {
    path: "/verify-email",
    element: (
      <Suspense fallback={<RouteLoadingFallback />}>
        <VerifyEmail />
      </Suspense>
    ),
  },
]);

const App = () => (
  <ErrorBoundary>
    <RouterProvider router={router} />
  </ErrorBoundary>
);
//comment added
export default App;
