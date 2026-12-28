import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import {
  getFleetDrivers,
  getFleetStats,
  fleetQueryParams,
  type FleetPage,
  type FleetQuery,
  type FleetStats,
} from "../api/driverFleetApi";
import { useAppSelector } from "../store/hooks";
import { DEFAULT_FLEET_QUERY, readQuery, writeQuery } from "./fleetQuery";

export { DEFAULT_FLEET_QUERY, FLEET_PAGE_SIZES, FLEET_SOURCES, FLEET_STATUSES, hasFleetFilters } from "./fleetQuery";

const errorText = (err: unknown) =>
  axios.isAxiosError(err)
    ? err.response?.data?.message || err.message
    : err instanceof Error
      ? err.message
      : "Something went wrong";

/**
 * The Drivers page's state: query in the URL, one server page of drivers, and fleet stats.
 * Reloads by itself after any driver change made elsewhere in the app (status, profile, documents).
 */
export function useDriverFleet() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => readQuery(searchParams), [searchParams]);
  const fleetVersion = useAppSelector((s) => s.drivers.fleetVersion);

  const [data, setData] = useState<FleetPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<FleetStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  /** Changes the query. Filter changes go back to page 1 unless the update sets a page. */
  const update = useCallback(
    (patch: Partial<FleetQuery>) => {
      setSearchParams(
        (prev) => {
          const current = readQuery(prev);
          const next = { ...current, ...patch };
          if (!("page" in patch)) next.page = 1;
          return writeQuery(next);
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const reset = useCallback(
    () =>
      setSearchParams(
        (prev) => {
          const current = readQuery(prev);
          // Clearing filters keeps the tab, sort and page size the admin picked.
          return writeQuery({
            ...DEFAULT_FLEET_QUERY,
            view: current.view,
            sort: current.sort,
            order: current.order,
            limit: current.limit,
          });
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  // A stable key so equal queries don't refetch.
  const queryKey = JSON.stringify(fleetQueryParams(query));

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    getFleetDrivers(query, ac.signal)
      .then((page) => {
        setData(page);
        setError(null);
      })
      .catch((err) => {
        if (!axios.isCancel(err)) setError(errorText(err));
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
    // `query` is fully described by `queryKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, fleetVersion, reloadTick]);

  useEffect(() => {
    const ac = new AbortController();
    setStatsLoading(true);
    getFleetStats(ac.signal)
      .then(setStats)
      .catch(() => {
        // The cards show "—"; the list carries its own error.
      })
      .finally(() => {
        if (!ac.signal.aborted) setStatsLoading(false);
      });
    return () => ac.abort();
  }, [fleetVersion, reloadTick]);

  // If the page no longer exists (filters narrowed, or drivers left the view), go to the last one.
  useEffect(() => {
    if (!data || loading) return;
    const lastPage = Math.max(1, Math.ceil(data.pagination.total / query.limit));
    if (query.page > lastPage) update({ page: lastPage });
  }, [data, loading, query.page, query.limit, update]);

  return { query, update, reset, data, loading, error, stats, statsLoading, reload };
}
