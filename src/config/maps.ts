import { useSyncExternalStore } from "react";
import { useJsApiLoader } from "@react-google-maps/api";

/**
 * Google Maps (web) configuration — the single place the admin app reads the key.
 *
 * Use a browser key restricted by HTTP referrer (admin domains + localhost) to the
 * Maps JavaScript API. Do not reuse the driver app's Android-restricted key.
 * Vite inlines this at build time, so set it in the deployment env and rebuild.
 */
export const MAPS_ENV_VAR = "VITE_GOOGLE_MAPS_API_KEY";
export const GOOGLE_MAPS_API_KEY = ((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || "").trim();
export const isMapsConfigured = GOOGLE_MAPS_API_KEY.length > 0;

/** Default map centre: Chennai service area. */
export const DEFAULT_MAP_CENTER = { lat: 13.0827, lng: 80.2707 };

// Must be a stable module-level array: the loader throws if its options change between calls.
const LIBRARIES: ("marker" | "geometry")[] = ["marker", "geometry"];

/** Loads the Maps JS API once for the whole app. Every map component must use this hook. */
export const useGoogleMaps = () =>
  useJsApiLoader({
    id: "t2drive-google-maps",
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    libraries: LIBRARIES,
  });

/*
 * Google rejects a key (wrong referrer, API not enabled, billing) AFTER the script loads:
 * loadError stays empty and Google draws its own "Oops" box. It does call window.gm_authFailure,
 * so we track that and show our own, actionable message instead.
 */
let authFailed = false;
const authListeners = new Set<() => void>();
if (typeof window !== "undefined") {
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    authFailed = true;
    authListeners.forEach((l) => l());
  };
}
const subscribeAuth = (l: () => void) => {
  authListeners.add(l);
  return () => authListeners.delete(l);
};
export const useMapsAuthFailed = () => useSyncExternalStore(subscribeAuth, () => authFailed);

export const MAPS_AUTH_FAILED_TEXT = () =>
  `Google rejected the Maps key for ${window.location.origin}. Add this site to the key's allowed websites (and enable the Maps JavaScript API) in Google Cloud Console.`;
