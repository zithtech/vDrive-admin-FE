import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadStoredColumns } from "../hooks/useStoredColumns";
import { DEFAULT_RIDER_COLUMNS, RIDER_COLUMN_KEYS } from "../components/CustomerTable/riderColumns";
import { readRiderQuery, writeRiderQuery, DEFAULT_RIDER_QUERY } from "../hooks/riderQuery";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});

const KEY = "vd.riders.columns.v1";

describe("loadStoredColumns", () => {
  it("uses the defaults when nothing is stored", () => {
    expect(loadStoredColumns(KEY, RIDER_COLUMN_KEYS, DEFAULT_RIDER_COLUMNS)).toEqual(
      DEFAULT_RIDER_COLUMNS,
    );
  });

  it("keeps a stored choice, dropping columns that no longer exist", () => {
    store.set(KEY, JSON.stringify(["wallet", "removed_column", "gender"]));
    expect(loadStoredColumns(KEY, RIDER_COLUMN_KEYS, DEFAULT_RIDER_COLUMNS)).toEqual([
      "wallet",
      "gender",
    ]);
  });

  it("keeps an empty choice (every optional column hidden)", () => {
    store.set(KEY, "[]");
    expect(loadStoredColumns(KEY, RIDER_COLUMN_KEYS, DEFAULT_RIDER_COLUMNS)).toEqual([]);
  });

  it("falls back to the defaults on bad JSON or blocked storage", () => {
    store.set(KEY, "{not json");
    expect(loadStoredColumns(KEY, RIDER_COLUMN_KEYS, DEFAULT_RIDER_COLUMNS)).toEqual(
      DEFAULT_RIDER_COLUMNS,
    );
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
    });
    expect(loadStoredColumns(KEY, RIDER_COLUMN_KEYS, DEFAULT_RIDER_COLUMNS)).toEqual(
      DEFAULT_RIDER_COLUMNS,
    );
  });

  it("returns a copy, so callers can't change the defaults", () => {
    const cols = loadStoredColumns(KEY, RIDER_COLUMN_KEYS, DEFAULT_RIDER_COLUMNS);
    cols.pop();
    expect(DEFAULT_RIDER_COLUMNS).toContain("joined");
  });
});

describe("rider sort by last booking", () => {
  it("round-trips through the URL", () => {
    const q = { ...DEFAULT_RIDER_QUERY, sort: "last_booking" as const, order: "asc" as const };
    expect(readRiderQuery(writeRiderQuery(q))).toEqual(q);
  });
});
