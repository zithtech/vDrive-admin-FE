import { useCallback, useEffect, useState } from "react";
import { Button, Spin } from "antd";
import { ArrowUpRight, History } from "lucide-react";
import { Link } from "react-router-dom";
import { activityApi, type ActivityItem, type ActivityPage } from "../../api/activityApi";
import { errorText } from "../../utils/apiError";
import { EmptyState } from "../ui";
import ActivityDetailDrawer from "./ActivityDetailDrawer";
import ActivityList from "./ActivityList";

interface Props {
  /** driver | rider | ... */
  entityType: string;
  entityId: string;
  /** "driver" → "Changes admins made to this driver". */
  noun: string;
}

const LIMIT = 20;

/** What admins did to one record (and its documents, tests, ...), newest first. */
export default function RecordActivity({ entityType, entityId, noun }: Props) {
  const [data, setData] = useState<ActivityPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<ActivityItem | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setData(await activityApi.list({ relatedTo: entityId, limit: LIMIT }));
    } catch (caught) {
      setFailed(errorText(caught, "Could not load the activity."));
    }
  }, [entityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const fullLog = `/activity-log?relatedTo=${encodeURIComponent(entityId)}&entityType=${encodeURIComponent(entityType)}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <div>
          <h3 className="m-0 text-[14px] font-semibold text-gray-900 dark:text-white">Admin activity</h3>
          <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">Changes admins made to this {noun}, and who made them</p>
        </div>
        {!!data?.pagination.total && (
          <Link to={fullLog} className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-brand-600 dark:text-brand-300">
            Open in activity log <ArrowUpRight size={13} />
          </Link>
        )}
      </div>
      {failed ? (
        <EmptyState title="Couldn't load the activity" description={failed} action={<Button onClick={() => void load()}>Try again</Button>} />
      ) : !data ? (
        <div className="flex justify-center py-10">
          <Spin />
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState icon={<History size={20} />} title="No admin activity yet" description={`Approvals, status changes and edits to this ${noun} will show here.`} />
      ) : (
        <>
          <ActivityList items={data.items} onOpen={setOpen} />
          {data.pagination.total > LIMIT && (
            <div className="border-t border-gray-100 px-4 py-2.5 text-center text-[12px] dark:border-gray-800">
              <Link to={fullLog} className="font-medium text-brand-600 dark:text-brand-300">
                See all {data.pagination.total.toLocaleString("en-IN")} entries
              </Link>
            </div>
          )}
        </>
      )}
      <ActivityDetailDrawer item={open} onClose={() => setOpen(null)} />
    </div>
  );
}
