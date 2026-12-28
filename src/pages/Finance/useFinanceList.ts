import { useCallback, useEffect, useState } from "react";
import type { Paged } from "../../api/financeApi";

/** Debounces a value so typing in search doesn't fire a request per keystroke. */
export const useDebounced = <T,>(value: T, ms = 350) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

/** Paged list loader shared by the finance tables. `deps` are the filters. */
/** The row type comes from the page type, so a page with extra totals (e.g. amount_paise) keeps them on `data`. */
export function useFinanceList<P extends Paged<unknown>>(fetch: (page: number, limit: number) => Promise<P>, deps: unknown[]) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [data, setData] = useState<P | null>(null);
  const [loading, setLoading] = useState(false);

  // Back to page 1 whenever a filter changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setPage(1), deps);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetch(page, size));
    } catch {
      // the API interceptor shows the error
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, size, ...deps]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    data,
    rows: (data?.items ?? []) as P["items"],
    total: data?.total ?? 0,
    page,
    size,
    loading,
    reload: load,
    onPage: (p: number, s: number) => {
      setPage(p);
      setSize(s);
    },
  };
}
