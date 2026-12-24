export interface RawScoreBreakdown {
  braking?: unknown;
  acceleration?: unknown;
  turning?: unknown;
  speed?: unknown;
  route?: unknown;
  groundSafety?: unknown;
  parking?: unknown;
  signal?: unknown;
  stepCompliance?: unknown;
  [key: string]: unknown;
}

export interface ScoreCategoryItem {
  key: "braking" | "acceleration" | "turning" | "speed" | "route" | "parking" | "signal";
  label: string;
  subLabel: string;
  score: number;
  max: number;
  percent: number;
}

export interface ParsedScoreBreakdown {
  hasBreakdown: boolean;
  categories: ScoreCategoryItem[];
  totalPoints: number;
  maxTotalPoints: number;
  hasScoreMismatch: boolean;
}

export interface ParsedInfractions {
  harshBrakes: number;
  rapidAccels: number;
  overspeeds: number;
  signalViolations: number;
  sharpTurns: number;
  outOfGround: number;
  mountMoved: number;
  mockGps: number;
  hasRecordedInfractions: boolean;
}

interface ExtractedMetric {
  value: number | null;
  max: number;
}

const DEFAULT_WEIGHTS: Record<ScoreCategoryItem["key"], number> = {
  braking: 15,
  acceleration: 10,
  turning: 15,
  speed: 15,
  route: 15,
  parking: 15,
  signal: 15,
};

const CATEGORY_META: Array<{
  key: ScoreCategoryItem["key"];
  label: string;
  subLabel: string;
  aliases: string[];
}> = [
  {
    key: "braking",
    label: "Braking Control",
    subLabel: "Smooth deceleration & brake stop",
    aliases: ["braking", "brakingControl", "braking_control", "harsh_braking"],
  },
  {
    key: "acceleration",
    label: "Acceleration Smoothness",
    subLabel: "Throttle & launch control",
    aliases: ["acceleration", "accel", "throttle", "rapid_acceleration"],
  },
  {
    key: "turning",
    label: "Turning & Steering Control",
    subLabel: "Round loop & lane discipline",
    aliases: ["turning", "steering", "roundLoop", "round_loop", "lane_discipline"],
  },
  {
    key: "speed",
    label: "Speed Limit Adherence",
    subLabel: "Speed compliance & stability",
    aliases: ["speed", "speedLimit", "speed_adherence"],
  },
  {
    key: "route",
    label: "Route / Ground Safety",
    subLabel: "Waypoints & boundary compliance",
    aliases: ["route", "groundSafety", "ground_safety", "route_compliance", "boundary"],
  },
  {
    key: "parking",
    label: "Reverse Parking Test",
    subLabel: "Reverse bay alignment & park",
    aliases: ["parking", "reverseParking", "reverse_parking"],
  },
  {
    key: "signal",
    label: "Signal / Step Flow Discipline",
    subLabel: "Stop line & mandatory hold discipline",
    aliases: ["signal", "stepCompliance", "step_compliance", "traffic_signal"],
  },
];

const clamp = (val: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, val));

const roundOneDecimal = (val: number): number => Math.round(val * 10) / 10;

const parseJsonObject = (raw: unknown): Record<string, unknown> | null => {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return typeof raw === "object" ? (raw as Record<string, unknown>) : null;
};

const extractCategoryMetric = (
  obj: Record<string, unknown>,
  aliases: string[],
  defaultMax: number
): ExtractedMetric => {
  for (const key of aliases) {
    if (!(key in obj)) continue;
    const raw = obj[key];
    if (typeof raw === "number" && Number.isFinite(raw)) {
      return { value: raw, max: defaultMax };
    }
    if (typeof raw === "string" && raw.trim() !== "") {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        return { value: num, max: defaultMax };
      }
    }
    if (raw && typeof raw === "object") {
      const nested = raw as Record<string, unknown>;
      const scoreVal = Number(nested.score ?? nested.points ?? nested.earned ?? nested.value);
      const maxVal = Number(nested.max ?? nested.maxPoints ?? nested.maxScore ?? nested.total);
      if (Number.isFinite(scoreVal)) {
        return {
          value: scoreVal,
          max: Number.isFinite(maxVal) && maxVal > 0 ? maxVal : defaultMax,
        };
      }
    }
  }
  return { value: null, max: defaultMax };
};

