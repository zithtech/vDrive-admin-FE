import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, Button, Tooltip } from "antd";
import { Car, CheckCircle2, Clock, RefreshCw, RotateCcw, ShieldCheck, UserRound } from "lucide-react";
import axiosIns from "../api/axios";
import { useSocket } from "../hooks/useSocket";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi } from "../utilities/antdStaticHolder";
import { initialsOf } from "../utils/initials";
import { Badge, EmptyState, PageHeader, SearchInput, StatCard } from "../components/ui";
import VerificationReview from "../components/TripVerification/VerificationReview";
import { PHOTO_TONE, waitLabel, waitTone, type TripVerification } from "../components/TripVerification/verificationUtils";

type View = "ALL" | "FIRST" | "REUPLOAD" | "PARTLY";

const VIEWS: { key: View; label: string; match: (v: TripVerification) => boolean }[] = [
  { key: "ALL", label: "All", match: () => true },
  { key: "FIRST", label: "First attempt", match: (v) => v.attempt_number <= 1 },
  { key: "REUPLOAD", label: "Re-uploads", match: (v) => v.attempt_number > 1 },
  { key: "PARTLY", label: "Partly reviewed", match: (v) => v.selfie_status !== "pending" || v.car_image_status !== "pending" },
];

const silent = { silent: true } as Parameters<typeof axiosIns.get>[1];
const minsSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));

