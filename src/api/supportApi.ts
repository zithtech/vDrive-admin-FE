import axiosIns from "./axios";
import type { Agent, ChatMessage, SupportTicket } from "../components/Support/supportUtils";

export type InboxSide = "driver" | "user";

export interface InboxCounts {
  driver: { active: number; unassigned: number; unread: number };
  user: { active: number; unassigned: number; unread: number };
}

export interface ManagePatch {
  assigned_to?: string | null; // admin id, "me", or null to unassign
  priority?: "low" | "medium" | "high";
  category?: string;
  admin_notes?: string | null;
  needs_info?: boolean;
}

const base = "/api/support-management";
const quiet = { silent: true } as Parameters<typeof axiosIns.get>[1];

export const supportApi = {
  async list(side: InboxSide): Promise<SupportTicket[]> {
    const { data } = await axiosIns.get(`${base}/inbox`, { params: { side, limit: 1000 } });
    return data?.data?.tickets || [];
  },
  async get(side: InboxSide, id: string): Promise<SupportTicket | null> {
    const { data } = await axiosIns.get(`${base}/inbox/${side}/${id}`, quiet);
    return data?.data || null;
  },
  async counts(): Promise<InboxCounts | null> {
    const { data } = await axiosIns.get(`${base}/inbox/counts`, quiet);
    return data?.data || null;
  },
  async agents(): Promise<Agent[]> {
    const { data } = await axiosIns.get(`${base}/inbox/agents`, quiet);
    return data?.data || [];
  },
  async messages(side: InboxSide, id: string): Promise<ChatMessage[]> {
    const url = side === "driver" ? `${base}/tickets/${id}/messages` : `${base}/tickets/user/${id}/messages`;
    const { data } = await axiosIns.get(url);
    return data?.data || [];
  },
  async manage(side: InboxSide, id: string, patch: ManagePatch): Promise<SupportTicket> {
    const { data } = await axiosIns.patch(`${base}/inbox/${side}/${id}`, patch);
    return data?.data;
  },
  async markRead(side: InboxSide, id: string): Promise<void> {
    await axiosIns.post(`${base}/inbox/${side}/${id}/read`, {}, quiet);
  },
  async resolve(side: InboxSide, id: string, admin_notes?: string): Promise<SupportTicket> {
    const { data } = await axiosIns.post(`${base}/inbox/${side}/${id}/resolve`, { admin_notes: admin_notes || null });
    return data?.data;
  },
};
