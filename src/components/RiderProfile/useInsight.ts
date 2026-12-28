import { useEffect, useState } from "react";
import { useAppSelector } from "../../store/hooks";

/**
 * Loads one profile section. Reloads when `key` changes and after any rider change made in
 * this app (status, notes, delete). A failed background reload keeps what is on screen.
 */
export function useInsight<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const listVersion = useAppSelector((s) => s.customers.listVersion);
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    load(ctrl.signal)
      .then((d) => {
        if (ctrl.signal.aborted) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
    // `load` is a fresh closure each render; `key` says when it asks for something new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, listVersion, attempt]);

  return { data, loading, failed: failed && !data, retry: () => setAttempt((n) => n + 1) };
}
