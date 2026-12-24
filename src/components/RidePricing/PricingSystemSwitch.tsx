import React, { useState } from "react";
import { Button, Tooltip } from "antd";
import { ArrowRightLeft, Clock, MapPin } from "lucide-react";
import { Badge } from "../ui";
import { messageApi, modalApi } from "../../utilities/antdStaticHolder";
import { ridePricingApi, type RidePricingConfig, type RidePricingOverview } from "../../api/ridePricingApi";
import { formatDate, rupees } from "./ridePricingUtils";

interface Props {
  overview: RidePricingOverview | null;
  versions: RidePricingConfig[];
  canManage: boolean;
  onSwitched: () => void;
}

type System = "time_based" | "legacy";

const rateText = (c: RidePricingConfig) =>
  `${rupees(c.hourly_rate_paise)}/hr · pickup ${rupees(c.pickup_rate_paise_per_min)}/min · day halt ${
    c.day_halt_enabled ? rupees(c.day_halt_amount_paise) : "off"
  }`;

/**
 * The pricing switch: which system prices new bookings. Exactly one is live at a time.
 * Switching never deletes anything, and every ride keeps the pricing it was booked with.
 */
const PricingSystemSwitch: React.FC<Props> = ({ overview, versions, canManage, onSwitched }) => {
  const [busy, setBusy] = useState<System | null>(null);
  const live: System | null = overview?.live_system ?? null;
  const active = overview?.active ?? null;

  // What "switch to new pricing" will make live: the version used last, else the newest draft.
  const newestDraft = versions.filter((v) => v.status === "DRAFT").sort((a, b) => b.version - a.version)[0] ?? null;
  const target = active ?? overview?.last_live ?? newestDraft;

  const doSwitch = async (system: System) => {
    setBusy(system);
    try {
      await ridePricingApi.switchSystem(system, system === "time_based" && !overview?.last_live ? target?.id : undefined);
      messageApi.success(system === "time_based" ? "New time-based pricing is live" : "Old distance-based pricing is live");
      onSwitched();
    } catch {
      // interceptor shows the error
    } finally {
      setBusy(null);
    }
  };

  const confirm = (system: System) =>
    modalApi.confirm({
      title: system === "time_based" ? "Switch to the new time-based pricing?" : "Switch to the old distance-based pricing?",
      icon: <ArrowRightLeft size={20} className="text-brand-600 mr-2" />,
      okText: "Switch",
      okButtonProps: system === "legacy" ? { danger: true } : undefined,
      content: (
        <div className="text-[13px] space-y-2">
          {system === "time_based" && target ? (
            <p className="m-0">
              New bookings will be priced with <b>v{target.version}</b> ({rateText(target)}).
            </p>
          ) : (
            <p className="m-0">
              New bookings will be priced with the region rules (per-km rates, hourly slabs, night %). The time-based versions are kept and can be
              switched back on at any time.
            </p>
          )}
          <p className="m-0 text-gray-500">Rides already booked keep the pricing they were booked with. Nothing is deleted.</p>
        </div>
      ),
      onOk: () => doSwitch(system),
    });

  const Tile = ({
    system,
    title,
    icon,
    detail,
    disabledReason,
  }: {
    system: System;
    title: string;
    icon: React.ReactNode;
    detail: React.ReactNode;
    disabledReason?: string;
  }) => {
    const isLive = live === system;
    const button = (
      <Button
        size="small"
        type={system === "time_based" ? "primary" : "default"}
        loading={busy === system}
        disabled={!canManage || !!disabledReason || !!busy}
        onClick={() => confirm(system)}
      >
        Switch to this
      </Button>
    );
    return (
      <div
        className={`flex-1 min-w-[260px] rounded-xl border p-4 transition-colors ${
          isLive ? "border-brand-500 ring-2 ring-brand-500/20 bg-brand-50/40 dark:bg-brand-500/10" : "border-gray-200 dark:border-gray-800"
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isLive ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-500 dark:bg-gray-800"
            }`}
          >
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="!m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">{title}</h3>
              {live &&
                (isLive ? (
                  <Badge tone="green" dot>
                    Live for new bookings
                  </Badge>
                ) : (
                  <Badge tone="gray" dot>
                    Off · kept
                  </Badge>
                ))}
            </div>
            <div className="mt-1 text-[12.5px] text-gray-600 dark:text-gray-300">{detail}</div>
          </div>
          {live && !isLive && (
            <div className="shrink-0">
              {disabledReason || !canManage ? (
                <Tooltip title={disabledReason || "You need the pricing manage permission to switch"}>
                  <span>{button}</span>
                </Tooltip>
              ) : (
                button
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="vd-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h2 className="!m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50">Pricing system</h2>
          <p className="m-0 text-[12px] text-gray-500">
            Choose which pricing new bookings use. You can switch back at any time; rides already booked keep their pricing.
          </p>
        </div>
        {overview?.legacy.updated_at && <span className="text-[11.5px] text-gray-400">Last switched {formatDate(overview.legacy.updated_at)}</span>}
      </div>
      <div className="flex flex-wrap gap-3">
        <Tile
          system="time_based"
          title="New pricing (time-based)"
          icon={<Clock size={17} />}
          detail={
            active ? (
              <>
                v{active.version} · {rateText(active)}
              </>
            ) : target ? (
              <>
                Switching on uses <b>v{target.version}</b>
                {target.status === "DRAFT" ? " (draft)" : " (used last)"} · {rateText(target)}
              </>
            ) : (
              "No version yet. Create one below, then switch."
            )
          }
          disabledReason={!target ? "Create a time-based version first" : undefined}
        />
        <Tile
          system="legacy"
          title="Old pricing (distance-based)"
          icon={<MapPin size={17} />}
          detail={
            <>
              Region rules with per-km rates, hourly slabs and night %
              {overview?.legacy.rule_count != null && ` · ${overview.legacy.rule_count} rule${overview.legacy.rule_count === 1 ? "" : "s"}`}
            </>
          }
          disabledReason={overview?.legacy.rule_count === 0 ? "There are no old pricing rules to use" : undefined}
        />
      </div>
    </section>
  );
};

export default PricingSystemSwitch;
