import { useCallback, useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { useSocket } from "./useSocket";
import { logger } from "../utils/logger";
import {
  getLiveDriver,
  getLiveDrivers,
  LIVE_EVENTS,
  type DriverStatusEvent,
  type LiveDriver,
  type LocationEvent,
  type LocationUnavailableEvent,
  type RideStatusEvent,
} from "../api/liveTrackingApi";
import { locationStatusAt } from "../components/LiveTracking/liveStatus";

export type LiveConnection = "loading" | "live" | "reconnecting" | "error" | "forbidden";

const FLUSH_MS = 500; // batch socket bursts into one React update
const RESYNC_MS = 60_000; // safety net: full snapshot every minute
const STALE_TICK_MS = 5_000;

/**
 * Online drivers for the live map: initial snapshot over REST, then Socket.IO updates
 * from the `admin_live_map` room. Re-fetches the snapshot on every (re)connect.
 * Pass enabled=false to stay idle (e.g. the user lacks drivers.read).
 */
export const useLiveDrivers = (enabled = true) => {
  const { socket, isConnected } = useSocket();
  const store = useRef(new Map<string, LiveDriver>());
  const touchedAt = useRef(new Map<string, number>()); // last event-driven change per driver
  const removedAt = useRef(new Map<string, number>());
  const inflight = useRef(new Set<string>());
  /** Don't refetch a driver whose fetch failed / who isn't online until this time. */
  const retryAfter = useRef(new Map<string, number>());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const staleMs = useRef(60_000);
  const clockOffset = useRef(0); // serverNow ≈ Date.now() + offset
  const snapshotSeq = useRef(0);

  const [drivers, setDrivers] = useState<LiveDriver[]>([]);
  const [connection, setConnection] = useState<LiveConnection>("loading");
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [staleThresholdMs, setStaleThresholdMs] = useState(60_000);

  const flush = useCallback(() => {
    if (flushTimer.current) return;
    flushTimer.current = setTimeout(() => {
      flushTimer.current = null;
      setDrivers(Array.from(store.current.values()));
    }, FLUSH_MS);
  }, []);

  const serverNow = () => Date.now() + clockOffset.current;

  const upsert = useCallback(
    (d: LiveDriver) => {
      store.current.set(d.driverId, d);
      touchedAt.current.set(d.driverId, Date.now());
      removedAt.current.delete(d.driverId);
      flush();
    },
    [flush],
  );

  const remove = useCallback(
    (id: string) => {
      if (store.current.delete(id)) flush();
      removedAt.current.set(id, Date.now());
    },
    [flush],
  );

  const loadSnapshot = useCallback(async () => {
    const seq = ++snapshotSeq.current;
    const startedAt = Date.now();
    try {
      const snap = await getLiveDrivers();
      if (seq !== snapshotSeq.current) return; // a newer snapshot is on its way
      clockOffset.current = snap.serverTime - Date.now();
      staleMs.current = snap.staleThresholdMs;
      setStaleThresholdMs(snap.staleThresholdMs);

      const next = new Map<string, LiveDriver>();
      for (const d of snap.drivers) {
        // A socket event newer than this request already updated (or removed) the driver.
        if ((removedAt.current.get(d.driverId) ?? 0) > startedAt) continue;
        const cur = store.current.get(d.driverId);
        next.set(d.driverId, cur && (touchedAt.current.get(d.driverId) ?? 0) > startedAt ? cur : d);
      }
      // Keep drivers that came online via an event while the request was in flight.
      store.current.forEach((d, id) => {
        if (!next.has(id) && (touchedAt.current.get(id) ?? 0) > startedAt) next.set(id, d);
      });
      store.current = next;
      setDrivers(Array.from(next.values()));
      setLastSync(Date.now());
      setConnection("live");
    } catch (err) {
      logger.error("Live drivers snapshot failed", err);
      if (seq === snapshotSeq.current) setConnection(isAxiosError(err) && err.response?.status === 403 ? "forbidden" : "error");
    }
  }, []);

  /** Driver we don't know yet (came online after the snapshot). */
  const fetchDriver = useCallback(
    async (id: string) => {
      if (inflight.current.has(id) || (retryAfter.current.get(id) ?? 0) > Date.now()) return;
      inflight.current.add(id);
      const startedAt = Date.now();
      try {
        const d = await getLiveDriver(id);
        if (!d) {
          retryAfter.current.set(id, Date.now() + 10_000); // not online (yet): events for it are noise
          return;
        }
        retryAfter.current.delete(id);
        if ((removedAt.current.get(id) ?? 0) > startedAt) return;
        const cur = store.current.get(id);
        if (cur && (cur.lastLocationUpdate ?? 0) > (d.lastLocationUpdate ?? 0)) {
          upsert({ ...d, lat: cur.lat, lng: cur.lng, lastLocationUpdate: cur.lastLocationUpdate, locationStatus: cur.locationStatus });
        } else {
          upsert(d);
        }
      } catch (err) {
        logger.error(`Live driver ${id} fetch failed`, err);
        retryAfter.current.set(id, Date.now() + 30_000); // back off; the 60 s resync also picks it up
      } finally {
        inflight.current.delete(id);
      }
    },
    [upsert],
  );

  // Socket subscription: join room → snapshot → live events. Re-runs on every reconnect.
  useEffect(() => {
    if (!enabled || !socket) return;
    if (!isConnected) {
      setConnection((c) => (c === "loading" || c === "forbidden" ? c : "reconnecting"));
      return;
    }

    let cancelled = false;
    // No ack within 3s (older backend / slow server): load the snapshot anyway.
    socket.timeout(3000).emit("JOIN_LIVE_MAP", {}, (err: Error | null, res?: { ok: boolean; reason?: string }) => {
      if (cancelled) return;
      if (err) logger.warn("JOIN_LIVE_MAP not acknowledged; loading snapshot anyway");
      if (!err && res && !res.ok && res.reason === "FORBIDDEN") {
        setConnection("forbidden");
        return;
      }
      loadSnapshot();
    });

    const onLocation = (e: LocationEvent) => {
      const d = store.current.get(e.driverId);
      if (!d) return void fetchDriver(e.driverId);
      if (d.lastLocationUpdate !== null && e.timestamp < d.lastLocationUpdate) return; // out of order
      if (e.fixTimestamp && d.fixTimestamp && e.fixTimestamp < d.fixTimestamp) return;
      upsert({
        ...d,
        lat: e.lat,
        lng: e.lng,
        accuracy: e.accuracy ?? d.accuracy,
        heading: e.heading ?? d.heading,
        speed: e.speed ?? (e.kind === "heartbeat" ? d.speed : null),
        fixTimestamp: e.fixTimestamp ?? d.fixTimestamp,
        lastLocationUpdate: e.timestamp,
        locationStatus: "LIVE",
        gpsUnavailableReason: null,
      });
    };
    const onStatus = (e: DriverStatusEvent) => {
      if (e.status === "ONLINE") fetchDriver(e.driverId);
      else remove(e.driverId); // OFFLINE, or UNAVAILABLE = backend presumed offline (no contact for 3 min)
    };
    const onRide = (e: RideStatusEvent) => {
      const d = store.current.get(e.driverId);
      if (!d) return void fetchDriver(e.driverId);
      upsert({ ...d, rideStatus: e.rideStatus, rideId: e.rideId, tripStatus: e.tripStatus });
    };
    const onUnavailable = (e: LocationUnavailableEvent) => {
      const d = store.current.get(e.driverId);
      if (!d) return void fetchDriver(e.driverId);
      upsert({ ...d, locationStatus: d.lat === null ? "NO_LOCATION" : "UNAVAILABLE", gpsUnavailableReason: e.reason });
    };

    socket.on(LIVE_EVENTS.location, onLocation);
    socket.on(LIVE_EVENTS.status, onStatus);
    socket.on(LIVE_EVENTS.ride, onRide);
    socket.on(LIVE_EVENTS.unavailable, onUnavailable);
    return () => {
      cancelled = true;
      socket.off(LIVE_EVENTS.location, onLocation);
      socket.off(LIVE_EVENTS.status, onStatus);
      socket.off(LIVE_EVENTS.ride, onRide);
      socket.off(LIVE_EVENTS.unavailable, onUnavailable);
      socket.emit("LEAVE_LIVE_MAP");
    };
  }, [enabled, socket, isConnected, loadSnapshot, fetchDriver, upsert, remove]);

  // Periodic full resync (counts always converge to the backend's) + stale detection.
  useEffect(() => {
    if (!enabled) return;
    const resync = setInterval(() => {
      if (isConnected) loadSnapshot();
    }, RESYNC_MS);
    const stale = setInterval(() => {
      const now = serverNow();
      let changed = false;
      store.current.forEach((d, id) => {
        const s = locationStatusAt(d, now, staleMs.current);
        if (s !== d.locationStatus) {
          store.current.set(id, { ...d, locationStatus: s });
          changed = true;
        }
      });
      if (changed) flush();
    }, STALE_TICK_MS);
    return () => {
      clearInterval(resync);
      clearInterval(stale);
    };
  }, [enabled, isConnected, loadSnapshot, flush]);

  useEffect(
    () => () => {
      if (flushTimer.current) clearTimeout(flushTimer.current);
    },
    [],
  );

  return { drivers, connection, lastSync, staleThresholdMs, refresh: loadSnapshot, serverNow };
};
