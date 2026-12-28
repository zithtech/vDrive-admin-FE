import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { App as AntdApp, Avatar, Button, Checkbox, Tooltip } from "antd";
import {
  CarFront,
  CheckCircle2,
  Clock,
  Hand,
  Copy,
  History,
  MapPin,
  Phone,
  PhoneCall,
  ShieldCheck,
  Siren,
  UserRound,
  Users,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { resolveSosAlert, setSosLogs, updateSosHandling, type SosAlert, type SosHandling } from "../store/slices/sosSlice";
import { useSocket } from "../hooks/useSocket";
import { useHasPermission } from "../hooks/usePermission";
import * as sosApi from "../api/sosApi";
import axiosIns from "../api/axios";
import SosMap from "../components/SosHandle/SosMap";
import SosActivity from "../components/SosHandle/SosActivity";
import SosResolveModal from "../components/SosHandle/SosResolveModal";
import { Badge, EmptyState, PageHeader, SectionCard } from "../components/ui";
import { initialsOf } from "../utils/initials";
import { messageApi } from "../utilities/antdStaticHolder";

/* ───────────── helpers ───────────── */

const titleCase = (v?: string) => (v ? v.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : "");
const present = (v?: string | null) => (v && v !== "N/A" ? v : undefined);
type NameParts = { full_name?: string; first_name?: string; last_name?: string };
type RawContact = { name?: string; phone?: string; number?: string; relationship?: string; relation_type?: string };
const fullName = (p?: NameParts) => p?.full_name || (p?.first_name ? `${p.first_name} ${p.last_name || ""}`.trim() : undefined);

/** "4:05" under an hour, then "1 h 12 min". */
const elapsed = (from: string, now: number) => {
  const s = Math.max(0, Math.floor((now - new Date(from).getTime()) / 1000));
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const h = Math.floor(s / 3600);
  return `${h} h ${Math.floor((s % 3600) / 60)} min`;
};
const minutesAgo = (from: string, now: number) => {
  const m = Math.floor((now - new Date(from).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`;
};
const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—");

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

interface Person {
  role: "driver" | "rider";
  name?: string;
  code?: string;
  linkId?: string;
  phone?: string;
  altPhone?: string;
  email?: string;
  photo?: string;
  raisedSos: boolean;
}
interface Contact {
  name?: string;
  phone?: string;
  relationship?: string;
}

/** Normalise the enriched alert payload into the two people involved + contacts. */
const describe = (a: SosAlert) => {
  const raisedByDriver = a.user_type?.toLowerCase() === "driver";
  const u = a.user_info;
  const trip = a.trip_details;

  const raiser: Person = {
    role: raisedByDriver ? "driver" : "rider",
    name: a.name || a.driver_name || u?.full_name,
    code: u?.t2driver,
    linkId: u?.t2driver || a.user_id,
    phone: present(a.phone) || u?.phone_number,
    altPhone: present(a.alt_phone) || u?.alternate_contact,
    email: u?.email,
    photo: a.profile_pic || u?.profile_pic_url || u?.profile_url,
    raisedSos: true,
  };
  const otherSrc = raisedByDriver ? trip?.user_details : trip?.driver_details;
  const other: Person | null = otherSrc
    ? {
        role: raisedByDriver ? "rider" : "driver",
        name: fullName(otherSrc),
        linkId: otherSrc.id,
        phone: otherSrc.phone_number,
        email: otherSrc.email,
        photo: otherSrc.profile_pic_url || otherSrc.profile_url,
        raisedSos: false,
      }
    : null;

  // Trusted contacts: SOS table + the person's own saved contacts, de-duplicated by phone.
  const contacts: Contact[] = (a.trusted_contacts || []).map((c) => ({ name: c.name, phone: c.phone, relationship: c.relationship }));
  const extra = raisedByDriver
    ? ((u?.trusted_contact ? (Array.isArray(u.trusted_contact) ? u.trusted_contact : [u.trusted_contact]) : []) as RawContact[]).map((c) => ({
        name: c.name,
        phone: c.number,
        relationship: c.relation_type,
      }))
    : ((u?.emergency_contacts || []) as RawContact[]).map((c) => ({ name: c.name, phone: c.phone, relationship: c.relationship }));
  extra.forEach((c: Contact) => {
    if (c.phone && !contacts.some((x) => x.phone === c.phone)) contacts.push(c);
  });

  return { raiser, other, contacts, trip };
};

const roleLabel = (r: Person["role"]) => (r === "driver" ? "Driver" : "Rider");

/* ───────────── small pieces ───────────── */

const CallButton = ({ phone, label, primary }: { phone?: string; label: string; primary?: boolean }) =>
  phone ? (
    <Button type={primary ? "primary" : "default"} icon={<PhoneCall size={14} />} href={`tel:${phone}`}>
      {label}
    </Button>
  ) : null;

const PersonCard = ({ p, onOpen }: { p: Person; onOpen: () => void }) => (
  <SectionCard
    title={p.raisedSos ? `${roleLabel(p.role)} · raised the SOS` : `${roleLabel(p.role)} on this trip`}
    action={
      p.linkId ? (
        <Button size="small" type="link" className="!px-0" onClick={onOpen}>
          Open profile
        </Button>
      ) : undefined
    }
  >
    <div className="flex items-center gap-3">
      <Avatar
        size={40}
        src={p.photo || undefined}
        className={`shrink-0 !font-semibold ${p.raisedSos ? "!bg-rose-50 !text-rose-700 dark:!bg-rose-500/15 dark:!text-rose-300" : "!bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300"}`}
      >
        {initialsOf(p.name || "?")}
      </Avatar>
      <div className="min-w-0">
        <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 truncate">{p.name || "Name not available"}</p>
        {p.code && <p className="m-0 text-[12px] font-mono text-gray-500 dark:text-gray-400">{p.code}</p>}
      </div>
    </div>
    <dl className="m-0 mt-3 space-y-1.5 text-[12.5px]">
      <div className="flex items-center justify-between gap-2">
        <dt className="text-gray-500 dark:text-gray-400">Phone</dt>
        <dd className="m-0">
          {p.phone ? (
            <a href={`tel:${p.phone}`} className="font-mono text-gray-900 dark:text-gray-100 hover:text-brand-600 dark:hover:text-brand-300">
              {p.phone}
            </a>
          ) : (
            <span className="text-gray-400">Not available</span>
          )}
        </dd>
      </div>
      {p.altPhone && (
        <div className="flex items-center justify-between gap-2">
          <dt className="text-gray-500 dark:text-gray-400">Alternate</dt>
          <dd className="m-0">
            <a href={`tel:${p.altPhone}`} className="font-mono text-gray-900 dark:text-gray-100 hover:text-brand-600 dark:hover:text-brand-300">
              {p.altPhone}
            </a>
          </dd>
        </div>
      )}
      {p.email && (
        <div className="flex items-center justify-between gap-2">
          <dt className="text-gray-500 dark:text-gray-400">Email</dt>
          <dd className="m-0 truncate text-gray-800 dark:text-gray-200">{p.email}</dd>
        </div>
      )}
    </dl>
  </SectionCard>
);

/* ───────────── page ───────────── */

const SosHandle: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { modal } = AntdApp.useApp();
  const { socket, isConnected } = useSocket();
  const { activeAlerts } = useAppSelector((state) => state.sos);
  const canResolve = useHasPermission("drivers", "update");
  const currentUserId = useAppSelector((state) => state.auth.currentUser?.id);

  const [selectedSosId, setSelectedSosId] = useState<string | null>(location.state?.selectedSosId || null);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [logsState, setLogsState] = useState<{ loading: boolean; unavailable: boolean }>({ loading: false, unavailable: false });
  /** Per-alert response checklist. Ticked steps pre-fill "What did you do?" when resolving. */
  const [checks, setChecks] = useState<Record<string, Record<string, boolean>>>({});
  const now = useNow(1000);

  // Oldest alert first — it has been waiting the longest.
  const queue = useMemo(() => [...activeAlerts].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()), [activeAlerts]);

  // Keep a valid selection (first in queue if none, or if the selected one was resolved).
  useEffect(() => {
    if (!selectedSosId || !activeAlerts.some((a) => a.sos_id === selectedSosId)) {
      setSelectedSosId(queue[0]?.sos_id ?? null);
    }
  }, [activeAlerts, queue, selectedSosId]);

  // Join the SOS room for live location updates.
  useEffect(() => {
    if (selectedSosId && socket) {
      socket.emit("join", `sos_${selectedSosId}`);
      return () => {
        socket.emit("leave", `sos_${selectedSosId}`);
      };
    }
  }, [selectedSosId, socket]);

  const alert = activeAlerts.find((a) => a.sos_id === selectedSosId);
  const info = alert ? describe(alert) : null;

  // Load the activity timeline for the selected alert (live updates arrive via SOS_UPDATED).
  useEffect(() => {
    if (!selectedSosId) return;
    let alive = true;
    setLogsState({ loading: true, unavailable: false });
    axiosIns
      .get(`/api/sos/${selectedSosId}/logs`, { silent: true } as Parameters<typeof axiosIns.get>[1])
      .then((res) => {
        if (!alive) return;
        dispatch(setSosLogs({ sos_id: selectedSosId, logs: res.data?.data || [] }));
        setLogsState({ loading: false, unavailable: false });
      })
      .catch(() => alive && setLogsState({ loading: false, unavailable: true }));
    return () => {
      alive = false;
    };
  }, [selectedSosId, dispatch]);

  const handledByMe = !!alert?.acknowledged_by && alert.acknowledged_by === currentUserId;
  const handledByOther = !!alert?.acknowledged_by && !handledByMe;

  const claim = async (takeOver = false) => {
    if (!alert) return;
    setClaiming(true);
    try {
      const res = await sosApi.acknowledgeSos(alert.sos_id, takeOver);
      if (res?.data) dispatch(updateSosHandling(res.data as SosHandling));
      messageApi?.success(takeOver ? "You've taken over this SOS" : "You're handling this SOS");
    } catch (err) {
      // Global toast shows the reason (e.g. someone else already took it).
      console.error("Failed to take SOS:", err);
    } finally {
      setClaiming(false);
    }
  };

  const confirmTakeOver = () =>
    modal.confirm({
      title: `Take over from ${alert?.acknowledged_by_name || "the other admin"}?`,
      content: "They'll see that you're now handling this SOS. Let them know so you don't both call.",
      okText: "Take over",
      onOk: () => claim(true),
    });

  const addNote = async (note: string) => {
    if (!alert) return;
    const res = await sosApi.addSosNote(alert.sos_id, note);
    if (res?.data) dispatch(updateSosHandling(res.data as SosHandling));
  };

  const checklist = info
    ? [
        { key: "call", action: "called_raiser", label: `Call ${info.raiser.name?.split(" ")[0] || `the ${info.raiser.role}`} and confirm they're safe` },
        { key: "location", action: undefined, label: "Check their live location on the map" },
        ...(info.other ? [{ key: "other", action: "called_other_party", label: `Call the ${info.other.role} on the trip` }] : []),
        ...(info.contacts.length ? [{ key: "contact", action: "informed_trusted_contact", label: "Inform a trusted contact" }] : []),
        { key: "emergency", action: "called_emergency_services", label: "Call 112 if anyone is in danger or hurt" },
      ]
    : [];
  const done = (alert && checks[alert.sos_id]) || {};
  const doneCount = checklist.filter((c) => done[c.key]).length;

  const toggleCheck = (key: string, on: boolean) => {
    if (!alert) return;
    setChecks((prev) => ({ ...prev, [alert.sos_id]: { ...(prev[alert.sos_id] || {}), [key]: on } }));
  };

  const openPerson = (p: Person) =>
    p.role === "driver"
      ? navigate(p.linkId ? `/drivers/${encodeURIComponent(p.linkId)}` : "/drivers")
      : navigate("/customers", { state: { openCustomerDrawer: p.linkId } });

  const submitResolve = async (details: sosApi.ResolveSosDetails) => {
    if (!alert) return;
    try {
      await sosApi.resolveSos(alert.sos_id, details);
      messageApi?.success("SOS resolved and saved to history");
      setResolveOpen(false);
      // The SOS_RESOLVED socket event also removes it; this covers a missed event.
      dispatch(resolveSosAlert(alert.sos_id));
    } catch (err) {
      // The global API error toast already explains what went wrong.
      console.error("Failed to resolve SOS:", err);
    }
  };

  const copy = (text: string, what: string) => {
    navigator.clipboard?.writeText(text);
    messageApi?.success(`${what} copied`);
  };

  return (
    <div className="vd-page">
      <SosResolveModal
        open={resolveOpen && !!alert}
        personName={info?.raiser.name || `the ${info?.raiser.role || "user"}`}
        defaultActions={checklist.filter((c) => c.action && done[c.key]).map((c) => c.action as string)}
        onCancel={() => setResolveOpen(false)}
        onSubmit={submitResolve}
      />
      <PageHeader
        title="SOS alerts"
        description="Live emergencies raised by riders and drivers"
        icon={<Siren size={20} />}
        actions={
          <>
            <Tooltip title={isConnected ? "New alerts appear here instantly" : "Live updates are paused until the connection is back"}>
              <span
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[12px] font-medium ring-1 ring-inset ${
                  isConnected
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/25"
                    : "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/25"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? "bg-emerald-500" : "bg-amber-500 animate-pulse"}`} />
                {isConnected ? "Live" : "Reconnecting…"}
              </span>
            </Tooltip>
            <Button icon={<History size={15} />} onClick={() => navigate("/sos-history")}>
              History
            </Button>
          </>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col px-4 md:px-6 pb-5">
        {queue.length === 0 ? (
          <div className="vd-card flex-1 flex items-center justify-center p-8">
            <div className="max-w-sm text-center">
              <span className="w-14 h-14 mx-auto rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center">
                <ShieldCheck size={26} />
              </span>
              <p className="m-0 mt-4 text-[16px] font-semibold text-gray-900 dark:text-gray-50">All clear</p>
              <p className="m-0 mt-1 text-[13px] text-gray-500 dark:text-gray-400">
                No one needs help right now. New SOS alerts will appear here{isConnected ? " the moment they're raised" : " once the live connection is back"}.
              </p>
              <Button className="mt-4" icon={<History size={14} />} onClick={() => navigate("/sos-history")}>
                View past alerts
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
            {/* ── Queue ── */}
            <aside className="vd-card lg:w-[300px] shrink-0 flex flex-col lg:min-h-0 overflow-hidden">
              <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Needs attention</p>
                <Badge tone="red" dot>
                  {queue.length} active
                </Badge>
              </div>
              <ul className="m-0 p-1.5 list-none flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto custom-scrollbar lg:flex-1 lg:min-h-0" aria-label="Active SOS alerts">
                {queue.map((a) => {
                  const active = a.sos_id === selectedSosId;
                  const d = describe(a);
                  return (
                    <li key={a.sos_id} className="shrink-0 min-w-[240px] lg:min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedSosId(a.sos_id)}
                        aria-current={active ? "true" : undefined}
                        className={`relative w-full text-left flex items-start gap-3 pl-3 pr-2.5 py-2.5 rounded-lg border-0 cursor-pointer transition-colors ${
                          active ? "bg-rose-50 dark:bg-rose-500/10" : "bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        {active && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-rose-500" />}
                        <span className="relative mt-1 flex w-2.5 h-2.5 shrink-0">
                          <span className="absolute inline-flex w-full h-full rounded-full bg-rose-500 opacity-60 animate-ping" />
                          <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-rose-500" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{d.raiser.name || "Unknown"}</span>
                            <span className="text-[11.5px] tabular-nums text-rose-600 dark:text-rose-400 font-medium shrink-0">{elapsed(a.created_at, now)}</span>
                          </span>
                          <span className="block text-[12px] text-gray-500 dark:text-gray-400 truncate">
                            {roleLabel(d.raiser.role)} · {minutesAgo(a.created_at, now)}
                            {d.trip?.trip_code ? ` · ${d.trip.trip_code}` : ""}
                          </span>
                          {a.acknowledged_by ? (
                            <span className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-brand-700 dark:text-brand-300">
                              <Hand size={11} /> {a.acknowledged_by === currentUserId ? "You're handling" : `${a.acknowledged_by_name || "An admin"} handling`}
                            </span>
                          ) : (
                            <span className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-amber-700 dark:text-amber-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Not picked up
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* ── Selected alert ── */}
            <section className="flex-1 min-w-0 lg:min-h-0 lg:overflow-y-auto custom-scrollbar">
              {alert && info ? (
                <div className="flex flex-col gap-4 pb-1">
                  {/* Alert banner */}
                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-gradient-to-br from-rose-50 to-white dark:from-rose-500/10 dark:to-transparent px-4 md:px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar size={48} src={info.raiser.photo || undefined} className="shrink-0 !bg-rose-600 !text-white !font-semibold ring-4 ring-white dark:ring-gray-900">
                          {initialsOf(info.raiser.name || "?")}
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">SOS · {roleLabel(info.raiser.role)}</span>
                          </div>
                          <h2 className="!m-0 text-[19px] leading-7 font-semibold text-gray-900 dark:text-gray-50 truncate">{info.raiser.name || "Unknown person"}</h2>
                          <p className="m-0 flex items-center gap-1.5 text-[12.5px] text-gray-600 dark:text-gray-300">
                            <Clock size={13} className="text-gray-400" />
                            Raised at {clock(alert.created_at)} · waiting{" "}
                            <b className="tabular-nums text-rose-700 dark:text-rose-300">{elapsed(alert.created_at, now)}</b>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {info.raiser.phone ? (
                          <CallButton phone={info.raiser.phone} label={`Call ${info.raiser.phone}`} primary />
                        ) : (
                          <Badge tone="amber">No phone number on file</Badge>
                        )}
                        <CallButton phone={info.raiser.altPhone} label="Alternate" />
                        {canResolve && (
                          <Button icon={<CheckCircle2 size={15} />} onClick={() => setResolveOpen(true)} className="!border-emerald-300 !text-emerald-700 hover:!bg-emerald-50 dark:!border-emerald-500/40 dark:!text-emerald-400 dark:hover:!bg-emerald-500/10">
                            Resolve…
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Who is handling it */}
                    <div
                      className={`mt-4 flex flex-wrap items-center gap-3 rounded-lg px-3 py-2.5 ${
                        alert.acknowledged_by ? "bg-white/80 dark:bg-white/[0.04] ring-1 ring-inset ring-gray-200 dark:ring-gray-700" : "bg-amber-50 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/25"
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          alert.acknowledged_by ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300" : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                        }`}
                      >
                        <Hand size={15} />
                      </span>
                      <p className="m-0 flex-1 min-w-[180px] text-[13px] text-gray-800 dark:text-gray-100">
                        {handledByMe ? (
                          <>
                            <b>You're handling this</b>
                            {alert.acknowledged_at && <span className="text-gray-500 dark:text-gray-400"> · since {clock(alert.acknowledged_at)}</span>}
                          </>
                        ) : handledByOther ? (
                          <>
                            <b>{alert.acknowledged_by_name || "Another admin"}</b> is handling this
                            {alert.acknowledged_at && <span className="text-gray-500 dark:text-gray-400"> · since {clock(alert.acknowledged_at)}</span>}
                          </>
                        ) : (
                          <>
                            <b className="text-amber-800 dark:text-amber-300">No one has picked this up yet.</b>{" "}
                            <span className="text-gray-600 dark:text-gray-300">Take it so other admins know you're on it.</span>
                          </>
                        )}
                      </p>
                      {canResolve && !alert.acknowledged_by && (
                        <Button type="primary" icon={<Hand size={14} />} loading={claiming} onClick={() => claim(false)}>
                          I'm handling this
                        </Button>
                      )}
                      {canResolve && handledByOther && (
                        <Button loading={claiming} onClick={confirmTakeOver}>
                          Take over
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Map + checklist */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                    <div className="xl:col-span-7 h-[360px] xl:h-auto xl:min-h-[380px]">
                      <SosMap latitude={alert.latitude} longitude={alert.longitude} label={info.raiser.name} />
                    </div>
                    <div className="xl:col-span-5 flex flex-col gap-4">
                      <SectionCard
                        title="Response steps"
                        description="Ticked steps fill in “What did you do?” when you resolve"
                        action={<span className="text-[12px] tabular-nums text-gray-500 dark:text-gray-400">{doneCount}/{checklist.length}</span>}
                      >
                        <div className="h-1.5 rounded-full bg-gray-100 dark:bg-white/5 overflow-hidden mb-3">
                          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${checklist.length ? (doneCount / checklist.length) * 100 : 0}%` }} />
                        </div>
                        <ul className="m-0 p-0 list-none space-y-2">
                          {checklist.map((c) => (
                            <li key={c.key}>
                              <Checkbox checked={!!done[c.key]} onChange={(e) => toggleCheck(c.key, e.target.checked)}>
                                <span className={`text-[13px] ${done[c.key] ? "text-gray-400 line-through" : "text-gray-800 dark:text-gray-200"}`}>{c.label}</span>
                              </Checkbox>
                            </li>
                          ))}
                        </ul>
                        <Button block className="mt-3" danger icon={<Phone size={14} />} href="tel:112">
                          Call emergency services (112)
                        </Button>
                      </SectionCard>

                      <SectionCard title="Activity" description="Who did what — visible to every admin">
                        <SosActivity
                          logs={alert.logs}
                          loading={logsState.loading}
                          unavailable={logsState.unavailable}
                          currentUserId={currentUserId}
                          canWrite={canResolve}
                          onAddNote={addNote}
                        />
                      </SectionCard>

                      <SectionCard title="Trusted contacts" description={`Saved by the ${info.raiser.role}`}>
                        {info.contacts.length ? (
                          <ul className="m-0 p-0 list-none space-y-2">
                            {info.contacts.map((c, i) => (
                              <li key={`${c.phone}-${i}`} className="flex items-center gap-2.5">
                                <Avatar size={30} className="shrink-0 !bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300 !text-[11px] !font-semibold">
                                  {initialsOf(c.name || "?")}
                                </Avatar>
                                <div className="min-w-0 flex-1">
                                  <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">
                                    {c.name || "Unnamed"}
                                    {c.relationship && <span className="font-normal text-gray-500 dark:text-gray-400"> · {titleCase(c.relationship)}</span>}
                                  </p>
                                  <p className="m-0 text-[12px] font-mono text-gray-500 dark:text-gray-400">{c.phone || "—"}</p>
                                </div>
                                {c.phone && (
                                  <Tooltip title={`Call ${c.name || c.phone}`}>
                                    <Button size="small" shape="circle" icon={<PhoneCall size={13} />} href={`tel:${c.phone}`} aria-label={`Call ${c.name || c.phone}`} />
                                  </Tooltip>
                                )}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="m-0 flex items-center gap-2 text-[12.5px] text-gray-500 dark:text-gray-400">
                            <Users size={14} /> No trusted contacts saved.
                          </p>
                        )}
                      </SectionCard>
                    </div>
                  </div>

                  {/* People + trip */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    <PersonCard p={info.raiser} onOpen={() => openPerson(info.raiser)} />
                    {info.other ? (
                      <PersonCard p={info.other} onOpen={() => openPerson(info.other!)} />
                    ) : (
                      <SectionCard title={info.raiser.role === "driver" ? "Rider" : "Driver"}>
                        <p className="m-0 flex items-center gap-2 text-[12.5px] text-gray-500 dark:text-gray-400">
                          <UserRound size={14} /> No one else is linked to this alert.
                        </p>
                      </SectionCard>
                    )}
                    <SectionCard
                      title="Trip"
                      action={info.trip?.status ? <Badge tone={info.trip.status === "CANCELLED" ? "gray" : info.trip.status === "COMPLETED" ? "green" : "sky"}>{titleCase(info.trip.status)}</Badge> : undefined}
                      className="md:col-span-2 xl:col-span-1"
                    >
                      {info.trip ? (
                        <div className="space-y-3 text-[12.5px]">
                          {(info.trip.trip_code || info.trip.trip_id) && (
                            <button
                              type="button"
                              onClick={() => copy(String(info.trip!.trip_code || info.trip!.trip_id), "Trip ID")}
                              className="group p-0 border-0 bg-transparent cursor-pointer inline-flex items-center gap-1.5 font-mono text-[13px] font-semibold text-gray-900 dark:text-gray-50 hover:text-brand-600 dark:hover:text-brand-300"
                            >
                              {info.trip.trip_code || info.trip.trip_id}
                              <Copy size={12} className="opacity-50 group-hover:opacity-100" />
                            </button>
                          )}
                          <ol className="m-0 p-0 list-none relative space-y-2.5 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-gray-200 dark:before:bg-gray-700">
                            <li className="relative pl-5">
                              <span className="absolute left-0 top-1 w-[11px] h-[11px] rounded-full border-2 border-emerald-500 bg-white dark:bg-gray-900" />
                              <span className="block text-[11px] uppercase tracking-wide text-gray-400">Pickup</span>
                              <span className="text-gray-800 dark:text-gray-200">{info.trip.pickup_address || "—"}</span>
                            </li>
                            <li className="relative pl-5">
                              <span className="absolute left-0 top-1 w-[11px] h-[11px] rounded-full border-2 border-rose-500 bg-white dark:bg-gray-900" />
                              <span className="block text-[11px] uppercase tracking-wide text-gray-400">Drop</span>
                              <span className="text-gray-800 dark:text-gray-200">{info.trip.drop_address || "—"}</span>
                            </li>
                          </ol>
                          <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                            {[
                              ["Type", [titleCase(info.trip.ride_type), titleCase(info.trip.service_type)].filter(Boolean).join(" · ")],
                              ["Vehicle", info.trip.vehicle_model || info.trip.vehicle_type],
                              ["Started", info.trip.actual_pickup_time || info.trip.scheduled_start_time ? new Date((info.trip.actual_pickup_time || info.trip.scheduled_start_time)!).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : undefined],
                              ["Distance", info.trip.distance_km ? `${info.trip.distance_km} km` : undefined],
                              ["Fare", info.trip.total_fare ? `₹${Number(info.trip.total_fare).toFixed(2)}` : undefined],
                            ]
                              .filter(([, v]) => v)
                              .map(([k, v]) => (
                                <div key={k} className="min-w-0">
                                  <dt className="text-[11px] text-gray-400">{k}</dt>
                                  <dd className="m-0 text-gray-800 dark:text-gray-200 truncate">{v}</dd>
                                </div>
                              ))}
                          </dl>
                        </div>
                      ) : (
                        <p className="m-0 flex items-center gap-2 text-[12.5px] text-gray-500 dark:text-gray-400">
                          <CarFront size={14} /> Not raised during a trip.
                        </p>
                      )}
                    </SectionCard>
                  </div>

                  {alert.pickup_address && !info.trip && (
                    <p className="m-0 flex items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400">
                      <MapPin size={13} /> {alert.pickup_address}
                    </p>
                  )}
                </div>
              ) : (
                <div className="vd-card h-full flex items-center justify-center p-8">
                  <EmptyState icon={<Siren size={20} />} title="Pick an alert" description="Choose an alert from the list to see who needs help." />
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default SosHandle;
