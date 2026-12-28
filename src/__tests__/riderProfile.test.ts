import { describe, expect, it } from "vitest";
import { DRAWER_TABS, driverPath, inr, inrPaise, isRiderProfileTab, plural, riderPath, RIDER_PROFILE_TABS, tripPath } from "../components/RiderProfile/profileUtils";
import { openItemsOf } from "../components/RiderProfile/tabs/OverviewTab";
import type { Customer } from "../pages/Customers";
import type { RiderOverview } from "../api/riderProfileApi";
import { RIDER_ATTENTION_FILTERS, RIDER_ISSUE_CODES, riderIssueText } from "../utils/riderIssues";
import { actionable, worstSeverity } from "../utils/compliance";

const rider = (over: Partial<Customer> = {}): Customer =>
  ({ id: "11111111-2222-4333-8444-555555555555", full_name: "A Rider", email: "", phone_number: "", status: "active", created_at: "", updated_at: "", ...over }) as Customer;

const overview = (over: Partial<RiderOverview> = {}): RiderOverview => ({
  open_tickets: 0,
  open_sos: 0,
  outstanding_paise: 0,
  last_active_at: null,
  active_sessions: 0,
  deletion_request: null,
  favourite_places: 0,
  ...over,
});

describe("rider profile paths", () => {
  it("prefers the rider code, and adds the tab unless it is the overview", () => {
    expect(riderPath({ id: "uuid-1", user_code: "VDU-00740" })).toBe("/riders/VDU-00740");
    expect(riderPath({ id: "uuid-1", user_code: undefined })).toBe("/riders/uuid-1");
    expect(riderPath({ id: "uuid-1", user_code: "VDU-1" }, "wallet")).toBe("/riders/VDU-1?tab=wallet");
    expect(riderPath({ id: "uuid-1", user_code: "VDU-1" }, "overview")).toBe("/riders/VDU-1");
  });
  it("escapes ids", () => {
    expect(riderPath({ id: "a/b?c", user_code: undefined })).toBe("/riders/a%2Fb%3Fc");
    expect(tripPath("t 1")).toBe("/TripDetails?selected=t%201");
    expect(driverPath("T2D-9", "uuid")).toBe("/drivers/T2D-9");
    expect(driverPath(null, "uuid")).toBe("/drivers/uuid");
    expect(driverPath(null, null)).toBeNull();
  });
  it("knows its tabs; the drawer shows a subset", () => {
    for (const t of RIDER_PROFILE_TABS) expect(isRiderProfileTab(t)).toBe(true);
    expect(isRiderProfileTab("documents")).toBe(false);
    expect(isRiderProfileTab(null)).toBe(false);
    for (const t of DRAWER_TABS) expect(RIDER_PROFILE_TABS).toContain(t);
    expect(DRAWER_TABS).not.toContain("sos");
  });
  it("formats money and counts", () => {
    expect(inr(1234.5, 2)).toBe("₹1,234.50");
    expect(inr(null)).toBe("₹0");
    expect(inrPaise(12345)).toBe("₹123.45");
    expect(plural(1, "trip")).toBe("1 trip");
    expect(plural(2, "trip")).toBe("2 trips");
  });
});

