/** Labels for the SOS reason / action codes stored by the backend (sos.constants.ts). */
export const SOS_REASON_OPTIONS = [
  { value: "medical", label: "Medical emergency", hint: "Illness, injury, fainting" },
  { value: "accident", label: "Accident", hint: "Collision or crash" },
  { value: "safety_threat", label: "Safety threat", hint: "Threat, robbery, feeling unsafe" },
  { value: "harassment", label: "Harassment or misconduct", hint: "By the rider or the driver" },
  { value: "vehicle_issue", label: "Vehicle breakdown", hint: "Stuck, flat tyre, no fuel" },
  { value: "trip_dispute", label: "Trip or route dispute", hint: "Wrong route, fare argument" },
  { value: "false_alarm", label: "Pressed by mistake", hint: "Confirmed safe, no emergency" },
  { value: "other", label: "Something else", hint: "Explain in the notes" },
] as const;

export const SOS_ACTION_OPTIONS = [
  { value: "called_raiser", label: "Called the person who raised it" },
  { value: "called_other_party", label: "Called the other person on the trip" },
  { value: "informed_trusted_contact", label: "Informed a trusted contact" },
  { value: "called_emergency_services", label: "Called emergency services (112)" },
  { value: "sent_support", label: "Sent support / roadside help" },
  { value: "trip_stopped", label: "Stopped or cancelled the trip" },
] as const;

export const reasonLabel = (v?: string | null) => SOS_REASON_OPTIONS.find((o) => o.value === v)?.label;
export const actionLabel = (v: string) => SOS_ACTION_OPTIONS.find((o) => o.value === v)?.label ?? v;
