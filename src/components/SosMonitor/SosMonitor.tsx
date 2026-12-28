import React, { useEffect, useRef, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import {
  addSosAlert,
  updateSosLocation,
  resolveSosAlert,
  setSosAlerts,
  updateSosHandling,
} from "../../store/slices/sosSlice";
import { useSocket } from "../../hooks/useSocket";
import { useHasPermission } from "../../hooks/usePermission";
import { ChevronRight, Minus } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import * as sosApi from "../../api/sosApi";
import { messageApi } from "../../utilities/antdStaticHolder";

const SosMonitor: React.FC = () => {
  const dispatch = useAppDispatch();
  const { activeAlerts } = useAppSelector((state) => state.sos);
  const { socket } = useSocket();
  const [collapsed, setCollapsed] = useState(false);
  const currentUserId = useAppSelector((state) => state.auth.currentUser?.id);
  // Refs so the socket handler sees fresh values without re-subscribing.
  const activeAlertsRef = useRef(activeAlerts);
  const currentUserIdRef = useRef(currentUserId);
  activeAlertsRef.current = activeAlerts;
  currentUserIdRef.current = currentUserId;
  const location = useLocation();
  const navigate = useNavigate();

  // SOS is gated under `drivers` on the backend — don't poll /sos/active (or show the
  // monitor) for users who can't access it, instead of letting the call 403.
  const canViewSos = useHasPermission("drivers", "read");

  useEffect(() => {
    if (!canViewSos) return;
    const fetchActiveSos = async () => {
      try {
        const response = await sosApi.getActiveSos();
        if (response.success && Array.isArray(response.data)) {
          // Format data to match SosAlert interface if needed
          const alerts = response.data.map((item: any) => ({
            sos_id: item.id || item.sos_id,
            user_id: item.user_id,
            driver_id: item.user_type === 'driver' ? item.user_id : (item.trip?.driver_details?.id || null),
            user_type: item.user_type,
            trip_id: item.trip_id,
            status: "ACTIVE" as const,
            created_at: item.created_at,
            latitude: item.latitude,
            longitude: item.longitude,
            name: item.user?.full_name,
            driver_name: item.user?.full_name || item.driver?.full_name,
            phone: item.user?.phone_number,
            alt_phone: item.user?.alternate_contact,
            email: item.user?.email,
            profile_pic: item.user?.profile_pic_url || item.user?.profile_url,
            pickup_address: item.trip?.pickup_address,
            drop_address: item.trip?.drop_address,
            trip_status: item.trip?.status,
            trip_details: item.trip || undefined,
            user_info: item.user || undefined,
            trusted_contacts: item.trusted_contacts || [],
            acknowledged_by: item.acknowledged_by || null,
            acknowledged_by_name: item.acknowledged_by_name || null,
            acknowledged_at: item.acknowledged_at || null,
          }));
          dispatch(setSosAlerts(alerts));
        }
      } catch (error) {
        console.error("Failed to fetch active SOS alerts:", error);
      }
    };

    fetchActiveSos();
  }, [dispatch, canViewSos]);

  useEffect(() => {
    if (!socket) return;

    const handleDriverEvent = (data: any) => {
      console.log("SOS TRIGGERED", data);
      if (data.eventType === "SOS_TRIGGERED") {
        console.log("SOS TRIGGERED", data.data);
        dispatch(
          addSosAlert({
            sos_id: data.data.id || data.data.sos_id,
            user_id: data.data.user_id,
            driver_id: data.data.user_type === 'driver' ? data.data.user_id : (data.data.trip?.driver_details?.id || null),
            user_type: data.data.user_type,
            trip_id: data.data.trip_id,
            status: "ACTIVE",
            created_at: data.data.created_at,
            latitude: data.data.latitude || 0,
            longitude: data.data.longitude || 0,
            // Enriched data
            name: data.data.user?.full_name,
            phone: data.data.user?.phone_number,
            alt_phone: data.data.user?.alternate_contact,
            email: data.data.user?.email,
            profile_pic: data.data.user?.profile_pic_url || data.data.user?.profile_url,
            pickup_address: data.data.trip?.pickup_address,
            drop_address: data.data.trip?.drop_address,
            trip_status: data.data.trip?.status,
            trip_details: data.data.trip || undefined,
            user_info: data.data.user || undefined,
            trusted_contacts: data.data.trusted_contacts || [],
            acknowledged_by: data.data.acknowledged_by || null,
            acknowledged_by_name: data.data.acknowledged_by_name || null,
            acknowledged_at: data.data.acknowledged_at || null,
          }),
        );
      } else if (data.eventType === "SOS_RESOLVED") {
        const resolved = activeAlertsRef.current.find((a) => a.sos_id === data.data.sos_id);
        dispatch(resolveSosAlert(data.data.sos_id));
        // Let other admins know someone closed it (the resolver already got their own toast).
        if (data.data.resolved_by && data.data.resolved_by !== currentUserIdRef.current) {
          const who =
            data.data.resolved_by_type === "admin"
              ? data.data.resolved_by_name || "Another admin"
              : data.data.resolved_by_type === "driver"
                ? "The driver"
                : "The rider";
          messageApi?.info(`${who} resolved the SOS${resolved?.name ? ` from ${resolved.name}` : ""}`);
        }
      } else if (data.eventType === "SOS_UPDATED") {
        dispatch(updateSosHandling(data.data));
      } else if (data.eventType === "SOS_LOCATION_UPDATE") {
        dispatch(
          updateSosLocation({
            sos_id: data.data.sos_id,
            latitude: data.data.latitude,
            longitude: data.data.longitude,
          }),
        );
      }
    };

    const handleSosLocationUpdate = (data: any) => {
      dispatch(updateSosLocation(data));
    };

    socket.on("driver_event", handleDriverEvent);
    socket.on("sos_location_update", handleSosLocationUpdate);

    return () => {
      socket.off("driver_event", handleDriverEvent);
      socket.off("sos_location_update", handleSosLocationUpdate);
    };
  }, [socket, dispatch]);

  if (location.pathname === '/sos-handle') {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-[1000] w-[320px] max-w-[calc(100vw-2.5rem)]">
      {activeAlerts.length > 0 &&
        (collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="ml-auto flex items-center gap-2 h-10 pl-3 pr-4 rounded-full border-0 cursor-pointer bg-rose-600 text-white text-[13px] font-semibold shadow-lg shadow-rose-600/30 hover:bg-rose-700"
          >
            <span className="relative flex w-2.5 h-2.5">
              <span className="absolute inline-flex w-full h-full rounded-full bg-white opacity-70 animate-ping" />
              <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-white" />
            </span>
            {activeAlerts.length} active SOS
          </button>
        ) : (
          <div role="alert" className="rounded-xl overflow-hidden bg-white dark:bg-gray-900 border border-rose-200 dark:border-rose-500/30 shadow-xl shadow-rose-900/10">
            <div className="flex items-center gap-2 px-3.5 py-2.5 bg-rose-600 text-white">
              <span className="relative flex w-2.5 h-2.5">
                <span className="absolute inline-flex w-full h-full rounded-full bg-white opacity-70 animate-ping" />
                <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-white" />
              </span>
              <span className="text-[13px] font-semibold flex-1">
                {activeAlerts.length} active SOS alert{activeAlerts.length === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Minimise"
                className="w-6 h-6 flex items-center justify-center rounded-md border-0 bg-transparent text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <Minus size={15} />
              </button>
            </div>
            <ul className="m-0 p-1.5 list-none max-h-[240px] overflow-y-auto">
              {activeAlerts.map((item) => (
                <li key={item.sos_id}>
                  <button
                    type="button"
                    onClick={() => navigate("/sos-handle", { state: { selectedSosId: item.sos_id } })}
                    className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg border-0 bg-transparent cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">
                        {item.name || item.driver_name || "Unknown"}
                      </span>
                      <span className="block text-[12px] text-gray-500 dark:text-gray-400">
                        {item.user_type?.toLowerCase() === "driver" ? "Driver" : "Rider"} · raised{" "}
                        {new Date(item.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                      </span>
                    </span>
                    <span className="text-[12px] font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-0.5">
                      Respond <ChevronRight size={14} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}

    </div>
  );
};

export default SosMonitor;
