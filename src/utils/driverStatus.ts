import type { Driver } from "../store/slices/driverSlice";
import type { Tone } from "../components/ui";

/** A driver is online if any of the backend's duty flags says so. */
export function isDriverOnline(driver: Driver): boolean {
  return (
    driver.availability?.online === true ||
    driver.is_online === true ||
    driver.isOnDuty === true ||
    driver.duty_status === "online"
  );
}

export const DRIVER_STATUS_TONE: Record<string, Tone> = {
  active: "green",
  inactive: "gray",
  suspended: "amber",
  blocked: "red",
  rejected: "red",
};

export function formatStatusLabel(status?: string): string {
  if (!status) return "Unknown";
  const s = status.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Human labels for onboarding_status values, in funnel order. */
export const ONBOARDING_STEPS: { value: string; label: string; tone: Tone }[] = [
  { value: "PHONE_VERIFIED", label: "Phone verified", tone: "gray" },
  { value: "PROFILE_COMPLETED", label: "Profile completed", tone: "gray" },
  { value: "ADDRESS_COMPLETED", label: "Address completed", tone: "gray" },
  { value: "DOCS_SUBMITTED", label: "Docs submitted", tone: "amber" },
  { value: "DOCUMENTS_APPROVED", label: "Docs approved · awaiting KYC", tone: "sky" },
  { value: "DOCS_REJECTED", label: "Docs rejected", tone: "red" },
  { value: "VIDEO_KYC_WAITING", label: "Video KYC waiting", tone: "sky" },
  { value: "VIDEO_KYC_IN_PROGRESS", label: "Video KYC in call", tone: "sky" },
  { value: "VIDEO_KYC_SCHEDULED", label: "Video KYC scheduled", tone: "sky" },
  { value: "KYC_VERIFIED", label: "KYC verified · awaiting test", tone: "brand" },
  { value: "DRIVING_TEST_IN_PROGRESS", label: "Driving test in progress", tone: "brand" },
  { value: "DRIVING_TEST_SUBMITTED", label: "Driving test · pending review", tone: "amber" },
  { value: "DRIVING_TEST_RETEST_REQUIRED", label: "Driving test · retest", tone: "red" },
];

export function getOnboardingStep(status?: string) {
  if (!status) return null;
  return (
    ONBOARDING_STEPS.find((s) => s.value === status) || {
      value: status,
      label: formatStatusLabel(status),
      tone: "gray" as Tone,
    }
  );
}
