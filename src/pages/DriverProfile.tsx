import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button, Spin } from "antd";
import { isAxiosError } from "axios";
import { RotateCw, UserRound } from "lucide-react";
import { getDriverProfile } from "../api/liveTrackingApi";
import type { Driver } from "../store/slices/driverSlice";
import { useAppSelector } from "../store/hooks";
import { EmptyState } from "../components/ui";
import DriverProfileView from "../components/DriverProfile/DriverProfileView";
import { fullNameOf, isProfileTab, type ProfileTab } from "../components/DriverProfile/profileUtils";

/** /drivers/:id?tab=… : the full driver profile. :id is the UUID or the T2D id. */
const DriverProfile = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const fleetVersion = useAppSelector((s) => s.drivers.fleetVersion);
  const [driver, setDriver] = useState<Driver | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const loadedFor = useRef<string | null>(null);

  const rawTab = params.get("tab");
  const tab: ProfileTab = isProfileTab(rawTab) ? rawTab : "overview";
  const setTab = (t: ProfileTab) => {
    const next = new URLSearchParams(params);
    if (t === "overview") next.delete("tab");
    else next.set("tab", t);
    setParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    const first = loadedFor.current !== id;
    if (first) setState("loading");
    try {
      const d = await getDriverProfile(id);
      if (!d) throw Object.assign(new Error("missing"), { missing: true });
      loadedFor.current = id;
      setDriver(d);
      setState("ready");
    } catch (err) {
      // A background refresh that fails keeps showing what we have.
      if (!first) return;
      const missing = (isAxiosError(err) && err.response?.status === 404) || (err as { missing?: boolean })?.missing;
      setState(missing ? "missing" : "error");
    }
  }, [id]);

  // First load, a different driver, or any status/profile/document change made from this app.
  useEffect(() => {
    load();
  }, [load, fleetVersion]);

  useEffect(() => {
    if (driver) document.title = `${fullNameOf(driver)} · Drivers`;
  }, [driver]);

  const back = () => {
    // Back to the list the admin came from (keeps its filters), or the list itself on a direct visit.
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate("/drivers");
  };

  if (state === "loading") {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Spin />
      </div>
    );
  }
  if (state !== "ready" || !driver) {
    return (
      <div className="p-6">
        <div className="vd-card">
          <EmptyState
            icon={<UserRound size={20} />}
            title={state === "missing" ? "Driver not found" : "Couldn't load this driver"}
            description={state === "missing" ? "The link may be old, or the driver was removed." : "Check your connection and try again."}
            action={
              <div className="flex gap-2 justify-center">
                <Button onClick={() => navigate("/drivers")}>All drivers</Button>
                {state === "error" && (
                  <Button type="primary" icon={<RotateCw size={14} />} onClick={load}>
                    Try again
                  </Button>
                )}
              </div>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[#f6f7f9] dark:bg-[#0b1120] pb-6">
      <DriverProfileView key={id} driver={driver} variant="page" tab={tab} onTabChange={setTab} onClose={back} />
    </div>
  );
};

export default DriverProfile;
