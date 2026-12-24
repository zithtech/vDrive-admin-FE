import type { Tone } from "../ui";

export type PhotoStatus = "pending" | "approved" | "rejected";

export interface TripVerification {
  id: string;
  driver_id: string;
  trip_id: string;
  driver_name: string;
  driver_phone: string;
  selfie_url: string;
  car_image_url: string | null;
  car_images?: string[] | null;
  status: string;
  selfie_status: PhotoStatus;
  car_image_status: PhotoStatus;
  remarks?: string | null;
  selfie_remarks?: string | null;
  car_image_remarks?: string | null;
  admin_id?: string | null;
  attempt_number: number;
  created_at: string;
  updated_at?: string;
  pickup_address?: string | null;
  drop_address?: string | null;
  trip_status?: string | null;
}

export interface VerificationDetail extends TripVerification {
  profileSelfie: string | null;
  driver: { id: string; name: string; phone: string; profile_picture?: string | null } | null;
}

export interface VerificationHistoryItem {
  id: string;
  event_type: string;
  status: string;
  selfie_status?: PhotoStatus | null;
  car_image_status?: PhotoStatus | null;
  selfie_url?: string;
  car_image_url?: string;
  car_images?: string[];
  admin_id?: string | null;
  remarks?: string | null;
  selfie_remarks?: string | null;
  car_image_remarks?: string | null;
  created_at: string;
}

export const PHOTO_TONE: Record<string, Tone> = { pending: "amber", approved: "green", rejected: "red" };
export const photoLabel = (s?: string | null) => (s === "approved" ? "Approved" : s === "rejected" ? "Rejected" : "To review");

export const carPhotos = (v: Pick<TripVerification, "car_images" | "car_image_url">) =>
  (v.car_images?.filter(Boolean) as string[] | undefined)?.length ? (v.car_images!.filter(Boolean) as string[]) : v.car_image_url ? [v.car_image_url] : [];

export const SELFIE_REASONS = ["Face isn't clearly visible", "Doesn't match the profile photo", "Photo is blurry or too dark", "Face is covered (mask, sunglasses, helmet)"];
export const VEHICLE_REASONS = ["Number plate isn't visible", "Not the registered vehicle", "Photo is blurry or too dark", "Vehicle isn't fully in the frame"];

export const HISTORY_LABEL: Record<string, string> = {
  submitted: "Photos submitted",
  initial_submission: "Photos submitted",
  submission: "Photos submitted",
  reupload: "Photos re-uploaded",
  re_upload: "Photos re-uploaded",
  admin_review: "Reviewed",
};

/** Minutes waiting → tone. Drivers are standing at pickup while this is pending. */
export const waitTone = (mins: number): Tone => (mins >= 10 ? "red" : mins >= 3 ? "amber" : "gray");

export const waitLabel = (mins: number) => {
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ${mins % 60} min`;
  return `${Math.floor(h / 24)} d`;
};
