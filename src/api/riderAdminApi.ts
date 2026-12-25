import axiosIns from "./axios";
import type { Customer } from "../pages/Customers";

export type RiderManagedStatus = "active" | "inactive" | "suspended" | "blocked";

export interface RiderHistoryEntry {
  id: string;
  user_id: string;
  action: "status_change" | "deleted";
  old_status: string | null;
  new_status: string | null;
  reason: string | null;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  created_at: string;
}

export interface RiderNote {
  id: string;
  user_id: string;
  body: string;
  author_id: string | null;
  author_name: string | null;
  created_at: string;
}

export interface RiderBulkResult {
  id: string;
  ok: boolean;
  error?: string;
  onTrip?: boolean;
}

export const RIDER_NOTE_MAX_LENGTH = 2000;
export const RIDER_BULK_MAX = 100;

const enc = encodeURIComponent;

/** Changes one rider's status; resolves with the fresh rider and whether a trip is under way. */
export async function changeRiderStatus(
  riderId: string,
  status: RiderManagedStatus,
  reason: string,
): Promise<{ rider: Customer | null; changed: boolean; onTrip: boolean }> {
  const res = await axiosIns.patch(`/api/users/riders/${enc(riderId)}/status`, { status, reason });
  return res.data.data;
}

export async function bulkChangeRiderStatus(
  riderIds: string[],
  status: RiderManagedStatus,
  reason: string,
): Promise<RiderBulkResult[]> {
  const res = await axiosIns.post("/api/users/riders/bulk/status", { riderIds, status, reason });
  return res.data.data.results as RiderBulkResult[];
}

/** Marks the account deleted (trips and payments stay); refused while a trip is under way. */
export async function deleteRider(riderId: string, reason: string): Promise<void> {
  await axiosIns.delete(`/api/users/${enc(riderId)}`, { data: { reason } });
}

export async function getRiderHistory(riderId: string): Promise<RiderHistoryEntry[]> {
  const res = await axiosIns.get(`/api/users/riders/${enc(riderId)}/history`);
  return res.data.data as RiderHistoryEntry[];
}

export async function getRiderNotes(riderId: string): Promise<RiderNote[]> {
  const res = await axiosIns.get(`/api/users/riders/${enc(riderId)}/notes`);
  return res.data.data as RiderNote[];
}

export async function addRiderNote(riderId: string, body: string): Promise<RiderNote> {
  const res = await axiosIns.post(`/api/users/riders/${enc(riderId)}/notes`, { body });
  return res.data.data as RiderNote;
}

export async function deleteRiderNote(riderId: string, noteId: string): Promise<void> {
  await axiosIns.delete(`/api/users/riders/${enc(riderId)}/notes/${enc(noteId)}`);
}

/** The server's message for a failed request, or a fallback. */
export function riderApiError(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: string } } };
  return e?.response?.data?.message || fallback;
}
