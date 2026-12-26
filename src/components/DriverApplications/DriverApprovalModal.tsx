import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, Button, Avatar, message, Input, Spin, Tooltip, Segmented } from "antd";
import dayjs from "dayjs";
import {
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  FileText,
  History,
  Keyboard,
  Loader2,
  Lock,
  MessageCircle,
  Maximize2,
  Phone,
  RefreshCw,
  RotateCw,
  Sparkles,
  Video,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import axiosIns from "../../api/axios";
import VideoKycModal, { type KycSessionData } from "../VideoKycModal/VideoKycModal";
import ScheduleKycAppointmentModal from "./ScheduleKycAppointmentModal";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import {
  updateDriverStatus,
  updateDocumentStatus,
  verifyDriverAccount,
  fetchDrivers,
  runDocumentOCR,
  fetchDocumentHistory,
} from "../../store/slices/driverSlice";
import type { Driver } from "../../store/slices/driverSlice";
import { getMediaUrl } from "../DriverDetails/DriverDetails";
import { getSignupSourceBadge } from "../../utils/driverSource";
import { isVideoKycQueueDriver } from "../../utils/kycWaitTime";
import { getDriverVerificationSummary, type VerificationStageState } from "../../utils/driverOnboarding";
import { Badge as UiBadge, type Tone } from "../ui";
import { DRIVER_STATUS_TONE, formatStatusLabel } from "../../utils/driverStatus";
import { useHasPermission } from "../../hooks/usePermission";
import { initialsOf } from "../../utils/initials";
import { asApiError, errorText } from "../../utils/apiError";

interface DriverApprovalModalProps {
  driver: Driver | null;
  open: boolean;
  onClose: () => void;
}

type DocStatus = "verified" | "rejected" | "pending";

interface ReviewDoc {
  id: string;
  type: string;
  rawUrl: any;
  number?: string;
  status: DocStatus;
  rejection_reason?: string;
  extracted_data?: any;
  expiry_date?: string;
  isVehicle: boolean;
}

const DOC_REJECTION_REASONS = ["Blurry / unreadable", "Expired document", "Name mismatch", "Wrong document", "Details cropped"];
const APP_REJECTION_REASONS = [
  "Blurry/Unreadable Document",
  "Expired Document",
  "Name Mismatch",
  "Invalid Vehicle Information",
  "Background Check Failed",
];

const STAGE_TONE: Record<VerificationStageState, string> = {
  verified: "text-emerald-600 dark:text-emerald-400",
  in_progress: "text-sky-600 dark:text-sky-400",
  retest: "text-purple-600 dark:text-purple-400",
  rejected: "text-rose-600 dark:text-rose-400",
  pending: "text-gray-400 dark:text-gray-500",
};

const DOC_STATUS_META: Record<DocStatus, { tone: Tone; label: string; icon: React.ReactNode }> = {
  verified: { tone: "green", label: "Verified", icon: <CheckCircle2 size={16} className="text-emerald-500" /> },
  rejected: { tone: "red", label: "Rejected", icon: <XCircle size={16} className="text-rose-500" /> },
  pending: { tone: "amber", label: "To review", icon: <Circle size={16} className="text-amber-500" /> },
};

const prettyType = (t: string) => t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const hasNumber = (t: string) => !/selfie|police|photo/i.test(t);
const isLicence = (t: string) => /licen|\bdl\b/i.test(t);

/** Parse a document_url (string, JSON string or {front,back}) into viewable sides. */
const getSides = (raw: any): { label: string; url: string }[] => {
  let url = raw;
  if (typeof url === "string" && url.startsWith("{")) {
    try {
      url = JSON.parse(url);
    } catch {
      /* keep string */
    }
  }
  if (!url) return [];
  if (typeof url === "object" && (url.front || url.back)) {
    return [
      ...(url.front ? [{ label: "Front", url: getMediaUrl(url.front) }] : []),
      ...(url.back ? [{ label: "Back", url: getMediaUrl(url.back) }] : []),
    ];
  }
  const single = typeof url === "string" ? url : url?.url;
  return single ? [{ label: "Document", url: getMediaUrl(single) }] : [];
};

const firstRawUrl = (raw: any): string | undefined => {
  let url = raw;
  if (typeof url === "string" && url.startsWith("{")) {
    try {
      url = JSON.parse(url);
    } catch {
      /* keep string */
    }
  }
  if (typeof url === "object" && url !== null) url = url.front || url.url || url.back;
  return typeof url === "string" && url ? url : undefined;
};

const buildDocs = (d: Driver): ReviewDoc[] => {
  const docs: ReviewDoc[] = (d.documents || []).map((doc: any) => ({
    id: doc.document_id,
    type: doc.document_type || "Document",
    rawUrl: doc.document_url,
    number: doc.document_number,
    status: ((doc.license_status || doc.status || "pending") as string) === "verified"
      ? "verified"
      : (doc.license_status || doc.status) === "rejected"
        ? "rejected"
        : "pending",
    rejection_reason: doc.rejection_reason,
    extracted_data: doc.extracted_data,
    expiry_date: doc.expiry_date,
    isVehicle: false,
  }));
  if (d.vehicle?.rc_document_url) {
    docs.push({
      id: "rc_" + d.vehicle.vehicle_id,
      type: "Vehicle RC",
      rawUrl: d.vehicle.rc_document_url,
      number: d.vehicle.vehicle_number,
      status: d.vehicle.status ? "verified" : "pending",
      isVehicle: true,
    });
  }
  return docs;
};

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable || !!el.closest(".ant-select"));
};

