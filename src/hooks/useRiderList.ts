import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import {
  getRiders,
  getRiderStats,
  riderQueryParams,
  type RiderPage,
  type RiderQuery,
  type RiderStats,
} from "../api/riderListApi";
import { useAppSelector } from "../store/hooks";
import { DEFAULT_RIDER_QUERY, readRiderQuery, writeRiderQuery } from "./riderQuery";

const errorText = (err: unknown) =>
  axios.isAxiosError(err)
    ? err.response?.data?.message || err.message
    : err instanceof Error
      ? err.message
      : "Something went wrong";

/**
 * The Riders page's state: query in the URL, one server page of riders, and the stat cards.
 * Reloads by itself after a rider is blocked, suspended, enabled or deleted anywhere in the app.
 */
export function useRiderList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => readRiderQuery(searchParams), [searchParams]);
  const listVersion = useAppSelector((s) => s.customers.listVersion);

  const [data, setData] = useState<RiderPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<RiderStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  /** Changes the query. Filter changes go back to page 1 unless the update sets a page. */
  const update = useCallback(
    (patch: Partial<RiderQuery>) => {
      setSearchParams(
        (prev) => {
          const next = { ...readRiderQuery(prev), ...patch };
          if (!("page" in patch)) next.page = 1;
          return writeRiderQuery(next);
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
          const current = readRiderQuery(prev);
          // Clearing filters keeps the tab, sort and page size the admin picked.
          return writeRiderQuery({
            ...DEFAULT_RIDER_QUERY,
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
  // A background refresh: fetch again without dimming the table or showing a spinner.
  const quiet = useRef(false);
  const refreshQuietly = useCallback(() => {
    quiet.current = true;
    setReloadTick((t) => t + 1);
  }, []);

  // A stable key so equal queries don't refetch.
  const queryKey = JSON.stringify(riderQueryParams(query));

  useEffect(() => {
    const ac = new AbortController();
    const silent = quiet.current;
    quiet.current = false;
    if (!silent) setLoading(true);
    getRiders(query, ac.signal)
      .then((page) => {
        setData(page);
        setError(null);
      })
      .catch((err) => {
        // A failed background refresh keeps the list on screen without an error banner.
        if (!axios.isCancel(err) && !silent) setError(errorText(err));
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
    // `query` is fully described by `queryKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, listVersion, reloadTick]);

  useEffect(() => {
    const ac = new AbortController();
    setStatsLoading(true);
    getRiderStats(ac.signal)
      .then(setStats)
      .catch(() => {
        // The cards show "—"; the list carries its own error.
      })
      .finally(() => {
        if (!ac.signal.aborted) setStatsLoading(false);
      });
    return () => ac.abort();
  }, [listVersion, reloadTick]);

  // If the page no longer exists (filters narrowed, or riders left the view), go to the last one.
  useEffect(() => {
    if (!data || loading) return;
    const lastPage = Math.max(1, Math.ceil(data.pagination.total / query.limit));
    if (query.page > lastPage) update({ page: lastPage });
  }, [data, loading, query.page, query.limit, update]);

  return { query, update, reset, data, loading, error, stats, statsLoading, reload, refreshQuietly };
}
