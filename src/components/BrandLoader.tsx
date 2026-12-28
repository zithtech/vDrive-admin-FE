import type { CSSProperties } from "react";
import logo from "../assets/logo.png";
import logoLight from "../assets/logo-light.png";
import "../styles/brand-loader.css";

interface Props {
  /** "Signing you in…" */
  message: string;
  /** Smaller line under the message (e.g. a hint when it takes long). */
  hint?: string;
  /** Fading out: keeps the last frame while the opacity goes to 0. */
  leaving?: boolean;
}

/** Speed lines behind the logo: vertical position (% of logo height), length and start delay. */
const STREAKS = [
  { top: 38, width: 34, delay: 0 },
  { top: 52, width: 52, delay: 180 },
  { top: 66, width: 26, delay: 360 },
];

/**
 * Full-screen loader with the animated T2D logo. Used while signing in, loading the workspace
 * and signing out; it reads well in light and dark mode and stays still for reduced motion.
 */
export default function BrandLoader({ message, hint, leaving }: Props) {
  return (
    <div
      className="bl-root fixed inset-0 z-[3000] flex flex-col items-center justify-center bg-[#f6f7f9] dark:bg-[#0b1120]"
      data-leaving={leaving ? "true" : "false"}
      role="status"
      aria-live="polite"
      aria-busy={!leaving}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-70 dark:opacity-40"
        style={{ background: "radial-gradient(600px circle at 50% 42%, rgba(37,99,235,0.10), transparent 70%)" }}
        aria-hidden
      />

      <div className="bl-car relative" aria-hidden>
        <div className="bl-idle relative">
          {STREAKS.map((s) => (
            <span
              key={s.top}
              className="bl-streak absolute right-full mr-1 h-[5px] rounded-full bg-gradient-to-l from-blue-500 to-blue-500/0"
              style={{ top: `${s.top}%`, width: s.width, animationDelay: `${s.delay}ms` }}
            />
          ))}
          <div className="relative w-[200px] sm:w-[230px]">
            <img src={logo} alt="" className="block h-auto w-full select-none dark:hidden" draggable={false} />
            <img src={logoLight} alt="" className="hidden h-auto w-full select-none dark:block" draggable={false} />
            <span className="bl-shine absolute inset-0" style={{ "--bl-mask": `url(${logo})` } as CSSProperties} />
          </div>
        </div>
      </div>

      <div className="relative mt-8 h-[4px] w-[200px] overflow-hidden rounded-full bg-gray-200 sm:w-[230px] dark:bg-gray-800" aria-hidden>
        <div className="bl-road absolute inset-0 text-blue-500/80 dark:text-blue-400/80" />
      </div>

      <div className="relative flex flex-col items-center gap-1 pt-5 text-center">
        <span key={message} className="bl-fade-text block text-[14px] font-medium text-gray-700 dark:text-gray-200">
          {message}
        </span>
        <span className={`block min-h-[18px] text-[12px] text-gray-500 transition-opacity duration-500 dark:text-gray-400 ${hint ? "opacity-100" : "opacity-0"}`}>
          {hint || "\u00a0"}
        </span>
      </div>
    </div>
  );
}
