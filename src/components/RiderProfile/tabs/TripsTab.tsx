import { useState } from "react";
import { Link } from "react-router-dom";
import { Pagination, Segmented, Spin, Tooltip } from "antd";
import { History, Star, Tag } from "lucide-react";
import { getRiderTrips, type RiderTrip, type RiderTripGroup } from "../../../api/riderProfileApi";
import { useHasPermission } from "../../../hooks/usePermission";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { Badge, EmptyState, MiniStat, SectionCard, type Tone } from "../../ui";
import InsightState from "../InsightState";
import { useInsight } from "../useInsight";
import { driverPath, formatDateTime, inr, plural, tripPath } from "../profileUtils";

const PAGE_SIZE = 10;
const GROUPS: { value: RiderTripGroup; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Open" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const toneOf = (status: string): Tone =>
  status === "COMPLETED" ? "green" : status === "CANCELLED" || status === "MID_CANCELLED" ? "red" : status === "REQUESTED" ? "amber" : "sky";

const cancelledBy: Record<string, string> = { USER: "by the rider", DRIVER: "by the driver", ADMIN: "by an admin", SYSTEM: "no driver found" };

const TripRow = ({ trip, canSeeTrips, canSeeDrivers }: { trip: RiderTrip; canSeeTrips: boolean; canSeeDrivers: boolean }) => {
  const cancelled = trip.trip_status === "CANCELLED" || trip.trip_status === "MID_CANCELLED";
  const driverLink = canSeeDrivers ? driverPath(trip.driver_code, trip.driver_id) : null;
  const code = trip.trip_code || trip.trip_id.slice(-6).toUpperCase();
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2 min-w-0">
          {canSeeTrips ? (
            <Link to={tripPath(trip.trip_id)} className="text-[12px] font-mono text-brand-600 dark:text-brand-300 hover:underline">
              {code}
            </Link>
          ) : (
            <span className="text-[12px] font-mono text-gray-500 dark:text-gray-400">{code}</span>
          )}
          <span className="text-[12px] text-gray-400">{formatDateTime(trip.scheduled_start_time || trip.created_at)}</span>
          {trip.service_type && <span className="text-[12px] text-gray-400">· {formatStatusLabel(trip.service_type)}</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge tone={toneOf(trip.trip_status)}>{formatStatusLabel(trip.trip_status)}</Badge>
          <span className={`text-[14px] font-semibold tabular-nums ${cancelled ? "text-gray-400 line-through" : "text-gray-900 dark:text-gray-50"}`}>
            {inr(trip.fare, 2)}
          </span>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-[12px_1fr] gap-x-2 gap-y-1 items-center text-[13px] text-gray-700 dark:text-gray-300">
        <span className="w-2 h-2 rounded-full bg-emerald-500 justify-self-center" />
        <span className="truncate">{trip.pickup_address || "—"}</span>
        <span className="w-2 h-2 rounded-sm bg-rose-500 justify-self-center" />
        <span className="truncate">{trip.drop_address || "—"}</span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-gray-500 dark:text-gray-400">
        {trip.driver_name &&
          (driverLink ? (
            <Link to={driverLink} className="text-gray-600 dark:text-gray-300 hover:text-brand-600">
              {trip.driver_name}
            </Link>
          ) : (
            <span>{trip.driver_name}</span>
          ))}
        {trip.distance_km ? <span>{Number(trip.distance_km).toFixed(1)} km</span> : null}
        {trip.coupon_code && (
          <span className="inline-flex items-center gap-1">
            <Tag size={11} /> {trip.coupon_code}
            {trip.discount ? ` (−${inr(trip.discount, 2)})` : ""}
          </span>
        )}
        {trip.trip_status === "COMPLETED" && trip.payment_status && trip.payment_status !== "PAID" && (
          <Badge tone="amber">Payment {formatStatusLabel(trip.payment_status).toLowerCase()}</Badge>
        )}
        {cancelled && (
          <span>
            Cancelled {cancelledBy[String(trip.cancel_by)] || ""}
            {trip.cancel_reason ? ` · ${trip.cancel_reason}` : ""}
          </span>
        )}
        {trip.rating_received && (
          <Tooltip title="Driver's rating of the rider">
            <span className="inline-flex items-center gap-1">
              <Star size={12} className="fill-amber-400 text-amber-400" />
              {trip.rating_received.toFixed(1)} received
            </span>
          </Tooltip>
        )}
        {trip.rating_given && (
          <Tooltip title="Rider's rating of the driver">
            <span className="inline-flex items-center gap-1">
              <Star size={12} className="text-amber-400" />
              {trip.rating_given.toFixed(1)} given
            </span>
          </Tooltip>
        )}
      </div>
    </li>
  );
};

const TripsTab = ({ riderId }: { riderId: string }) => {
  const canSeeTrips = useHasPermission("trips", "read");
  const canSeeDrivers = useHasPermission("drivers", "read");
  const [group, setGroup] = useState<RiderTripGroup>("all");
  const [page, setPage] = useState(1);
  const { data, loading, failed, retry } = useInsight(`${riderId}:${group}:${page}`, (signal) =>
    getRiderTrips(riderId, { group, page, limit: PAGE_SIZE }, signal),
  );

  return (
    <InsightState loading={loading} failed={failed} hasData={!!data} icon={<History size={20} />} what="trips" onRetry={retry}>
      {() => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MiniStat label="Completed" value={data!.counts.completed} hint={`of ${plural(data!.counts.all, "booking")}`} />
            <MiniStat label="Spent" value={inr(data!.summary.spent)} tone="green" hint={data!.summary.discounts ? `${inr(data!.summary.discounts)} in discounts` : undefined} />
            <MiniStat label="Average fare" value={inr(data!.summary.average_fare)} />
            <MiniStat
              label="Cancelled by rider"
              value={data!.summary.cancelled_by_rider}
              tone={data!.counts.all && data!.summary.cancelled_by_rider / data!.counts.all >= 0.3 ? "red" : "gray"}
              hint={data!.counts.all ? `${Math.round((data!.summary.cancelled_by_rider / data!.counts.all) * 100)}% of bookings` : undefined}
            />
          </div>
          {data!.summary.unpaid_completed > 0 && (
            <p className="m-0 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/25 px-3 py-2 text-[13px] text-amber-800 dark:text-amber-300">
              {plural(data!.summary.unpaid_completed, "completed trip")} not marked as paid.
            </p>
          )}

          <SectionCard
            title="Trips"
            description="Newest first"
            bodyClassName=""
            action={
              <Segmented
                size="small"
                value={group}
                onChange={(v) => {
                  setGroup(v as RiderTripGroup);
                  setPage(1);
                }}
                options={GROUPS.map((g) => ({ value: g.value, label: `${g.label} ${data!.counts[g.value]}` }))}
              />
            }
          >
            <div className={`relative ${loading ? "opacity-60" : ""}`}>
              {loading && (
                <div className="absolute inset-0 flex items-center justify-center z-10">
                  <Spin />
                </div>
              )}
              {data!.trips.length === 0 ? (
                <EmptyState
                  icon={<History size={20} />}
                  title={group === "all" ? "No trips yet" : `No ${GROUPS.find((g) => g.value === group)!.label.toLowerCase()} trips`}
                  description={group === "all" ? "This rider hasn't booked a ride." : undefined}
                />
              ) : (
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {data!.trips.map((t) => (
                    <TripRow key={t.trip_id} trip={t} canSeeTrips={canSeeTrips} canSeeDrivers={canSeeDrivers} />
                  ))}
                </ul>
              )}
            </div>
            {data!.pagination.total > PAGE_SIZE && (
              <div className="flex justify-end px-4 py-3 border-t border-gray-100 dark:border-gray-800">
                <Pagination size="small" current={page} pageSize={PAGE_SIZE} total={data!.pagination.total} onChange={setPage} showSizeChanger={false} />
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </InsightState>
  );
};

export default TripsTab;
