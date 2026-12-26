import type React from "react";
import { Camera, CarFront, CreditCard, Fingerprint, IdCard } from "lucide-react";

/** The documents collected when onboarding a driver offline, in screen order. */
export interface DocumentConfig {
  type: string;
  label: string;
  hasFrontBack: boolean;
  icon: React.ReactNode;
  numberLabel?: string;
  numberPlaceholder?: string;
  hint: string;
  optional?: boolean;
}

export const DOCUMENT_CONFIGS: DocumentConfig[] = [
  {
    type: "aadhaar_card",
    label: "Aadhaar card",
    hasFrontBack: true,
    icon: <Fingerprint size={16} />,
    numberLabel: "Aadhaar number",
    numberPlaceholder: "1234 5678 9012",
    hint: "Both sides, all four corners visible",
  },
  {
    type: "pan_card",
    label: "PAN card",
    hasFrontBack: false,
    icon: <CreditCard size={16} />,
    numberLabel: "PAN",
    numberPlaceholder: "ABCDE1234F",
    hint: "Front side only",
  },
  {
    type: "driving_license",
    label: "Driving licence",
    hasFrontBack: true,
    icon: <IdCard size={16} />,
    numberLabel: "Licence number",
    numberPlaceholder: "TN01 20200012345",
    hint: "Both sides; check the validity date",
  },
  {
    type: "profile_selfie",
    label: "Profile photo",
    hasFrontBack: false,
    icon: <Camera size={16} />,
    hint: "Clear face, plain background, no sunglasses",
  },
  {
    type: "rc_document",
    label: "Vehicle RC",
    hasFrontBack: false,
    icon: <CarFront size={16} />,
    numberLabel: "Registration number",
    numberPlaceholder: "TN 01 AB 1234",
    hint: "Only if the driver brings their own vehicle",
    optional: true,
  },
];
