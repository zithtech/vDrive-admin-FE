import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Drawer } from "antd";
import { UserRound } from "lucide-react";
import type { Driver } from "../../store/slices/driverSlice";
import { EmptyState } from "../ui";
import DriverProfileView from "../DriverProfile/DriverProfileView";
import { driverIdOf, type ProfileTab } from "../DriverProfile/profileUtils";
import "./DriverDetails.css";

// Kept here for the many screens that import it from this path.
// eslint-disable-next-line react-refresh/only-export-components
export { getMediaUrl } from "../../utils/mediaUrl";

interface DriverDetailsProps {
  driver: Driver | null;
  onClose: () => void;
  open: boolean;
}

/** Quick-look drawer (Applications and other lists). The full profile lives at /drivers/:id. */
const DriverDetails: React.FC<DriverDetailsProps> = ({ driver, onClose, open }) => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<ProfileTab>("overview");
  const id = driverIdOf(driver);

  useEffect(() => {
    if (open) setTab("overview");
  }, [open, id]);

  return (
    <Drawer
      title={driver ? null : "Driver details"}
      placement="right"
      width={760}
      onClose={onClose}
      open={open}
      closable={!driver}
      destroyOnHidden
      className="driver-details-drawer"
      styles={driver ? { body: { padding: 0, display: "flex", flexDirection: "column", overflow: "hidden" } } : undefined}
    >
      {driver ? (
        <DriverProfileView
          driver={driver}
          variant="drawer"
          tab={tab}
          onTabChange={setTab}
          onClose={onClose}
          onExpand={id ? () => navigate(`/drivers/${encodeURIComponent(driver.t2driver || id)}?tab=${tab}`) : undefined}
        />
      ) : (
        <EmptyState
          icon={<UserRound size={20} />}
          title="Driver not found"
          description="We couldn't load this driver. Refresh the list and try again."
          action={<Button onClick={onClose}>Close</Button>}
        />
      )}
    </Drawer>
  );
};

export default DriverDetails;
