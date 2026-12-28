import { useEffect, useRef, useState } from "react";
import { useAppSelector } from "../store/hooks";
import BrandLoader from "./BrandLoader";

/** Long enough for the logo to roll in, so it never just flashes. */
const MIN_VISIBLE_MS = 1100;
/** Sign-in finishes, then the profile request starts a moment later: bridge that gap. */
const GRACE_MS = 250;
const FADE_MS = 320;
const SLOW_MS = 8000;

type Phase = "hidden" | "shown" | "leaving";

/**
 * The branded loader between screens: signing in → loading the workspace → dashboard, and
 * signing out. Mounted once above the router, so the animation carries across the route change
 * from /login to the dashboard instead of restarting.
 */
export default function AuthTransitionLoader() {
  const { loading, isAuthenticated, currentUser } = useAppSelector((s) => s.auth);
  const [phase, setPhase] = useState<Phase>(loading ? "shown" : "hidden");
  const [message, setMessage] = useState("");
  const [slow, setSlow] = useState(false);
  const shownAt = useRef<number>(loading ? Date.now() : 0);

  // What is happening, from the auth state (frozen while fading out).
  const live = !isAuthenticated ? "Signing you in…" : !currentUser ? "Getting your workspace ready…" : "Signing you out…";
  useEffect(() => {
    if (loading) setMessage(live);
  }, [loading, live]);

  useEffect(() => {
    if (loading) {
      if (phase !== "shown") {
        shownAt.current = Date.now();
        setPhase("shown");
      }
      return;
    }
    if (phase !== "shown") return;
    const wait = Math.max(GRACE_MS, MIN_VISIBLE_MS - (Date.now() - shownAt.current));
    const t = setTimeout(() => setPhase("leaving"), wait);
    return () => clearTimeout(t);
  }, [loading, phase]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const t = setTimeout(() => setPhase("hidden"), FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    setSlow(false);
    if (phase !== "shown") return;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [phase, message]);

  if (phase === "hidden") return null;
  return (
    <BrandLoader
      message={message || live}
      hint={slow ? "This is taking longer than usual. Check your connection." : undefined}
      leaving={phase === "leaving"}
    />
  );
}