const TripVerifications: React.FC = () => {
  const { socket, isConnected } = useSocket();
  const canUpdateTrips = useHasPermission("trips", "update");

  const [data, setData] = useState<TripVerification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [reviewedToday, setReviewedToday] = useState(0);
  const [mobileReview, setMobileReview] = useState(false);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const fetchQueue = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await axiosIns.get("/api/trip-verification/pending", quiet ? silent : undefined);
      if (res.data?.success) setData(res.data.data || []);
    } catch (err) {
      console.error("[TripVerifications] fetch failed", err);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  // Clock for waiting times
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // Live: new uploads, re-uploads, and reviews by other admins
  useEffect(() => {
    if (!socket) return;
    const onDriverEvent = (e: { eventType?: string }) => {
      if (String(e?.eventType || "").startsWith("TRIP_VERIFICATION")) fetchQueue(true);
    };
    const onRequested = () => fetchQueue(true);
    socket.on("driver_event", onDriverEvent);
    socket.on("ADMIN_TRIP_VERIFICATION_REQUESTED", onRequested);
    return () => {
      socket.off("driver_event", onDriverEvent);
      socket.off("ADMIN_TRIP_VERIFICATION_REQUESTED", onRequested);
    };
  }, [socket, fetchQueue]);

  /** Longest-waiting first — a driver is standing at pickup for each of these. */
  const queue = useMemo(() => [...data].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()), [data]);

  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return queue;
    return queue.filter((v) => [v.driver_name, v.driver_phone, v.trip_id, v.pickup_address].some((x) => String(x || "").toLowerCase().includes(q)));
  }, [queue, search]);

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.key, searched.filter(v.match).length])) as Record<View, number>, [searched]);
  const list = useMemo(() => searched.filter((VIEWS.find((v) => v.key === view) ?? VIEWS[0]).match), [searched, view]);

  // Keep a selection: first in list if nothing (or a vanished item) is selected.
  useEffect(() => {
    if (!list.length) {
      if (selectedId && !data.some((d) => d.id === selectedId)) setSelectedId(null);
      return;
    }
    if (!selectedId || !list.some((v) => v.id === selectedId)) setSelectedId(list[0].id);
  }, [list, data, selectedId]);

  const selected = data.find((d) => d.id === selectedId) ?? null;
  const longest = queue.length ? minsSince(queue[0].created_at, now) : 0;
  const overTen = queue.filter((v) => minsSince(v.created_at, now) >= 10).length;

  const handleSubmitted = (outcome: "approved" | "rejected" | "pending", updated: Partial<TripVerification>) => {
    const current = selectedRef.current;
    if (!current) return;
    if (outcome === "pending") {
      setData((d) => d.map((x) => (x.id === current ? { ...x, ...updated } : x)));
      messageApi?.success("Saved — one photo still needs review");
      return;
    }
    const idx = list.findIndex((x) => x.id === current);
    const next = list[idx + 1] ?? list[idx - 1] ?? null;
    setData((d) => d.filter((x) => x.id !== current));
    setSelectedId(next?.id ?? null);
    setReviewedToday((n) => n + 1);
    messageApi?.success(outcome === "approved" ? "Approved — the trip is starting" : "Sent back — the driver will retake the photo");
    fetchQueue(true);
  };

  return (
    <div className="vd-page">
      <PageHeader
        title="Trip verifications"
        description="Drivers waiting for their selfie and vehicle photos to be approved before the trip starts"
        icon={<ShieldCheck size={20} />}
        actions={
          <>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-gray-500 dark:text-gray-400">
              <span className={`w-2 h-2 rounded-full ${isConnected ? "bg-emerald-500 animate-pulse" : "bg-gray-300 dark:bg-gray-600"}`} />
              {isConnected ? "Live" : "Offline"}
            </span>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={() => fetchQueue()} />
            </Tooltip>
          </>
        }
      />

      <div className="flex-1 min-h-0 flex flex-col gap-4 px-4 md:px-6 pb-5">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
          <StatCard label="Waiting for review" value={queue.length} icon={<Clock size={18} />} tone={queue.length ? "amber" : "gray"} hint={queue.length ? "Trips on hold" : "Queue is clear"} loading={!loaded} />
          <StatCard label="Longest wait" value={queue.length ? waitLabel(longest) : "—"} icon={<Clock size={18} />} tone={waitTone(longest) === "gray" ? "gray" : waitTone(longest)} hint={overTen ? `${overTen} over 10 min` : "Under 10 min"} loading={!loaded} />
          <StatCard label="Re-uploads" value={counts.REUPLOAD} icon={<RotateCcw size={18} />} tone="sky" hint="After a rejection" loading={!loaded} />
          <StatCard label="Reviewed by you" value={reviewedToday} icon={<CheckCircle2 size={18} />} tone="green" hint="This session" loading={!loaded} />
        </div>

        <section className="vd-card flex-1 min-h-[520px] flex overflow-hidden">
          {/* Queue */}
          <aside className={`${mobileReview ? "hidden md:flex" : "flex"} w-full md:w-[340px] shrink-0 flex-col border-r border-gray-100 dark:border-gray-800 min-h-0`} aria-label="Verification queue">
            <div className="p-3 space-y-2.5 border-b border-gray-100 dark:border-gray-800">
              <SearchInput value={search} onChange={setSearch} placeholder="Driver, phone, trip or pickup" className="w-full" />
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter queue">
                {VIEWS.map((v) => {
                  const on = view === v.key;
                  return (
                    <button
                      key={v.key}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => setView(v.key)}
                      className={`h-7 px-2.5 rounded-full border border-solid text-[12px] cursor-pointer transition-colors ${
                        on
                          ? "bg-brand-50 border-brand-300 text-brand-700 font-medium dark:bg-brand-400/15 dark:border-brand-400/40 dark:text-brand-200"
                          : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {v.label} <span className="tabular-nums text-gray-400">{counts[v.key]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              {loaded && list.length === 0 ? (
                <div className="py-10">
                  <EmptyState
                    icon={<CheckCircle2 size={20} />}
                    title={queue.length ? "Nothing matches" : "All caught up"}
                    description={queue.length ? "Try another filter or search." : "New submissions appear here instantly."}
                  />
                </div>
              ) : (
                <ul className="m-0 p-1.5 list-none space-y-0.5" role="listbox" aria-label="Pending verifications">
                  {list.map((v) => {
                    const on = v.id === selectedId;
                    const mins = minsSince(v.created_at, now);
                    const tone = waitTone(mins);
                    return (
                      <li key={v.id} role="option" aria-selected={on}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(v.id);
                            setMobileReview(true);
                          }}
                          className={`relative w-full text-left flex gap-3 px-3 py-2.5 rounded-lg border-0 cursor-pointer transition-colors ${
                            on ? "bg-brand-50 dark:bg-brand-400/10" : "bg-transparent hover:bg-gray-50 dark:hover:bg-white/[0.04]"
                          }`}
                        >
                          {on && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-brand-600 dark:bg-brand-400" />}
                          <Avatar size={36} src={v.selfie_url || undefined} className="shrink-0 !bg-gray-100 !text-gray-600 dark:!bg-white/5 dark:!text-gray-300 !text-[12px] !font-semibold">
                            {initialsOf(v.driver_name || "?")}
                          </Avatar>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-50 truncate">{v.driver_name || "Unknown driver"}</span>
                              <span
                                className={`shrink-0 text-[11.5px] tabular-nums font-medium ${
                                  tone === "red" ? "text-rose-600 dark:text-rose-400" : tone === "amber" ? "text-amber-600 dark:text-amber-400" : "text-gray-400"
                                }`}
                              >
                                {waitLabel(mins)}
                              </span>
                            </span>
                            <span className="block text-[12px] text-gray-500 dark:text-gray-400 truncate">{v.pickup_address || v.driver_phone || "—"}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-1">
                              <Badge tone={PHOTO_TONE[v.selfie_status] ?? "gray"}>
                                <UserRound size={10} className="mr-0.5" /> Selfie
                              </Badge>
                              <Badge tone={PHOTO_TONE[v.car_image_status] ?? "gray"}>
                                <Car size={10} className="mr-0.5" /> Vehicle
                              </Badge>
                              {v.attempt_number > 1 && <Badge tone="sky">Attempt {v.attempt_number}</Badge>}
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

          {/* Review */}
          <div className={`${mobileReview ? "flex" : "hidden md:flex"} flex-1 min-w-0 flex-col`}>
            <div className="md:hidden px-3 py-2 border-b border-gray-100 dark:border-gray-800">
              <Button type="text" size="small" onClick={() => setMobileReview(false)}>
                ← Back to queue
              </Button>
            </div>
            {selected ? (
              <VerificationReview key={selected.id} item={selected} canReview={canUpdateTrips} now={now} onSubmitted={handleSubmitted} />
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <EmptyState icon={<ShieldCheck size={20} />} title={queue.length ? "Pick a driver to review" : "No one is waiting"} description="Select a submission from the queue." />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default TripVerifications;
