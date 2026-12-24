import React from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "antd";
import { Star, Trophy } from "lucide-react";
import { EmptyState, SectionCard } from "../ui";
import { initialsOf } from "../../utils/initials";

interface TopDriver {
  id?: string;
  _id?: string;
  name: string;
  rating: number;
  rides: number;
  profileImage?: string;
}

interface TopDriversListProps {
  drivers?: TopDriver[];
}

const TopDriversList: React.FC<TopDriversListProps> = ({ drivers }) => {
  const navigate = useNavigate();
  const list = drivers || [];

  return (
    <SectionCard
      title="Top drivers"
      description="By completed rides"
      className="flex-1 min-h-0 flex flex-col"
      bodyClassName="flex-1 min-h-0 px-2 py-2 overflow-y-auto custom-scrollbar"
      action={
        <button
          type="button"
          onClick={() => navigate("/drivers")}
          className="text-[12px] font-medium text-brand-600 dark:text-brand-300 hover:underline bg-transparent border-0 cursor-pointer"
        >
          View all
        </button>
      }
    >
      {list.length ? (
        <ol className="m-0 p-0 list-none">
          {list.map((d, idx) => (
            <li
              key={d.id || d._id || idx}
              className="flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              <span className="w-4 text-[12px] font-semibold text-gray-400 tabular-nums text-center">{idx + 1}</span>
              <Avatar size={28} src={d.profileImage || undefined} className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 !text-[11px] !font-semibold shrink-0">
                {initialsOf(d.name)}
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{d.name}</p>
                <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">{Number(d.rides || 0).toLocaleString("en-IN")} rides</p>
              </div>
              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-gray-800 dark:text-gray-200 tabular-nums">
                <Star size={12} className="text-amber-500 fill-amber-500" />
                {d.rating ? Number(d.rating).toFixed(1) : "—"}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState icon={<Trophy size={18} />} title="No ranked drivers yet" description="Drivers appear here once they complete rides." />
      )}
    </SectionCard>
  );
};

export default TopDriversList;