export function parseScoreBreakdown(
  rawBreakdown: unknown,
  driveScore?: number | null
): ParsedScoreBreakdown {
  const obj = parseJsonObject(rawBreakdown);

  if (!obj) {
    const emptyCategories: ScoreCategoryItem[] = CATEGORY_META.map((m) => ({
      key: m.key,
      label: m.label,
      subLabel: m.subLabel,
      score: 0,
      max: DEFAULT_WEIGHTS[m.key],
      percent: 0,
    }));
    return {
      hasBreakdown: false,
      categories: emptyCategories,
      totalPoints: 0,
      maxTotalPoints: emptyCategories.reduce((sum, c) => sum + c.max, 0),
      hasScoreMismatch: false,
    };
  }

  const extracted = CATEGORY_META.map((meta) => ({
    meta,
    metric: extractCategoryMetric(obj, meta.aliases, DEFAULT_WEIGHTS[meta.key]),
  }));

  const presentValues = extracted
    .map((e) => e.metric.value)
    .filter((v): v is number => v !== null);

  const hasBreakdown = presentValues.length > 0;

  // Detect if an upstream service sent 0-100 percentages instead of weighted points
  const looksLikePercentageScale =
    presentValues.length > 0 &&
    extracted.some(
      (e) =>
        e.metric.value !== null &&
        e.metric.value > e.metric.max &&
        e.metric.value <= 100 &&
        e.metric.max === DEFAULT_WEIGHTS[e.meta.key]
    );

  const categories: ScoreCategoryItem[] = extracted.map(({ meta, metric }) => {
    const max = metric.max;
    let rawScore = metric.value ?? 0;
    if (looksLikePercentageScale && metric.value !== null) {
      rawScore = (metric.value / 100) * max;
    }
    const clampedScore = roundOneDecimal(clamp(rawScore, 0, max));
    const percent = max > 0 ? clamp(Math.round((clampedScore / max) * 100), 0, 100) : 0;

    return {
      key: meta.key,
      label: meta.label,
      subLabel: meta.subLabel,
      score: clampedScore,
      max,
      percent,
    };
  });

  const totalPoints = roundOneDecimal(categories.reduce((sum, c) => sum + c.score, 0));
  const maxTotalPoints = roundOneDecimal(categories.reduce((sum, c) => sum + c.max, 0));
  const hasScoreMismatch =
    hasBreakdown &&
    driveScore !== null &&
    driveScore !== undefined &&
    Number.isFinite(Number(driveScore)) &&
    Math.round(totalPoints) !== Math.round(Number(driveScore));

  return {
    hasBreakdown,
    categories,
    totalPoints,
    maxTotalPoints,
    hasScoreMismatch,
  };
}

const normalizeTsMs = (rawTs: unknown): number | null => {
  if (typeof rawTs === "string" && rawTs.trim() !== "" && Number.isNaN(Number(rawTs))) {
    const parsed = new Date(rawTs).getTime();
    return Number.isNaN(parsed) ? null : parsed;
  }
  const num = Number(rawTs);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num >= 1e8 && num < 1e10) return num * 1000;
  return num;
};

const countDebouncedFlaggedEvents = (
  events: Array<{ timestamp?: unknown; event?: string }>,
  targetEvents: string[],
  cooldownMs: number
): number => {
  const set = new Set(targetEvents.map((e) => e.toUpperCase()));
  const timestamps: number[] = [];
  let untimed = 0;

  for (const ev of events) {
    const type = String(ev?.event || "").toUpperCase();
    if (!set.has(type)) continue;
    const ts = normalizeTsMs(ev?.timestamp);
    if (ts !== null) timestamps.push(ts);
    else untimed++;
  }

  timestamps.sort((a, b) => a - b);
  let count = 0;
  let last = -Infinity;
  for (const ts of timestamps) {
    if (ts - last >= cooldownMs) {
      count++;
      last = ts;
    }
  }
  return count + (timestamps.length === 0 ? untimed : 0);
};

