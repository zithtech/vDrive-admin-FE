import { Link } from "react-router-dom";
import { message } from "antd";
import { Copy, Gift, Tag, UserPlus } from "lucide-react";
import { getRiderCoupons, type RiderReferral } from "../../../api/riderProfileApi";
import { useHasPermission } from "../../../hooks/usePermission";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { Badge, MiniStat, SectionCard, type Tone } from "../../ui";
import InsightState from "../InsightState";
import { useInsight } from "../useInsight";
import { formatDate, inr, riderPath, tripPath } from "../profileUtils";

/** The server sends at most this many referrals and coupon uses. */
const LIST_CAP = 50;
const REFERRAL_TONE: Record<string, Tone> = { COMPLETED: "green", PENDING: "amber", EXPIRED: "gray", CANCELLED: "gray" };
const REWARD_TONE: Record<string, Tone> = { CREDITED: "green", PENDING: "amber", USED: "brand", EXPIRED: "gray" };

const discountText = (type: string | null, value: number | null) =>
  value === null ? null : String(type).toUpperCase().startsWith("PERCENT") ? `${value}% off` : `${inr(value)} off`;

const ReferralRow = ({ r, role }: { r: RiderReferral; role: "referrer" | "referee" }) => (
  <li className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
    <div className="min-w-0">
      {r.user_id ? (
        <Link to={riderPath({ id: r.user_id, user_code: r.user_code || undefined })} className="font-medium text-gray-900 dark:text-gray-100 hover:text-brand-600">
          {r.name || r.user_code || "A rider"}
        </Link>
      ) : (
        <span className="font-medium text-gray-900 dark:text-gray-100">{r.name || "A rider"}</span>
      )}
      <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
        {role === "referee" ? "Joined" : "Referred them"} {formatDate(r.created_at)}
        {r.first_ride_date ? ` · first ride ${formatDate(r.first_ride_date)}` : " · no ride yet"}
      </p>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {r.status && <Badge tone={REFERRAL_TONE[r.status.toUpperCase()] || "gray"}>{formatStatusLabel(r.status)}</Badge>}
      {r.reward_amount ? (
        <span className={`tabular-nums ${r.reward_earned ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-gray-400"}`}>{inr(r.reward_amount)}</span>
      ) : null}
    </div>
  </li>
);

const CouponsTab = ({ riderId }: { riderId: string }) => {
  const canSeeTrips = useHasPermission("trips", "read");
  const { data, loading, failed, retry } = useInsight(riderId, (signal) => getRiderCoupons(riderId, signal));

  return (
    <InsightState loading={loading} failed={failed} hasData={!!data} icon={<Tag size={20} />} what="coupons and referrals" onRetry={retry}>
      {() => {
        const c = data!;
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MiniStat label="Coupons used" value={c.coupons_used} />
              <MiniStat label="Saved with coupons" value={inr(c.total_discount, 2)} tone="green" />
              <MiniStat label="Riders referred" value={Math.max(c.referral_count, c.referred.length)} tone="brand" />
              <MiniStat
                label="Referral code"
                value={
                  c.referral_code ? (
                    <button
                      type="button"
                      title="Copy referral code"
                      onClick={() => {
                        navigator.clipboard.writeText(c.referral_code!);
                        message.success("Referral code copied");
                      }}
                      className="inline-flex items-center gap-1 p-0 border-0 bg-transparent cursor-pointer font-mono text-[15px] text-gray-900 dark:text-gray-50 hover:text-brand-600"
                    >
                      {c.referral_code} <Copy size={12} />
                    </button>
                  ) : (
                    "—"
                  )
                }
              />
            </div>

            {c.referred_by && (
              <SectionCard title="Referred by" bodyClassName="">
                <ul className="m-0 p-0 list-none">
                  <ReferralRow r={c.referred_by} role="referrer" />
                </ul>
              </SectionCard>
            )}

            <SectionCard title="Riders they referred" description={c.referred.length >= LIST_CAP ? `Latest ${LIST_CAP}` : undefined} bodyClassName="">
              {c.referred.length === 0 ? (
                <p className="m-0 px-4 py-5 text-[13px] text-gray-400 inline-flex items-center gap-2">
                  <UserPlus size={14} /> Nobody has joined with their code yet.
                </p>
              ) : (
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {c.referred.map((r) => (
                    <ReferralRow key={r.id} r={r} role="referee" />
                  ))}
                </ul>
              )}
            </SectionCard>

            {c.rewards.length > 0 && (
              <SectionCard title="Referral rewards" bodyClassName="">
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {c.rewards.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                      <div className="min-w-0 flex items-center gap-2">
                        <Gift size={14} className="text-gray-400 shrink-0" />
                        <span className="text-gray-800 dark:text-gray-200">
                          {r.reward_type === "REFERRER" ? "For referring a rider" : r.reward_type === "REFEREE" ? "For joining with a code" : formatStatusLabel(r.reward_type || "reward")}
                        </span>
                        <span className="text-[12px] text-gray-400">
                          {formatDate(r.credited_at || r.created_at)}
                          {r.expires_at && !r.used_at ? ` · expires ${formatDate(r.expires_at)}` : ""}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {r.reward_status && <Badge tone={REWARD_TONE[r.reward_status.toUpperCase()] || "gray"}>{formatStatusLabel(r.reward_status)}</Badge>}
                        <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-50">{inr(r.reward_amount)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )}

            <SectionCard title="Coupons used" description={c.usages.length >= LIST_CAP ? `Latest ${LIST_CAP}` : undefined} bodyClassName="">
              {c.usages.length === 0 ? (
                <p className="m-0 px-4 py-5 text-[13px] text-gray-400">No coupons used yet.</p>
              ) : (
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {c.usages.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-gray-900 dark:text-gray-100">{u.code || "Deleted coupon"}</span>
                          {u.is_referral_code && <Badge tone="brand">Referral</Badge>}
                          {discountText(u.discount_type, u.discount_value) && (
                            <span className="text-[12px] text-gray-400">{discountText(u.discount_type, u.discount_value)}</span>
                          )}
                        </div>
                        <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
                          {formatDate(u.used_at) || "—"}
                          {u.trip_code && (
                            <>
                              {" · "}
                              {canSeeTrips && u.trip_id ? (
                                <Link to={tripPath(u.trip_id)} className="font-mono text-brand-600 dark:text-brand-300 hover:underline">
                                  {u.trip_code}
                                </Link>
                              ) : (
                                <span className="font-mono">{u.trip_code}</span>
                              )}
                            </>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">−{inr(u.discount_applied, 2)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            {c.targeted_coupons.length > 0 && (
              <SectionCard title="Coupons sent to them" description="Sent to this rider by name" bodyClassName="">
                <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
                  {c.targeted_coupons.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono font-semibold text-gray-900 dark:text-gray-100">{t.code}</span>
                        {discountText(t.discount_type, t.discount_value) && <span className="text-[12px] text-gray-400">{discountText(t.discount_type, t.discount_value)}</span>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[12px] text-gray-500 dark:text-gray-400">
                        {t.valid_until && <span>until {formatDate(t.valid_until)}</span>}
                        <Badge tone={t.is_active ? "green" : "gray"}>{t.is_active ? "Active" : "Inactive"}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )}
          </div>
        );
      }}
    </InsightState>
  );
};

export default CouponsTab;
