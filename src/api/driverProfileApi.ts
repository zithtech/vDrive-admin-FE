import axiosIns from "./axios";
import type { ComplianceIssue } from "../utils/compliance";

/** Mirrors vdrive-admin-BE driverInsights.repository.ts */
export interface DriverReview {
  trip_id: string;
  trip_code: string | null;
  rating: number | null;
  feedback: string | null;
  rider_name: string | null;
  created_at: string;
}

export interface DriverTicket {
  id: string;
  subject: string | null;
  description: string | null;
  category: string | null;
  status: string | null;
  priority: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface DriverRatings {
  average: number | null;
  rated_trips: number;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
  low_rated: number;
  reviews: DriverReview[];
  tickets: DriverTicket[];
}

export interface DriverSosEvent {
  id: string;
  status: string;
  raised_by: "driver" | "rider";
  trip_id: string | null;
  trip_code: string | null;
  created_at: string;
  resolved_at: string | null;
  resolution_reason: string | null;
  resolution_notes: string | null;
}

/** From the user API's /drivers/today-overview/:id (proxied by admin-BE). */
export interface DriverTodayOverview {
  onlineMinutes: number;
  onlineFormatted?: string;
  tripsCompleted: number;
  totalEarnings: number;
  totalCompletedRides: number;
  currentlyOnline: boolean;
  currentSessionStart: string | null;
  earningsTrend: number;
  ridesTrend: number;
  onlineTrend: number;
}

const enc = encodeURIComponent;

export const getDriverRatings = async (driverId: string): Promise<DriverRatings> =>
  (await axiosIns.get(`/api/drivers/${enc(driverId)}/ratings`)).data.data;

export const getDriverSos = async (driverId: string): Promise<DriverSosEvent[]> =>
  (await axiosIns.get(`/api/drivers/${enc(driverId)}/sos`)).data.data || [];

export const getDriverTodayOverview = async (driverId: string): Promise<DriverTodayOverview> =>
  (await axiosIns.get(`/api/drivers/today-overview/${enc(driverId)}`)).data.data;

export const getDriverCompliance = async (driverId: string): Promise<ComplianceIssue[]> =>
  (await axiosIns.get(`/api/drivers/${enc(driverId)}/compliance`)).data.data || [];

/** expiry: YYYY-MM-DD, or null to clear the date an admin entered. */
export const setDocumentExpiry = async (driverId: string, documentId: string, expiry: string | null) =>
  (await axiosIns.patch(`/api/drivers/${enc(driverId)}/documents/${enc(documentId)}/expiry`, { expiry_date: expiry })).data.data as {
    document_id: string;
    document_type: string;
    expiry_date: string | null;
  };
