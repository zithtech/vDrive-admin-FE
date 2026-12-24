import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Modal, Button, Input, InputNumber, Spin, message, Tooltip } from "antd";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  RotateCw,
  Video,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import axiosIns from "../../api/axios";
import {
  parseScoreBreakdown,
  parseInfractions,
  getRelativeEventSeconds,
} from "../../utils/drivingScore";
import { Badge, type Tone } from "../ui";

const { TextArea } = Input;

export interface DrivingTestReviewModalProps {
  open: boolean;
  sessionId: string;
  onClose: () => void;
  onDecisionSubmitted: () => void;
}

interface RecordingItem {
  id?: string;
  segmentIndex?: number;
  durationMs?: number;
  s3Key?: string;
  fileSizeBytes?: number;
  actualFileSizeBytes?: number;
  available?: boolean;
  error?: string;
  playbackUrl?: string | null;
}

interface FlaggedEvent {
  timestamp: number;
  event?: string;
  speedKmh?: number;
}

interface TelemetryPoint {
  timestamp?: number;
  speedKmh?: number;
  lat?: number;
  lng?: number;
}

type ReviewDecision = "APPROVED" | "REJECTED" | "RETEST_REQUESTED";
type SessionDecision = ReviewDecision | "PENDING";

interface SessionReportData {
  id?: string;
  first_name?: string;
  last_name?: string;
  phone_number?: string;
  t2driver?: string;
  started_at?: string;
  total_duration_seconds?: number;
  drive_score?: number | null;
  score_override?: number | null;
  auto_verdict?: string | null;
  admin_decision?: SessionDecision | string | null;
  admin_notes?: string | null;
  notes?: string | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  reviewed_by_name?: string | null;
  attempt_number?: number | null;
  is_retest?: boolean;
  simultaneous_camera_supported?: boolean;
  score_breakdown?: Record<string, unknown> | string | null;
  infractions_count?: Record<string, unknown> | string | null;
}

const getStatusBadgeProps = (rawDecision?: string | null): { tone: Tone; label: string } => {
  switch (rawDecision) {
    case "APPROVED":
      return { tone: "green", label: "Approved" };
    case "RETEST_REQUESTED":
      return { tone: "amber", label: "Retest requested" };
    case "REJECTED":
      return { tone: "red", label: "Rejected" };
    case "PENDING":
    case "PENDING_REVIEW":
    default:
      return { tone: "sky", label: "Awaiting review" };
  }
};

const scoreTone = (score: number) =>
  score >= 80
    ? { text: "text-emerald-600 dark:text-emerald-400", bar: "bg-emerald-500" }
    : score >= 60
      ? { text: "text-amber-600 dark:text-amber-400", bar: "bg-amber-500" }
      : { text: "text-rose-600 dark:text-rose-400", bar: "bg-rose-500" };

const SEVERE_EVENT = /BRAKE|SIGNAL|OUT_OF_GROUND|MOCK_GPS/;

