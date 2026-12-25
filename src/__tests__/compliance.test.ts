import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  actionable,
  daysUntil,
  docLabel,
  issueText,
  worstSeverity,
  type ComplianceIssue,
} from "../utils/compliance";

// Local noon, so "today" is stable whatever the machine's time zone.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));
});
afterEach(() => vi.useRealTimers());

describe("daysUntil", () => {
  it("counts whole days from today", () => {
    expect(daysUntil("2026-12-24")).toBe(0);
    expect(daysUntil("2026-12-25")).toBe(1);
    expect(daysUntil("2027-01-23")).toBe(30);
    expect(daysUntil("2026-12-21")).toBe(-3);
  });
});

describe("docLabel", () => {
  it("names documents for people", () => {
    expect(docLabel("driving_license")).toBe("Driving licence");
    expect(docLabel("pan_card")).toBe("PAN card");
    expect(docLabel("aadhaar_card")).toBe("Aadhaar card");
    expect(docLabel(undefined)).toBe("Document");
  });
});

describe("issueText", () => {
  const t = (i: Partial<ComplianceIssue> & Pick<ComplianceIssue, "code">) =>
    issueText({ severity: "warning", ...i } as ComplianceIssue);

  it("describes expired documents relative to today", () => {
    expect(t({ code: "DOC_EXPIRED", doc_type: "driving_license", date: "2026-12-21" })).toBe(
      "Driving licence expired 3 days ago",
    );
    expect(t({ code: "DOC_EXPIRED", doc_type: "driving_license", date: "2026-12-23" })).toBe(
      "Driving licence expired yesterday",
    );
    expect(t({ code: "DOC_EXPIRED", doc_type: "driving_license" })).toBe("Driving licence expired");
  });

  it("describes expiring documents", () => {
    expect(t({ code: "DOC_EXPIRING", doc_type: "driving_license", date: "2026-12-24" })).toBe(
      "Driving licence expires today",
    );
    expect(t({ code: "DOC_EXPIRING", doc_type: "driving_license", date: "2026-12-25" })).toBe(
      "Driving licence expires tomorrow",
    );
    expect(t({ code: "DOC_EXPIRING", doc_type: "police_verification", date: "2027-01-13" })).toBe(
      "Police verification expires in 20 days",
    );
    expect(t({ code: "DOC_EXPIRING", doc_type: "driving_license" })).toBe(
      "Driving licence expires soon",
    );
  });

  it("covers every other code", () => {
    expect(t({ code: "DOC_MISSING", doc_type: "pan_card" })).toBe("PAN card not uploaded");
    expect(t({ code: "DOC_REJECTED", doc_type: "pan_card" })).toBe(
      "PAN card rejected, waiting for a new upload",
    );
    expect(t({ code: "DOC_PENDING", doc_type: "profile_selfie" })).toBe(
      "Profile selfie waiting for review",
    );
    expect(t({ code: "OPEN_SOS", value: 1 })).toBe("Open SOS alert");
    expect(t({ code: "OPEN_SOS", value: 3 })).toBe("3 open SOS alerts");
    expect(t({ code: "LOW_RATING", value: 3.14 })).toBe("Low rider rating (3.1)");
    expect(t({ code: "LICENSE_EXPIRY_UNKNOWN" })).toBe("Licence expiry date not recorded");
    expect(t({ code: "WALLET_EMPTY" })).toBe("Ride wallet is empty, so they can't take rides");
  });
});

describe("actionable / worstSeverity", () => {
  const info: ComplianceIssue = { code: "WALLET_EMPTY", severity: "info" };
  const warn: ComplianceIssue = { code: "DOC_PENDING", severity: "warning", doc_type: "pan_card" };
  const crit: ComplianceIssue = { code: "OPEN_SOS", severity: "critical", value: 1 };

  it("drops info-only issues", () => {
    expect(actionable([info, warn, crit])).toEqual([warn, crit]);
    expect(actionable([info])).toEqual([]);
    expect(actionable(null)).toEqual([]);
  });

  it("finds the worst severity", () => {
    expect(worstSeverity([info, warn, crit])).toBe("critical");
    expect(worstSeverity([info, warn])).toBe("warning");
    expect(worstSeverity([info])).toBe("info");
    expect(worstSeverity([])).toBeNull();
    expect(worstSeverity(undefined)).toBeNull();
  });
});
