import axiosIns from "./axios";

export interface ResolveSosDetails {
  reason: string;
  actions_taken: string[];
  resolution_notes: string;
}

export const resolveSos = async (sosId: string, details: ResolveSosDetails) => {
  const response = await axiosIns.post("/api/sos/resolve", { sos_id: sosId, ...details });
  return response.data;
};

/** "I'm handling this". Pass takeOver to take it from another admin. */
export const acknowledgeSos = async (sosId: string, takeOver = false) => {
  const response = await axiosIns.post("/api/sos/acknowledge", { sos_id: sosId, take_over: takeOver });
  return response.data;
};

export const addSosNote = async (sosId: string, note: string) => {
  const response = await axiosIns.post("/api/sos/notes", { sos_id: sosId, note });
  return response.data;
};

export const getSosLogs = async (sosId: string) => {
  const response = await axiosIns.get(`/api/sos/${sosId}/logs`);
  return response.data;
};

export const getActiveSos = async () => {
  const response = await axiosIns.get("/api/sos/active");
  return response.data;
};

export const getSosHistory = async (params?: { status?: string; user_type?: string; from_date?: string; to_date?: string; page?: number; limit?: number }) => {
  const response = await axiosIns.get("/api/sos/history", { params });
  return response.data;
};
