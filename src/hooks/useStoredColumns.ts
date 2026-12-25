import { useCallback, useState } from "react";

/** The stored choice, keeping only columns that still exist; the defaults when there is none. */
export function loadStoredColumns<K extends string>(
  storageKey: string,
  known: readonly K[],
  defaults: readonly K[],
): K[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (Array.isArray(raw)) return raw.filter((k): k is K => known.includes(k));
  } catch {
    // Bad or blocked storage: fall back to the defaults.
  }
  return [...defaults];
}

/** A table's visible columns, remembered in this browser under `storageKey`. */
export function useStoredColumns<K extends string>(
  storageKey: string,
  known: readonly K[],
  defaults: readonly K[],
) {
  const [columns, setColumns] = useState<K[]>(() => loadStoredColumns(storageKey, known, defaults));
  const save = useCallback(
    (next: K[]) => {
      setColumns(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Storage full or blocked: the choice lasts for this visit only.
      }
    },
    [storageKey],
  );
  return [columns, save] as const;
}
