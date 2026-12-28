import axiosIns from "./axios";
import type { Callback, CallSummary, Direction, FinalOutcome, LookupPerson, PartyType, Priority, ProviderInfo, SupportCall } from "../components/Calls/callUtils";

const base = "/api/call-management";
const quiet = { silent: true } as Parameters<typeof axiosIns.get>[1];

interface PersonInput {
  party_type: PartyType;
  driver_id?: string | null;
  user_id?: string | null;
  phone_number: string;
  caller_name?: string | null;
}

export interface LogCallInput extends PersonInput {
  direction: Direction;
  reason: string;
  outcome: FinalOutcome;
  duration_seconds?: number | null;
  notes?: string | null;
  trip_code?: string | null;
  callback_id?: string | null;
  retry_at?: string | null;
  schedule?: { due_at: string; assigned_to?: string | null; priority?: Priority; notes?: string | null } | null;
}

export type CallResultInput = Omit<LogCallInput, keyof PersonInput | "direction">;

export interface DialInput extends PersonInput {
  reason?: string;
  callback_id?: string | null;
}

export interface CallbackInput extends PersonInput {
  reason: string;
  notes?: string | null;
  priority?: Priority;
  due_at: string;
  assigned_to?: string | null;
}

export interface CallbackPatch {
  due_at?: string;
  assigned_to?: string | null;
  priority?: Priority;
  notes?: string | null;
  status?: "cancelled";
  cancel_reason?: string | null;
}

export interface CallFilters {
  page?: number;
  limit?: number;
  q?: string;
  outcome?: string;
  party?: string;
  from?: string;
  to?: string;
  mine?: boolean;
}

export const callsApi = {
  async summary(): Promise<CallSummary | null> {
    const { data } = await axiosIns.get(`${base}/summary`, quiet);
    return data?.data || null;
  },
  async calls(filters: CallFilters): Promise<{ calls: SupportCall[]; total: number }> {
    const { data } = await axiosIns.get(`${base}/calls`, { params: filters });
    return { calls: data?.data?.calls || [], total: data?.data?.pagination?.total || 0 };
  },
  async logCall(input: LogCallInput): Promise<SupportCall> {
    const { data } = await axiosIns.post(`${base}/calls`, input);
    return data?.data?.call;
  },
  async updateCall(id: string, patch: { outcome?: FinalOutcome; notes?: string | null; reason?: string }): Promise<SupportCall> {
    const { data } = await axiosIns.patch(`${base}/calls/${id}`, patch);
    return data?.data;
  },
  async callbacks(params: { status?: "pending" | "done" | "cancelled"; q?: string; mine?: boolean } = {}): Promise<Callback[]> {
    const { data } = await axiosIns.get(`${base}/callbacks`, { params });
    return data?.data || [];
  },
  async createCallback(input: CallbackInput): Promise<Callback> {
    const { data } = await axiosIns.post(`${base}/callbacks`, input);
    return data?.data;
  },
  async updateCallback(id: string, patch: CallbackPatch): Promise<Callback> {
    const { data } = await axiosIns.patch(`${base}/callbacks/${id}`, patch);
    return data?.data;
  },
  async lookup(q: string): Promise<LookupPerson[]> {
    const { data } = await axiosIns.get(`${base}/lookup`, { silent: true, params: { q } } as Parameters<typeof axiosIns.get>[1]);
    return data?.data || [];
  },
  async provider(): Promise<ProviderInfo | null> {
    const { data } = await axiosIns.get(`${base}/provider`, quiet);
    return data?.data || null;
  },
  async setMyPhone(phone: string): Promise<string> {
    const { data } = await axiosIns.put(`${base}/me/phone`, { phone });
    return data?.data?.myPhone;
  },
  /** Exotel rings the admin's phone, then connects the person. */
  async dial(input: DialInput): Promise<SupportCall> {
    const { data } = await axiosIns.post(`${base}/dial`, input);
    return data?.data;
  },
  async call(id: string): Promise<SupportCall | null> {
    const { data } = await axiosIns.get(`${base}/calls/${id}`, quiet);
    return data?.data || null;
  },
  /** Write the result of an Exotel call or an answered support-line call. */
  async saveResult(id: string, input: CallResultInput): Promise<SupportCall> {
    const { data } = await axiosIns.post(`${base}/calls/${id}/result`, input);
    return data?.data?.call;
  },
  /** Recording as a blob URL (the API streams it with the provider's credentials). */
  async recording(id: string): Promise<string> {
    const { data } = await axiosIns.get(`${base}/calls/${id}/recording`, { responseType: "blob" });
    return URL.createObjectURL(data as Blob);
  },
  async history(party: "driver" | "user", id: string): Promise<{ calls: SupportCall[]; openCallbacks: Callback[] }> {
    const { data } = await axiosIns.get(`${base}/people/${party}/${id}`, quiet);
    return data?.data || { calls: [], openCallbacks: [] };
  },
};
