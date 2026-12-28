import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_RIDER_QUERY,
  hasRiderFilters,
  readRiderQuery,
  writeRiderQuery,
} from "../hooks/riderQuery";
import type { RiderQuery } from "../api/riderListApi";

// riderQueryParams sits beside the axios instance; keep its interceptors and antd out of the test.
vi.mock("../api/axios", () => ({ default: {} }));
const { riderQueryParams } = await import("../api/riderListApi");

const q = (over: Partial<RiderQuery> = {}): RiderQuery => ({ ...DEFAULT_RIDER_QUERY, ...over });

describe("readRiderQuery / writeRiderQuery", () => {
  it("writes nothing for the defaults", () => {
    expect(writeRiderQuery(DEFAULT_RIDER_QUERY).toString()).toBe("");
    expect(readRiderQuery(new URLSearchParams())).toEqual(DEFAULT_RIDER_QUERY);
  });

  it("round-trips every field", () => {
    const full = q({
      page: 2,
      limit: 50,
      view: "on_trip",
      search: "dhanya",
      status: ["active", "pending_verification"],
      activity: "lapsed",
      rating: [3, 4.5],
      joinedFrom: "2026-01-01",
      joinedTo: "2026-06-30",
      sort: "cancel_rate",
      order: "asc",
    });
    expect(readRiderQuery(writeRiderQuery(full))).toEqual(full);
  });

  it("keeps the issue filter only on the Needs attention view", () => {
    const att = q({ view: "attention", issue: ["STUCK_TRIP", "OPEN_SOS"] });
    expect(writeRiderQuery(att).toString()).toBe("view=attention&issue=STUCK_TRIP%2COPEN_SOS");
    expect(readRiderQuery(writeRiderQuery(att))).toEqual(att);
    expect(writeRiderQuery(q({ view: "all", issue: ["STUCK_TRIP"] })).toString()).toBe("");
    expect(readRiderQuery(new URLSearchParams("view=attention&issue=OPEN_SOS,nope,low_rating")).issue).toEqual(["OPEN_SOS"]);
    expect(hasRiderFilters(att)).toBe(true);
    expect(hasRiderFilters(q({ view: "attention" }))).toBe(false);
    expect(hasRiderFilters(q({ issue: ["OPEN_SOS"] }))).toBe(false);
  });

  it("ignores unknown or malformed values", () => {
    expect(
      readRiderQuery(
        new URLSearchParams({
          view: "online",
          sort: "earnings",
          order: "up",
          size: "13",
          page: "0",
          status: "active,deleted",
          activity: "sometimes",
          to: "June",
          rmin: "-2",
          rmax: "11",
        }),
      ),
    ).toEqual(q({ status: ["active"] }));
  });
});

describe("hasRiderFilters", () => {
  it("ignores view, sort and paging", () => {
    expect(hasRiderFilters(q({ view: "restricted", sort: "spent", page: 3, limit: 100 }))).toBe(
      false,
    );
    expect(hasRiderFilters(q({ search: "  " }))).toBe(false);
  });

  it("sees each filter", () => {
    for (const over of [
      { search: "a" },
      { status: ["blocked" as const] },
      { activity: "new" as const },
      { rating: [1, 5] as [number, number] },
      { rating: [0, 4] as [number, number] },
      { joinedFrom: "2026-01-01" },
      { joinedTo: "2026-01-01" },
    ]) {
      expect(hasRiderFilters(q(over))).toBe(true);
    }
  });
});

describe("riderQueryParams", () => {
  it("sends only paging, view and sort for the defaults", () => {
    expect(riderQueryParams(DEFAULT_RIDER_QUERY)).toEqual({
      page: 1,
      limit: 15,
      view: "all",
      sort: "joined",
      order: "desc",
    });
  });

  it("maps filters to the server's names", () => {
    expect(
      riderQueryParams(
        q({
          search: " 98400 ",
          status: ["suspended", "blocked"],
          activity: "recent",
          rating: [2, 4],
          joinedFrom: "2026-02-01",
          joinedTo: "2026-02-28",
        }),
      ),
    ).toEqual({
      page: 1,
      limit: 15,
      view: "all",
      sort: "joined",
      order: "desc",
      search: "98400",
      status: "suspended,blocked",
      activity: "recent",
      rating_min: 2,
      rating_max: 4,
      joined_from: "2026-02-01",
      joined_to: "2026-02-28",
    });
  });

  it("sends the issue filter with the Needs attention view only", () => {
    expect(riderQueryParams(q({ view: "attention", issue: ["UNPAID_FARE", "LOW_RATING"] })).issue).toBe("UNPAID_FARE,LOW_RATING");
    expect(riderQueryParams(q({ view: "attention" })).issue).toBeUndefined();
    expect(riderQueryParams(q({ view: "active", issue: ["UNPAID_FARE"] })).issue).toBeUndefined();
  });
});
