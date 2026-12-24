import React from "react";
import { Tag } from "lucide-react";
import logo from "../../assets/logo.png";

interface Props {
  title?: string;
  body?: string;
  offer?: string | null;
  compact?: boolean;
}

/** Lock-screen style preview of how the push will look on a phone. */
const PushPreview: React.FC<Props> = ({ title, body, offer, compact }) => {
  const card = (
    <div className="rounded-2xl bg-white/85 dark:bg-gray-800/90 backdrop-blur shadow-lg shadow-black/10 px-3 py-2.5 text-left">
      <div className="flex items-center gap-2">
        <span className="w-5 h-5 rounded-md bg-white flex items-center justify-center overflow-hidden ring-1 ring-black/5 shrink-0">
          <img src={logo} alt="" className="w-4 h-4 object-contain" />
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">T2Drive</span>
        <span className="ml-auto text-[11px] text-gray-400">now</span>
      </div>
      <p className={`m-0 mt-1.5 text-[13px] font-semibold leading-snug break-words ${title ? "text-gray-900 dark:text-gray-50" : "text-gray-400"}`}>{title || "Your title shows here"}</p>
      <p className={`m-0 mt-0.5 text-[12.5px] leading-snug break-words line-clamp-4 ${body ? "text-gray-700 dark:text-gray-300" : "text-gray-400"}`}>
        {body || "And your message here. Keep it short — phones cut long messages off."}
      </p>
      {offer && (
        <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 px-1.5 py-0.5 text-[11px] font-semibold">
          <Tag size={10} /> {offer}
        </span>
      )}
    </div>
  );

  if (compact) return card;

  return (
    <div className="mx-auto w-full max-w-[280px]" aria-label="Phone preview">
      <div className="rounded-[2.2rem] p-2 bg-gray-900 dark:bg-black shadow-xl ring-1 ring-black/20">
        <div className="relative rounded-[1.8rem] overflow-hidden bg-gradient-to-b from-brand-700 via-brand-500 to-sky-400 dark:from-brand-900 dark:via-brand-700 dark:to-sky-700 px-3 pt-8 pb-16 min-h-[420px]">
          <span className="absolute top-2 left-1/2 -translate-x-1/2 w-20 h-5 rounded-full bg-black" aria-hidden />
          <p className="m-0 text-center text-white/90 text-[12px] font-medium">Tuesday</p>
          <p className="m-0 text-center text-white text-[44px] font-semibold leading-none tabular-nums tracking-tight mb-6">9:41</p>
          {card}
        </div>
      </div>
      <p className="m-0 mt-2 text-center text-[11.5px] text-gray-400">Preview — exact look varies by phone</p>
    </div>
  );
};

export default PushPreview;
