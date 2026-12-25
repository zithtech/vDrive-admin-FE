import { useState, type ReactNode } from "react";
import { Button } from "antd";
import dayjs from "dayjs";
import { Pencil } from "lucide-react";
import type { Driver } from "../../../store/slices/driverSlice";
import OnboardingStageStepper from "../../DriverApplications/OnboardingStageStepper";
import { Badge, Field, SectionCard } from "../../ui";
import { capitalize } from "../../../utilities/capitalize";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { getSignupSourceBadge } from "../../../utils/driverSource";
import { useHasPermission } from "../../../hooks/usePermission";
import EditDriverProfileModal from "../EditDriverProfileModal";
import LiveLocationCard from "../LiveLocationCard";
import TodaySummaryCard from "../TodaySummaryCard";
import { driverIdOf, formatDate, fullNameOf } from "../profileUtils";

interface Props {
  driver: Driver;
  /** Full page only: today's numbers and a small live map above the details. */
  showLive?: boolean;
  /** Rendered under the onboarding stepper (the compliance card). */
  top?: ReactNode;
}

const OverviewTab = ({ driver, showLive = false, top }: Props) => {
  const canUpdateDriver = useHasPermission("drivers", "update");
  const [editOpen, setEditOpen] = useState(false);
  const id = driverIdOf(driver);

  const addressText = [driver.address?.street, driver.address?.city, driver.address?.state]
    .filter(Boolean)
    .join(", ")
    .concat(driver.address?.pincode ? ` – ${driver.address.pincode}` : "");
  const sourceBadge = getSignupSourceBadge(driver.signup_source);
  const insuranceExpired = driver.vehicle?.insurance_expiry ? dayjs(driver.vehicle.insurance_expiry).isBefore(dayjs()) : false;

  const details = (
    <div className="space-y-4">
      <SectionCard
        title="Personal details"
        action={
          canUpdateDriver && (
            <Button size="small" icon={<Pencil size={13} />} onClick={() => setEditOpen(true)}>
              Edit
            </Button>
          )
        }
      >
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
          <Field label="Full name" value={fullNameOf(driver)} />
          <Field label="Membership" value={capitalize(driver.role || "normal")} />
          <Field label="Phone" value={driver.phone_number} />
          <Field label="Alternate phone" value={driver.alternate_contact} />
          <Field label="Email" value={driver.email} />
          <Field label="Gender" value={driver.gender ? capitalize(driver.gender) : undefined} />
          <Field label="Date of birth" value={formatDate(driver.dob || driver.date_of_birth)} />
          <Field label="Language" value={driver.language ? capitalize(driver.language) : undefined} />
          <Field label="Address" value={addressText || undefined} className="col-span-2" />
        </dl>
      </SectionCard>

      <SectionCard title="Vehicle">
        {driver.vehicle ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
            <Field
              label="Registration number"
              value={driver.vehicle.vehicle_number && <span className="font-mono tracking-wide">{driver.vehicle.vehicle_number}</span>}
            />
            <Field label="Model" value={driver.vehicle.vehicle_model} />
            <Field label="Type" value={driver.vehicle.vehicle_type ? capitalize(driver.vehicle.vehicle_type) : undefined} />
            <Field label="Fuel" value={driver.vehicle.fuel_type ? capitalize(driver.vehicle.fuel_type) : undefined} />
            <Field label="Registered on" value={formatDate(driver.vehicle.registration_date)} />
            <Field
              label="Insurance expiry"
              value={
                driver.vehicle.insurance_expiry && (
                  <span className="inline-flex items-center gap-2">
                    {formatDate(driver.vehicle.insurance_expiry)}
                    {insuranceExpired && <Badge tone="red">Expired</Badge>}
                  </span>
                )
              }
            />
          </dl>
        ) : (
          <p className="m-0 text-[13px] text-gray-400">No vehicle details on file.</p>
        )}
      </SectionCard>

      <SectionCard title="Account">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
          <Field label="Signup source" value={sourceBadge?.label.replace(/^[^\p{L}]+/u, "")} />
          <Field label="Onboarding status" value={driver.onboarding_status ? formatStatusLabel(driver.onboarding_status) : undefined} />
          <Field label="Account created" value={formatDate(driver.created_at)} />
          <Field label="Last updated" value={formatDate(driver.updated_at)} />
          <Field
            label="Last active"
            value={formatDate(driver.availability?.last_active || driver.performance?.last_active || driver.last_active, "DD MMM YYYY, h:mm A")}
          />
        </dl>
      </SectionCard>
    </div>
  );

  return (
    <div className="space-y-4">
      <OnboardingStageStepper driver={driver} />
      {top}
      {showLive && id ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
          <div className="space-y-4">
            <TodaySummaryCard driverId={id} />
            <LiveLocationCard driverId={id} />
          </div>
          {details}
        </div>
      ) : (
        details
      )}
      <EditDriverProfileModal driver={driver} open={editOpen} onClose={() => setEditOpen(false)} />
    </div>
  );
};

export default OverviewTab;
