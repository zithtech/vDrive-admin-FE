import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as AntdApp, Avatar, Button, Checkbox, Dropdown, Input, Modal, Tooltip, type MenuProps } from "antd";
import dayjs from "dayjs";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ChartColumn,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Headset,
  HelpCircle,
  MessageSquare,
  MessageSquareReply,
  PanelRightClose,
  PanelRightOpen,
  Phone,
  RefreshCw,
  SendHorizontal,
  UserCheck,
  UserX,
} from "lucide-react";
import { useSocket } from "../hooks/useSocket";
import { useAppSelector } from "../store/hooks";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { initialsOf } from "../utils/initials";
import { supportApi, type InboxSide, type ManagePatch } from "../api/supportApi";
import { EmptyState, PageHeader, SearchInput, SegmentedTabs, StatTab, type Tone } from "../components/ui";
import TicketList from "../components/Support/TicketList";
import ChatThread from "../components/Support/ChatThread";
import TicketDetails from "../components/Support/TicketDetails";
import AssignMenu from "../components/Support/AssignMenu";
import {
  CLOSING_MESSAGE,
  MORE_INFO_MESSAGE,
  apiSide,
  isOpen,
  isPersonSender,
  minutesLabel,
  needsReply,
  personOf,
  quickReplies,
  shortId,
  sideOf,
  waitingForInfo,
  type Agent,
  type ChatMessage,
  type SupportTicket,
} from "../components/Support/supportUtils";

type SideFilter = "all" | "drivers" | "customers";
type View = "needs_reply" | "mine" | "unassigned" | "waiting" | "open" | "done";

const VIEWS: { key: View; label: string }[] = [
  { key: "open", label: "All open" },
  { key: "needs_reply", label: "Needs reply" },
  { key: "mine", label: "Mine" },
  { key: "unassigned", label: "Unassigned" },
  { key: "waiting", label: "Waiting on them" },
  { key: "done", label: "Finished" },
];

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
const timeOf = (t: SupportTicket) => new Date(t.last_message_at || t.updated_at || t.created_at).getTime();
/** Their turn: the latest message is theirs and we haven't asked them for anything. */
const ourTurn = (t: SupportTicket) => needsReply(t) && !waitingForInfo(t);

