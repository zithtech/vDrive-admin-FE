import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App as AntdApp, Button, Checkbox, Dropdown, Input, Modal, Select, Table, Tooltip, type MenuProps } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import {
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  Car,
  ChartColumn,
  Clock,
  History,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Phone,
  PhoneCall,
  Play,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  UserCheck,
  UserRound,
  UsersRound,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../hooks/useSocket";
import { useAppSelector } from "../store/hooks";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { callsApi } from "../api/callsApi";
import { supportApi } from "../api/supportApi";
import type { Agent } from "../components/Support/supportUtils";
import { Badge, EmptyState, PageHeader, SearchInput, SegmentedTabs, StatTab, type Tone } from "../components/ui";
import LogCallDrawer from "../components/Calls/LogCallDrawer";
import CallbackDrawer from "../components/Calls/CallbackDrawer";
import {
  DUE_PRESETS,
  OUTCOME_META,
  OUTCOME_ORDER,
  PRIORITY_META,
  REASONS,
  SUPPORT_LINE,
  dueLabel,
  durationLabel,
  isOverdue,
  partyLabel,
  personCode,
  personName,
  reasonLabel,
  needsResult,
  providerStatusLabel,
  telHref,
  type Callback,
  type CallOutcome,
  type CallSummary,
  type FinalOutcome,
  type ProviderInfo,
  type PartyType,
  type SupportCall,
} from "../components/Calls/callUtils";

type View = "due" | "mine" | "open" | "write" | "today" | "log";
type PartyFilter = "all" | PartyType;

const PAGE_SIZE = 25;

const PartyIcon = ({ type }: { type: PartyType }) =>
  type === "driver" ? <Car size={15} /> : type === "user" ? <UserRound size={15} /> : <Phone size={15} />;

/** With Exotel on, rings the admin's phone and connects the person; otherwise opens the device's phone app. */
const CallButton = ({ phone, onDial, loading }: { phone: string; onDial?: () => void; loading?: boolean }) =>
  onDial ? (
    <Tooltip title={`Call ${phone} through Exotel — your phone rings first`}>
      <Button size="small" icon={<PhoneCall size={13} />} loading={loading} onClick={(e) => (e.stopPropagation(), onDial())}>
        Call
      </Button>
    </Tooltip>
  ) : (
    <Tooltip title={`Call ${phone} — opens your phone app`}>
      <a href={telHref(phone)} onClick={(e) => e.stopPropagation()}>
        <Button size="small" icon={<PhoneCall size={13} />}>
          Call
        </Button>
      </a>
    </Tooltip>
  );

type DialTarget = Pick<SupportCall, "party_type" | "driver_id" | "user_id" | "phone_number" | "caller_name"> & { reason?: string; callback?: Callback | null };

const SupportCalls = () => {
  const navigate = useNavigate();
  const { modal } = AntdApp.useApp();
  const { socket, isConnected } = useSocket();
  const meId = useAppSelector((s) => s.auth.currentUser)?.id as string | undefined;
  const canLog = useHasPermission("support_tickets", "create");
  const canManage = useHasPermission("support_tickets", "update");

  const [view, setView] = useState<View>("due");
  const [summary, setSummary] = useState<CallSummary | null>(null);
  const [callbacks, setCallbacks] = useState<Callback[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  // Call log
  const [calls, setCalls] = useState<SupportCall[]>([]);
  const [callsTotal, setCallsTotal] = useState(0);
  const [callsLoading, setCallsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [outcome, setOutcome] = useState<FinalOutcome | undefined>();
  const [party, setParty] = useState<PartyFilter>("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const [callsTick, setCallsTick] = useState(0);

  const [logOpen, setLogOpen] = useState(false);
  const [workCallback, setWorkCallback] = useState<Callback | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [editing, setEditing] = useState<SupportCall | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Exotel
  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [activeCall, setActiveCall] = useState<SupportCall | null>(null);
  const [dialingKey, setDialingKey] = useState<string | null>(null);
  const [phoneSetup, setPhoneSetup] = useState<DialTarget | "edit" | null>(null);
  const [playing, setPlaying] = useState<{ call: SupportCall; url: string | null } | null>(null);
  const canDial = !!provider?.configured && canLog;

  const isCallbackView = view === "due" || view === "mine" || view === "open";

  const fetchQueue = useCallback(async (spin = false) => {
    if (spin) setRefreshing(true);
    try {
      const [s, cbs] = await Promise.all([callsApi.summary(), callsApi.callbacks({ status: "pending" })]);
      setSummary(s);
      setCallbacks(cbs);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoaded(true);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchQueue();
    supportApi.agents().then(setAgents).catch(() => setAgents([]));
    callsApi.provider().then(setProvider).catch(() => setProvider(null));
  }, [fetchQueue]);

  // Re-render "in 5m / overdue" labels and move callbacks into "due" as their time arrives.
  const [, setClock] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setClock((c) => c + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  // Call log: server-side filters and paging.
  const debouncedSearch = useDebounced(search, 350);
  useEffect(() => {
    if (isCallbackView) return;
    let live = true;
    setCallsLoading(true);
    callsApi
      .calls({
        page,
        limit: PAGE_SIZE,
        q: debouncedSearch || undefined,
        outcome: view === "write" ? "in_progress" : outcome,
        party: party === "all" ? undefined : party,
        from: view === "today" ? dayjs().startOf("day").toISOString() : undefined,
        mine: onlyMine || undefined,
      })
      .then((r) => {
        if (!live) return;
        setCalls(r.calls);
        setCallsTotal(r.total);
      })
      .catch(() => live && setCalls([]))
      .finally(() => live && setCallsLoading(false));
    return () => {
      live = false;
    };
  }, [isCallbackView, view, page, debouncedSearch, outcome, party, onlyMine, callsTick]);

  useEffect(() => setPage(1), [view, debouncedSearch, outcome, party, onlyMine]);

  const refreshAll = useCallback(
    (spin = false) => {
      fetchQueue(spin);
      setCallsTick((t) => t + 1);
    },
    [fetchQueue]
  );

  // Another admin (or Exotel) logged a call or touched a callback.
  const refreshRef = useRef(refreshAll);
  refreshRef.current = refreshAll;
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeCall?.id || null;
  useEffect(() => {
    if (!socket) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onUpdate = (p: { kind?: string; id?: string; by?: string }) => {
      // Live status of the call being written up (ringing → finished, length, recording).
      if (p?.kind === "call" && p.id && p.id === activeIdRef.current) {
        callsApi.call(p.id).then((c) => c && activeIdRef.current === c.id && setActiveCall(c));
      }
      if (p?.by === meId) return; // our own change already refreshed
      clearTimeout(timer);
      timer = setTimeout(() => refreshRef.current(), 400);
    };
    socket.on("ADMIN_SUPPORT_CALLS_UPDATED", onUpdate);
    return () => {
      clearTimeout(timer);
      socket.off("ADMIN_SUPPORT_CALLS_UPDATED", onUpdate);
    };
  }, [socket, meId]);

  /* ── Callback queue ── */
  const queue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return callbacks
      .filter((c) => (view === "due" ? isOverdue(c.due_at) : view === "mine" ? c.assigned_to === meId : true))
      .filter(
        (c) =>
          !q ||
          [personName(c), c.phone_number, personCode(c), reasonLabel(c.reason), c.notes].some((v) => v && v.toLowerCase().includes(q))
      );
  }, [callbacks, view, meId, search]);

  const oldestDue = summary?.oldest_due_at ? dueLabel(summary.oldest_due_at) : null;
  const tiles: { key: View; label: string; hint: string; value: number; icon: React.ReactNode; tone: Tone }[] = [
    {
      key: "due",
      label: "Callbacks due",
      hint: oldestDue ? `Oldest ${oldestDue}` : "Nobody waiting",
      value: summary?.callbacks_due ?? 0,
      icon: <CalendarClock size={16} />,
      tone: "red",
    },
    { key: "mine", label: "My callbacks", hint: "Booked for you", value: summary?.callbacks_mine ?? 0, icon: <UserCheck size={16} />, tone: "brand" },
    {
      key: "open",
      label: "All booked",
      hint: summary?.callbacks_unassigned ? `${summary.callbacks_unassigned} not assigned` : "Every open callback",
      value: summary?.callbacks_open ?? 0,
      icon: <UsersRound size={16} />,
      tone: "amber",
    },
    {
      key: "write",
      label: "To write up",
      hint: "Answered calls without a result",
      value: summary?.needs_result ?? 0,
      icon: <NotebookPen size={16} />,
      tone: "sky",
    },
    {
      key: "today",
      label: "Calls today",
      hint: summary ? `${summary.resolved_today} sorted · ${summary.missed_today} not reached` : "",
      value: summary?.calls_today ?? 0,
      icon: <PhoneCall size={16} />,
      tone: "green",
    },
    {
      key: "log",
      label: "Call log",
      hint: summary?.avg_duration_7d ? `Avg ${durationLabel(summary.avg_duration_7d)} (7 days)` : "Every call",
      value: 0,
      icon: <History size={16} />,
      tone: "gray",
    },
  ];
  // The log tile counts all calls only once that list is open; there is no cheap total for it otherwise.
  const tileValue = (t: (typeof tiles)[number]) => (t.key === "log" ? (view === "log" ? callsTotal : "—") : t.value);

  const patchCallback = async (cb: Callback, patch: Parameters<typeof callsApi.updateCallback>[1], done: string) => {
    setBusyId(cb.id);
    try {
      await callsApi.updateCallback(cb.id, patch);
      messageApi.success(done);
      fetchQueue();
    } catch {
      fetchQueue();
    } finally {
      setBusyId(null);
    }
  };

  /** Click-to-call through Exotel, then open the result form for that call. */
  const dial = async (t: DialTarget, key: string, myPhone = provider?.myPhone) => {
    if (!myPhone) {
      setPhoneSetup(t);
      return;
    }
    setDialingKey(key);
    try {
      const call = await callsApi.dial({
        party_type: t.party_type,
        driver_id: t.driver_id,
        user_id: t.user_id,
        phone_number: t.phone_number,
        caller_name: t.caller_name,
        reason: t.reason,
        callback_id: t.callback?.id || null,
      });
      messageApi.success(`Your phone (${myPhone}) will ring — pick up to be connected`);
      setWorkCallback(t.callback || null);
      setActiveCall(call);
      setLogOpen(true);
      setCallsTick((n) => n + 1);
    } catch (err) {
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
      if (code === "NO_AGENT_PHONE") setPhoneSetup(t);
    } finally {
      setDialingKey(null);
    }
  };

  const dialRef = useRef(dial);
  dialRef.current = dial;

  const playRecording = async (c: SupportCall) => {
    setPlaying({ call: c, url: null });
    try {
      const url = await callsApi.recording(c.id);
      setPlaying((p) => (p && p.call.id === c.id ? { call: c, url } : p));
    } catch {
      setPlaying(null);
    }
  };
  useEffect(() => () => void (playing?.url && URL.revokeObjectURL(playing.url)), [playing?.url]);

  const openResult = (c: SupportCall) => {
    setWorkCallback(null);
    setActiveCall(c);
    setLogOpen(true);
  };

  const cancelCallback = (cb: Callback) => {
    let why = "";
    modal.confirm({
      title: `Cancel the callback to ${personName(cb)}?`,
      content: (
        <Input.TextArea rows={2} maxLength={300} placeholder="Why? (optional) e.g. Sorted on chat" onChange={(e) => (why = e.target.value)} className="mt-2" />
      ),
      okText: "Cancel callback",
      okButtonProps: { danger: true },
      cancelText: "Keep it",
      onOk: () => patchCallback(cb, { status: "cancelled", cancel_reason: why.trim() || null }, "Callback cancelled"),
    });
  };

  const callbackMenu = (cb: Callback): MenuProps["items"] => [
    ...(cb.assigned_to !== meId && meId ? [{ key: "take", icon: <UserCheck size={14} />, label: "Take it", onClick: () => patchCallback(cb, { assigned_to: meId }, "It's yours") }] : []),
    {
      key: "assign",
      icon: <UsersRound size={14} />,
      label: "Give to",
      children: [
        ...agents
          .filter((a) => a.id !== cb.assigned_to)
          .map((a) => ({ key: `a:${a.id}`, label: a.id === meId ? `${a.name} (me)` : a.name, onClick: () => patchCallback(cb, { assigned_to: a.id }, `Given to ${a.name}`) })),
        ...(cb.assigned_to ? [{ key: "a:none", label: "Anyone on the team", onClick: () => patchCallback(cb, { assigned_to: null }, "Unassigned") }] : []),
      ],
    },
    {
      key: "move",
      icon: <Clock size={14} />,
      label: "Move to",
      children: DUE_PRESETS.map((p) => ({ key: `m:${p.key}`, label: p.label, onClick: () => patchCallback(cb, { due_at: p.at().toISOString() }, `Moved to ${dueLabel(p.at().toISOString())}`) })),
    },
    {
      key: "priority",
      label: "Priority",
      children: (["high", "medium", "low"] as const)
        .filter((p) => p !== cb.priority)
        .map((p) => ({ key: `p:${p}`, label: PRIORITY_META[p].label, onClick: () => patchCallback(cb, { priority: p }, `Priority: ${PRIORITY_META[p].label}`) })),
    },
    { type: "divider" as const },
    { key: "cancel", danger: true, label: "Cancel callback", onClick: () => cancelCallback(cb) },
  ];

  /* ── Call log table ── */
  const columns: ColumnsType<SupportCall> = [
    {
      title: "When",
      dataIndex: "started_at",
      width: 130,
      render: (v: string, c) => (
        <div className="flex items-center gap-2">
          <Tooltip title={c.direction === "inbound" ? "They called us" : "We called them"}>
            <span className={c.direction === "inbound" ? "text-sky-600 dark:text-sky-400" : "text-brand-600 dark:text-brand-300"}>
              {c.direction === "inbound" ? <PhoneIncoming size={14} /> : <PhoneOutgoing size={14} />}
            </span>
          </Tooltip>
          <div className="leading-tight">
            <div className="text-[13px] text-gray-900 dark:text-white">{dayjs(v).format(dayjs(v).isSame(dayjs(), "day") ? "h:mm A" : "D MMM")}</div>
            <div className="text-[11px] text-gray-400">{dayjs(v).isSame(dayjs(), "day") ? "Today" : dayjs(v).format("h:mm A")}</div>
          </div>
        </div>
      ),
    },
    {
      title: "Who",
      key: "who",
      render: (_: unknown, c) => (
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
            <PartyIcon type={c.party_type} />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13px] font-medium text-gray-900 dark:text-white">{personName(c)}</div>
            <div className="truncate text-[11px] text-gray-400">
              {partyLabel(c.party_type)}
              {personCode(c) ? ` · ${personCode(c)}` : ""} · {c.phone_number}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "About",
      key: "about",
      render: (_: unknown, c) => (
        <div className="min-w-0 max-w-[320px] leading-tight">
          <div className="text-[13px] text-gray-800 dark:text-gray-200">
            {reasonLabel(c.reason)}
            {c.trip_code && <span className="ml-1.5 text-[11px] text-gray-400">{c.trip_code}</span>}
          </div>
          {c.notes && <div className="truncate text-[12px] text-gray-500 dark:text-gray-400">{c.notes}</div>}
        </div>
      ),
    },
    {
      title: "Result",
      dataIndex: "outcome",
      width: 150,
      render: (o: CallOutcome, c) => (
        <div className="flex flex-col items-start gap-0.5">
          <Badge tone={OUTCOME_META[o].tone} dot>
            {OUTCOME_META[o].label}
          </Badge>
          {needsResult(c) && c.provider_status && <span className="text-[11px] text-gray-400">{providerStatusLabel(c.provider_status)}</span>}
          {c.callback_id && <span className="text-[11px] text-gray-400">Callback</span>}
        </div>
      ),
    },
    {
      title: "Length",
      dataIndex: "duration_seconds",
      width: 90,
      render: (s: number | null, c) => (
        <div className="flex items-center gap-1.5">
          <span className="tabular-nums text-gray-600 dark:text-gray-300">{durationLabel(s)}</span>
          {c.recording_url && (
            <Tooltip title="Play recording">
              <Button size="small" type="text" aria-label="Play recording" icon={<Play size={13} />} onClick={() => playRecording(c)} />
            </Tooltip>
          )}
        </div>
      ),
    },
    { title: "By", dataIndex: "handled_by_name", width: 130, render: (n: string | null, c) => <span className="text-gray-600 dark:text-gray-300">{c.handled_by === meId ? "You" : n || "—"}</span> },
    {
      key: "actions",
      width: 150,
      align: "right",
      render: (_: unknown, c) => (
        <div className="flex justify-end gap-1">
          {needsResult(c) && canLog ? (
            <Button size="small" type="primary" onClick={() => openResult(c)}>
              Log result
            </Button>
          ) : (
            <CallButton
              phone={c.phone_number}
              loading={dialingKey === `call:${c.id}`}
              onDial={canDial ? () => dial({ ...c, reason: c.reason }, `call:${c.id}`) : undefined}
            />
          )}
          {canManage && !needsResult(c) && (
            <Tooltip title="Edit result or notes">
              <Button size="small" type="text" aria-label="Edit call" icon={<Pencil size={13} />} onClick={() => setEditing(c)} />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  const viewTitle = tiles.find((t) => t.key === view)?.label || "";

  return (
    <div className="vd-page">
      <PageHeader
        title="Calls"
        description={`Phone support for drivers and riders · Support line ${SUPPORT_LINE}`}
        icon={<PhoneCall size={20} />}
        actions={
          <>
            <Tooltip title={isConnected ? "Updates from teammates arrive instantly" : "Not connected — refresh to see teammates' changes"}>
              <span className="hidden items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400 lg:inline-flex">
                <span className={`h-2 w-2 rounded-full ${isConnected ? "animate-pulse bg-emerald-500" : "bg-red-500"}`} />
                {isConnected ? "Live" : "Offline"}
              </span>
            </Tooltip>
            {provider && (
              <Tooltip
                title={
                  provider.configured
                    ? `Calls go through Exotel from ${provider.callerId}. Your phone: ${provider.myPhone || "not set"}. Click to change.`
                    : "Exotel isn't set up yet, so “Call” opens your device's phone app. Add the Exotel keys to the admin API's .env to switch it on."
                }
              >
                <button
                  type="button"
                  onClick={() => provider.configured && setPhoneSetup("edit")}
                  className={`hidden items-center gap-1.5 rounded-lg border px-2 py-1 text-[12px] lg:inline-flex ${
                    provider.configured
                      ? "cursor-pointer border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                      : "cursor-default border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                  }`}
                >
                  <Phone size={12} />
                  {provider.configured ? (provider.myPhone ? `Exotel · ${provider.myPhone}` : "Exotel · add your phone") : "Exotel off"}
                </button>
              </Tooltip>
            )}
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />} onClick={() => refreshAll(true)} />
            </Tooltip>
            <Tooltip title="Support analytics">
              <Button aria-label="Analytics" icon={<ChartColumn size={15} />} onClick={() => navigate("/support-analytics")} />
            </Tooltip>
            {canLog && (
              <>
                <Button icon={<CalendarPlus size={15} />} onClick={() => setBookOpen(true)}>
                  Book callback
                </Button>
                <Button
                  type="primary"
                  icon={<PhoneCall size={15} />}
                  onClick={() => {
                    setWorkCallback(null);
                    setActiveCall(null);
                    setLogOpen(true);
                  }}
                >
                  Log a call
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-5 md:px-6">
        <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" role="tablist" aria-label="Call queues">
          {tiles.map((t) => (
            <StatTab
              key={t.key}
              label={t.label}
              hint={t.hint}
              value={tileValue(t)}
              icon={t.icon}
              tone={t.tone}
              active={view === t.key}
              loading={!loaded}
              onClick={() => setView(t.key)}
            />
          ))}
        </div>

        <section className="vd-card flex min-h-[480px] flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-white">
              {viewTitle}{" "}
              <span className="font-normal tabular-nums text-gray-400">{isCallbackView ? queue.length : callsTotal}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {!isCallbackView && (
                <>
                  <SegmentedTabs<PartyFilter>
                    items={[
                      { key: "all", label: "Everyone" },
                      { key: "driver", label: "Drivers" },
                      { key: "user", label: "Riders" },
                      { key: "unknown", label: "Unregistered" },
                    ]}
                    value={party}
                    onChange={setParty}
                  />
                  <Select<FinalOutcome>
                    allowClear
                    placeholder="Any result"
                    className="w-40"
                    value={outcome}
                    onChange={setOutcome}
                    options={OUTCOME_ORDER.map((o) => ({ value: o, label: OUTCOME_META[o].label }))}
                  />
                  <Checkbox checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)}>
                    Only mine
                  </Checkbox>
                </>
              )}
              <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, ID or reason" className="w-64" />
            </div>
          </div>

          {failed && !callbacks.length && isCallbackView ? (
            <div className="py-12">
              <EmptyState
                icon={<AlertTriangle size={20} />}
                title="Couldn't load the call desk"
                description="The call service didn't respond. If this is a new setup, the call tables may not be created yet."
                action={<Button onClick={() => refreshAll(true)}>Try again</Button>}
              />
            </div>
          ) : isCallbackView ? (
            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
              {loaded && !queue.length ? (
                <div className="py-12">
                  <EmptyState
                    icon={<CalendarClock size={20} />}
                    title={search ? "No callbacks match" : view === "due" ? "No one is waiting for a call" : view === "mine" ? "No callbacks booked for you" : "No callbacks booked"}
                    description={search ? undefined : "When a call needs a follow-up, book a callback and it lands here at that time."}
                    action={canLog && !search ? <Button onClick={() => setBookOpen(true)}>Book a callback</Button> : undefined}
                  />
                </div>
              ) : (
                <ul className="m-0 list-none divide-y divide-gray-100 p-0 dark:divide-gray-800">
                  {queue.map((cb) => {
                    const late = isOverdue(cb.due_at);
                    return (
                      <li key={cb.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-gray-50/70 dark:hover:bg-gray-800/30">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                            cb.priority === "high" ? "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400" : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                          }`}
                        >
                          <PartyIcon type={cb.party_type} />
                        </span>

                        <div className="min-w-[200px] flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-gray-900 dark:text-white">{personName(cb)}</span>
                            <span className="text-[12px] text-gray-400">
                              {partyLabel(cb.party_type)}
                              {personCode(cb) ? ` · ${personCode(cb)}` : ""}
                            </span>
                            {cb.priority === "high" && <Badge tone="red">High</Badge>}
                          </div>
                          <p className="m-0 truncate text-[12px] text-gray-600 dark:text-gray-300">
                            {reasonLabel(cb.reason)}
                            {cb.notes ? ` — ${cb.notes}` : ""}
                          </p>
                        </div>

                        <div className="w-[150px] leading-tight">
                          <div className={`text-[13px] font-medium ${late ? "text-rose-600 dark:text-rose-400" : "text-gray-800 dark:text-gray-200"}`}>{dueLabel(cb.due_at)}</div>
                          <div className="text-[11px] text-gray-400">
                            {cb.attempts ? `${cb.attempts} ${cb.attempts === 1 ? "try" : "tries"} · last ${dayjs(cb.last_attempt_at).format("h:mm A")}` : "Not tried yet"}
                          </div>
                        </div>

                        <div className="w-[130px] text-[12px] text-gray-500 dark:text-gray-400">
                          {cb.assigned_to === meId ? <span className="font-medium text-brand-700 dark:text-brand-300">You</span> : cb.assigned_name || <span className="text-amber-600 dark:text-amber-400">Anyone</span>}
                        </div>

                        <div className="ml-auto flex items-center gap-1.5">
                          <span className="hidden text-[12px] tabular-nums text-gray-500 xl:inline">{cb.phone_number}</span>
                          <CallButton
                            phone={cb.phone_number}
                            loading={dialingKey === `cb:${cb.id}`}
                            onDial={canDial ? () => dial({ ...cb, reason: cb.reason, callback: cb }, `cb:${cb.id}`) : undefined}
                          />
                          {canLog && (
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => {
                                setWorkCallback(cb);
                                setActiveCall(null);
                                setLogOpen(true);
                              }}
                            >
                              Log result
                            </Button>
                          )}
                          {canManage && (
                            <Dropdown menu={{ items: callbackMenu(cb) }} trigger={["click"]} placement="bottomRight">
                              <Button size="small" type="text" aria-label="More actions" loading={busyId === cb.id} icon={<MoreHorizontal size={15} />} />
                            </Dropdown>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <Table<SupportCall>
                className="vd-table"
                rowKey="id"
                size="middle"
                loading={callsLoading}
                columns={columns}
                dataSource={calls}
                scroll={{ x: 900 }}
                locale={{
                  emptyText: (
                    <div className="py-10">
                      <EmptyState
                        icon={<PhoneCall size={20} />}
                        title={view === "today" ? "No calls logged today" : "No calls found"}
                        description={canLog ? "Use “Log a call” after every call so the team can see the history." : undefined}
                      />
                    </div>
                  ),
                }}
                pagination={{ current: page, pageSize: PAGE_SIZE, total: callsTotal, onChange: setPage, showSizeChanger: false, hideOnSinglePage: true }}
              />
            </div>
          )}
        </section>
      </div>

      <LogCallDrawer
        open={logOpen}
        onClose={() => {
          setLogOpen(false);
          if (activeCall) refreshAll(); // "Later": it stays in "To write up"
        }}
        onSaved={() => refreshAll()}
        agents={agents}
        meId={meId}
        callback={workCallback}
        activeCall={activeCall}
      />
      <PhoneSetupModal
        open={!!phoneSetup}
        current={provider?.myPhone || ""}
        callerId={provider?.callerId || null}
        onClose={() => setPhoneSetup(null)}
        onSaved={(phone) => {
          const pending = phoneSetup;
          setProvider((p) => (p ? { ...p, myPhone: phone } : p));
          setPhoneSetup(null);
          // Carry on with the call that asked for the number.
          if (pending && pending !== "edit") dialRef.current(pending, "setup", phone);
        }}
      />
      <Modal
        open={!!playing}
        onCancel={() => setPlaying(null)}
        footer={null}
        title={playing ? `Recording · ${personName(playing.call)}` : ""}
        className="vd-modal"
        destroyOnHidden
      >
        {playing && (
          <div className="space-y-2">
            <p className="m-0 text-[12px] text-gray-500">
              {dayjs(playing.call.started_at).format("D MMM YYYY, h:mm A")} · {durationLabel(playing.call.duration_seconds)} · {playing.call.handled_by_name || "—"}
            </p>
            {playing.url ? (
              <audio controls autoPlay src={playing.url} className="w-full">
                <track kind="captions" />
              </audio>
            ) : (
              <p className="m-0 py-4 text-center text-[13px] text-gray-400">Loading recording…</p>
            )}
          </div>
        )}
      </Modal>
      <CallbackDrawer open={bookOpen} onClose={() => setBookOpen(false)} onSaved={() => fetchQueue()} agents={agents} meId={meId} />
      <EditCallModal call={editing} onClose={() => setEditing(null)} onSaved={() => refreshAll()} />
    </div>
  );
};

/** The admin's own phone: Exotel rings it first, then connects the driver / rider. */
const PhoneSetupModal = ({
  open,
  current,
  callerId,
  onClose,
  onSaved,
}: {
  open: boolean;
  current: string;
  callerId: string | null;
  onClose: () => void;
  onSaved: (phone: string) => void;
}) => {
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setPhone(current);
  }, [open, current]);
  const valid = /^\+?[\d\s-]{10,16}$/.test(phone.trim());

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      const saved = await callsApi.setMyPhone(phone.trim());
      messageApi.success("Phone saved");
      onSaved(saved || phone.trim());
    } catch {
      // The API toast shows the error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onCancel={onClose} onOk={save} okText="Save" okButtonProps={{ disabled: !valid }} confirmLoading={saving} title="Your phone for calls" className="vd-modal" destroyOnHidden>
      <div className="space-y-2">
        <p className="m-0 text-[13px] text-gray-600 dark:text-gray-300">
          When you press <b>Call</b>, Exotel rings this phone first. Pick up and you're connected to the driver or rider
          {callerId ? `, who sees ${callerId}` : ""} — never your own number.
        </p>
        <Input prefix={<Phone size={14} className="text-gray-400" />} placeholder="e.g. +91 98765 43210" value={phone} maxLength={16} onChange={(e) => setPhone(e.target.value)} onPressEnter={save} />
        <p className="m-0 text-[11px] text-gray-400">Saved as the contact number on your admin profile.</p>
      </div>
    </Modal>
  );
};

/** Fix a call's result, reason or notes after the fact. */
const EditCallModal = ({ call, onClose, onSaved }: { call: SupportCall | null; onClose: () => void; onSaved: () => void }) => {
  const [outcome, setOutcome] = useState<FinalOutcome>("resolved");
  const [reason, setReason] = useState("general");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!call) return;
    setOutcome(call.outcome === "in_progress" ? "resolved" : call.outcome);
    setReason(call.reason);
    setNotes(call.notes || "");
  }, [call]);

  const save = async () => {
    if (!call) return;
    setSaving(true);
    try {
      await callsApi.updateCall(call.id, { outcome, reason, notes: notes.trim() || null });
      messageApi.success("Call updated");
      onSaved();
      onClose();
    } catch {
      // The API toast shows the error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!call} onCancel={onClose} onOk={save} okText="Save" confirmLoading={saving} title={call ? `Call with ${personName(call)}` : ""} className="vd-modal" destroyOnHidden>
      {call && (
        <div className="space-y-3">
          <p className="m-0 text-[12px] text-gray-500">
            {dayjs(call.started_at).format("D MMM YYYY, h:mm A")} · {call.direction === "inbound" ? "They called" : "We called"} · {durationLabel(call.duration_seconds)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Select value={reason} onChange={setReason} options={REASONS} />
            <Select<FinalOutcome> value={outcome} onChange={setOutcome} options={OUTCOME_ORDER.map((o) => ({ value: o, label: OUTCOME_META[o].label }))} />
          </div>
          <Input.TextArea rows={4} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" />
          <p className="m-0 text-[11px] text-gray-400">Changing the result here doesn't reopen or close callbacks.</p>
        </div>
      )}
    </Modal>
  );
};

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default SupportCalls;