const copy = (text: string, what: string) => {
  navigator.clipboard.writeText(text);
  message.success(`${what} copied`);
};

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-[10px] font-sans font-semibold text-gray-500 dark:text-gray-400">
    {children}
  </kbd>
);

const IconBtn = ({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) => (
  <Tooltip title={label}>
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="w-8 h-8 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-brand-500"
    >
      {children}
    </button>
  </Tooltip>
);

const CompareRow = ({ label, profile, doc, mono }: { label: string; profile?: React.ReactNode; doc?: React.ReactNode; mono?: boolean }) => (
  <div className="grid grid-cols-[84px_1fr] gap-2 py-1.5 border-b border-gray-100 dark:border-gray-800 last:border-0">
    <dt className="text-[11px] text-gray-500 dark:text-gray-400 pt-px">{label}</dt>
    <dd className={`m-0 text-[12.5px] text-gray-900 dark:text-gray-100 break-words ${mono ? "font-mono" : ""}`}>
      {profile ?? <span className="text-gray-400">—</span>}
      {doc !== undefined && (
        <span className="block text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
          <Sparkles size={10} className="inline -mt-0.5 mr-1 text-purple-500" />
          {doc || "Not detected"}
        </span>
      )}
    </dd>
  </div>
);

const DriverApprovalModal: React.FC<DriverApprovalModalProps> = ({ driver: driverProp, open, onClose }) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const canUpdate = useHasPermission("drivers", "update");

  // Always read the live driver from the store so verify/OCR results show immediately.
  const propId = driverProp?.driver_id || driverProp?.id;
  const liveDriver = useAppSelector((s) =>
    (s.drivers.drivers as Driver[]).find((d) => (d.driver_id || d.driverId || d.id) === propId),
  );
  const driver = useMemo(() => (liveDriver ? ({ ...driverProp, ...liveDriver } as Driver) : driverProp), [driverProp, liveDriver]);

  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sideIdx, setSideIdx] = useState(0);
  const [statusOverrides, setStatusOverrides] = useState<Record<string, { status: DocStatus; reason?: string }>>({});

  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);

  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [isRejectingDoc, setIsRejectingDoc] = useState(false);
  const [docRejectReason, setDocRejectReason] = useState("");
  const [isOCRRunning, setIsOCRRunning] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const [historyModalDoc, setHistoryModalDoc] = useState<{ id: string; type: string } | null>(null);
  const [documentHistory, setDocumentHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [videoKycOpen, setVideoKycOpen] = useState(false);
  const [videoKycSession, setVideoKycSession] = useState<KycSessionData | null>(null);
  const [kycLoading, setKycLoading] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);

  const docs = useMemo(() => {
    if (!driver) return [];
    return buildDocs(driver).map((d) =>
      statusOverrides[d.id] ? { ...d, status: statusOverrides[d.id].status, rejection_reason: statusOverrides[d.id].reason ?? d.rejection_reason } : d,
    );
  }, [driver, statusOverrides]);

  const selectedDoc = docs.find((d) => d.id === selectedId) || null;
  const selectedIdx = selectedDoc ? docs.indexOf(selectedDoc) : -1;
  const sides = selectedDoc ? getSides(selectedDoc.rawUrl) : [];
  const currentSide = sides[Math.min(sideIdx, Math.max(sides.length - 1, 0))];
  const verifiedCount = docs.filter((d) => d.status === "verified").length;

  // Reset only when a different driver is opened (not on every store update).
  useEffect(() => {
    if (!open || !driverProp) return;
    const initial = buildDocs(driverProp);
    setSelectedId((initial.find((d) => d.status === "pending") || initial[0])?.id ?? null);
    setStatusOverrides({});
    setIsRejecting(false);
    setRejectReason("");
    setIsRejectingDoc(false);
    setDocRejectReason("");
    setScale(1);
    setRotation(0);
    setSideIdx(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, propId]);

  const selectDoc = useCallback((id: string) => {
    setSelectedId(id);
    setSideIdx(0);
    setScale(1);
    setRotation(0);
    setIsRejectingDoc(false);
    setDocRejectReason("");
  }, []);

  const runOcr = useCallback(
    (doc: ReviewDoc) => {
      const imageUrl = firstRawUrl(doc.rawUrl);
      if (!imageUrl) return;
      setIsOCRRunning(true);
      dispatch(runDocumentOCR({ document_id: doc.id, image_url: imageUrl, document_type: doc.type })).finally(() =>
        setIsOCRRunning(false),
      );
    },
    [dispatch],
  );

  // Auto-scan pending documents that have no AI data yet.
  useEffect(() => {
    if (selectedDoc && selectedDoc.status === "pending" && !selectedDoc.extracted_data && !isOCRRunning && !selectedDoc.isVehicle) {
      runOcr(selectedDoc);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDoc?.id]);

  const handleStartVideoKyc = async () => {
    if (!driver) return;
    try {
      setKycLoading(true);
      const driverId = driver.driver_id || driver.id || "";
      const res = await axiosIns.post(`/api/kyc/video/request/${driverId}`, {
        initiatedBy: "ADMIN",
        callDirection: "ADMIN_TO_DRIVER",
        sendPushNotification: true,
      });
      const data = res.data?.data || res.data || {};
      setVideoKycSession({
        sessionId: data.sessionId,
        driverId,
        channelName: data.channelName,
        token: data.token,
        adminToken: data.adminToken || data.token,
        adminUid: data.adminUid,
        callDirection: "ADMIN_TO_DRIVER",
        t2driver: driver.t2driver,
        pushSent: data.pushSent,
        timeoutSeconds: data.timeoutSeconds,
        driver: {
          id: driverId,
          first_name: driver.first_name || driver.full_name?.split(" ")[0] || "Driver",
          last_name: driver.last_name || driver.full_name?.split(" ").slice(1).join(" ") || "",
          phone_number: driver.phone_number,
          profile_pic_url: driver.profile_pic_url,
          city: (driver as any).city,
        },
        documents: (driver.documents || []).map((d: any) => ({
          id: d.id || d.document_id,
          document_type: d.document_type,
          document_url: d.document_url || d.document_path || d.url,
          document_number: d.document_number,
          status: d.status || d.license_status || "pending",
        })),
      });
      setVideoKycOpen(true);
    } catch (caught) {
      const err = asApiError(caught);
      message.error(err?.response?.data?.message || err.message || "Failed to initiate Video KYC session");
    } finally {
      setKycLoading(false);
    }
  };

  const handleShowHistory = async (docId: string, type: string) => {
    setHistoryModalDoc({ id: docId, type });
    setHistoryLoading(true);
    try {
      const result = await dispatch(fetchDocumentHistory(docId)).unwrap();
      setDocumentHistory(result);
    } catch (caught) {
      message.error(errorText(caught, "Failed to fetch history"));
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleApproveDocuments = async () => {
    if (!driver) return;
    try {
      setLoading(true);
      const updated = await dispatch(verifyDriverAccount(driver.driver_id || driver.id || "")).unwrap();
      if (updated?.status === "active") {
        message.success(`Driver ${driver.full_name} approved and moved to Drivers!`);
      } else {
        message.success(
          `Documents approved for ${driver.full_name}. Driver will move to Drivers once Video KYC and Driving Test are completed.`,
        );
      }
      dispatch(fetchDrivers());
      onClose();
    } catch (caught) {
      message.error(errorText(caught, "Failed to approve documents"));
    } finally {
      setLoading(false);
    }
  };

  const handleActivateFinalDriver = async () => {
    if (!driver) return;
    try {
      setLoading(true);
      await dispatch(updateDriverStatus({ driver_id: driver.driver_id || driver.id || "", status: "active" })).unwrap();
      message.success(`Driver ${driver.full_name} completed all stages and moved to Drivers!`);
      dispatch(fetchDrivers());
      onClose();
    } catch (caught) {
      message.error(errorText(caught, "Failed to activate driver"));
    } finally {
      setLoading(false);
    }
  };

  const handleRejectDriver = async () => {
    if (!driver) return;
    if (!rejectReason.trim()) {
      message.error("Please provide a rejection reason.");
      return;
    }
    try {
      setLoading(true);
      await dispatch(
        updateDriverStatus({ driver_id: driver.driver_id || driver.id || "", status: "rejected", status_reason: rejectReason.trim() }),
      ).unwrap();
      message.success(`Driver ${driver.full_name} application rejected.`);
      dispatch(fetchDrivers());
      onClose();
    } catch (caught) {
      message.error(errorText(caught, "Failed to reject driver"));
    } finally {
      setLoading(false);
    }
  };

  const goToNextPending = useCallback(
    (fromId: string) => {
      const start = docs.findIndex((d) => d.id === fromId);
      const ordered = [...docs.slice(start + 1), ...docs.slice(0, start)];
      const next = ordered.find((d) => d.status === "pending" && !d.isVehicle);
      if (next) selectDoc(next.id);
    },
    [docs, selectDoc],
  );

  const handleVerifySingleDoc = async (status: "verified" | "rejected") => {
    if (!driver || !selectedDoc) return;
    if (selectedDoc.isVehicle) {
      message.info("Vehicle RC verification should be handled separately or visually.");
      return;
    }
    if (status === "rejected" && !docRejectReason.trim()) {
      message.error("Please provide a rejection reason.");
      return;
    }
    const docId = selectedDoc.id;
    try {
      setLoading(true);
      await dispatch(
        updateDocumentStatus({
          driver_id: driver.driver_id || driver.id || "",
          document_id: docId,
          status,
          reason: status === "rejected" ? docRejectReason.trim() : undefined,
        }),
      ).unwrap();
      message.success(`${prettyType(selectedDoc.type)} ${status === "verified" ? "verified" : "rejected"}`);
      setStatusOverrides((prev) => ({ ...prev, [docId]: { status, reason: status === "rejected" ? docRejectReason.trim() : undefined } }));
      setIsRejectingDoc(false);
      setDocRejectReason("");
      goToNextPending(docId);
    } catch (caught) {
      message.error(errorText(caught, "Failed to verify document"));
    } finally {
      setLoading(false);
    }
  };

  // Keyboard shortcuts — only while the review modal is the active layer.
  useEffect(() => {
    if (!open || videoKycOpen || scheduleModalOpen || historyModalDoc) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if ((k === "arrowdown" || k === "j") && docs.length) {
        e.preventDefault();
        selectDoc(docs[Math.min(selectedIdx + 1, docs.length - 1)].id);
      } else if ((k === "arrowup" || k === "k") && docs.length) {
        e.preventDefault();
        selectDoc(docs[Math.max(selectedIdx - 1, 0)].id);
      } else if (k === "+" || k === "=") setScale((s) => Math.min(s + 0.25, 3));
      else if (k === "-") setScale((s) => Math.max(s - 0.25, 0.5));
      else if (k === "0") {
        setScale(1);
        setRotation(0);
      } else if (k === "r" && !e.shiftKey) setRotation((r) => (r + 90) % 360);
      else if (k === "f" && sides.length > 1) setSideIdx((i) => (i + 1) % sides.length);
      else if (k === "v" && canUpdate && selectedDoc && !selectedDoc.isVehicle && selectedDoc.status !== "verified" && !loading) {
        e.preventDefault();
        handleVerifySingleDoc("verified");
      } else if (k === "x" && canUpdate && selectedDoc && !selectedDoc.isVehicle) {
        e.preventDefault();
        setIsRejectingDoc(true);
      } else if (k === "?") setShowShortcuts((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Keep the active document row in view when navigating by keyboard.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-doc-id="${selectedId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  if (!driver) return null;

  const summary = getDriverVerificationSummary(driver);
  const sourceBadge = getSignupSourceBadge(driver.signup_source);
  const phoneDigits = (driver.phone_number || "").replace(/\D/g, "");
  const address =
    [driver.address?.street, driver.address?.city, driver.address?.state].filter(Boolean).join(", ") +
    (driver.address?.pincode ? ` – ${driver.address.pincode}` : "");
  const dob = driver.dob || driver.date_of_birth;
  const kycRequested = driver.onboarding_status === "VIDEO_KYC_WAITING" || driver.onboarding_status === "VIDEO_KYC_IN_PROGRESS";

  const primaryAction = (() => {
    if (!canUpdate) return null;
    if (summary.docs.state !== "verified") {
      const pending = docs.filter((d) => !d.isVehicle && d.status !== "verified").length;
      return (
        <Tooltip title={pending ? `${pending} document${pending > 1 ? "s" : ""} not yet verified individually — approving verifies the application's documents` : undefined}>
          <Button type="primary" className="!bg-emerald-600 hover:!bg-emerald-700" icon={<Check size={15} />} onClick={handleApproveDocuments} loading={loading}>
            Approve documents
          </Button>
        </Tooltip>
      );
    }
    if (summary.allStagesVerified && !summary.isCompleted) {
      return (
        <Button type="primary" className="!bg-emerald-600 hover:!bg-emerald-700" icon={<Check size={15} />} onClick={handleActivateFinalDriver} loading={loading}>
          Activate driver
        </Button>
      );
    }
    if (summary.drivingTest.label === "Pending Review" || summary.drivingTest.state === "retest") {
      return (
        <Button
          type="primary"
          onClick={() => {
            onClose();
            navigate("/driving-tests");
          }}
        >
          Open driving tests
        </Button>
      );
    }
    return null;
  })();

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width="min(1240px, 96vw)"
      centered
      footer={null}
      closable={false}
      destroyOnClose
      keyboard={!isRejecting && !isRejectingDoc}
      className="vd-modal vd-review-modal"
      styles={{ body: { padding: 0 } }}
      aria-labelledby="review-app-title"
    >
      <div className="flex flex-col h-[min(86vh,820px)]">
        {/* ── Header ─────────────────────────────────────────── */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-800 shrink-0">
          <Avatar
            size={40}
            src={getMediaUrl(driver.profile_pic_url) || undefined}
            className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 !text-[13px] !font-semibold shrink-0"
          >
            {initialsOf(driver.full_name)}
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <h2 id="review-app-title" className="!m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50 truncate">
                {driver.full_name || "Unnamed applicant"}
              </h2>
              <UiBadge tone={DRIVER_STATUS_TONE[driver.status] || "amber"} dot>
                {formatStatusLabel(driver.status)}
              </UiBadge>
              {sourceBadge && (
                <UiBadge tone={sourceBadge.source === "offline" ? "amber" : sourceBadge.source === "web" ? "brand" : "sky"}>
                  {sourceBadge.label.replace(/^[^\p{L}]+/u, "")}
                </UiBadge>
              )}
              {kycRequested && (
                <UiBadge tone="sky" dot className="animate-pulse">
                  Video KYC requested
                </UiBadge>
              )}
            </div>
            <div className="flex items-center gap-3 text-[12px] text-gray-500 dark:text-gray-400 mt-0.5 flex-wrap">
              <button
                type="button"
                className="p-0 border-0 bg-transparent cursor-pointer font-mono hover:text-brand-600 dark:hover:text-brand-300 inline-flex items-center gap-1"
                onClick={() => copy(driver.phone_number, "Phone number")}
                aria-label={`Copy phone number ${driver.phone_number}`}
              >
                {driver.phone_number} <Copy size={11} />
              </button>
              <button
                type="button"
                className="p-0 border-0 bg-transparent cursor-pointer font-mono hover:text-brand-600 dark:hover:text-brand-300 inline-flex items-center gap-1"
                onClick={() => copy(driver.t2driver || driver.id || driver.driver_id, "Driver ID")}
                aria-label="Copy driver ID"
              >
                {driver.t2driver || (driver.id || driver.driver_id)?.substring(0, 8)} <Copy size={11} />
              </button>
              {driver.created_at && <span>Applied {dayjs(driver.created_at).format("D MMM YYYY")}</span>}
            </div>
          </div>

          {/* Stage strip */}
          <ol className="hidden lg:flex items-center gap-1 m-0 p-0 list-none" aria-label="Verification stages">
            {summary.stages.map((st, i) => (
              <li key={st.key} className="flex items-center gap-1">
                <Tooltip title={`${st.title}: ${st.label}${st.detail ? ` · ${st.detail}` : ""}`}>
                  <span className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-gray-50 dark:bg-white/5 text-[11.5px]">
                    <span className={STAGE_TONE[st.state]}>
                      {st.state === "verified" ? (
                        <CheckCircle2 size={14} />
                      ) : st.state === "rejected" ? (
                        <XCircle size={14} />
                      ) : st.state === "retest" ? (
                        <RefreshCw size={13} />
                      ) : st.label === "Locked" ? (
                        <Lock size={13} />
                      ) : st.state === "in_progress" ? (
                        <Loader2 size={14} />
                      ) : (
                        <Circle size={14} />
                      )}
                    </span>
                    <span className="font-medium text-gray-700 dark:text-gray-200">{st.shortTitle}</span>
                    <span className={`${STAGE_TONE[st.state]} font-medium`}>{st.state === "verified" ? "" : st.label}</span>
                  </span>
                </Tooltip>
                {i < summary.stages.length - 1 && <span className="w-3 h-px bg-gray-200 dark:bg-gray-700" aria-hidden />}
              </li>
            ))}
          </ol>

          <div className="flex items-center gap-0.5 pl-2 border-l border-gray-200 dark:border-gray-800 shrink-0">
            {phoneDigits && (
              <>
                <IconBtn label="Call driver" onClick={() => window.open(`tel:${driver.phone_number}`, "_self")}>
                  <Phone size={16} />
                </IconBtn>
                <IconBtn label="WhatsApp driver" onClick={() => window.open(`https://wa.me/${phoneDigits}`, "_blank", "noopener")}>
                  <MessageCircle size={16} />
                </IconBtn>
              </>
            )}
            {isVideoKycQueueDriver(driver) && (
              <Button type="primary" size="small" icon={<Video size={14} />} onClick={handleStartVideoKyc} loading={kycLoading} className="mx-1">
                Start video KYC
              </Button>
            )}
            <IconBtn label="Close (Esc)" onClick={onClose}>
              <X size={18} />
            </IconBtn>
          </div>
        </header>

        {/* ── Body ───────────────────────────────────────────── */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[232px_1fr] xl:grid-cols-[232px_1fr_300px]">
          {/* Document checklist */}
          <aside className="min-h-0 flex flex-col border-r border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-white/[0.02]">
            <div className="px-3 pt-3 pb-2 shrink-0">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-gray-900 dark:text-gray-50">Documents</span>
                <span className="text-gray-500 dark:text-gray-400 tabular-nums">
                  {verifiedCount}/{docs.length} verified
                </span>
              </div>
              <div
                className="h-1 mt-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={docs.length}
                aria-valuenow={verifiedCount}
                aria-label="Documents verified"
              >
                <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${docs.length ? (verifiedCount / docs.length) * 100 : 0}%` }} />
              </div>
            </div>
            <div ref={listRef} role="listbox" aria-label="Documents" className="flex-1 min-h-0 overflow-y-auto px-2 pb-3 space-y-1 custom-scrollbar">
              {docs.length === 0 && <p className="m-0 px-2 py-6 text-center text-[12px] text-gray-500">No documents uploaded</p>}
              {docs.map((doc) => {
                const meta = DOC_STATUS_META[doc.status];
                const active = doc.id === selectedId;
                const num = doc.extracted_data?.extracted_number || doc.number;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-doc-id={doc.id}
                    onClick={() => selectDoc(doc.id)}
                    className={`w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg border cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${
                      active
                        ? "bg-white border-brand-300 shadow-sm dark:bg-gray-900 dark:border-brand-500/50"
                        : "bg-transparent border-transparent hover:bg-white hover:border-gray-200 dark:hover:bg-gray-900 dark:hover:border-gray-800"
                    }`}
                  >
                    <span className="shrink-0" aria-hidden>
                      {meta.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[12.5px] truncate ${active ? "font-semibold text-gray-900 dark:text-gray-50" : "font-medium text-gray-700 dark:text-gray-200"}`}>
                        {prettyType(doc.type)}
                      </span>
                      <span className="block text-[11px] text-gray-500 dark:text-gray-400 truncate">
                        {meta.label}
                        {hasNumber(doc.type) && num ? <span className="font-mono"> · {num}</span> : null}
                      </span>
                    </span>
                    {doc.isVehicle && <Car size={13} className="text-gray-400 shrink-0" aria-label="Vehicle document" />}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowShortcuts((v) => !v)}
              className="shrink-0 flex items-center gap-1.5 px-3 py-2 border-0 border-t border-solid border-gray-200 dark:border-gray-800 bg-transparent text-[11px] text-gray-500 dark:text-gray-400 cursor-pointer hover:text-gray-800 dark:hover:text-gray-200"
              aria-expanded={showShortcuts}
            >
              <Keyboard size={13} /> Keyboard shortcuts <Kbd>?</Kbd>
            </button>
            {showShortcuts && (
              <dl className="shrink-0 m-0 px-3 pb-3 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-[11px] text-gray-600 dark:text-gray-400">
                <dt><Kbd>↑</Kbd> <Kbd>↓</Kbd></dt><dd className="m-0">Previous / next document</dd>
                <dt><Kbd>V</Kbd></dt><dd className="m-0">Verify document</dd>
                <dt><Kbd>X</Kbd></dt><dd className="m-0">Reject document</dd>
                <dt><Kbd>+</Kbd> <Kbd>-</Kbd> <Kbd>0</Kbd></dt><dd className="m-0">Zoom in / out / reset</dd>
                <dt><Kbd>R</Kbd></dt><dd className="m-0">Rotate</dd>
                <dt><Kbd>F</Kbd></dt><dd className="m-0">Flip front / back</dd>
              </dl>
            )}
          </aside>

          {/* Viewer */}
          <section className="min-h-0 flex flex-col bg-white dark:bg-gray-900" aria-label="Document preview">
            {selectedDoc ? (
              <>
                <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 dark:border-gray-800 shrink-0">
                  <h3 className="!m-0 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50 truncate">{prettyType(selectedDoc.type)}</h3>
                  <UiBadge tone={DOC_STATUS_META[selectedDoc.status].tone} dot>
                    {DOC_STATUS_META[selectedDoc.status].label}
                  </UiBadge>
                  {isOCRRunning && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-purple-600 dark:text-purple-400">
                      <Loader2 size={12} className="animate-spin" /> Scanning
                    </span>
                  )}
                  <span className="text-[11px] text-gray-400 tabular-nums ml-1 hidden sm:inline">
                    {selectedIdx + 1} of {docs.length}
                  </span>
                  <div className="ml-auto flex items-center gap-0.5">
                    {sides.length > 1 && (
                      <Segmented
                        size="small"
                        value={sideIdx}
                        onChange={(v) => setSideIdx(Number(v))}
                        options={sides.map((s, i) => ({ label: s.label, value: i }))}
                        className="mr-1"
                      />
                    )}
                    <IconBtn label="Zoom out (−)" onClick={() => setScale((s) => Math.max(s - 0.25, 0.5))} disabled={!currentSide}>
                      <ZoomOut size={16} />
                    </IconBtn>
                    <span className="w-10 text-center text-[11px] text-gray-500 tabular-nums">{Math.round(scale * 100)}%</span>
                    <IconBtn label="Zoom in (+)" onClick={() => setScale((s) => Math.min(s + 0.25, 3))} disabled={!currentSide}>
                      <ZoomIn size={16} />
                    </IconBtn>
                    <IconBtn label="Rotate (R)" onClick={() => setRotation((r) => (r + 90) % 360)} disabled={!currentSide}>
                      <RotateCw size={16} />
                    </IconBtn>
                    <IconBtn
                      label="Reset view (0)"
                      onClick={() => {
                        setScale(1);
                        setRotation(0);
                      }}
                      disabled={!currentSide}
                    >
                      <Maximize2 size={15} />
                    </IconBtn>
                    <IconBtn label="Open in new tab" onClick={() => currentSide && window.open(currentSide.url, "_blank", "noopener")} disabled={!currentSide}>
                      <ExternalLink size={15} />
                    </IconBtn>
                  </div>
                </div>

                {selectedDoc.status === "rejected" && selectedDoc.rejection_reason && (
                  <div className="mx-3 mt-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/10 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300 shrink-0">
                    <AlertTriangle size={14} className="shrink-0 mt-px" />
                    <span>
                      Rejected: <strong>{selectedDoc.rejection_reason}</strong>. Waiting for the driver to re-upload.
                    </span>
                  </div>
                )}

                <div className="flex-1 min-h-0 m-3 rounded-lg bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 overflow-auto flex items-center justify-center">
                  {currentSide ? (
                    <img
                      src={currentSide.url}
                      alt={`${prettyType(selectedDoc.type)} — ${currentSide.label}`}
                      style={{
                        transform: `scale(${scale}) rotate(${rotation}deg)`,
                        transition: "transform 0.2s ease",
                        maxHeight: "100%",
                        maxWidth: "100%",
                        objectFit: "contain",
                      }}
                      className="rounded"
                      onDoubleClick={() => setScale((s) => (s === 1 ? 2 : 1))}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <FileText size={28} />
                      <span className="text-[12px]">No image uploaded</span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-gray-400">
                <FileText size={32} />
                <p className="m-0 text-[13px]">Select a document to review</p>
              </div>
            )}
          </section>

          {/* Compare & decide */}
          <aside className="hidden xl:flex min-h-0 flex-col border-l border-gray-200 dark:border-gray-800">
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 custom-scrollbar">
              {selectedDoc && canUpdate && !selectedDoc.isVehicle && (
                <div className="rounded-lg border border-gray-200 dark:border-gray-800 p-3">
                  {isRejectingDoc ? (
                    <div className="space-y-2">
                      <p className="m-0 text-[12px] font-semibold text-gray-900 dark:text-gray-50">Why are you rejecting it?</p>
                      <div className="flex flex-wrap gap-1.5">
                        {DOC_REJECTION_REASONS.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setDocRejectReason(r)}
                            aria-pressed={docRejectReason === r}
                            className={`px-2 py-1 rounded-md text-[11.5px] border cursor-pointer transition-colors ${
                              docRejectReason === r
                                ? "bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-500/15 dark:border-rose-500/40 dark:text-rose-300"
                                : "bg-white border-gray-200 text-gray-700 hover:border-gray-300 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300"
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                      <Input.TextArea
                        autoFocus
                        rows={2}
                        placeholder="Or write a reason the driver will see"
                        value={docRejectReason}
                        onChange={(e) => setDocRejectReason(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleVerifySingleDoc("rejected");
                          if (e.key === "Escape") {
                            e.stopPropagation();
                            setIsRejectingDoc(false);
                          }
                        }}
                      />
                      <div className="flex gap-2">
                        <Button
                          block
                          onClick={() => {
                            setIsRejectingDoc(false);
                            setDocRejectReason("");
                          }}
                        >
                          Cancel
                        </Button>
                        <Button block danger type="primary" disabled={!docRejectReason.trim()} onClick={() => handleVerifySingleDoc("rejected")} loading={loading}>
                          Reject
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <Button danger icon={<X size={14} />} onClick={() => setIsRejectingDoc(true)} disabled={loading}>
                        Reject <span className="ml-1 opacity-60 text-[10px]">X</span>
                      </Button>
                      <Button
                        type="primary"
                        className="!bg-emerald-600 hover:!bg-emerald-700 disabled:!bg-gray-200 dark:disabled:!bg-gray-800"
                        icon={<Check size={14} />}
                        onClick={() => handleVerifySingleDoc("verified")}
                        loading={loading}
                        disabled={selectedDoc.status === "verified"}
                      >
                        {selectedDoc.status === "verified" ? "Verified" : "Verify"} <span className="ml-1 opacity-60 text-[10px]">V</span>
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {selectedDoc && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <p className="m-0 text-[12px] font-semibold text-gray-900 dark:text-gray-50">Check against profile</p>
                    <div className="flex items-center">
                      {!selectedDoc.isVehicle && (
                        <IconBtn label="Re-run AI scan" onClick={() => runOcr(selectedDoc)} disabled={isOCRRunning}>
                          <RefreshCw size={13} className={isOCRRunning ? "animate-spin" : ""} />
                        </IconBtn>
                      )}
                      {!selectedDoc.isVehicle && (
                        <IconBtn label="Review history" onClick={() => handleShowHistory(selectedDoc.id, selectedDoc.type)}>
                          <History size={14} />
                        </IconBtn>
                      )}
                    </div>
                  </div>
                  <dl className="m-0">
                    <CompareRow label="Name" profile={driver.full_name} />
                    {dob && <CompareRow label="Date of birth" profile={dayjs(dob).isValid() ? dayjs(dob).format("D MMM YYYY") : dob} />}
                    {hasNumber(selectedDoc.type) && (
                      <CompareRow
                        label="Doc number"
                        mono
                        profile={selectedDoc.number}
                        doc={selectedDoc.isVehicle ? undefined : selectedDoc.extracted_data ? selectedDoc.extracted_data.extracted_number : isOCRRunning ? "Scanning…" : undefined}
                      />
                    )}
                    {isLicence(selectedDoc.type) && (
                      <CompareRow
                        label="Expiry"
                        profile={selectedDoc.expiry_date ? dayjs(selectedDoc.expiry_date).format("D MMM YYYY") : undefined}
                        doc={selectedDoc.extracted_data ? selectedDoc.extracted_data.extracted_expiry : undefined}
                      />
                    )}
                  </dl>
                  {selectedDoc.extracted_data?.extracted_number && selectedDoc.number &&
                    String(selectedDoc.extracted_data.extracted_number).replace(/\W/g, "").toUpperCase() !==
                      String(selectedDoc.number).replace(/\W/g, "").toUpperCase() && (
                      <p className="m-0 mt-2 flex items-start gap-1.5 text-[11.5px] text-amber-700 dark:text-amber-400">
                        <AlertTriangle size={13} className="shrink-0 mt-px" /> Scanned number doesn't match the number entered.
                      </p>
                    )}
                </div>
              )}

              <div>
                <p className="m-0 mb-1 text-[12px] font-semibold text-gray-900 dark:text-gray-50">Applicant</p>
                <dl className="m-0">
                  <CompareRow label="Email" profile={driver.email} />
                  <CompareRow label="Alt. phone" profile={driver.alternate_contact} mono />
                  <CompareRow label="Gender" profile={driver.gender ? formatStatusLabel(driver.gender) : undefined} />
                  <CompareRow label="Address" profile={address || undefined} />
                  <CompareRow label="Membership" profile={formatStatusLabel(driver.role || "normal")} />
                  <CompareRow label="Updated" profile={driver.updated_at ? dayjs(driver.updated_at).format("D MMM YYYY, h:mm A") : undefined} />
                </dl>
              </div>

              {driver.vehicle && (
                <div>
                  <p className="m-0 mb-1 text-[12px] font-semibold text-gray-900 dark:text-gray-50 flex items-center gap-1.5">
                    <Car size={13} /> Vehicle
                  </p>
                  <dl className="m-0">
                    <CompareRow label="Number" profile={driver.vehicle.vehicle_number && <span className="uppercase">{driver.vehicle.vehicle_number}</span>} mono />
                    <CompareRow label="Model" profile={driver.vehicle.vehicle_model} />
                    <CompareRow label="Type" profile={driver.vehicle.vehicle_type ? formatStatusLabel(driver.vehicle.vehicle_type) : undefined} />
                    <CompareRow label="Fuel" profile={driver.vehicle.fuel_type ? formatStatusLabel(driver.vehicle.fuel_type) : undefined} />
                  </dl>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Narrow screens: document actions above the footer (the right panel is hidden there) */}
        {selectedDoc && canUpdate && !selectedDoc.isVehicle && !isRejectingDoc && (
          <div className="xl:hidden flex items-center justify-end gap-2 px-4 py-2 border-t border-gray-100 dark:border-gray-800 shrink-0">
            <span className="mr-auto text-[12px] text-gray-500 truncate">{prettyType(selectedDoc.type)}</span>
            <Button size="small" danger onClick={() => setIsRejectingDoc(true)}>Reject doc</Button>
            <Button size="small" type="primary" className="!bg-emerald-600" disabled={selectedDoc.status === "verified"} loading={loading} onClick={() => handleVerifySingleDoc("verified")}>
              Verify doc
            </Button>
          </div>
        )}
        {selectedDoc && isRejectingDoc && (
          <div className="xl:hidden flex items-center gap-2 px-4 py-2 border-t border-gray-100 dark:border-gray-800 shrink-0">
            <Input size="small" autoFocus placeholder="Reason for rejecting this document" value={docRejectReason} onChange={(e) => setDocRejectReason(e.target.value)} />
            <Button size="small" onClick={() => setIsRejectingDoc(false)}>Cancel</Button>
            <Button size="small" danger type="primary" disabled={!docRejectReason.trim()} loading={loading} onClick={() => handleVerifySingleDoc("rejected")}>Reject</Button>
          </div>
        )}

        {/* ── Footer ─────────────────────────────────────────── */}
        <footer className="flex items-center gap-3 px-4 py-2.5 border-t border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-white/[0.02] shrink-0">
          {isRejecting ? (
            <>
              <div className="flex items-center gap-1.5 flex-wrap">
                {APP_REJECTION_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRejectReason(r)}
                    aria-pressed={rejectReason === r}
                    className={`px-2 py-1 rounded-md text-[11.5px] border cursor-pointer ${
                      rejectReason === r
                        ? "bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-500/15 dark:border-rose-500/40 dark:text-rose-300"
                        : "bg-white border-gray-200 text-gray-700 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <Input
                autoFocus
                className="flex-1 min-w-[160px]"
                placeholder="Reason for rejecting the application"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                onPressEnter={handleRejectDriver}
              />
              <Button onClick={() => setIsRejecting(false)}>Cancel</Button>
              <Button danger type="primary" disabled={!rejectReason.trim()} onClick={handleRejectDriver} loading={loading}>
                Reject application
              </Button>
            </>
          ) : (
            <>
              {canUpdate && (
                <Button danger type="text" onClick={() => setIsRejecting(true)}>
                  Reject application
                </Button>
              )}
              <span className="ml-auto text-[12px] text-gray-500 dark:text-gray-400 hidden sm:inline">{summary.overallLabel}</span>
              {primaryAction}
            </>
          )}
        </footer>
      </div>

      {/* Document history */}
      <Modal
        title={
          <span className="flex items-center gap-2">
            <History size={16} className="text-brand-600" />
            History · {historyModalDoc ? prettyType(historyModalDoc.type) : ""}
          </span>
        }
        open={!!historyModalDoc}
        onCancel={() => {
          setHistoryModalDoc(null);
          setDocumentHistory([]);
        }}
        footer={null}
        width={460}
        className="vd-modal"
        zIndex={2000}
      >
        {historyLoading ? (
          <div className="flex justify-center py-10">
            <Spin />
          </div>
        ) : documentHistory.length ? (
          <ol className="m-0 p-0 list-none py-2">
            {documentHistory.map((item, i) => (
              <li key={item.id || i} className="relative flex gap-3 pb-4 last:pb-0">
                {i < documentHistory.length - 1 && <span className="absolute left-[9px] top-5 bottom-0 w-px bg-gray-200 dark:bg-gray-700" aria-hidden />}
                <span className="shrink-0 mt-0.5">
                  {item.status === "verified" ? <CheckCircle2 size={18} className="text-emerald-500" /> : <XCircle size={18} className="text-rose-500" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <UiBadge tone={item.status === "verified" ? "green" : "red"}>{formatStatusLabel(item.status)}</UiBadge>
                    <span className="text-[11px] text-gray-500">{dayjs(item.created_at).format("D MMM YYYY, h:mm A")}</span>
                  </div>
                  {item.reason && <p className="m-0 mt-1.5 text-[12px] text-gray-600 dark:text-gray-300">“{item.reason}”</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="flex flex-col items-center gap-2 py-10 text-gray-400">
            <History size={24} />
            <span className="text-[13px]">No earlier decisions for this document.</span>
          </div>
        )}
      </Modal>

      {videoKycOpen && (
        <VideoKycModal
          open={videoKycOpen}
          sessionData={videoKycSession}
          onClose={() => {
            setVideoKycOpen(false);
            setVideoKycSession(null);
          }}
          onSessionComplete={() => {
            setVideoKycOpen(false);
            setVideoKycSession(null);
            dispatch(fetchDrivers());
            onClose();
          }}
          onRetryCall={() => {
            setVideoKycOpen(false);
            setVideoKycSession(null);
            handleStartVideoKyc();
          }}
          onRequestSchedule={() => setScheduleModalOpen(true)}
        />
      )}

      <ScheduleKycAppointmentModal
        open={scheduleModalOpen}
        driver={driver}
        onClose={() => setScheduleModalOpen(false)}
        onSuccess={() => {
          setScheduleModalOpen(false);
          dispatch(fetchDrivers());
        }}
      />
    </Modal>
  );
};

export default DriverApprovalModal;