const DECISION_OPTIONS: {
  value: ReviewDecision;
  label: string;
  hint: string;
  icon: React.ReactNode;
  active: string;
  templates: string[];
}[] = [
  {
    value: "APPROVED",
    label: "Approve",
    hint: "Driver passes",
    icon: <CheckCircle2 size={16} />,
    active: "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/60",
    templates: ["Smooth, controlled drive with no major infractions.", "Minor issues only; safe overall."],
  },
  {
    value: "RETEST_REQUESTED",
    label: "Retest",
    hint: "Try again",
    icon: <RotateCcw size={16} />,
    active: "border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/60",
    templates: ["Too many harsh braking events.", "Recording incomplete or camera blocked.", "Reverse parking needs practice."],
  },
  {
    value: "REJECTED",
    label: "Reject",
    hint: "Not eligible",
    icon: <XCircle size={16} />,
    active: "border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/60",
    templates: ["Unsafe driving observed.", "Signal / stop-line violations.", "Mock GPS or tampering detected."],
  },
];

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const DrivingTestReviewModal: React.FC<DrivingTestReviewModalProps> = ({
  open,
  sessionId,
  onClose,
  onDecisionSubmitted,
}) => {
  const [loading, setLoading] = useState(true);
  const [sessionData, setSessionData] = useState<SessionReportData | null>(null);
  const [mediaData, setMediaData] = useState<{
    frontVideos?: RecordingItem[];
    rearVideos?: RecordingItem[];
    totalSegments?: number;
  } | null>(null);
  const [scrubberData, setScrubberData] = useState<TelemetryPoint[]>([]);
  const [flaggedEvents, setFlaggedEvents] = useState<FlaggedEvent[]>([]);

  // Video Sync Playback Controls
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [totalDurationSec, setTotalDurationSec] = useState(0);
  const [rearSegmentIdx, setRearSegmentIdx] = useState(0);
  const [frontSegmentIdx, setFrontSegmentIdx] = useState(0);
  const [rearVideoError, setRearVideoError] = useState<string | null>(null);
  const [frontVideoError, setFrontVideoError] = useState<string | null>(null);
  const [rearResolution, setRearResolution] = useState<string>("Road View");
  const [frontResolution, setFrontResolution] = useState<string>("Cabin View");

  const frontVideoRef = useRef<HTMLVideoElement>(null);
  const rearVideoRef = useRef<HTMLVideoElement>(null);

  // Decision Form State
  const [decision, setDecision] = useState<ReviewDecision>("APPROVED");
  const [notes, setNotes] = useState("");
  const [scoreOverride, setScoreOverride] = useState<number | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [isEditingDecision, setIsEditingDecision] = useState(false);

  const playableRearVideos = useMemo(
    () => (mediaData?.rearVideos || []).filter((v) => v.available !== false && Boolean(v.playbackUrl)),
    [mediaData]
  );

  const playableFrontVideos = useMemo(
    () => (mediaData?.frontVideos || []).filter((v) => v.available !== false && Boolean(v.playbackUrl)),
    [mediaData]
  );

  const activeRearVideo = playableRearVideos[rearSegmentIdx] || null;
  const activeFrontVideo = playableFrontVideos[frontSegmentIdx] || null;
  const activeRearUrl = activeRearVideo?.playbackUrl || null;
  const activeFrontUrl = activeFrontVideo?.playbackUrl || null;

  const hasPlayableRear = Boolean(activeRearUrl && !rearVideoError);
  const hasPlayableFront = Boolean(activeFrontUrl && !frontVideoError);
  const primaryDriver: "rear" | "front" | null = hasPlayableRear
    ? "rear"
    : hasPlayableFront
      ? "front"
      : null;

  const fetchSessionReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosIns.get(`/api/admin/driving-tests/admin/sessions/${sessionId}/report`);
      if (res.data?.success) {
        const session: SessionReportData = res.data.session || {};
        setSessionData(session);
        setMediaData(res.data.media || null);
        setScrubberData(res.data.scrubber?.telemetry || []);
        setFlaggedEvents(res.data.scrubber?.flaggedEvents || []);

        if (session.total_duration_seconds && session.total_duration_seconds > 0) {
          setTotalDurationSec(session.total_duration_seconds);
        } else {
          const rearMs = (res.data.media?.rearVideos || []).reduce(
            (sum: number, v: RecordingItem) => sum + (v.durationMs || 0),
            0
          );
          const frontMs = (res.data.media?.frontVideos || []).reduce(
            (sum: number, v: RecordingItem) => sum + (v.durationMs || 0),
            0
          );
          const fallbackSec = Math.round(Math.max(rearMs, frontMs) / 1000);
          if (fallbackSec > 0) {
            setTotalDurationSec(fallbackSec);
          }
        }

        const effectiveScore = session.score_override ?? session.drive_score;
        setScoreOverride(effectiveScore != null ? effectiveScore : undefined);

        const existingDecision = session.admin_decision || "PENDING";
        if (
          existingDecision === "APPROVED" ||
          existingDecision === "RETEST_REQUESTED" ||
          existingDecision === "REJECTED"
        ) {
          setDecision(existingDecision);
          setIsEditingDecision(false);
        } else {
          setDecision("APPROVED");
          setIsEditingDecision(true);
        }
        setNotes(session.admin_notes || session.notes || "");
      }
    } catch (err) {
      console.error("Failed to load session report:", err);
      message.error("Could not load driving test recordings & report.");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (open && sessionId) {
      setIsPlaying(false);
      setCurrentTimeSec(0);
      setTotalDurationSec(0);
      setRearSegmentIdx(0);
      setFrontSegmentIdx(0);
      setRearVideoError(null);
      setFrontVideoError(null);
      setRearResolution("Road View");
      setFrontResolution("Cabin View");
      setSessionData(null);
      setNotes("");
      setScoreOverride(undefined);
      setDecision("APPROVED");
      setIsEditingDecision(false);
      fetchSessionReport();
    } else if (!open) {
      frontVideoRef.current?.pause();
      rearVideoRef.current?.pause();
      setIsPlaying(false);
    }
  }, [open, sessionId, fetchSessionReport]);

  // Continue playback seamlessly when advancing across multi-part video segments
  useEffect(() => {
    if (!isPlaying) return;
    if (hasPlayableRear && rearVideoRef.current?.paused) {
      rearVideoRef.current.play().catch(() => {});
    }
    if (hasPlayableFront && frontVideoRef.current?.paused) {
      frontVideoRef.current.play().catch(() => {});
    }
  }, [activeRearUrl, activeFrontUrl, isPlaying, hasPlayableRear, hasPlayableFront]);

  // Synchronized Play / Pause
  const togglePlayPause = () => {
    if (!hasPlayableRear && !hasPlayableFront) {
      return;
    }

    if (isPlaying) {
      frontVideoRef.current?.pause();
      rearVideoRef.current?.pause();
      setIsPlaying(false);
      return;
    }

    const promises: Promise<void>[] = [];
    if (hasPlayableRear && rearVideoRef.current) {
      promises.push(rearVideoRef.current.play());
    }
    if (hasPlayableFront && frontVideoRef.current) {
      promises.push(frontVideoRef.current.play());
    }

    Promise.allSettled(promises).then((results) => {
      const anyPlaying = results.some((r) => r.status === "fulfilled");
      setIsPlaying(anyPlaying);
      if (!anyPlaying) {
        message.warning("Unable to start video playback. Try reloading recordings.");
      }
    });
  };

  const handleCameraEnded = (camera: "rear" | "front") => {
    if (camera === "rear" && rearSegmentIdx < playableRearVideos.length - 1) {
      setRearSegmentIdx((i) => i + 1);
      if (frontSegmentIdx < playableFrontVideos.length - 1) {
        setFrontSegmentIdx((i) => i + 1);
      }
      return;
    }
    if (
      camera === "front" &&
      primaryDriver === "front" &&
      frontSegmentIdx < playableFrontVideos.length - 1
    ) {
      setFrontSegmentIdx((i) => i + 1);
      return;
    }

    if (camera === primaryDriver) {
      setIsPlaying(false);
      if (rearVideoRef.current) rearVideoRef.current.currentTime = 0;
      if (frontVideoRef.current) frontVideoRef.current.currentTime = 0;
      setCurrentTimeSec(0);
    }
  };

  // Video Time Update Sync driven by whichever camera is primary
  const handleTimeUpdate = (source: "rear" | "front") => {
    if (source !== primaryDriver) return;
    const primaryEl = source === "rear" ? rearVideoRef.current : frontVideoRef.current;
    const secondaryEl = source === "rear" ? frontVideoRef.current : rearVideoRef.current;
    const secondaryReady = source === "rear" ? hasPlayableFront : hasPlayableRear;

    if (!primaryEl) return;
    const cur = primaryEl.currentTime;
    setCurrentTimeSec(cur);

    if (secondaryReady && secondaryEl && !secondaryEl.ended) {
      if (Math.abs(secondaryEl.currentTime - cur) > 0.3) {
        const target =
          secondaryEl.duration && !isNaN(secondaryEl.duration)
            ? Math.min(cur, secondaryEl.duration)
            : cur;
        secondaryEl.currentTime = target;
      }
    }
  };

  const handleMetadataLoaded = (source: "rear" | "front", el: HTMLVideoElement) => {
    if (el.videoWidth && el.videoHeight) {
      const label = `${el.videoWidth}x${el.videoHeight}`;
      if (source === "rear") setRearResolution(label);
      else setFrontResolution(label);
    }

    const activeList = source === "rear" ? playableRearVideos : playableFrontVideos;
    if (
      activeList.length <= 1 &&
      (source === primaryDriver || totalDurationSec === 0 || !sessionData?.total_duration_seconds)
    ) {
      const dur = el.duration;
      if (dur && !isNaN(dur) && isFinite(dur) && dur > 0) {
        setTotalDurationSec(dur);
      }
    }
  };

  // Timeline Scrubber Seek
  const handleSeek = (newTime: number) => {
    setCurrentTimeSec(newTime);
    if (rearVideoRef.current && hasPlayableRear) {
      const d = rearVideoRef.current.duration;
      rearVideoRef.current.currentTime = d && isFinite(d) ? Math.min(newTime, d) : newTime;
    }
    if (frontVideoRef.current && hasPlayableFront) {
      const d = frontVideoRef.current.duration;
      frontVideoRef.current.currentTime = d && isFinite(d) ? Math.min(newTime, d) : newTime;
    }
  };

  const handleDecisionSubmit = async () => {
    if (!notes.trim() || notes.trim().length < 5) {
      message.warning("Please provide detailed review remarks for the audit trail.");
      return;
    }

    setSubmitting(true);
    try {
      await axiosIns.post(`/api/admin/driving-tests/admin/sessions/${sessionId}/decision`, {
        decision,
        notes: notes.trim(),
        scoreOverride,
      });

      message.success(`Driving test successfully ${decision.toLowerCase().replace(/_/g, " ")}!`);
      onDecisionSubmitted();
      onClose();
    } catch (err: unknown) {
      console.error("Decision submission error:", err);
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      message.error(apiMsg || "Failed to submit decision.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const safeSec = Math.max(0, sec || 0);
    const m = Math.floor(safeSec / 60);
    const s = Math.floor(safeSec % 60);
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const formatBytes = (bytes?: number) => {
    if (!bytes || bytes <= 0) return "";
    if (bytes < 1024 * 1024) return `• ${(bytes / 1024).toFixed(0)} KB`;
    return `• ${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const parsedBreakdown = useMemo(
    () => parseScoreBreakdown(sessionData?.score_breakdown, sessionData?.drive_score),
    [sessionData?.score_breakdown, sessionData?.drive_score]
  );

  const infractions = useMemo(
    () => parseInfractions(sessionData?.infractions_count, flaggedEvents),
    [sessionData?.infractions_count, flaggedEvents]
  );

  const rearMissingReason =
    mediaData?.rearVideos?.[0]?.error || "No Rear Camera recording uploaded for this session";
  const frontMissingReason =
    mediaData?.frontVideos?.[0]?.error || "No Front Camera recording uploaded for this session";

  const currentDecision = sessionData?.admin_decision || "PENDING";
  const isPending = currentDecision === "PENDING" || currentDecision === "PENDING_REVIEW";
  const isRetestRequested = currentDecision === "RETEST_REQUESTED";
  const isApproved = currentDecision === "APPROVED";
  const statusBadge = getStatusBadgeProps(currentDecision);
  const existingRemarks = sessionData?.admin_notes || sessionData?.notes;

  const driverName = [sessionData?.first_name, sessionData?.last_name].filter(Boolean).join(" ") || "Driver";
  const autoScore = sessionData?.drive_score;
  const finalScore = sessionData?.score_override ?? sessionData?.drive_score;
  const canPlay = hasPlayableRear || hasPlayableFront;
  const showForm = isPending || isEditingDecision;

  const eventMarks = flaggedEvents.map((ev, i) => {
    const relSec = getRelativeEventSeconds(ev.timestamp, sessionData?.started_at, scrubberData[0]?.timestamp, totalDurationSec, i);
    const name = String(ev.event || "");
    return { relSec, name, label: name.replace(/_/g, " ").toLowerCase(), severe: SEVERE_EVENT.test(name), speed: ev.speedKmh };
  });

  const infractionRows = [
    { label: "Harsh braking", count: infractions.harshBrakes, severe: true, always: true },
    { label: "Over-speeding", count: infractions.overspeeds, severe: false, always: true },
    { label: "Rapid acceleration", count: infractions.rapidAccels, severe: false, always: true },
    { label: "Stop-line breach", count: infractions.signalViolations, severe: true, always: true },
    { label: "Sharp turns", count: infractions.sharpTurns, severe: false, always: false },
    { label: "Left the ground", count: infractions.outOfGround, severe: true, always: false },
    { label: "Phone mount moved", count: infractions.mountMoved, severe: false, always: false },
    { label: "Mock GPS", count: infractions.mockGps, severe: true, always: false },
  ].filter((r) => r.always || r.count > 0);
  const totalInfractions = infractionRows.reduce((n, r) => n + (r.count || 0), 0);

  const seekBy = (delta: number) => handleSeek(Math.min(Math.max(currentTimeSec + delta, 0), Math.max(totalDurationSec, 0)));

  // Keyboard: Space play/pause, ←/→ seek 5s, M mute — ignored while typing.
  useEffect(() => {
    if (!open || loading) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " ") {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekBy(5);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seekBy(-5);
      } else if (e.key.toLowerCase() === "m") setIsMuted((m) => !m);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const renderCamera = (camera: "rear" | "front") => {
    const isRear = camera === "rear";
    const url = isRear ? activeRearUrl : activeFrontUrl;
    const error = isRear ? rearVideoError : frontVideoError;
    const playable = isRear ? hasPlayableRear : hasPlayableFront;
    const list = isRear ? playableRearVideos : playableFrontVideos;
    const segIdx = isRear ? rearSegmentIdx : frontSegmentIdx;
    const setSeg = isRear ? setRearSegmentIdx : setFrontSegmentIdx;
    const active = isRear ? activeRearVideo : activeFrontVideo;
    const resolution = isRear ? rearResolution : frontResolution;
    return (
      <figure className="m-0 rounded-lg overflow-hidden bg-black border border-gray-200 dark:border-gray-800 flex flex-col">
        <figcaption className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-gray-900 text-[11px] text-gray-300">
          <span className="flex items-center gap-1.5 font-medium text-white">
            <span className={`w-1.5 h-1.5 rounded-full ${playable ? "bg-rose-500" : "bg-gray-500"}`} aria-hidden />
            {isRear ? "Road view" : "Cabin view"}
          </span>
          <span className="text-gray-400 tabular-nums">
            {/x/.test(resolution) ? resolution : ""} {formatBytes(active?.actualFileSizeBytes || active?.fileSizeBytes)}
          </span>
        </figcaption>
        <div
          className="aspect-video relative flex items-center justify-center bg-neutral-950 group"
          onClick={playable ? togglePlayPause : undefined}
          role={playable ? "button" : undefined}
          aria-label={playable ? (isPlaying ? "Pause both cameras" : "Play both cameras") : undefined}
        >
          {url && !error ? (
            <>
              <video
                key={url}
                ref={isRear ? rearVideoRef : frontVideoRef}
                className="w-full h-full object-contain bg-black cursor-pointer"
                src={url}
                preload="metadata"
                onTimeUpdate={() => handleTimeUpdate(camera)}
                onEnded={() => handleCameraEnded(camera)}
                onLoadedMetadata={(e) => handleMetadataLoaded(camera, e.currentTarget)}
                onError={() => {
                  if (isRear) {
                    setRearVideoError("Unable to stream recorded rear video from storage.");
                    setIsPlaying(false);
                  } else {
                    setFrontVideoError("Unable to stream recorded cabin video from storage.");
                  }
                }}
                muted={isMuted}
                playsInline
              />
              {!isPlaying && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/15 transition-colors pointer-events-none">
                  <span className="w-12 h-12 rounded-full bg-white/90 text-gray-900 flex items-center justify-center shadow-lg">
                    <Play size={20} className="ml-0.5" fill="currentColor" />
                  </span>
                </span>
              )}
            </>
          ) : (
            <div className="p-4 text-center text-gray-400 flex flex-col items-center gap-2">
              <AlertTriangle size={20} className="text-amber-400" />
              <span className="text-[12px] max-w-[240px]">{error || (isRear ? rearMissingReason : frontMissingReason)}</span>
              {url && (
                <Button
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isRear) setRearVideoError(null);
                    else setFrontVideoError(null);
                    fetchSessionReport();
                  }}
                >
                  Reload video
                </Button>
              )}
            </div>
          )}
        </div>
        {list.length > 1 && (
          <div className="flex items-center gap-1 px-2 py-1 bg-gray-900 border-t border-gray-800 flex-wrap">
            <span className="text-[10.5px] text-gray-500 mr-1">Part</span>
            {list.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSeg(idx)}
                aria-pressed={segIdx === idx}
                className={`min-w-[22px] h-5 px-1.5 rounded text-[10.5px] border-0 cursor-pointer ${
                  segIdx === idx ? "bg-brand-500 text-white" : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        )}
      </figure>
    );
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width="min(1240px, 96vw)"
      centered
      footer={null}
      closable={false}
      destroyOnClose
      className="vd-modal"
      styles={{ body: { padding: 0 } }}
    >
      <div className="flex flex-col h-[min(88vh,860px)]">
        {/* Header */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-800 shrink-0">
          <span className="w-10 h-10 rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Video size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="!m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50 truncate">
                {loading ? "Driving test review" : driverName}
              </h2>
              {!loading && (
                <Badge tone={statusBadge.tone} dot>
                  {statusBadge.label}
                </Badge>
              )}
              {(sessionData?.is_retest || (sessionData?.attempt_number ?? 1) > 1) && (
                <Badge tone="brand">{sessionData?.attempt_number ? `Attempt ${sessionData.attempt_number}` : "Retest"}</Badge>
              )}
            </div>
            <div className="flex items-center gap-3 text-[12px] text-gray-500 dark:text-gray-400 mt-0.5 flex-wrap">
              {sessionData?.phone_number && <span className="font-mono">{sessionData.phone_number}</span>}
              <button
                type="button"
                className="p-0 border-0 bg-transparent cursor-pointer font-mono hover:text-brand-600 dark:hover:text-brand-300 inline-flex items-center gap-1"
                onClick={() => {
                  navigator.clipboard.writeText(sessionId);
                  message.success("Session ID copied");
                }}
                aria-label="Copy session ID"
              >
                Session {sessionId?.substring(0, 8)} <Copy size={11} />
              </button>
              {sessionData?.started_at && <span>{formatDateTime(sessionData.started_at)}</span>}
              {sessionData && (
                <span className="inline-flex items-center gap-1">
                  <Camera size={12} />
                  {sessionData.simultaneous_camera_supported ? "Dual camera" : "Single camera"}
                </span>
              )}
            </div>
          </div>
          {autoScore != null && (
            <div className="text-right shrink-0 pr-3 border-r border-gray-200 dark:border-gray-800">
              <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">Auto score</p>
              <p className={`m-0 text-[20px] font-bold leading-tight tabular-nums ${scoreTone(autoScore).text}`}>
                {autoScore}
                <span className="text-[12px] font-medium text-gray-400">/100</span>
              </p>
            </div>
          )}
          <Tooltip title="Close (Esc)">
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="w-8 h-8 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <X size={18} />
            </button>
          </Tooltip>
        </header>

        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-gray-500">
            <Spin />
            <span className="text-[13px]">Loading recordings and telemetry…</span>
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_360px]">
            {/* Left: playback */}
            <section className="min-h-0 overflow-y-auto p-4 space-y-3 custom-scrollbar" aria-label="Recordings">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {renderCamera("rear")}
                {renderCamera("front")}
              </div>

              {/* Transport + timeline */}
              <div className="vd-card p-3">
                <div className="flex items-center gap-1">
                  <Tooltip title={isPlaying ? "Pause (Space)" : "Play (Space)"}>
                    <button
                      type="button"
                      disabled={!canPlay}
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? "Pause" : "Play"}
                      className="w-9 h-9 rounded-full flex items-center justify-center border-0 cursor-pointer bg-brand-600 text-white hover:bg-brand-700 disabled:bg-gray-200 disabled:text-gray-400 dark:disabled:bg-gray-800"
                    >
                      {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} className="ml-0.5" fill="currentColor" />}
                    </button>
                  </Tooltip>
                  <Tooltip title="Back 5s (←)">
                    <button type="button" aria-label="Back 5 seconds" disabled={!canPlay} onClick={() => seekBy(-5)} className="w-8 h-8 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40">
                      <RotateCcw size={15} />
                    </button>
                  </Tooltip>
                  <Tooltip title="Forward 5s (→)">
                    <button type="button" aria-label="Forward 5 seconds" disabled={!canPlay} onClick={() => seekBy(5)} className="w-8 h-8 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40">
                      <RotateCw size={15} />
                    </button>
                  </Tooltip>
                  <Tooltip title={isMuted ? "Unmute (M)" : "Mute (M)"}>
                    <button type="button" aria-label={isMuted ? "Unmute" : "Mute"} onClick={() => setIsMuted((m) => !m)} className="w-8 h-8 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800">
                      {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                  </Tooltip>
                  <span className="ml-2 font-mono text-[12.5px] text-gray-800 dark:text-gray-200 tabular-nums">
                    {formatSeconds(currentTimeSec)} <span className="text-gray-400">/ {formatSeconds(totalDurationSec)}</span>
                  </span>
                  {scrubberData.length > 0 && (
                    <span className="ml-auto text-[11px] text-gray-400 hidden sm:inline">{scrubberData.length} telemetry points</span>
                  )}
                </div>

                {/* Scrubber with event markers */}
                <div className="relative mt-3 mb-1 h-5">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, totalDurationSec)}
                    step={0.1}
                    value={Math.min(currentTimeSec, Math.max(1, totalDurationSec))}
                    disabled={!canPlay}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    aria-label="Seek recording"
                    aria-valuetext={`${formatSeconds(currentTimeSec)} of ${formatSeconds(totalDurationSec)}`}
                    className="absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-1.5 rounded-full appearance-none cursor-pointer bg-gray-200 dark:bg-gray-700 accent-brand-600 disabled:cursor-not-allowed"
                  />
                  {totalDurationSec > 0 &&
                    eventMarks.map((m, i) => (
                      <Tooltip key={i} title={`${formatSeconds(m.relSec)} · ${m.label}${m.speed ? ` (${Math.round(m.speed)} km/h)` : ""}`}>
                        <button
                          type="button"
                          aria-label={`Jump to ${m.label} at ${formatSeconds(m.relSec)}`}
                          onClick={() => handleSeek(m.relSec)}
                          className={`absolute -top-1 w-2.5 h-2.5 -ml-[5px] rounded-full border-2 border-white dark:border-gray-900 cursor-pointer p-0 ${m.severe ? "bg-rose-500" : "bg-amber-500"}`}
                          style={{ left: `${Math.min(100, (m.relSec / totalDurationSec) * 100)}%` }}
                        />
                      </Tooltip>
                    ))}
                </div>

                {/* Event list */}
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  {eventMarks.length ? (
                    eventMarks.map((m, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleSeek(m.relSec)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11.5px] cursor-pointer capitalize ${
                          m.severe
                            ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                            : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                        }`}
                      >
                        <span className="font-mono tabular-nums">{formatSeconds(m.relSec)}</span> {m.label}
                        {m.speed ? <span className="opacity-70">· {Math.round(m.speed)} km/h</span> : null}
                      </button>
                    ))
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[12px] text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 size={13} /> No flagged events
                    </span>
                  )}
                </div>
              </div>

              {/* Score breakdown */}
              <div className="vd-card p-3">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Score breakdown</p>
                  {parsedBreakdown.hasBreakdown ? (
                    <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
                      <span className={`font-semibold ${scoreTone((parsedBreakdown.totalPoints / Math.max(parsedBreakdown.maxTotalPoints, 1)) * 100).text}`}>
                        {parsedBreakdown.totalPoints}
                      </span>{" "}
                      / {parsedBreakdown.maxTotalPoints} pts
                      {parsedBreakdown.hasScoreMismatch && sessionData?.drive_score != null && (
                        <Tooltip
                          title={`Recorded session score (${sessionData.drive_score}/100) differs from category sum (${parsedBreakdown.totalPoints}/${parsedBreakdown.maxTotalPoints}), e.g. due to manual override.`}
                        >
                          <span className="ml-2 underline decoration-dotted cursor-help">Session {sessionData.drive_score}/100</span>
                        </Tooltip>
                      )}
                    </span>
                  ) : null}
                </div>
                {!parsedBreakdown.hasBreakdown ? (
                  <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
                    Category breakdown wasn't recorded for this session
                    {sessionData?.drive_score != null ? ` · overall score ${sessionData.drive_score}/100.` : "."}
                  </p>
                ) : (
                  <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                    {parsedBreakdown.categories.map((cat) => (
                      <li key={cat.key}>
                        <div className="flex justify-between gap-2 text-[12px] mb-1">
                          <Tooltip title={cat.subLabel}>
                            <span className="truncate text-gray-700 dark:text-gray-300">{cat.label}</span>
                          </Tooltip>
                          <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100 shrink-0">
                            {cat.score}
                            <span className="font-normal text-gray-400">/{cat.max}</span>
                          </span>
                        </div>
                        <div
                          className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden"
                          role="meter"
                          aria-valuemin={0}
                          aria-valuemax={cat.max}
                          aria-valuenow={cat.score}
                          aria-label={cat.label}
                        >
                          <div className={`h-full rounded-full ${scoreTone(cat.percent).bar}`} style={{ width: `${cat.percent}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {/* Right: infractions + decision */}
            <aside className="min-h-0 flex flex-col border-t lg:border-t-0 lg:border-l border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-white/[0.02]">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Sensor infractions</p>
                    <Badge tone={totalInfractions ? "red" : "green"}>{totalInfractions ? `${totalInfractions} total` : "None"}</Badge>
                  </div>
                  <ul className="m-0 p-0 list-none grid grid-cols-2 gap-1.5">
                    {infractionRows.map((r) => (
                      <li
                        key={r.label}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-[12px] ${
                          r.count > 0
                            ? r.severe
                              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                              : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                            : "border-gray-200 bg-white text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400"
                        }`}
                      >
                        <span className="truncate">{r.label}</span>
                        <span className="font-semibold tabular-nums">{r.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {!showForm ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Decision</p>
                      <Button size="small" icon={<PenLine size={13} />} onClick={() => setIsEditingDecision(true)}>
                        {isRetestRequested ? "Override" : "Amend"}
                      </Button>
                    </div>
                    <div
                      className={`rounded-lg border p-3 ${
                        isApproved
                          ? "border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                          : isRetestRequested
                            ? "border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
                            : "border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10"
                      }`}
                    >
                      <Badge tone={statusBadge.tone} dot>
                        {statusBadge.label}
                      </Badge>
                      {isRetestRequested && (
                        <p className="m-0 mt-2 text-[12px] text-amber-800 dark:text-amber-300">
                          The driver was asked to retake the test. A new attempt will appear under awaiting review.
                        </p>
                      )}
                      <dl className="m-0 mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[12px]">
                        <div>
                          <dt className="text-gray-500 dark:text-gray-400">Final score</dt>
                          <dd className="m-0 font-semibold text-gray-900 dark:text-gray-100 tabular-nums">
                            {finalScore ?? "—"}/100
                            {sessionData?.score_override != null && sessionData?.drive_score != null && sessionData.score_override !== sessionData.drive_score && (
                              <span className="font-normal text-gray-500"> (auto {sessionData.drive_score})</span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-gray-500 dark:text-gray-400">Reviewed by</dt>
                          <dd className="m-0 font-semibold text-gray-900 dark:text-gray-100 truncate">
                            {sessionData?.reviewed_by_name || sessionData?.reviewed_by || "Admin"}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-gray-500 dark:text-gray-400">Reviewed at</dt>
                          <dd className="m-0 font-semibold text-gray-900 dark:text-gray-100">{formatDateTime(sessionData?.reviewed_at)}</dd>
                        </div>
                      </dl>
                    </div>
                    <div>
                      <p className="m-0 mb-1 text-[11px] text-gray-500 dark:text-gray-400">Remarks</p>
                      <p className="m-0 text-[12.5px] text-gray-800 dark:text-gray-200 whitespace-pre-wrap rounded-md border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-2.5">
                        {existingRemarks || "No remarks recorded."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Your decision</p>
                      {!isPending && (
                        <Button size="small" type="text" onClick={() => setIsEditingDecision(false)}>
                          Cancel
                        </Button>
                      )}
                    </div>
                    {!isPending && (
                      <p className="m-0 flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 px-2.5 py-2 text-[12px] text-amber-800 dark:text-amber-300">
                        <AlertTriangle size={13} className="shrink-0 mt-px" />
                        This replaces the current “{statusBadge.label}” decision.
                      </p>
                    )}

                    <div role="radiogroup" aria-label="Decision" className="grid grid-cols-3 gap-1.5">
                      {DECISION_OPTIONS.map((opt) => {
                        const selected = decision === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setDecision(opt.value)}
                            className={`flex flex-col items-center gap-0.5 py-2 rounded-lg border-2 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${
                              selected
                                ? opt.active
                                : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-700"
                            }`}
                          >
                            {opt.icon}
                            <span className="text-[12.5px] font-semibold">{opt.label}</span>
                            <span className="text-[10.5px] opacity-70">{opt.hint}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <label htmlFor="dt-score-override" className="text-[12px] text-gray-600 dark:text-gray-300">
                        Final score <span className="text-gray-400">(optional override)</span>
                      </label>
                      <InputNumber
                        id="dt-score-override"
                        min={0}
                        max={100}
                        value={scoreOverride}
                        onChange={(val) => setScoreOverride(val ?? undefined)}
                        addonAfter="/100"
                        size="small"
                        className="w-28"
                      />
                    </div>

                    <div>
                      <label htmlFor="dt-remarks" className="block text-[12px] text-gray-600 dark:text-gray-300 mb-1">
                        Remarks <span className="text-rose-500">*</span>
                        <span className="text-gray-400"> · kept in the audit trail</span>
                      </label>
                      <div className="flex flex-wrap gap-1 mb-1.5">
                        {DECISION_OPTIONS.find((o) => o.value === decision)?.templates.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setNotes((n) => (n.trim() ? `${n.trim()} ${t}` : t))}
                            className="px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] text-gray-600 dark:text-gray-300 cursor-pointer hover:border-gray-300"
                          >
                            + {t}
                          </button>
                        ))}
                      </div>
                      <TextArea
                        id="dt-remarks"
                        rows={3}
                        placeholder="What did you see? Why this decision?"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        status={notes.length > 0 && notes.trim().length < 5 ? "warning" : undefined}
                      />
                      <p className="m-0 mt-1 text-[11px] text-gray-400">At least 5 characters.</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky actions */}
              <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                <span className="mr-auto text-[11px] text-gray-400 hidden xl:inline">Space · ← → · M</span>
                <Button onClick={onClose}>{showForm ? "Cancel" : "Close"}</Button>
                {showForm && (
                  <Button
                    type="primary"
                    danger={decision === "REJECTED"}
                    icon={<Check size={15} />}
                    onClick={handleDecisionSubmit}
                    loading={submitting}
                    disabled={notes.trim().length < 5}
                    className={decision === "APPROVED" ? "!bg-emerald-600 hover:!bg-emerald-700" : decision === "RETEST_REQUESTED" ? "!bg-amber-600 hover:!bg-amber-700" : ""}
                  >
                    {decision === "APPROVED" ? "Approve driver" : decision === "RETEST_REQUESTED" ? "Request retest" : "Reject driver"}
                  </Button>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default DrivingTestReviewModal;
