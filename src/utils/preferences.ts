import { useSyncExternalStore } from "react";

/**
 * Per-browser preferences for this admin panel (saved in localStorage).
 * They only affect this device; nothing is sent to the server.
 */
export interface Preferences {
  /** Pop-ups for driver activity: new sign-ups, completed profiles, subscriptions. */
  alertDriverActivity: boolean;
  /** Pop-ups for new support chats and messages (never shown while the Support page is open). */
  alertSupport: boolean;
  /** Ringtone while a driver is waiting on a video KYC call. */
  kycRingtone: boolean;
}

const KEY = "vd_admin_prefs";
const DEFAULTS: Preferences = { alertDriverActivity: true, alertSupport: true, kycRingtone: true };

const read = (): Preferences => {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<Preferences>) };
  } catch {
    return DEFAULTS;
  }
};

let current = read();
const listeners = new Set<() => void>();

export const getPreferences = () => current;

export const setPreference = <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
  current = { ...current, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage full or blocked: keep it for this session
  }
  listeners.forEach((l) => l());
};

export const resetPreferences = () => {
  current = DEFAULTS;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  // Keep other open tabs in step.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      current = read();
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
};

export const usePreferences = () => useSyncExternalStore(subscribe, getPreferences, getPreferences);