export function parseInfractions(
  rawInfractions: unknown,
  flaggedEvents: Array<{ timestamp?: unknown; event?: string }> = []
): ParsedInfractions {
  const obj = parseJsonObject(rawInfractions);

  const pickInt = (keys: string[]): number | null => {
    if (!obj) return null;
    for (const k of keys) {
      if (k in obj && obj[k] !== undefined && obj[k] !== null) {
        const num = Number(obj[k]);
        if (Number.isFinite(num)) return Math.max(0, Math.round(num));
      }
    }
    return null;
  };

  if (obj) {
    const harshBrakes = pickInt(["harshBrakes", "harsh_brakes"]) ?? 0;
    const rapidAccels = pickInt(["rapidAccels", "rapid_accels"]) ?? 0;
    const overspeeds = pickInt(["overspeeds", "speedViolations", "speed_violations"]) ?? 0;
    const signalViolations = pickInt(["signalViolations", "signal_violations"]) ?? 0;
    const sharpTurns = pickInt(["sharpTurns", "sharp_turns"]) ?? 0;
    const outOfGround = pickInt(["outOfGround", "out_of_ground", "routeDeviations", "route_deviations"]) ?? 0;
    const mountMoved = pickInt(["mountMoved", "mount_moved", "phoneHandlingEvents"]) ?? 0;
    const mockGps = pickInt(["mockGps", "mock_gps"]) ?? 0;

    return {
      harshBrakes,
      rapidAccels,
      overspeeds,
      signalViolations,
      sharpTurns,
      outOfGround,
      mountMoved,
      mockGps,
      hasRecordedInfractions: true,
    };
  }

  const hasFlagged = Array.isArray(flaggedEvents) && flaggedEvents.length > 0;
  return {
    harshBrakes: countDebouncedFlaggedEvents(flaggedEvents, ["HARSH_BRAKE"], 5000),
    rapidAccels: countDebouncedFlaggedEvents(flaggedEvents, ["RAPID_ACCEL"], 5000),
    overspeeds: countDebouncedFlaggedEvents(flaggedEvents, ["OVERSPEED", "SPEED_LIMIT_BREACH"], 10000),
    signalViolations: countDebouncedFlaggedEvents(flaggedEvents, ["SIGNAL_STOP_BREACH"], 10000),
    sharpTurns: countDebouncedFlaggedEvents(flaggedEvents, ["SHARP_TURN"], 8000),
    outOfGround: countDebouncedFlaggedEvents(flaggedEvents, ["OUT_OF_GROUND", "ROUTE_DEVIATION"], 10000),
    mountMoved: countDebouncedFlaggedEvents(flaggedEvents, ["MOUNT_MOVED", "PHONE_HANDLING"], 12000),
    mockGps: countDebouncedFlaggedEvents(flaggedEvents, ["MOCK_GPS_DETECTED"], 15000),
    hasRecordedInfractions: hasFlagged,
  };
}

export function getRelativeEventSeconds(
  evTimestamp: unknown,
  startedAtIso: string | undefined | null,
  firstTelemetryTs: unknown,
  totalDurationSec: number,
  fallbackIndex: number
): number {
  const safeDur = Math.max(1, totalDurationSec || 1);
  const startMs =
    (startedAtIso ? new Date(startedAtIso).getTime() : NaN) ||
    normalizeTsMs(firstTelemetryTs) ||
    0;
  const evMs = normalizeTsMs(evTimestamp);

  if (evMs !== null) {
    // Handle relative seconds already in [0..safeDur]
    if (evMs <= safeDur && evMs < 1e7) {
      return Math.max(0, Math.min(safeDur, Math.floor(evMs)));
    }
    const baseMs = Number.isFinite(startMs) && startMs > 0 ? startMs : normalizeTsMs(firstTelemetryTs);
    if (baseMs && evMs >= baseMs) {
      return Math.max(0, Math.min(safeDur, Math.floor((evMs - baseMs) / 1000)));
    }
  }

  return Math.min(safeDur, (fallbackIndex + 1) * 5);
}
