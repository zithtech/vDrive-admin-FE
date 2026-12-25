import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button, Spin } from "antd";
import { RotateCw, UserRound } from "lucide-react";
import { getRider } from "../api/riderListApi";
import type { Customer } from "./Customers";
import { useAppSelector } from "../store/hooks";
import { EmptyState } from "../components/ui";
import RiderProfileView from "../components/RiderProfile/RiderProfileView";
import { isRiderProfileTab, riderName, type RiderProfileTab } from "../components/RiderProfile/profileUtils";

/** /riders/:id?tab=… : the full rider profile. :id is the UUID or the rider code (T2DU-…). */
const RiderProfile = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const listVersion = useAppSelector((s) => s.customers.listVersion);
  const [rider, setRider] = useState<Customer | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const loadedFor = useRef<string | null>(null);

  const rawTab = params.get("tab");
  const tab: RiderProfileTab = isRiderProfileTab(rawTab) ? rawTab : "overview";
  const setTab = (t: RiderProfileTab) => {
    const next = new URLSearchParams(params);
    if (t === "overview") next.delete("tab");
    else next.set("tab", t);
    setParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    const first = loadedFor.current !== id;
    if (first) setState("loading");
    try {
      const r = (await getRider(id)) as Customer | null;
      if (!r) {
        // Deleted while open, or never existed.
        setRider(null);
        setState("missing");
        return;
      }
      loadedFor.current = id;
      setRider(r);
      setState("ready");
    } catch {
      // A background refresh that fails keeps showing what we have.
      if (first) setState("error");
    }
  }, [id]);

  // First load, a different rider, or any status, note or delete made from this app.
  useEffect(() => {
    load();
  }, [load, listVersion]);

  useEffect(() => {
    if (rider) document.title = `${riderName(rider)} · Riders`;
  }, [rider]);

  const back = () => {
    // Back to the list the admin came from (keeps its filters), or the list itself on a direct visit.
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate("/customers");
  };

  if (state === "loading") {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Spin />
      </div>
    );
  }
  if (state !== "ready" || !rider) {
    return (
      <div className="p-6">
        <div className="vd-card">
          <EmptyState
            icon={<UserRound size={20} />}
            title={state === "missing" ? "Rider not found" : "Couldn't load this rider"}
            description={state === "missing" ? "The link may be old, or the account was deleted." : "Check your connection and try again."}
            action={
              <div className="flex gap-2 justify-center">
                <Button onClick={() => navigate("/customers")}>All riders</Button>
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
      <RiderProfileView
        key={rider.id}
        rider={rider}
        variant="page"
        tab={tab}
        onTabChange={setTab}
        onClose={back}
        onDeleted={() => navigate("/customers", { replace: true })}
      />
    </div>
  );
};

export default RiderProfile;