type RawMessage = Partial<ChatMessage> & { ticketId?: string; senderId?: string; senderType?: string };
const normalise = (m: RawMessage, ticketId: string): ChatMessage => ({
  id: String(m.id ?? `rx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
  ticket_id: ticketId,
  sender_id: m.sender_id ?? m.senderId ?? "",
  sender_type: m.sender_type ?? m.senderType ?? "system",
  message: m.message ?? "",
  created_at: m.created_at || new Date().toISOString(),
  is_read: m.is_read,
});

const SupportTickets: React.FC = () => {
  const navigate = useNavigate();
  const { modal } = AntdApp.useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const { socket, isConnected } = useSocket();
  const me = useAppSelector((s) => s.auth.currentUser);
  const meId = me?.id;
  const canManage = useHasPermission("support_tickets", "update");
  const canReply = useHasPermission("support_tickets", "create");

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [side, setSide] = useState<SideFilter>("all");
  const [view, setView] = useState<View>("open");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileChat, setMobileChat] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [askInfo, setAskInfo] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(() => window.innerWidth >= 1280);

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveNote, setResolveNote] = useState("");
  const [sendClosing, setSendClosing] = useState(true);
  const [resolving, setResolving] = useState(false);

  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;
  const ticketsRef = useRef<SupportTicket[]>([]);
  ticketsRef.current = tickets;

  const selected = useMemo(() => tickets.find((t) => t.id === selectedId) ?? null, [tickets, selectedId]);

  const patchTicket = useCallback((id: string, patch: Partial<SupportTicket> | ((t: SupportTicket) => Partial<SupportTicket>)) => {
    setTickets((list) => list.map((t) => (t.id === id ? { ...t, ...(typeof patch === "function" ? patch(t) : patch) } : t)));
  }, []);

  const upsert = useCallback((t: SupportTicket) => {
    setTickets((list) => (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? { ...x, ...t } : x)) : [t, ...list]));
  }, []);

  /* ───────── Loading ───────── */

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [drivers, riders, team] = await Promise.all([supportApi.list("driver"), supportApi.list("user"), supportApi.agents().catch(() => [] as Agent[])]);
      const all = [...drivers, ...riders];
      setTickets(all);
      setAgents(team);
      setFailed(false);
      return all;
    } catch {
      setFailed(true); // the global API error toast explains why
      return null;
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  // First load + deep link (?ticketId=…) from the "new support message" toasts.
  useEffect(() => {
    const deepId = searchParams.get("ticketId");
    (async () => {
      const list = loaded ? ticketsRef.current : await fetchAll();
      if (!deepId || !list) return;
      const t = list.find((x) => x.id === deepId);
      if (t) {
        setSide("all");
        setView(isOpen(t) ? "open" : "done");
        setSelectedId(t.id);
        setMobileChat(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const markRead = useCallback(
    (t: SupportTicket) => {
      patchTicket(t.id, { unread_count: 0 });
      supportApi.markRead(apiSide(t), t.id).catch(() => undefined);
    },
    [patchTicket],
  );

  const loadMessages = useCallback(
    async (t: SupportTicket, opts: { jumpToUnread?: boolean } = {}) => {
      setMessagesLoading(true);
      try {
        const list = await supportApi.messages(apiSide(t), t.id);
        if (selectedRef.current !== t.id) return;
        setMessages(list);
        if (opts.jumpToUnread) {
          const first = isOpen(t) && (t.unread_count || 0) > 0 ? list.find((m) => isPersonSender(m.sender_type) && m.is_read === false) : null;
          setFirstUnreadId(first?.id ?? null);
        }
        if ((t.unread_count || 0) > 0) markRead(t);
      } catch {
        // the global API error toast explains why
      } finally {
        setMessagesLoading(false);
      }
    },
    [markRead],
  );

  /* ───────── Selected ticket: messages + live room ───────── */

  useEffect(() => {
    setReply("");
    setAskInfo(false);
    setFirstUnreadId(null);
    setMessages([]);
    if (!selected) return;
    loadMessages(selected, { jumpToUnread: true });
    if (!socket) return;

    const id = selected.id;
    const join = () => socket.emit("joinSupportTicket", { ticketId: id });
    if (socket.connected) join();
    socket.on("connect", join);

    const onMessage = (raw: RawMessage) => {
      if ((raw.ticket_id ?? raw.ticketId) !== id) return;
      const m = normalise(raw, id);
      if (m.sender_type === "admin" && m.sender_id === meId) return; // already on screen
      setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
      if (m.sender_type === "system" || m.sender_type === "bot") return;
      patchTicket(id, (t) => ({
        last_message: m.message,
        last_sender_type: m.sender_type,
        last_message_at: m.created_at,
        ...(isPersonSender(m.sender_type) ? { last_person_message_at: m.created_at } : {}),
        ...(m.sender_type === "admin" && !t.first_response_at ? { first_response_at: m.created_at } : {}),
      }));
      if (isPersonSender(m.sender_type)) {
        const t = ticketsRef.current.find((x) => x.id === id);
        if (t && document.visibilityState === "visible") markRead(t);
        else patchTicket(id, (x) => ({ unread_count: (x.unread_count || 0) + 1 }));
      }
    };
    const onStatus = (d: { ticketId: string; status: SupportTicket["status"] }) => d?.ticketId && patchTicket(d.ticketId, { status: d.status });

    socket.on("receiveSupportMessage", onMessage);
    socket.on("TICKET_STATUS_UPDATE", onStatus);
    return () => {
      socket.off("connect", join);
      socket.off("receiveSupportMessage", onMessage);
      socket.off("TICKET_STATUS_UPDATE", onStatus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, socket]);

  /* ───────── Live inbox (every ticket, both sides) ───────── */

  useEffect(() => {
    if (!socket) return;

    const onNewTicket = (s: InboxSide) => async (payload: SupportTicket) => {
      if (!payload?.id) return;
      const full = await supportApi.get(s, payload.id).catch(() => null);
      upsert(full || { ...payload, status: payload.status || "open", unread_count: payload.unread_count ?? 0 });
    };
    const onDriverTicket = onNewTicket("driver");
    const onUserTicket = onNewTicket("user");

    const onClosed = (d: { ticketId?: string }) => d?.ticketId && patchTicket(d.ticketId, { status: "closed" });

    const onPersonMessage = (s: InboxSide) => async (raw: RawMessage) => {
      const tid = raw.ticket_id ?? raw.ticketId;
      if (!tid || tid === selectedRef.current) return; // the open chat handles its own room
      const m = normalise(raw, tid);
      if (!ticketsRef.current.some((t) => t.id === tid)) {
        const full = await supportApi.get(s, tid).catch(() => null);
        if (full) upsert(full);
        return;
      }
      patchTicket(tid, (t) => ({
        last_message: m.message,
        last_sender_type: m.sender_type,
        last_message_at: m.created_at,
        last_person_message_at: m.created_at,
        unread_count: (t.unread_count || 0) + 1,
      }));
    };
    const onDriverMessage = onPersonMessage("driver");
    const onUserMessage = onPersonMessage("user");

    const onUpdated = (d: { ticket?: SupportTicket }) => d?.ticket?.id && upsert(d.ticket);
    const onRead = (d: { ticketId?: string }) => d?.ticketId && patchTicket(d.ticketId, { unread_count: 0 });

    socket.on("ADMIN_SUPPORT_TICKET_ALERT", onDriverTicket);
    socket.on("ADMIN_SUPPORT_USER_TICKET_ALERT", onUserTicket);
    socket.on("ADMIN_SUPPORT_TICKET_CLOSED", onClosed);
    socket.on("ADMIN_USER_SUPPORT_TICKET_CLOSED", onClosed);
    socket.on("ADMIN_SUPPORT_MESSAGE_NOTIFICATION", onDriverMessage);
    socket.on("ADMIN_USER_SUPPORT_MESSAGE_NOTIFICATION", onUserMessage);
    socket.on("ADMIN_SUPPORT_TICKET_UPDATED", onUpdated);
    socket.on("ADMIN_SUPPORT_TICKET_READ", onRead);
    return () => {
      socket.off("ADMIN_SUPPORT_TICKET_ALERT", onDriverTicket);
      socket.off("ADMIN_SUPPORT_USER_TICKET_ALERT", onUserTicket);
      socket.off("ADMIN_SUPPORT_TICKET_CLOSED", onClosed);
      socket.off("ADMIN_USER_SUPPORT_TICKET_CLOSED", onClosed);
      socket.off("ADMIN_SUPPORT_MESSAGE_NOTIFICATION", onDriverMessage);
      socket.off("ADMIN_USER_SUPPORT_MESSAGE_NOTIFICATION", onUserMessage);
      socket.off("ADMIN_SUPPORT_TICKET_UPDATED", onUpdated);
      socket.off("ADMIN_SUPPORT_TICKET_READ", onRead);
    };
  }, [socket, patchTicket, upsert]);

  /* ───────── Actions ───────── */

  const manage = useCallback(
    async (t: SupportTicket, patch: ManagePatch, key: string): Promise<boolean> => {
      setBusy(key);
      try {
        const updated = await supportApi.manage(apiSide(t), t.id, patch);
        if (updated) upsert(updated);
        return true;
      } catch {
        return false; // the global API error toast explains why
      } finally {
        setBusy(null);
      }
    },
    [upsert],
  );

  const assign = (t: SupportTicket, adminId: string | null) => {
    const label = adminId === meId ? "you" : adminId ? agents.find((a) => a.id === adminId)?.name || "them" : null;
    const run = () => manage(t, { assigned_to: adminId }, "assign").then((ok) => ok && messageApi?.success(label ? `Assigned to ${label}` : "Ticket unassigned"));
    if (t.assigned_to && adminId && t.assigned_to !== adminId) {
      modal.confirm({
        title: `Take this ticket from ${t.assigned_to === meId ? "yourself" : t.assigned_name || "a teammate"}?`,
        content: `It moves to ${label === "you" ? "your" : `${label}'s`} queue.`,
        okText: "Reassign",
        onOk: run,
      });
      return;
    }
    run();
  };

  /** Sends over the live socket and waits for the admin backend to take it. */
  const emitMessage = useCallback(
    (t: SupportTicket, text: string, existingId?: string) => {
      if (!socket?.connected) {
        messageApi?.error("You're offline — message not sent. Check your connection and try again.");
        return false;
      }
      const localId = existingId || `local-${Date.now()}`;
      const now = new Date().toISOString();
      if (existingId) {
        setMessages((prev) => prev.map((m) => (m.id === localId ? { ...m, pending: true, failed: false } : m)));
      } else {
        setMessages((prev) => [...prev, { id: localId, ticket_id: t.id, sender_id: meId || "", sender_type: "admin", message: text, created_at: now, pending: true }]);
      }
      socket.timeout(10000).emit("sendSupportMessage", { ticketId: t.id, senderId: meId, senderType: "admin", message: text }, (err: Error | null, res?: { ok?: boolean }) => {
        const ok = !err && res?.ok !== false;
        setMessages((prev) => prev.map((m) => (m.id === localId ? { ...m, pending: false, failed: !ok } : m)));
      });
      patchTicket(t.id, (x) => ({ last_message: text, last_sender_type: "admin", last_message_at: now, first_response_at: x.first_response_at || now }));
      return true;
    },
    [socket, meId, patchTicket],
  );

  const send = () => {
    const text = reply.trim();
    if (!text || !selected) return;
    if (!emitMessage(selected, text)) return;
    setReply("");
    const patch: ManagePatch = {};
    // Replying to an unowned ticket makes it yours, so nobody else picks it up.
    if (canManage && !selected.assigned_to) patch.assigned_to = "me";
    if (canManage && askInfo) patch.needs_info = true;
    if (Object.keys(patch).length) manage(selected, patch, "auto");
    setAskInfo(false);
  };

  const resolve = async () => {
    if (!selected) return;
    setResolving(true);
    try {
      if (sendClosing) emitMessage(selected, CLOSING_MESSAGE);
      const updated = await supportApi.resolve(apiSide(selected), selected.id, resolveNote.trim());
      if (updated) upsert(updated);
      messageApi?.success("Ticket resolved — the chat in the app is closed");
      setResolveOpen(false);
      setResolveNote("");
    } catch {
      // the global API error toast explains why
    } finally {
      setResolving(false);
    }
  };

  /* ───────── Derived ───────── */

  const sideTickets = useMemo(() => (side === "all" ? tickets : tickets.filter((t) => sideOf(t) === side)), [tickets, side]);

  const inView = useCallback(
    (t: SupportTicket, v: View) => {
      switch (v) {
        case "open":
          return isOpen(t);
        case "needs_reply":
          return ourTurn(t);
        case "mine":
          return isOpen(t) && !!meId && t.assigned_to === meId;
        case "unassigned":
          return isOpen(t) && !t.assigned_to;
        case "waiting":
          return isOpen(t) && !ourTurn(t);
        case "done":
          return !isOpen(t);
      }
    },
    [meId],
  );

  const counts = useMemo(() => {
    const c = {} as Record<View, number>;
    VIEWS.forEach((v) => (c[v.key] = sideTickets.filter((t) => inView(t, v.key)).length));
    return c;
  }, [sideTickets, inView]);

  const sideCounts = useMemo(
    () => ({
      all: tickets.filter(isOpen).length,
      drivers: tickets.filter((t) => isOpen(t) && sideOf(t) === "drivers").length,
      customers: tickets.filter((t) => isOpen(t) && sideOf(t) === "customers").length,
    }),
    [tickets],
  );

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sideTickets
      .filter((t) => inView(t, view))
      .filter((t) => {
        if (!q) return true;
        const p = personOf(t);
        return [t.subject, t.id, p.name, p.phone, p.code, t.category, t.assigned_name].some((v) => String(v || "").toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (view === "done") return new Date(b.resolved_at || b.updated_at).getTime() - new Date(a.resolved_at || a.updated_at).getTime();
        const ra = ourTurn(a) ? 0 : 1;
        const rb = ourTurn(b) ? 0 : 1;
        if (ra !== rb) return ra - rb;
        const pa = PRIORITY_RANK[a.priority] ?? 4;
        const pb = PRIORITY_RANK[b.priority] ?? 4;
        if (pa !== pb) return pa - pb;
        // Waiting on us: longest wait first. Waiting on them: most recent first.
        return ra === 0 ? timeOf(a) - timeOf(b) : timeOf(b) - timeOf(a);
      });
  }, [sideTickets, view, search, inView]);

  const selectTicket = (t: SupportTicket) => {
    setSelectedId(t.id);
    setMobileChat(true);
    if (searchParams.get("ticketId")) setSearchParams({}, { replace: true });
  };

  const agentNames = useMemo(() => Object.fromEntries(agents.map((a) => [a.id, a.name])), [agents]);
  const person = selected ? personOf(selected) : null;
  const replies = selected ? quickReplies(sideOf(selected), me?.name || "") : [];
  const otherOwner = selected && selected.assigned_to && selected.assigned_to !== meId ? selected.assigned_name || "A teammate" : null;

  const emptyTitle = search
    ? "No tickets match"
    : ({ done: "Nothing finished yet", needs_reply: "All caught up", mine: "Nothing assigned to you", unassigned: "Every open ticket has an owner", waiting: "Not waiting on anyone", open: "No open tickets" } as Record<View, string>)[view];

  const stats = useMemo(() => {
    const waitingOnUs = sideTickets.filter(ourTurn);
    const oldest = waitingOnUs.reduce<number | null>((min, t) => {
      const ts = timeOf(t);
      return min == null || ts < min ? ts : min;
    }, null);
    return {
      oldestMins: oldest == null ? null : (Date.now() - oldest) / 60000,
      askedInfo: sideTickets.filter(waitingForInfo).length,
      finishedToday: sideTickets.filter((t) => !isOpen(t) && dayjs(t.resolved_at || t.updated_at).isSame(dayjs(), "day")).length,
    };
  }, [sideTickets]);

  const tiles: { key: View; label: string; hint: string; icon: React.ReactNode; tone: Tone }[] = [
    {
      key: "needs_reply",
      label: "Needs your reply",
      hint: stats.oldestMins != null ? `Oldest waiting ${minutesLabel(stats.oldestMins)}` : "Nobody is waiting",
      icon: <MessageSquareReply size={18} />,
      tone: counts.needs_reply ? "amber" : "gray",
    },
    { key: "unassigned", label: "Unassigned", hint: counts.unassigned ? "Take one to start" : "Every ticket has an owner", icon: <UserX size={18} />, tone: counts.unassigned ? "red" : "gray" },
    { key: "mine", label: "Assigned to me", hint: "Your open tickets", icon: <UserCheck size={18} />, tone: "brand" },
    { key: "waiting", label: "Waiting on them", hint: stats.askedInfo ? `${stats.askedInfo} asked for more info` : "Ball is in their court", icon: <Clock size={18} />, tone: "sky" },
    { key: "done", label: "Finished", hint: `${stats.finishedToday} today`, icon: <CheckCheck size={18} />, tone: "green" },
  ];
  const viewLabel = view === "open" ? "All open tickets" : tiles.find((t) => t.key === view)?.label ?? "";

  const templateItems: MenuProps["items"] = [
    ...(canManage ? [{ key: "__info", icon: <HelpCircle size={14} />, label: "Not clear? Ask for more details" }, { type: "divider" as const }] : []),
    ...replies.map((r) => ({ key: r.label, label: <span title={r.text}>{r.label}</span> })),
  ];
  const applyTemplate = (key: string) => {
    if (key === "__info") {
      setReply(MORE_INFO_MESSAGE);
      setAskInfo(true);
      return;
    }
    const r = replies.find((x) => x.label === key);
    if (r) setReply(r.text);
  };

  // New → In progress → Resolved, as one line the team can read at a glance.
  const step = !selected ? 0 : !isOpen(selected) ? 3 : selected.assigned_to ? 2 : 1;
  const steps = [
    { n: 1, label: "New", sub: selected?.first_response_at ? "Answered" : "Not answered yet" },
    { n: 2, label: "In progress", sub: selected?.assigned_to ? (selected.assigned_to === meId ? "You" : selected.assigned_name || "Teammate") : "No owner" },
    { n: 3, label: selected?.status === "closed" ? "Ended by them" : "Resolved", sub: selected && !isOpen(selected) ? dayjs(selected.resolved_at || selected.updated_at).format("D MMM, h:mm A") : "" },
  ];

  return (
    <div className="vd-page">
      <PageHeader
        title="Support"
        description="Answer drivers and riders who asked to talk to a person"
        icon={<Headset size={20} />}
        actions={
          <>
            <SegmentedTabs<SideFilter>
              items={[
                { key: "all", label: "Everyone", count: sideCounts.all },
                { key: "drivers", label: "Drivers", count: sideCounts.drivers },
                { key: "customers", label: "Riders", count: sideCounts.customers },
              ]}
              value={side}
              onChange={setSide}
            />
            <Tooltip title={isConnected ? "New messages arrive instantly" : "Not connected — new messages won't appear until you refresh"}>
              <span className="hidden items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400 lg:inline-flex">
                <span className={`h-2 w-2 rounded-full ${isConnected ? "animate-pulse bg-emerald-500" : "bg-red-500"}`} />
                {isConnected ? "Live" : "Offline"}
              </span>
            </Tooltip>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={() => fetchAll()} />
            </Tooltip>
            <Tooltip title="Analytics">
              <Button aria-label="Analytics" icon={<ChartColumn size={15} />} onClick={() => navigate("/support-analytics")} />
            </Tooltip>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-5 md:px-6">
        {/* ── Queues ── */}
        <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-5" role="tablist" aria-label="Queues">
          {tiles.map((t) => (
            <StatTab
              key={t.key}
              label={t.label}
              hint={t.hint}
              value={counts[t.key]}
              icon={t.icon}
              tone={t.tone}
              active={view === t.key}
              loading={!loaded}
              onClick={() => setView(view === t.key ? "open" : t.key)}
            />
          ))}
        </div>

        <section className="vd-card flex min-h-[520px] flex-1 overflow-hidden">
          {/* ── Ticket list ── */}
          <aside className={`${mobileChat ? "hidden md:flex" : "flex"} min-h-0 w-full shrink-0 flex-col border-r border-gray-100 dark:border-gray-800 md:w-[340px]`} aria-label="Tickets">
            <div className="space-y-2 border-b border-gray-100 p-3 dark:border-gray-800">
              <div className="flex items-center justify-between gap-2">
                <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-white">
                  {viewLabel} <span className="font-normal tabular-nums text-gray-400">{list.length}</span>
                </p>
                {view !== "open" ? (
                  <Button size="small" type="link" className="!px-0" onClick={() => setView("open")}>
                    Show all open
                  </Button>
                ) : (
                  <span className="text-[11px] text-gray-400">Needs reply first</span>
                )}
              </div>
              <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, subject or ID" className="w-full" />
            </div>

            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
              {failed && !tickets.length ? (
                <div className="py-10">
                  <EmptyState icon={<AlertTriangle size={20} />} title="Couldn't load tickets" description="The support service didn't respond." action={<Button onClick={() => fetchAll()}>Try again</Button>} />
                </div>
              ) : (
                <TicketList
                  tickets={list}
                  selectedId={selectedId}
                  meId={meId}
                  loaded={loaded}
                  emptyTitle={emptyTitle}
                  emptyText={view === "open" && !search ? "New chats appear here the moment someone asks for an agent." : undefined}
                  onSelect={selectTicket}
                />
              )}
            </div>
          </aside>

          {/* ── Conversation ── */}
          <div className={`${mobileChat ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
            {!selected || !person ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
                <EmptyState icon={<MessageSquare size={20} />} title="Pick a ticket to start" description="Choose a conversation on the left. Tickets waiting for your reply are at the top." />
                {counts.needs_reply > 0 && list[0] && (
                  <Button type="primary" icon={<MessageSquareReply size={15} />} onClick={() => selectTicket(list[0])}>
                    Open the oldest waiting ticket
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* Who and what */}
                <header className="flex shrink-0 items-center gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                  <Button type="text" className="md:!hidden" aria-label="Back to tickets" icon={<ArrowLeft size={16} />} onClick={() => setMobileChat(false)} />
                  <Avatar size={40} className="shrink-0 !bg-brand-50 !font-semibold !text-brand-700 dark:!bg-brand-400/15 dark:!text-brand-300">
                    {initialsOf(person.name)}
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-gray-900 dark:text-gray-50">{person.name}</span>
                      <span className="inline-flex h-5 items-center rounded-full bg-gray-100 px-1.5 text-[11px] text-gray-600 dark:bg-white/5 dark:text-gray-300">{person.role}</span>
                      {person.phone && (
                        <a href={`tel:${person.phone}`} className="inline-flex items-center gap-1 text-[12.5px] tabular-nums text-gray-500 hover:text-brand-700 dark:text-gray-400 dark:hover:text-brand-300">
                          <Phone size={12} /> {person.phone}
                        </a>
                      )}
                    </div>
                    <p className="m-0 truncate text-[13px] text-gray-600 dark:text-gray-300">
                      {selected.subject} <span className="text-gray-400">· {shortId(selected.id)}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Tooltip title="Reload messages">
                      <Button type="text" aria-label="Reload messages" icon={<RefreshCw size={15} className={messagesLoading ? "animate-spin" : ""} />} onClick={() => loadMessages(selected)} />
                    </Tooltip>
                    <Tooltip title={showDetails ? "Hide details" : "Show details"}>
                      <Button type="text" aria-label="Toggle details" aria-pressed={showDetails} icon={showDetails ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />} onClick={() => setShowDetails((v) => !v)} />
                    </Tooltip>
                  </div>
                </header>

                {/* Where it stands + the next action */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/60 px-4 py-2.5 dark:border-gray-800 dark:bg-white/[0.02]">
                  <ol className="m-0 flex list-none items-center gap-1 p-0" aria-label="Ticket progress">
                    {steps.map((s, i) => {
                      const done = step > s.n || (step === 3 && s.n === 3);
                      const current = step === s.n && step !== 3;
                      return (
                        <li key={s.n} className="flex items-center gap-1">
                          {i > 0 && <span className={`mx-1 h-px w-6 ${step >= s.n ? "bg-brand-400" : "bg-gray-200 dark:bg-gray-700"}`} />}
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                              done ? "bg-brand-600 text-white dark:bg-brand-500" : current ? "bg-white text-brand-700 ring-2 ring-brand-500 dark:bg-gray-900 dark:text-brand-300" : "bg-gray-200 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                            }`}
                          >
                            {done ? <Check size={12} strokeWidth={3} /> : s.n}
                          </span>
                          <span className="hidden flex-col leading-tight sm:flex">
                            <span className={`text-[12px] font-medium ${done || current ? "text-gray-900 dark:text-white" : "text-gray-400"}`}>{s.label}</span>
                            {s.sub && <span className="text-[11px] text-gray-400">{s.sub}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ol>

                  {canManage && isOpen(selected) && (
                    <div className="flex items-center gap-2">
                      {!selected.assigned_to ? (
                        <Button icon={<UserCheck size={14} />} loading={busy === "assign"} onClick={() => assign(selected, meId as string)}>
                          Take it
                        </Button>
                      ) : (
                        <AssignMenu ticket={selected} agents={agents} meId={meId} loading={busy === "assign"} onAssign={(id) => assign(selected, id)} />
                      )}
                      <Button type="primary" icon={<CheckCircle2 size={14} />} onClick={() => setResolveOpen(true)}>
                        Resolve
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex min-h-0 flex-1">
                  <div className="flex min-w-0 flex-1 flex-col">
                    {(otherOwner || waitingForInfo(selected)) && isOpen(selected) && (
                      <div className="shrink-0 space-y-1.5 border-b border-gray-100 px-4 py-2 dark:border-gray-800">
                        {otherOwner && (
                          <p className="m-0 text-[12px] text-gray-600 dark:text-gray-300">
                            <span className="font-medium">{otherOwner}</span> is handling this. You can still reply — {person.name} sees every reply as T2Drive Support.
                          </p>
                        )}
                        {waitingForInfo(selected) && (
                          <div className="flex items-center justify-between gap-2 text-[12px] text-sky-800 dark:text-sky-200">
                            <span className="inline-flex items-center gap-1.5">
                              <HelpCircle size={13} /> You asked {person.name} for more details. It moves back to “Needs your reply” when they answer.
                            </span>
                            {canManage && (
                              <Button size="small" type="link" loading={busy === "info"} onClick={() => manage(selected, { needs_info: false }, "info")}>
                                Clear
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <ChatThread
                      messages={messages}
                      loading={messagesLoading}
                      meId={meId}
                      personName={person.name}
                      agentNames={agentNames}
                      firstUnreadId={firstUnreadId}
                      onRetry={(m) => emitMessage(selected, m.message, m.id)}
                    />

                    {isOpen(selected) ? (
                      canReply ? (
                        <div className="shrink-0 border-t border-gray-100 p-3 dark:border-gray-800">
                          <div className="rounded-xl border border-gray-200 bg-white focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-500/15 dark:border-gray-700 dark:bg-gray-900">
                            <Input.TextArea
                              variant="borderless"
                              value={reply}
                              onChange={(e) => setReply(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                  e.preventDefault();
                                  send();
                                }
                              }}
                              autoSize={{ minRows: 2, maxRows: 7 }}
                              placeholder={`Write to ${person.name}…`}
                              aria-label="Reply"
                              className="!px-3 !pt-2.5"
                            />
                            <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-2 py-1.5 dark:border-gray-800">
                              <div className="flex items-center gap-1">
                                <Dropdown trigger={["click"]} placement="topLeft" menu={{ items: templateItems, onClick: ({ key }) => applyTemplate(key) }}>
                                  <Button size="small" type="text" icon={<FileText size={14} />}>
                                    Templates <ChevronDown size={12} className="text-gray-400" />
                                  </Button>
                                </Dropdown>
                                {canManage && (
                                  <Button
                                    size="small"
                                    type="text"
                                    icon={<HelpCircle size={14} />}
                                    className={askInfo ? "!text-sky-700 dark:!text-sky-300" : ""}
                                    onClick={() => {
                                      if (askInfo) setAskInfo(false);
                                      else applyTemplate("__info");
                                    }}
                                  >
                                    {askInfo ? "Asking for details" : "Not clear?"}
                                  </Button>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="hidden text-[11px] text-gray-400 sm:inline">Enter to send · Shift+Enter new line</span>
                                <Button type="primary" size="small" icon={<SendHorizontal size={14} />} disabled={!reply.trim() || !isConnected} onClick={send}>
                                  Send
                                </Button>
                              </div>
                            </div>
                          </div>
                          {(askInfo || (canManage && !selected.assigned_to)) && (
                            <p className="m-0 mt-1.5 px-1 text-[11.5px] text-gray-500 dark:text-gray-400">
                              {[canManage && !selected.assigned_to ? "Sending assigns this ticket to you." : "", askInfo ? "It will wait for their answer under “Waiting on them”." : ""].filter(Boolean).join(" ")}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="m-0 shrink-0 border-t border-gray-100 px-4 py-3 text-[12.5px] text-gray-500 dark:border-gray-800 dark:text-gray-400">Your role can read tickets but not reply.</p>
                      )
                    ) : (
                      <div className="flex shrink-0 items-center gap-2 border-t border-gray-100 px-4 py-3 text-[12.5px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
                        <CheckCheck size={15} className="text-emerald-500" />
                        {selected.status === "closed"
                          ? `${person.name} ended this chat.`
                          : `Resolved${selected.resolved_by_name ? ` by ${selected.resolved_by === meId ? "you" : selected.resolved_by_name}` : ""}.`}{" "}
                        Replies are off — they can open a new ticket from the app.
                      </div>
                    )}
                  </div>

                  {showDetails && (
                    <TicketDetails
                      ticket={selected}
                      agents={agents}
                      meId={meId}
                      canManage={canManage}
                      busy={busy}
                      onManage={(patch, key) => manage(selected, patch, key)}
                      onOpenProfile={() =>
                        sideOf(selected) === "drivers"
                          ? navigate(person.id ? `/drivers/${encodeURIComponent(person.id)}` : "/drivers")
                          : navigate("/customers", { state: { openCustomerDrawer: person.id } })
                      }
                    />
                  )}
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
            The live chat closes in {person?.name}'s app and they go back to the help bot. They can open a new ticket if they need more help.
          </p>
          {selected && ourTurn(selected) && (
            <p className="m-0 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              Their last message hasn't been answered yet.
            </p>
          )}
          <div>
            <label htmlFor="resolve-note" className="mb-1.5 block text-[13px] font-medium text-gray-900 dark:text-gray-50">
              Resolution note <span className="font-normal text-gray-400">(optional, for the team)</span>
            </label>
            <Input.TextArea id="resolve-note" rows={3} maxLength={2000} showCount value={resolveNote} onChange={(e) => setResolveNote(e.target.value)} placeholder="What was the problem and how was it fixed?" />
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
