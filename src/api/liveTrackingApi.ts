import { isAxiosError } from "axios";
import axiosIns from "./axios";
import type { Driver } from "../store/slices/driverSlice";

/** Mirrors vdrive-admin-BE src/modules/live-tracking/liveTracking.service.ts */
export type RideStatus = "AVAILABLE" | "ARRIVING_PICKUP" | "ON_RIDE";
export type LocationStatus = "LIVE" | "STALE" | "UNAVAILABLE" | "NO_LOCATION";

export interface LiveDriver {
  driverId: string;
  t2dId: string | null;
  name: string;
  phone: string | null;
  photoUrl: string | null;
  vehicle: { number: string | null; model: string | null } | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  /** Device GPS fix time (ms). */
  fixTimestamp: number | null;
  /** Server time (ms) the latest location/heartbeat arrived. Drives staleness. */
  lastLocationUpdate: number | null;
  locationStatus: LocationStatus;
  gpsUnavailableReason: string | null;
  rideStatus: RideStatus;
  rideId: string | null;
  tripStatus: string | null;
}

export interface LiveSnapshot {
  drivers: LiveDriver[];
  summary: { totalOnline: number; available: number; arrivingPickup: number; onRide: number; staleGps: number };
  staleThresholdMs: number;
  serverTime: number;
}

export const getLiveDrivers = async (): Promise<LiveSnapshot> => {
  const res = await axiosIns.get("/api/live-tracking/drivers");
  return res.data.data;
};

/** null when the driver is not online (404). */
export const getLiveDriver = async (driverId: string): Promise<LiveDriver | null> => {
  try {
    const res = await axiosIns.get(`/api/live-tracking/drivers/${encodeURIComponent(driverId)}`);
    return res.data.data;
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
};

/** Full driver record, as the DriverDetails drawer expects it. */
export const getDriverProfile = async (driverId: string): Promise<Driver> => {
  const res = await axiosIns.get(`/api/drivers/${encodeURIComponent(driverId)}`);
  return res.data.data;
};

/* ---------- Socket payloads (vdrive-admin-BE eventBus → admin_live_map room) ---------- */

export interface LocationEvent {
  driverId: string;
  lat: number;
  lng: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  fixTimestamp?: number;
  timestamp: number;
  kind?: "move" | "heartbeat";
}
export interface DriverStatusEvent {
  driverId: string;
  status: "ONLINE" | "OFFLINE" | "UNAVAILABLE" | string;
  timestamp?: number;
}
export interface RideStatusEvent {
  driverId: string;
  rideStatus: RideStatus;
  rideId: string | null;
  tripStatus: string | null;
  timestamp: number;
}
export interface LocationUnavailableEvent {
  driverId: string;
  reason: string;
  timestamp: number;
}

export const LIVE_EVENTS = {
  location: "ADMIN_DRIVER_LOCATION",
  status: "ADMIN_DRIVER_STATUS",
  ride: "ADMIN_DRIVER_RIDE_STATUS",
  unavailable: "ADMIN_DRIVER_LOCATION_UNAVAILABLE",
} as const;
