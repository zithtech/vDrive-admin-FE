import { MapPinOff } from "lucide-react";

/** Shown in place of a Google Map that can't be displayed (no key, load error, key rejected). */
const MapNotice = ({ title = "Map unavailable", text }: { title?: string; text: string }) => (
  <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gray-50 dark:bg-white/[0.03] text-center px-6">
    <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-white/10 flex items-center justify-center">
      <MapPinOff size={18} className="text-gray-400" />
    </div>
    <p className="m-0 text-[13px] font-semibold text-gray-700 dark:text-gray-200">{title}</p>
    <p className="m-0 max-w-[420px] text-[12px] leading-5 text-gray-500 dark:text-gray-400">{text}</p>
  </div>
);

export default MapNotice;
