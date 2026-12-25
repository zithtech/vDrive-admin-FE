import axiosIns from "./axios";

export type ManagedStatus = "active" | "inactive" | "suspended" | "blocked";
export type ForceOfflineOutcome = "requested" | "not_online" | "on_ride";

export interface DriverHistoryEntry {
  id: string;
  driver_id: string;
  action: "status_change" | "forced_offline";
  old_status: string | null;
  new_status: string | null;
  reason: string | null;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  created_at: string;
}

export interface DriverNote {
  id: string;
  driver_id: string;
  body: string;
  author_id: string | null;
  author_name: string | null;
  created_at: string;
}

export interface BulkStatusResult {
  id: string;
  ok: boolean;
  error?: string;
  offline?: ForceOfflineOutcome | null;
}

export const NOTE_MAX_LENGTH = 2000;
export const BULK_MAX = 100;

export async function bulkChangeStatus(
  driverIds: string[],
  status: ManagedStatus,
  reason: string,
): Promise<BulkStatusResult[]> {
  const res = await axiosIns.post("/api/drivers/bulk/status", { driverIds, status, reason });
  return res.data.data.results as BulkStatusResult[];
}

/** Resolves when the server accepted the request; rejects with the server's message (409 when offline or on a ride). */
export async function forceDriverOffline(driverId: string, reason: string): Promise<void> {
  await axiosIns.post(`/api/drivers/${driverId}/force-offline`, { reason });
}

export async function getDriverHistory(driverId: string): Promise<DriverHistoryEntry[]> {
  const res = await axiosIns.get(`/api/drivers/${driverId}/history`);
  return res.data.data as DriverHistoryEntry[];
}

export async function getDriverNotes(driverId: string): Promise<DriverNote[]> {
  const res = await axiosIns.get(`/api/drivers/${driverId}/notes`);
  return res.data.data as DriverNote[];
}

export async function addDriverNote(driverId: string, body: string): Promise<DriverNote> {
  const res = await axiosIns.post(`/api/drivers/${driverId}/notes`, { body });
  return res.data.data as DriverNote;
}

export async function deleteDriverNote(driverId: string, noteId: string): Promise<void> {
  await axiosIns.delete(`/api/drivers/${driverId}/notes/${noteId}`);
}

/** The server's message for a failed request, or a fallback. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: string } }; message?: string };
  return e?.response?.data?.message || fallback;
}