describe("openItemsOf", () => {
  const keys = (r: Customer, o: RiderOverview | null) => openItemsOf(r, o).map((i) => `${i.key}:${i.level}`);

  it("nothing for a rider with nothing open", () => {
    expect(keys(rider(), overview())).toEqual([]);
    expect(keys(rider(), null)).toEqual([]);
  });
  it("lists open items, warnings first, SOS at the top", () => {
    const r = rider({ on_trip: true, current_trip_id: "t1", current_trip_code: "T-1", wallet_balance: -5 });
    const o = overview({ open_sos: 1, open_tickets: 2, outstanding_paise: 7000, deletion_request: { status: "PENDING", reason: null, requested_at: null, scheduled_deletion_date: null } });
    expect(keys(r, o)).toEqual(["sos:warn", "trip:info", "penalty:warn", "tickets:warn", "deletion:warn", "wallet:info"]);
  });
  it("links each item to where it can be handled", () => {
    const items = openItemsOf(rider({ on_trip: true, current_trip_id: "t1" }), overview({ open_sos: 1, open_tickets: 1, outstanding_paise: 1 }));
    expect(Object.fromEntries(items.map((i) => [i.key, i.action]))).toEqual({
      sos: { label: "View SOS", tab: "sos" },
      trip: { label: "Open trip", to: "/TripDetails?selected=t1" },
      penalty: { label: "View wallet", tab: "wallet" },
      tickets: { label: "View tickets", tab: "ratings" },
    });
  });
  it("falls back to the unpaid-penalty flag when the amount is unknown", () => {
    expect(keys(rider({ has_unpaid_penalty: true }), null)).toEqual(["penalty:warn"]);
    expect(keys(rider({ has_unpaid_penalty: true }), overview({ outstanding_paise: 500 }))).toEqual(["penalty:warn"]);
  });
  it("ignores finished deletion requests", () => {
    for (const status of ["CANCELLED", "COMPLETED", "cancelled"]) {
      expect(keys(rider(), overview({ deletion_request: { status, reason: null, requested_at: null, scheduled_deletion_date: null } }))).toEqual([]);
    }
  });
  it("on a trip without a trip id says nothing", () => {
    expect(keys(rider({ on_trip: true }), overview())).toEqual([]);
  });
  it("adds the server's issues: a stuck trip replaces 'on a trip', then money, tickets, behaviour", () => {
    const r = rider({
      on_trip: true,
      current_trip_id: "t9",
      issues: [
        { code: "STUCK_TRIP", severity: "critical", value: 1, trip_id: "t9", trip_code: "T-9", trip_status: "ARRIVED", since: "2026-11-09T11:12:36Z" },
        { code: "OPEN_TICKETS", severity: "warning", value: 1 },
        { code: "UNPAID_FARE", severity: "warning", value: 2 },
        { code: "HIGH_CANCEL_RATE", severity: "warning", value: 0.75, count: 3 },
        { code: "LOW_RATING", severity: "warning", value: 2.9 },
      ],
    });
    expect(keys(r, overview({ open_tickets: 1 }))).toEqual(["stuck:warn", "unpaid:warn", "tickets:warn", "cancels:warn", "rating:warn"]);
    const items = openItemsOf(r, overview({ open_tickets: 1 }));
    expect(items[0].action).toEqual({ label: "Open trip", to: "/TripDetails?selected=t9" });
    expect(items.find((i) => i.key === "rating")!.action).toEqual({ label: "View ratings", tab: "ratings" });
    // A different trip in progress still shows.
    expect(keys({ ...r, current_trip_id: "t10" }, overview())[1]).toBe("trip:info");
  });
  it("uses the server's issues for SOS, tickets and deletion when the overview didn't load", () => {
    const r = rider({
      issues: [
        { code: "OPEN_SOS", severity: "critical", value: 2 },
        { code: "OPEN_TICKETS", severity: "warning", value: 1 },
        { code: "DELETION_REQUESTED", severity: "warning", date: "2027-01-05" },
      ],
    });
    expect(keys(r, null)).toEqual(["sos:warn", "tickets:warn", "deletion:warn"]);
    // With the overview loaded, it wins (here: everything closed since the list loaded).
    expect(keys(r, overview())).toEqual([]);
  });
});

describe("riderIssueText", () => {
  it("describes every issue without gaps", () => {
    for (const code of RIDER_ISSUE_CODES) {
      const text = riderIssueText({ code, severity: "warning" });
      expect(text).not.toMatch(/undefined|NaN|null/);
      expect(text.length).toBeGreaterThan(5);
    }
  });
  it("gives the detail an admin needs", () => {
    expect(riderIssueText({ code: "STUCK_TRIP", severity: "critical", value: 2, trip_code: "T-9", trip_status: "DAY_HALT", since: "2026-11-09T11:12:36Z" })).toBe(
      "Trip T-9 stuck at “day halt” since 9 Nov (+1 more)",
    );
    expect(riderIssueText({ code: "HIGH_CANCEL_RATE", severity: "warning", value: 0.75, count: 3 })).toBe("Cancelled 3 bookings in 30 days (75%)");
    expect(riderIssueText({ code: "LOW_RATING", severity: "warning", value: 2.9 })).toBe("Low rating from drivers (2.9★)");
    expect(riderIssueText({ code: "UNPAID_FARE", severity: "warning", value: 1 })).toBe("1 completed trip not paid");
    expect(riderIssueText({ code: "OPEN_SOS", severity: "critical", value: 3 })).toBe("3 open SOS alerts");
  });
  it("only actionable issues count towards Needs attention", () => {
    const issues = [
      { code: "NEGATIVE_WALLET" as const, severity: "info" as const, value: -5 },
      { code: "UNPAID_FARE" as const, severity: "warning" as const, value: 1 },
    ];
    expect(actionable(issues).map((i) => i.code)).toEqual(["UNPAID_FARE"]);
    expect(worstSeverity(issues)).toBe("warning");
    expect(actionable([issues[0]])).toEqual([]);
    // Every chip filters on an actionable code.
    expect(RIDER_ATTENTION_FILTERS.map((f) => f.code)).not.toContain("NEGATIVE_WALLET");
  });
});
