import { describe, expect, it, vi } from "vitest";
import { DEFAULT_FLEET_QUERY, hasFleetFilters, readQuery, writeQuery } from "../hooks/fleetQuery";
import type { FleetQuery } from "../api/driverFleetApi";

// fleetQueryParams sits beside the axios instance; keep its interceptors and antd out of the test.
vi.mock("../api/axios", () => ({ default: {} }));
const { fleetQueryParams } = await import("../api/driverFleetApi");

const q = (over: Partial<FleetQuery> = {}): FleetQuery => ({ ...DEFAULT_FLEET_QUERY, ...over });

describe("readQuery / writeQuery", () => {
  it("writes nothing for the defaults", () => {
    expect(writeQuery(DEFAULT_FLEET_QUERY).toString()).toBe("");
    expect(readQuery(new URLSearchParams())).toEqual(DEFAULT_FLEET_QUERY);
  });

  it("round-trips every field", () => {
    const full = q({
      page: 3,
      limit: 50,
      view: "attention",
      search: "ravi",
      status: ["active", "suspended"],
      plan: ["Gold"],
      source: ["offline"],
      city: ["Chennai", "Madurai"],
      rating: [2.5, 4],
      joinedFrom: "2026-01-01",
      joinedTo: "2026-06-30",
      issue: ["DOC_EXPIRED", "OPEN_SOS"],
      sort: "rating",
      order: "asc",
    });
    expect(readQuery(writeQuery(full))).toEqual(full);
  });

  it("keeps issue only in the attention view", () => {
    expect(writeQuery(q({ view: "all", issue: ["OPEN_SOS"] })).has("issue")).toBe(false);
    expect(writeQuery(q({ view: "attention", issue: ["OPEN_SOS"] })).get("issue")).toBe("OPEN_SOS");
  });

  it("ignores unknown or malformed values", () => {
    const read = readQuery(
      new URLSearchParams({
        view: "nope",
        sort: "drop table",
        order: "sideways",
        size: "7",
        page: "-4",
        status: "active,ghost",
        source: "fax,web",
        issue: "OPEN_SOS,NOT_A_CODE",
        from: "01/01/2026",
        rmin: "-1",
        rmax: "9",
      }),
    );
    expect(read).toEqual(
      q({ status: ["active"], source: ["web"], issue: ["OPEN_SOS"], rating: [0, 5] }),
    );
  });
});

describe("hasFleetFilters", () => {
  it("ignores view, sort and paging", () => {
    expect(hasFleetFilters(q({ view: "online", sort: "name", page: 4, limit: 50 }))).toBe(false);
    expect(hasFleetFilters(q({ search: "   " }))).toBe(false);
  });

  it("counts an issue filter only in the attention view", () => {
    expect(hasFleetFilters(q({ issue: ["OPEN_SOS"] }))).toBe(false);
    expect(hasFleetFilters(q({ view: "attention", issue: ["OPEN_SOS"] }))).toBe(true);
  });

  it("sees each filter", () => {
    for (const over of [
      { search: "a" },
      { status: ["active" as const] },
      { plan: ["Gold"] },
      { source: ["app" as const] },
      { city: ["Chennai"] },
      { rating: [1, 5] as [number, number] },
      { rating: [0, 4] as [number, number] },
      { joinedFrom: "2026-01-01" },
      { joinedTo: "2026-01-01" },
    ]) {
      expect(hasFleetFilters(q(over))).toBe(true);
    }
  });
});

describe("fleetQueryParams", () => {
  it("sends only the paging, view and sort for the defaults", () => {
    expect(fleetQueryParams(DEFAULT_FLEET_QUERY)).toEqual({
      page: 1,
      limit: 15,
      view: "all",
      sort: "joined",
      order: "desc",
    });
  });

  it("maps filters to the server's names", () => {
    expect(
      fleetQueryParams(
        q({
          view: "attention",
          search: "  ravi ",
          status: ["active", "blocked"],
          city: ["Chennai"],
          rating: [3, 4.5],
          joinedFrom: "2026-01-01",
          issue: ["DOC_EXPIRED", "LOW_RATING"],
        }),
      ),
    ).toEqual({
      page: 1,
      limit: 15,
      view: "attention",
      sort: "joined",
      order: "desc",
      search: "ravi",
      status: "active,blocked",
      city: "Chennai",
      rating_min: 3,
      rating_max: 4.5,
      joined_from: "2026-01-01",
      issue: "DOC_EXPIRED,LOW_RATING",
    });
  });

  it("drops issue outside the attention view", () => {
    expect(fleetQueryParams(q({ issue: ["OPEN_SOS"] }))).not.toHaveProperty("issue");
  });
});
