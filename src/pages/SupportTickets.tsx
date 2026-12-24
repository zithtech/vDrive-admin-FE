import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, Button, Checkbox, Input, Modal, Spin, Tooltip } from "antd";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bot, ChartColumn, CheckCircle2, Copy, ExternalLink, Headset, Inbox, MessageSquare, Phone, RefreshCw, SendHorizontal } from "lucide-react";
import dayjs from "dayjs";
import axiosIns from "../api/axios";
import { useSocket } from "../hooks/useSocket";
import { useAppSelector } from "../store/hooks";
import { messageApi } from "../utilities/antdStaticHolder";
import { initialsOf } from "../utils/initials";
import { Badge, EmptyState, PageHeader, SearchInput, SegmentedTabs } from "../components/ui";
import {
  CLOSING_MESSAGE,
  PRIORITY_META,
  STATUS_META,
  ago,
  categoryLabel,
  dayLabel,
  isOpen,
  personOf,
  quickReplies,
  shortId,
  sideOf,
  type ChatMessage,
  type Side,
  type SupportTicket,
} from "../components/Support/supportUtils";

type StatusTab = "open" | "done";
const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

const SupportTickets: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { socket, isConnected } = useSocket();
  const currentUser = useAppSelector((s) => s.auth.currentUser);

  const [driverTickets, setDriverTickets] = useState<SupportTicket[]>([]);
  const [customerTickets, setCustomerTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [side, setSide] = useState<Side>("drivers");
  const [statusTab, setStatusTab] = useState<StatusTab>("open");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unread, setUnread] = useState<Set<string>>(new Set());

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [reply, setReply] = useState("");
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveNote, setResolveNote] = useState("");
  const [sendClosing, setSendClosing] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [mobileChat, setMobileChat] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const all = useMemo(() => [...driverTickets, ...customerTickets], [driverTickets, customerTickets]);
  const selected = useMemo(() => all.find((t) => t.id === selectedId) ?? null, [all, selectedId]);

  const patchTicket = useCallback((id: string, patch: Partial<SupportTicket>) => {
    const apply = (list: SupportTicket[]) => list.map((t) => (t.id === id ? { ...t, ...patch } : t));
    setDriverTickets(apply);
    setCustomerTickets(apply);
  }, []);

  /* ───────── Loading ───────── */

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, c] = await Promise.all([
        axiosIns.get("/api/support-management/tickets", { params: { limit: 500 } }),
        axiosIns.get("/api/support-management/tickets/user/all"),
      ]);
      const drivers: SupportTicket[] = d.data?.data?.tickets || [];
      const customers: SupportTicket[] = c.data?.data || [];
      setDriverTickets(drivers);
      setCustomerTickets(customers);
      return [...drivers, ...customers];
    } catch (err) {
      console.error("[Support] fetch tickets failed", err);
      return null;
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  // Initial load + deep link (?ticketId=…), e.g. from the "New support message" toast.
  useEffect(() => {
    const deepId = searchParams.get("ticketId");
    const run = async () => {
      const list = loaded ? all : await fetchAll();
      if (!deepId || !list) return;
      const t = list.find((x) => x.id === deepId);
      if (t) {
        setSide(sideOf(t));
        setStatusTab(isOpen(t) ? "open" : "done");
        setSelectedId(t.id);
        setMobileChat(true);
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const fetchMessages = useCallback(
    async (t: SupportTicket) => {
      setMessagesLoading(true);
      try {
        const url = sideOf(t) === "drivers" ? `/api/support-management/tickets/${t.id}/messages` : `/api/support-management/tickets/user/${t.id}/messages`;
        const { data } = await axiosIns.get(url);
        const list: ChatMessage[] = data?.data || [];
        if (selectedRef.current !== t.id) return;
        setMessages(list);
        // Suggest a greeting for an unanswered open ticket — never send it automatically.
        if (isOpen(t) && !list.some((m) => m.sender_type === "admin")) {
          setReply((r) => r || quickReplies(sideOf(t), currentUser?.name || "")[0].text);
        }
      } catch (err) {
        console.error("[Support] fetch messages failed", err);
      } finally {
        setMessagesLoading(false);
      }
    },
    [currentUser?.name],
  );

  /* ───────── Selected ticket: messages + room ───────── */

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }
    setReply("");
    fetchMessages(selected);
    setUnread((u) => {
      if (!u.has(selected.id)) return u;
      const n = new Set(u);
      n.delete(selected.id);
      return n;
    });
    if (!socket) return;

    const id = selected.id;
    const join = () => socket.emit("joinSupportTicket", { ticketId: id });
    if (socket.connected) join();
    socket.on("connect", join);

    const onMessage = (m: ChatMessage) => {
      if (m.ticket_id !== id && (m as unknown as { ticketId?: string }).ticketId !== id) return;
      const msg: ChatMessage = {
        id: m.id,
        ticket_id: id,
        sender_id: m.sender_id ?? (m as unknown as { senderId?: string }).senderId ?? "",
        sender_type: m.sender_type ?? (m as unknown as { senderType?: string }).senderType ?? "system",
        message: m.message,
        created_at: m.created_at || new Date().toISOString(),
      };
      setMessages((prev) => (prev.some((p) => p.id === msg.id) ? prev : [...prev, msg]));
    };
    const onStatus = (d: { ticketId: string; status: SupportTicket["status"] }) => {
      if (d.ticketId) patchTicket(d.ticketId, { status: d.status });
    };

    socket.on("receiveSupportMessage", onMessage);
    socket.on("TICKET_STATUS_UPDATE", onStatus);
    return () => {
      socket.off("connect", join);
      socket.off("receiveSupportMessage", onMessage);
      socket.off("TICKET_STATUS_UPDATE", onStatus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, socket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  /* ───────── Live inbox (both sides, always) ───────── */

  useEffect(() => {
    if (!socket) return;
    const add = (setter: React.Dispatch<React.SetStateAction<SupportTicket[]>>) => (t: SupportTicket) => {
      setter((prev) => (prev.some((x) => x.id === t.id) ? prev : [t, ...prev]));
      setUnread((u) => new Set(u).add(t.id));
    };
    const onDriverTicket = add(setDriverTickets);
    const onUserTicket = add(setCustomerTickets);
    const onClosed = (d: { ticketId: string }) => d?.ticketId && patchTicket(d.ticketId, { status: "closed" });
    const onNewMessage = (d: { ticketId?: string }) => {
      if (d?.ticketId && d.ticketId !== selectedRef.current) setUnread((u) => new Set(u).add(d.ticketId as string));
    };

    socket.on("ADMIN_SUPPORT_TICKET_ALERT", onDriverTicket);
    socket.on("ADMIN_SUPPORT_USER_TICKET_ALERT", onUserTicket);
    socket.on("ADMIN_SUPPORT_TICKET_CLOSED", onClosed);
    socket.on("ADMIN_SUPPORT_USER_TICKET_CLOSED", onClosed);
    socket.on("newSupportMessageNotification", onNewMessage);
    return () => {
      socket.off("ADMIN_SUPPORT_TICKET_ALERT", onDriverTicket);
      socket.off("ADMIN_SUPPORT_USER_TICKET_ALERT", onUserTicket);
      socket.off("ADMIN_SUPPORT_TICKET_CLOSED", onClosed);
      socket.off("ADMIN_SUPPORT_USER_TICKET_CLOSED", onClosed);
      socket.off("newSupportMessageNotification", onNewMessage);
    };
  }, [socket, patchTicket]);

  /* ───────── Actions ───────── */

  const emitMessage = (ticketId: string, text: string) => {
    if (!socket?.connected) {
      messageApi?.error("You're offline — message not sent. Check your connection and try again.");
      return false;
    }
    socket.emit("sendSupportMessage", { ticketId, senderId: currentUser?.id, senderType: "admin", message: text });
    setMessages((prev) => [
      ...prev,
      { id: `local-${Date.now()}`, ticket_id: ticketId, sender_id: currentUser?.id || "", sender_type: "admin", message: text, created_at: new Date().toISOString() },
    ]);
    return true;
  };

  const send = () => {
    const text = reply.trim();
    if (!text || !selected) return;
    if (emitMessage(selected.id, text)) setReply("");
  };

  const resolve = async () => {
    if (!selected) return;
    setResolving(true);
    try {
      if (sendClosing) emitMessage(selected.id, CLOSING_MESSAGE);
      const body = { status: "resolved", ...(resolveNote.trim() ? { admin_notes: resolveNote.trim() } : {}) };
      if (sideOf(selected) === "drivers") await axiosIns.put(`/api/support-management/tickets/${selected.id}/status`, body);
      else await axiosIns.patch(`/api/support-management/tickets/user/${selected.id}/status`, body);
      patchTicket(selected.id, { status: "resolved", ...(resolveNote.trim() ? { admin_notes: resolveNote.trim() } : {}) });
      messageApi?.success("Ticket resolved");
      setResolveOpen(false);
      setResolveNote("");
    } catch (err) {
      console.error("[Support] resolve failed", err);
    } finally {
      setResolving(false);
    }
  };

  /* ───────── Derived lists ───────── */

  const sideTickets = side === "drivers" ? driverTickets : customerTickets;
  const openCount = (l: SupportTicket[]) => l.filter(isOpen).length;

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sideTickets
      .filter((t) => (statusTab === "open" ? isOpen(t) : !isOpen(t)))
      .filter((t) => {
        if (!q) return true;
        const p = personOf(t);
        return [t.subject, t.id, p.name, p.phone, p.code, t.category].some((v) => String(v || "").toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (statusTab === "open") {
          const ua = unread.has(a.id) ? 0 : 1;
          const ub = unread.has(b.id) ? 0 : 1;
          if (ua !== ub) return ua - ub;
          const pa = PRIORITY_RANK[a.priority] ?? 3;
          const pb = PRIORITY_RANK[b.priority] ?? 3;
          if (pa !== pb) return pa - pb;
        }
        return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
      });
  }, [sideTickets, statusTab, search, unread]);

  const selectTicket = (t: SupportTicket) => {
    setSelectedId(t.id);
    setMobileChat(true);
    if (searchParams.get("ticketId")) setSearchParams({}, { replace: true });
  };

  const person = selected ? personOf(selected) : null;
  const replies = selected ? quickReplies(sideOf(selected), currentUser?.name || "") : [];

  // Group messages by day
  const grouped = useMemo(() => {
    const out: { day: string; items: ChatMessage[] }[] = [];
    messages.forEach((m) => {
      const day = dayLabel(m.created_at);
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(m);
      else out.push({ day, items: [m] });
    });
    return out;
  }, [messages]);

  return (
    <div className="vd-page">
      <PageHeader
        title="Support"
        description="Live chat with drivers and riders"
        icon={<Headset size={20} />}
        actions={
          <>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400">
              <span className={`w-2 h-2 rounded-full ${isConnected ? "bg-emerald-500 animate-pulse" : "bg-gray-300 dark:bg-gray-600"}`} />
              {isConnected ? "Live" : "Offline"}
            </span>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={() => fetchAll()} />
            </Tooltip>
            <Button icon={<ChartColumn size={15} />} onClick={() => navigate("/support-analytics")}>
              Analytics
            </Button>
          </>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col px-4 md:px-6 pb-5">
        <section className="vd-card flex-1 min-h-[520px] flex overflow-hidden">
          {/* ── Inbox ── */}
          <aside className={`${mobileChat ? "hidden md:flex" : "flex"} w-full md:w-[340px] shrink-0 flex-col border-r border-gray-100 dark:border-gray-800 min-h-0`} aria-label="Tickets">
            <div className="p-3 space-y-2.5 border-b border-gray-100 dark:border-gray-800">
              <SegmentedTabs<Side>
                items={[
                  { key: "drivers", label: "Drivers", count: openCount(driverTickets) },
                  { key: "customers", label: "Riders", count: openCount(customerTickets) },
                ]}
                value={side}
                onChange={(v) => {
                  setSide(v);
                  setSelectedId(null);
                }}
              />
              <SearchInput value={search} onChange={setSearch} placeholder="Name, phone, subject or ticket ID" className="w-full" />
              <div className="flex gap-1.5" role="tablist" aria-label="Ticket status">
                {(
                  [
                    ["open", "Open", openCount(sideTickets)],
                    ["done", "Resolved", sideTickets.length - openCount(sideTickets)],
                  ] as const
                ).map(([k, label, n]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={statusTab === k}
                    onClick={() => setStatusTab(k)}
                    className={`h-7 px-2.5 rounded-full border border-solid text-[12px] cursor-pointer transition-colors ${
                      statusTab === k
                        ? "bg-brand-50 border-brand-300 text-brand-700 font-medium dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                        : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {label} <span className="tabular-nums text-gray-400">{n}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              {!loaded ? (
                <div className="py-16 flex justify-center">
                  <Spin />
                </div>
              ) : list.length === 0 ? (
                <div className="py-10">
                  <EmptyState
                    icon={<Inbox size={20} />}
                    title={search ? "No tickets match" : statusTab === "open" ? "No open tickets" : "No resolved tickets yet"}
                    description={statusTab === "open" && !search ? "New chats appear here instantly." : undefined}
                  />
                </div>
              ) : (
                <ul className="m-0 p-1.5 list-none space-y-0.5" role="listbox" aria-label="Tickets">
                  {list.map((t) => {
                    const p = personOf(t);
                    const on = t.id === selectedId;
                    const isUnread = unread.has(t.id);
                    const pr = PRIORITY_META[t.priority];
                    return (
                      <li key={t.id} role="option" aria-selected={on}>
                        <button
                          type="button"
                          onClick={() => selectTicket(t)}
                          className={`relative w-full text-left flex gap-3 px-3 py-2.5 rounded-lg border-0 cursor-pointer transition-colors ${
                            on ? "bg-brand-50 dark:bg-brand-400/10" : "bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04]"
                          }`}
                        >
                          {on && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                          <Avatar size={36} className="shrink-0 !bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300 !text-[12px] !font-semibold">
                            {initialsOf(p.name)}
                          </Avatar>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className={`text-[13px] truncate ${isUnread ? "font-bold text-gray-900 dark:text-white" : "font-semibold text-gray-800 dark:text-gray-100"}`}>{p.name}</span>
                              <span className="shrink-0 flex items-center gap-1.5">
                                <span className="text-[11.5px] text-gray-400 tabular-nums">{ago(t.updated_at || t.created_at)}</span>
                                {isUnread && <span className="w-2 h-2 rounded-full bg-brand-600 dark:bg-brand-400" aria-label="New message" />}
                              </span>
                            </span>
                            <span className={`block text-[12.5px] truncate ${isUnread ? "text-gray-800 dark:text-gray-200" : "text-gray-500 dark:text-gray-400"}`}>{t.subject}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-1">
                              {t.priority !== "low" && pr && <Badge tone={pr.tone}>{pr.label}</Badge>}
                              {t.category && t.category !== "general" && <Badge tone="gray">{categoryLabel(t.category)}</Badge>}
                              {!isOpen(t) && <Badge tone={STATUS_META[t.status]?.tone ?? "gray"}>{STATUS_META[t.status]?.label ?? t.status}</Badge>}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* ── Chat ── */}
          <div className={`${mobileChat ? "flex" : "hidden md:flex"} flex-1 min-w-0 flex-col`}>
            {!selected || !person ? (
              <div className="flex-1 flex items-center justify-center">
                <EmptyState icon={<MessageSquare size={20} />} title="Pick a conversation" description="Choose a ticket from the inbox to read and reply." />
              </div>
            ) : (
              <>
                <header className="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                  <Button type="text" className="md:!hidden" aria-label="Back to inbox" icon={<ArrowLeft size={16} />} onClick={() => setMobileChat(false)} />
                  <Avatar size={38} className="shrink-0 !bg-brand-50 !text-brand-700 dark:!bg-brand-400/15 dark:!text-brand-300 !font-semibold">
                    {initialsOf(person.name)}
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="m-0 text-[14.5px] font-semibold text-gray-900 dark:text-gray-50 truncate">{selected.subject}</h2>
                      <Badge tone={STATUS_META[selected.status]?.tone ?? "gray"} dot>
                        {STATUS_META[selected.status]?.label ?? selected.status}
                      </Badge>
                    </div>
                    <p className="m-0 text-[12.5px] text-gray-500 dark:text-gray-400 truncate">
                      {person.name} · {person.role} · {shortId(selected.id)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {person.phone && (
                      <Tooltip title={`Call ${person.phone}`}>
                        <Button href={`tel:${person.phone}`} aria-label={`Call ${person.phone}`} icon={<Phone size={14} />} />
                      </Tooltip>
                    )}
                    <Tooltip title="Reload messages">
                      <Button aria-label="Reload messages" icon={<RefreshCw size={14} className={messagesLoading ? "animate-spin" : ""} />} onClick={() => fetchMessages(selected)} />
                    </Tooltip>
                    {isOpen(selected) && (
                      <Button type="primary" icon={<CheckCircle2 size={14} />} onClick={() => setResolveOpen(true)}>
                        Resolve
                      </Button>
                    )}
                  </div>
                </header>

                <div className="flex-1 min-h-0 flex">
                  {/* Thread */}
                  <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 py-4 bg-[#f6f7f9] dark:bg-[#0b1120]" aria-live="polite">
                      {messagesLoading && !messages.length ? (
                        <div className="py-16 flex justify-center">
                          <Spin />
                        </div>
                      ) : messages.length === 0 ? (
                        <EmptyState icon={<MessageSquare size={20} />} title="No messages yet" description="Say hello — they'll get your reply in the app." />
                      ) : (
                        grouped.map((g) => (
                          <div key={g.day} className="space-y-2">
                            <div className="flex justify-center py-2">
                              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 bg-white dark:bg-white/5 rounded-full px-2.5 py-0.5 border border-gray-200 dark:border-gray-800">
                                {g.day}
                              </span>
                            </div>
                            {g.items.map((m) => {
                              if (m.sender_type === "system") {
                                return (
                                  <p key={m.id} className="m-0 text-center text-[12px] text-gray-500 dark:text-gray-400 px-8">
                                    {m.message}
                                  </p>
                                );
                              }
                              const mine = m.sender_type === "admin";
                              const bot = m.sender_type === "bot";
                              return (
                                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                                  <div className={`max-w-[75%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                                    {bot && (
                                      <span className="mb-0.5 inline-flex items-center gap-1 text-[11px] text-gray-400">
                                        <Bot size={11} /> Auto-reply
                                      </span>
                                    )}
                                    <div
                                      className={`px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                                        mine
                                          ? "bg-brand-600 text-white rounded-2xl rounded-br-md dark:bg-brand-500"
                                          : bot
                                            ? "bg-gray-100 text-gray-700 rounded-2xl rounded-bl-md dark:bg-white/5 dark:text-gray-300"
                                            : "bg-white text-gray-900 rounded-2xl rounded-bl-md border border-gray-200 dark:bg-[#111827] dark:text-gray-100 dark:border-gray-800"
                                      }`}
                                    >
                                      {m.message}
                                    </div>
                                    <span className="mt-0.5 text-[10.5px] text-gray-400 tabular-nums" title={dayjs(m.created_at).format("D MMM YYYY, h:mm A")}>
                                      {dayjs(m.created_at).format("h:mm A")}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))
                      )}
                      <div ref={endRef} />
                    </div>

                    {/* Composer */}
                    {isOpen(selected) ? (
                      <div className="shrink-0 border-t border-gray-100 dark:border-gray-800 p-3 space-y-2">
                        <div className="flex gap-1.5 overflow-x-auto no-scrollbar" aria-label="Quick replies">
                          {replies.map((r) => (
                            <button
                              key={r.label}
                              type="button"
                              onClick={() => setReply(r.text)}
                              title={r.text}
                              className="shrink-0 h-7 px-2.5 rounded-full border border-solid border-gray-200 bg-white text-[12px] text-gray-600 hover:border-brand-300 hover:text-brand-700 dark:bg-transparent dark:border-gray-700 dark:text-gray-300 dark:hover:text-brand-200 cursor-pointer"
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-end gap-2">
                          <Input.TextArea
                            value={reply}
                            onChange={(e) => setReply(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                send();
                              }
                            }}
                            autoSize={{ minRows: 1, maxRows: 5 }}
                            placeholder={`Reply to ${person.name}…  (Enter to send, Shift+Enter for a new line)`}
                            aria-label="Reply"
                          />
                          <Button type="primary" icon={<SendHorizontal size={15} />} disabled={!reply.trim()} onClick={send}>
                            Send
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="shrink-0 border-t border-gray-100 dark:border-gray-800 px-4 py-3 text-[12.5px] text-gray-500 dark:text-gray-400">
                        {selected.status === "closed" ? `${person.name} closed this chat.` : "This ticket is resolved."} Replies are turned off.
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <aside className="hidden xl:flex w-[260px] shrink-0 flex-col border-l border-gray-100 dark:border-gray-800 overflow-y-auto custom-scrollbar p-4 gap-5" aria-label="Ticket details">
                    <div>
                      <p className="m-0 text-[11px] uppercase tracking-wide text-gray-400">{person.role}</p>
                      <p className="m-0 mt-0.5 text-[14px] font-semibold text-gray-900 dark:text-gray-50">{person.name}</p>
                      {person.code && <p className="m-0 text-[12px] font-mono text-gray-500 dark:text-gray-400">{person.code}</p>}
                      {person.phone && (
                        <a href={`tel:${person.phone}`} className="mt-1 inline-flex items-center gap-1 text-[12.5px] text-gray-600 hover:text-brand-700 dark:text-gray-300 dark:hover:text-brand-300 tabular-nums">
                          <Phone size={12} /> {person.phone}
                        </a>
                      )}
                      {person.id && (
                        <Button
                          size="small"
                          className="!mt-2 w-full"
                          icon={<ExternalLink size={13} />}
                          onClick={() =>
                            navigate(sideOf(selected) === "drivers" ? "/drivers" : "/customers", {
                              state: sideOf(selected) === "drivers" ? { openDriverDrawer: person.id } : { openCustomerDrawer: person.id },
                            })
                          }
                        >
                          Open profile
                        </Button>
                      )}
                    </div>

                    <dl className="m-0 space-y-3 text-[12.5px]">
                      <div>
                        <dt className="text-gray-500 dark:text-gray-400">Ticket</dt>
                        <dd className="m-0 mt-0.5 flex items-center gap-1 font-mono text-gray-900 dark:text-gray-100">
                          {shortId(selected.id)}
                          <Tooltip title="Copy full ticket ID">
                            <Button
                              type="text"
                              size="small"
                              aria-label="Copy ticket ID"
                              icon={<Copy size={12} />}
                              onClick={() => navigator.clipboard?.writeText(selected.id).then(() => messageApi?.success("Ticket ID copied"))}
                            />
                          </Tooltip>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-gray-400">Topic</dt>
                        <dd className="m-0 mt-0.5 text-gray-900 dark:text-gray-100">{categoryLabel(selected.category)}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-gray-400">Priority</dt>
                        <dd className="m-0 mt-1">
                          <Badge tone={PRIORITY_META[selected.priority]?.tone ?? "gray"} dot>
                            {PRIORITY_META[selected.priority]?.label ?? selected.priority}
                          </Badge>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-gray-400">Opened</dt>
                        <dd className="m-0 mt-0.5 text-gray-900 dark:text-gray-100">{dayjs(selected.created_at).format("D MMM YYYY, h:mm A")}</dd>
                      </div>
                      {!isOpen(selected) && (
                        <div>
                          <dt className="text-gray-500 dark:text-gray-400">{selected.status === "closed" ? "Closed" : "Resolved"}</dt>
                          <dd className="m-0 mt-0.5 text-gray-900 dark:text-gray-100">{dayjs(selected.updated_at).format("D MMM YYYY, h:mm A")}</dd>
                        </div>
                      )}
                      {selected.admin_notes && (
                        <div>
                          <dt className="text-gray-500 dark:text-gray-400">Resolution note</dt>
                          <dd className="m-0 mt-1 rounded-md bg-gray-50 dark:bg-white/[0.03] px-2.5 py-2 text-gray-800 dark:text-gray-200 whitespace-pre-wrap">{selected.admin_notes}</dd>
                        </div>
                      )}
                    </dl>
                  </aside>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <Modal
        open={resolveOpen}
        onCancel={() => setResolveOpen(false)}
        onOk={resolve}
        okText="Resolve ticket"
        okButtonProps={{ loading: resolving }}
        title="Resolve this ticket?"
        centered
        className="vd-modal"
      >
        <div className="space-y-3 pt-1">
          <p className="m-0 text-[13px] text-gray-600 dark:text-gray-300">
            {person?.name} won't be able to reply in this chat any more. They can open a new ticket if they need more help.
          </p>
          <div>
            <label htmlFor="resolve-note" className="block mb-1.5 text-[13px] font-medium text-gray-900 dark:text-gray-50">
              Resolution note <span className="font-normal text-gray-400">(optional, for the team)</span>
            </label>
            <Input.TextArea id="resolve-note" rows={3} maxLength={500} showCount value={resolveNote} onChange={(e) => setResolveNote(e.target.value)} placeholder="What was the problem and how was it fixed?" />
          </div>
          <Checkbox checked={sendClosing} onChange={(e) => setSendClosing(e.target.checked)}>
            Send a closing message to {person?.name}
          </Checkbox>
          {sendClosing && <p className="m-0 -mt-1 pl-6 text-[12px] text-gray-500 dark:text-gray-400">"{CLOSING_MESSAGE}"</p>}
        </div>
      </Modal>
    </div>
  );
};

export default SupportTickets;
