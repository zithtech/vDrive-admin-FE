import React, { useEffect, useState } from "react";
import { Avatar, Button, Image, Input, Spin, Tooltip } from "antd";
import { Car, Check, ExternalLink, FileClock, History, ImageOff, MapPin, Phone, ShieldCheck, UserRound, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import axiosIns from "../../api/axios";
import { initialsOf } from "../../utils/initials";
import { Badge, EmptyState } from "../ui";
import {
  HISTORY_LABEL,
  PHOTO_TONE,
  SELFIE_REASONS,
  VEHICLE_REASONS,
  carPhotos,
  photoLabel,
  waitLabel,
  waitTone,
  type PhotoStatus,
  type TripVerification,
  type VerificationDetail,
  type VerificationHistoryItem,
} from "./verificationUtils";
import { titleCase } from "../TripDetails/tripUtils";

type Decision = { status: "approved" | "rejected" | null; reason: string };
const EMPTY: Decision = { status: null, reason: "" };

interface Props {
  item: TripVerification;
  canReview: boolean;
  now: number;
  onSubmitted: (outcome: "approved" | "rejected" | "pending", updated: Partial<TripVerification>) => void;
}

/* ───────── Photo frame ───────── */

const Photo = ({ src, alt, label, tone = "gray" }: { src?: string | null; alt: string; label: string; tone?: "gray" | "brand" }) => (
  <figure className="m-0 min-w-0">
    <figcaption className={`mb-1.5 text-[11.5px] font-medium ${tone === "brand" ? "text-brand-700 dark:text-brand-300" : "text-gray-500 dark:text-gray-400"}`}>{label}</figcaption>
    <div className="aspect-[3/4] rounded-lg overflow-hidden bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-gray-800 flex items-center justify-center">
      {src ? (
        <Image src={src} alt={alt} className="!w-full !h-full object-cover" rootClassName="!w-full !h-full" />
      ) : (
        <span className="flex flex-col items-center gap-1 text-[12px] text-gray-400">
          <ImageOff size={20} />
          No photo
        </span>
      )}
    </div>
  </figure>
);

/* ───────── Decision control ───────── */

const DecisionBox = ({
  locked,
  value,
  onChange,
  reasons,
  idPrefix,
  disabled,
}: {
  locked: PhotoStatus;
  value: Decision;
  onChange: (d: Decision) => void;
  reasons: string[];
  idPrefix: string;
  disabled: boolean;
}) => {
  if (locked !== "pending") {
    return (
      <div className="mt-3">
        <Badge tone={PHOTO_TONE[locked]} dot>
          Already {locked}
        </Badge>
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-2.5">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Decision">
        {(["approved", "rejected"] as const).map((s) => {
          const on = value.status === s;
          const ok = s === "approved";
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => onChange({ ...value, status: s })}
              className={`h-9 rounded-lg border border-solid text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                on
                  ? ok
                    ? "bg-emerald-50 border-emerald-400 text-emerald-800 ring-1 ring-emerald-400 dark:bg-emerald-500/15 dark:border-emerald-500/60 dark:text-emerald-200 dark:ring-emerald-500/60"
                    : "bg-rose-50 border-rose-400 text-rose-800 ring-1 ring-rose-400 dark:bg-rose-500/15 dark:border-rose-500/60 dark:text-rose-200 dark:ring-rose-500/60"
                  : "bg-white border-gray-200 text-gray-700 hover:border-gray-300 dark:bg-transparent dark:border-gray-700 dark:text-gray-200"
              }`}
            >
              {ok ? <Check size={14} /> : <X size={14} />}
              {ok ? "Looks good" : "Reject"}
            </button>
          );
        })}
      </div>
      {value.status === "rejected" && (
        <div className="rounded-lg bg-rose-50/60 dark:bg-rose-500/5 border border-rose-100 dark:border-rose-500/20 p-2.5 space-y-2">
          <p className="m-0 text-[12px] font-medium text-rose-800 dark:text-rose-200">What's wrong? The driver sees this.</p>
          <div className="flex flex-wrap gap-1.5">
            {reasons.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={value.reason === r}
                onClick={() => onChange({ ...value, reason: r })}
                className={`px-2.5 py-1 rounded-full border border-solid text-[12px] cursor-pointer ${
                  value.reason === r
                    ? "bg-rose-600 border-rose-600 text-white dark:bg-rose-500 dark:border-rose-500"
                    : "bg-white border-rose-200 text-rose-700 hover:border-rose-300 dark:bg-transparent dark:border-rose-500/30 dark:text-rose-300"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Input
            id={`${idPrefix}-reason`}
            size="small"
            maxLength={200}
            value={value.reason}
            onChange={(e) => onChange({ ...value, reason: e.target.value })}
            placeholder="Or write your own reason"
            aria-label="Rejection reason"
          />
        </div>
      )}
    </div>
  );
};

/* ───────── Review panel ───────── */

const VerificationReview: React.FC<Props> = ({ item, canReview, now, onSubmitted }) => {
  const navigate = useNavigate();
  const [detail, setDetail] = useState<VerificationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [selfie, setSelfie] = useState<Decision>(EMPTY);
  const [car, setCar] = useState<Decision>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<VerificationHistoryItem[] | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    axiosIns
      .get(`/api/trip-verification/details/${item.id}`)
      .then((res) => {
        if (!alive || !res.data?.success) return;
        const d = res.data.data;
        setDetail({ ...d.verification, profileSelfie: d.profileSelfie, driver: d.driver });
      })
      .catch(() => alive && setDetail(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [item.id, item.selfie_url, item.car_image_url]);

  const v = detail ?? (item as VerificationDetail);
  const selfieLocked: PhotoStatus = v.selfie_status || "pending";
  const carLocked: PhotoStatus = v.car_image_status || "pending";
  const cars = carPhotos(v);
  const waited = Math.max(0, Math.floor((now - new Date(item.created_at).getTime()) / 60000));

  const finalSelfie = selfieLocked !== "pending" ? selfieLocked : selfie.status;
  const finalCar = carLocked !== "pending" ? carLocked : car.status;
  const needsReason = (selfie.status === "rejected" && !selfie.reason.trim()) || (car.status === "rejected" && !car.reason.trim());
  const ready = !!finalSelfie && !!finalCar && !needsReason;
  const allGood = finalSelfie === "approved" && finalCar === "approved";
  const somePending = selfieLocked === "pending" || carLocked === "pending";

  const submit = async (override?: { selfie: Decision; car: Decision }) => {
    const s = override?.selfie ?? selfie;
    const c = override?.car ?? car;
    setBusy(true);
    try {
      const res = await axiosIns.put(`/api/trip-verification/verify-granular/${item.id}`, {
        selfie_status: selfieLocked === "pending" ? s.status ?? undefined : undefined,
        car_image_status: carLocked === "pending" ? c.status ?? undefined : undefined,
        selfie_remarks: s.status === "rejected" ? s.reason.trim() : undefined,
        car_image_remarks: c.status === "rejected" ? c.reason.trim() : undefined,
      });
      if (res.data?.success) {
        const updated = res.data.data || {};
        onSubmitted((updated.status as "approved" | "rejected" | "pending") || "pending", updated);
        setSelfie(EMPTY);
        setCar(EMPTY);
        if (updated.status === "pending") setDetail((d) => (d ? { ...d, ...updated } : d));
      }
    } catch (err) {
      // Global API toast explains the failure.
      console.error("[TripVerification] submit failed", err);
    } finally {
      setBusy(false);
    }
  };

  const approveBoth = () => submit({ selfie: { status: "approved", reason: "" }, car: { status: "approved", reason: "" } });

  const toggleHistory = async () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next && history === null) {
      setHistoryLoading(true);
      try {
        const res = await axiosIns.get(`/api/trip-verification/history/${item.id}`);
        setHistory(res.data?.success ? res.data.data || [] : []);
      } catch {
        setHistory([]);
      } finally {
        setHistoryLoading(false);
      }
    }
  };

  const driverName = detail?.driver?.name || item.driver_name || "Unknown driver";
  const driverPhone = detail?.driver?.phone || item.driver_phone;

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Header */}
      <header className="shrink-0 px-5 py-4 border-b border-gray-100 dark:border-gray-800">
        <div className="flex items-start gap-3">
          <Avatar size={44} src={detail?.driver?.profile_picture || undefined} className="shrink-0 !bg-brand-50 !text-brand-700 dark:!bg-brand-400/15 dark:!text-brand-300 !font-semibold">
            {initialsOf(driverName)}
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-[16px] font-semibold text-gray-900 dark:text-gray-50 truncate">{driverName}</h2>
              <Badge tone={item.attempt_number > 1 ? "amber" : "gray"}>{item.attempt_number > 1 ? `Re-upload · attempt ${item.attempt_number}` : "First attempt"}</Badge>
              <Badge tone={waitTone(waited)} dot>
                Waiting {waitLabel(waited)}
              </Badge>
            </div>
            <p className="m-0 mt-0.5 text-[12.5px] text-gray-500 dark:text-gray-400">
              Submitted {dayjs(item.created_at).format("D MMM, h:mm A")}
              {item.pickup_address && (
                <>
                  {" · "}
                  <MapPin size={11} className="inline -mt-0.5" /> {item.pickup_address}
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {driverPhone && (
              <Tooltip title={`Call ${driverPhone}`}>
                <Button href={`tel:${driverPhone}`} aria-label={`Call driver ${driverPhone}`} icon={<Phone size={14} />} />
              </Tooltip>
            )}
            <Tooltip title="Driver profile">
              <Button aria-label="Open driver profile" icon={<ExternalLink size={14} />} onClick={() => navigate("/drivers", { state: { openDriverDrawer: item.driver_id } })} />
            </Tooltip>
            <Tooltip title="Trip activity log">
              <Button aria-label="Open trip activity log" icon={<FileClock size={14} />} onClick={() => navigate(`/trip-transactions?trip=${encodeURIComponent(item.trip_id)}`)} />
            </Tooltip>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5">
        {loading && !detail ? (
          <div className="py-24 flex justify-center">
            <Spin />
          </div>
        ) : (
          <Image.PreviewGroup>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* Selfie */}
              <section className="rounded-xl border border-gray-200 dark:border-gray-800 p-4" aria-labelledby="tv-selfie">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 id="tv-selfie" className="m-0 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50">
                    <UserRound size={15} /> Is it the same person?
                  </h3>
                  <Badge tone={PHOTO_TONE[selfieLocked]}>{photoLabel(selfieLocked)}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Photo src={v.profileSelfie} alt={`${driverName} profile photo`} label="Profile photo (on file)" />
                  <Photo src={v.selfie_url} alt={`${driverName} selfie for this trip`} label="Selfie for this trip" tone="brand" />
                </div>
                {v.selfie_remarks && selfieLocked === "rejected" && <p className="m-0 mt-2 text-[12px] text-rose-600 dark:text-rose-400">Earlier: {v.selfie_remarks}</p>}
                {canReview && <DecisionBox locked={selfieLocked} value={selfie} onChange={setSelfie} reasons={SELFIE_REASONS} idPrefix="selfie" disabled={busy} />}
              </section>

              {/* Vehicle */}
              <section className="rounded-xl border border-gray-200 dark:border-gray-800 p-4" aria-labelledby="tv-car">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 id="tv-car" className="m-0 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50">
                    <Car size={15} /> Is the vehicle right?
                  </h3>
                  <Badge tone={PHOTO_TONE[carLocked]}>{photoLabel(carLocked)}</Badge>
                </div>
                {cars.length === 0 ? (
                  <Photo src={null} alt="Vehicle" label="Vehicle" />
                ) : (
                  <div className={`grid gap-3 ${cars.length === 1 ? "grid-cols-2" : "grid-cols-2"}`}>
                    {cars.map((src, i) => (
                      <Photo key={src + i} src={src} alt={`Vehicle photo ${i + 1}`} label={cars.length > 1 ? `Photo ${i + 1} of ${cars.length}` : "Vehicle photo"} />
                    ))}
                  </div>
                )}
                {v.car_image_remarks && carLocked === "rejected" && <p className="m-0 mt-2 text-[12px] text-rose-600 dark:text-rose-400">Earlier: {v.car_image_remarks}</p>}
                {canReview && <DecisionBox locked={carLocked} value={car} onChange={setCar} reasons={VEHICLE_REASONS} idPrefix="car" disabled={busy} />}
              </section>
            </div>
          </Image.PreviewGroup>
        )}

        {/* History */}
        <section className="mt-4 rounded-xl border border-gray-200 dark:border-gray-800">
          <button
            type="button"
            onClick={toggleHistory}
            aria-expanded={historyOpen}
            className="w-full flex items-center justify-between gap-2 px-4 py-3 border-0 bg-transparent cursor-pointer text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
              <History size={15} /> Review history
            </span>
            <span className="text-[12px] text-gray-500 dark:text-gray-400">{historyOpen ? "Hide" : "Show"}</span>
          </button>
          {historyOpen && (
            <div className="px-4 pb-4">
              {historyLoading ? (
                <div className="py-6 flex justify-center">
                  <Spin size="small" />
                </div>
              ) : !history?.length ? (
                <EmptyState icon={<History size={18} />} title="No history yet" />
              ) : (
                <ol className="m-0 p-0 list-none space-y-3">
                  {[...history]
                    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .map((h) => {
                      const photos = [h.selfie_url, ...(h.car_images?.length ? h.car_images : h.car_image_url ? [h.car_image_url] : [])].filter(Boolean) as string[];
                      return (
                        <li key={h.id} className="flex gap-3">
                          <div className="flex -space-x-2 shrink-0">
                            {photos.slice(0, 3).map((p, i) => (
                              <Image key={p + i} src={p} width={36} height={36} className="!rounded-md object-cover ring-2 ring-white dark:ring-gray-900" alt="" />
                            ))}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-medium text-gray-900 dark:text-gray-100">{HISTORY_LABEL[h.event_type] ?? titleCase(h.event_type)}</span>
                              {h.event_type === "admin_review" && (
                                <>
                                  {h.selfie_status && <Badge tone={PHOTO_TONE[h.selfie_status] ?? "gray"}>Selfie {photoLabel(h.selfie_status).toLowerCase()}</Badge>}
                                  {h.car_image_status && <Badge tone={PHOTO_TONE[h.car_image_status] ?? "gray"}>Vehicle {photoLabel(h.car_image_status).toLowerCase()}</Badge>}
                                </>
                              )}
                            </div>
                            <p className="m-0 text-[11.5px] text-gray-400 tabular-nums">{dayjs(h.created_at).format("D MMM YYYY, h:mm A")}</p>
                            {[h.selfie_remarks && `Selfie: ${h.selfie_remarks}`, h.car_image_remarks && `Vehicle: ${h.car_image_remarks}`, h.remarks].filter(Boolean).map((r) => (
                              <p key={r as string} className="m-0 mt-0.5 text-[12px] text-gray-600 dark:text-gray-300">
                                {r}
                              </p>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                </ol>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      {canReview && somePending && (
        <footer className="shrink-0 px-5 py-3 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-[#111827] flex flex-wrap items-center gap-3">
          <p className="m-0 flex-1 min-w-[180px] text-[12.5px] text-gray-500 dark:text-gray-400">
            {!finalSelfie || !finalCar
              ? "Check both photos, or approve both if they look right."
              : needsReason
                ? "Add a reason for each rejected photo."
                : allGood
                  ? "The trip starts as soon as you approve."
                  : "The driver is asked to retake the rejected photo."}
          </p>
          {selfieLocked === "pending" && carLocked === "pending" && !selfie.status && !car.status && (
            <Button icon={<ShieldCheck size={15} />} loading={busy} onClick={approveBoth} className="!border-emerald-500 !text-emerald-700 dark:!text-emerald-300">
              Approve both
            </Button>
          )}
          <Button type="primary" danger={!allGood && ready} disabled={!ready} loading={busy} onClick={() => submit()}>
            {allGood ? "Approve & start trip" : ready ? "Send back to driver" : "Submit decision"}
          </Button>
        </footer>
      )}
    </div>
  );
};

export default VerificationReview;
