import type { Driver } from "../store/slices/driverSlice";

export const VIDEO_KYC_QUEUE_STATUSES = [
  "VIDEO_KYC_WAITING",
  "VIDEO_KYC_RETRYING",
  "VIDEO_KYC_IN_PROGRESS",
  "VIDEO_KYC_PENDING_SCHEDULING",
  "VIDEO_KYC_SCHEDULED",
] as const;

export const isVideoKycQueueDriver = (driver: Driver): boolean => {
  if (driver.status === "rejected") return false;
  return Boolean(
    driver.onboarding_status &&
      (VIDEO_KYC_QUEUE_STATUSES as readonly string[]).includes(driver.onboarding_status),
  );
};

export interface KycWaitThresholds {
  retryAfterSeconds: number;
  timeoutSeconds: number;
}

export const DEFAULT_KYC_WAIT_THRESHOLDS: KycWaitThresholds = {
  retryAfterSeconds: 120,
  timeoutSeconds: 240,
};

export const KYC_WAIT_PRESETS: Array<{
  label: string;
  value: string;
  thresholds: KycWaitThresholds;
}> = [
  {
    label: "SLA: 2m / 4m",
    value: "120_240",
    thresholds: { retryAfterSeconds: 120, timeoutSeconds: 240 },
  },
  {
    label: "SLA: 3m / 6m",
    value: "180_360",
    thresholds: { retryAfterSeconds: 180, timeoutSeconds: 360 },
  },
  {
    label: "SLA: 5m / 10m",
    value: "300_600",
    thresholds: { retryAfterSeconds: 300, timeoutSeconds: 600 },
  },
];

export type WaitBaseTimeSource =
  | "kyc_requested_at"
  | "updated_at"
  | "created_at"
  | "none";

export interface ResolvedBaseTime {
  timestamp: string | null;
  source: WaitBaseTimeSource;
}

interface DriverWithWaitFields extends Driver {
  kyc_requested_at?: string;
  video_kyc_requested_at?: string;
  kyc_waiting_since?: string;
  kyc_retry_after_seconds?: number;
  kyc_timeout_seconds?: number;
  kyc_wait_limit_seconds?: number;
}

export const resolveKycWaitBaseTime = (driver: Driver): ResolvedBaseTime => {
  const d = driver as DriverWithWaitFields;
  const explicitRequest =
    d.kyc_requested_at || d.video_kyc_requested_at || d.kyc_waiting_since;
  if (explicitRequest) {
    return { timestamp: explicitRequest, source: "kyc_requested_at" };
  }
  if (d.updated_at) {
    return { timestamp: d.updated_at, source: "updated_at" };
  }
  if (d.created_at) {
    return { timestamp: d.created_at, source: "created_at" };
  }
  return { timestamp: null, source: "none" };
};

export type KycWaitStage = "initial" | "retrying" | "timeout";

export interface DriverWaitState {
  baseTimestamp: string | null;
  baseTimeSource: WaitBaseTimeSource;
  elapsedSeconds: number;
  remainingSeconds: number;
  retryAfterSeconds: number;
  timeoutSeconds: number;
  stage: KycWaitStage;
  isTimedOut: boolean;
}

export const computeDriverWaitState = (
  driver: Driver,
  nowMs: number,
  fallbackThresholds: KycWaitThresholds = DEFAULT_KYC_WAIT_THRESHOLDS,
): DriverWaitState => {
  const d = driver as DriverWithWaitFields;
  const { timestamp, source } = resolveKycWaitBaseTime(driver);

  const timeoutSeconds =
    typeof d.kyc_timeout_seconds === "number" && d.kyc_timeout_seconds > 0
      ? d.kyc_timeout_seconds
      : typeof d.kyc_wait_limit_seconds === "number" && d.kyc_wait_limit_seconds > 0
        ? d.kyc_wait_limit_seconds
        : fallbackThresholds.timeoutSeconds;

  const rawRetry =
    typeof d.kyc_retry_after_seconds === "number" && d.kyc_retry_after_seconds > 0
      ? d.kyc_retry_after_seconds
      : fallbackThresholds.retryAfterSeconds;
  const retryAfterSeconds = Math.min(rawRetry, Math.max(1, timeoutSeconds - 1));

  let elapsedSeconds = 0;
  if (timestamp) {
    const parsedMs = Date.parse(timestamp);
    if (!Number.isNaN(parsedMs)) {
      elapsedSeconds = Math.max(0, Math.floor((nowMs - parsedMs) / 1000));
    }
  }

  const remainingSeconds = Math.max(0, timeoutSeconds - elapsedSeconds);
  const isInProgress = driver.onboarding_status === "VIDEO_KYC_IN_PROGRESS";
  const isExplicitPendingScheduling =
    driver.onboarding_status === "VIDEO_KYC_PENDING_SCHEDULING";

  const isTimedOut =
    isExplicitPendingScheduling || (!isInProgress && elapsedSeconds >= timeoutSeconds);

  let stage: KycWaitStage = "initial";
  if (isTimedOut) {
    stage = "timeout";
  } else if (
    driver.onboarding_status === "VIDEO_KYC_RETRYING" ||
    elapsedSeconds >= retryAfterSeconds
  ) {
    stage = "retrying";
  }

  return {
    baseTimestamp: timestamp,
    baseTimeSource: source,
    elapsedSeconds,
    remainingSeconds,
    retryAfterSeconds,
    timeoutSeconds,
    stage,
    isTimedOut,
  };
};

export const formatClockDuration = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

export const formatHumanizedWait = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe}s`;

  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
};
