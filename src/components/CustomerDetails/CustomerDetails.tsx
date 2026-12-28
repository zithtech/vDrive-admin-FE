import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Drawer } from "antd";
import type { Customer } from "../../pages/Customers";
import RiderProfileView from "../RiderProfile/RiderProfileView";
import { riderPath, type RiderProfileTab } from "../RiderProfile/profileUtils";

interface CustomerDetailsProps {
  customer: Customer | null;
  onClose: () => void;
  open: boolean;
}

/** Quick-look drawer on the riders list. The full profile lives at /riders/:id. */
const CustomerDetails: React.FC<CustomerDetailsProps> = ({ customer, onClose, open }) => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<RiderProfileTab>("overview");
  const id = customer?.id;

  useEffect(() => {
    if (open) setTab("overview");
  }, [open, id]);

  if (!customer) return null;

  return (
    <Drawer
      placement="right"
      width={720}
      onClose={onClose}
      open={open}
      closable={false}
      rootClassName="customer-details-drawer"
      styles={{ header: { display: "none" }, body: { padding: 0, display: "flex", flexDirection: "column", overflow: "hidden" } }}
    >
      <RiderProfileView
        key={customer.id}
        rider={customer}
        variant="drawer"
        tab={tab}
        onTabChange={setTab}
        onClose={onClose}
        onExpand={(to) => navigate(riderPath(customer, to ?? tab))}
        onDeleted={onClose}
      />
    </Drawer>
  );
};

export default CustomerDetails;
