import React, { useCallback, useEffect, useState } from "react";
import { Button, Dropdown, Table, Tooltip } from "antd";
import type { MenuProps } from "antd";
import type { ColumnsType } from "antd/es/table";
import { CircleDollarSign, Clock, Copy, History, MoreHorizontal, Pencil, Plus, Power, RefreshCw, Rocket, Trash2 } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { Badge, EmptyState, Field, PageHeader, SectionCard } from "../components/ui";
import { useHasPermission } from "../hooks/usePermission";
import { messageApi, modalApi } from "../utilities/antdStaticHolder";
import {
  ridePricingApi,
  type RidePricingAuditEntry,
  type RidePricingConfig,
  type RidePricingOverview,
} from "../api/ridePricingApi";
import LegacyPricingSection from "../components/RidePricing/LegacyPricingSection";
import FareCalculator from "../components/RidePricing/FareCalculator";
import PricingVersionDrawer from "../components/RidePricing/PricingVersionDrawer";
import PricingSystemSwitch from "../components/RidePricing/PricingSystemSwitch";
import { AUDIT_LABEL, STATUS_LABEL, formatDate, rupees } from "../components/RidePricing/ridePricingUtils";

const perMin = (c: RidePricingConfig) => rupees(Math.round(c.per_minute_rate_paise ?? c.hourly_rate_paise / 60));
const haltText = (c: RidePricingConfig) => (c.day_halt_enabled ? `${rupees(c.day_halt_amount_paise)} per halt` : "Off");

const PricingAndFareRules: React.FC = () => {
  const location = useLocation();
  const canCreate = useHasPermission("pricing", "create");
  const canUpdate = useHasPermission("pricing", "update");
  const canDelete = useHasPermission("pricing", "delete");
  const canManage = useHasPermission("pricing", "manage");

  const [overview, setOverview] = useState<RidePricingOverview | null>(null);
  const [versions, setVersions] = useState<RidePricingConfig[]>([]);
  const [history, setHistory] = useState<RidePricingAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: RidePricingConfig | null; copyFrom?: RidePricingConfig | null }>({
    open: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, list, hist] = await Promise.all([ridePricingApi.overview(), ridePricingApi.list(1, 100), ridePricingApi.history(50)]);
      setOverview(ov);
      setVersions(list.data);
      setHistory(hist);
    } catch {
      // interceptor shows the error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (location.pathname === "/PricingAndFareRules") load();
  }, [load, location.pathname]);

  const active = overview?.active ?? null;
  const legacyOn = overview ? overview.legacy.enabled : true;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      messageApi.success(ok);
      await load();
    } catch {
      // interceptor shows the error
    }
  };

  const confirmActivate = (c: RidePricingConfig) =>
    modalApi.confirm({
      title: `Make v${c.version} live?`,
      icon: <Rocket size={20} className="text-brand-600 mr-2" />,
      okText: "Make live",
      content: (
        <div className="text-[13px] space-y-2">
          <p className="m-0">
            New bookings will be priced at <b>{rupees(c.hourly_rate_paise)}/hour</b> ({perMin(c)}/min, charged per second), pickup allowance{" "}
            <b>{rupees(c.pickup_rate_paise_per_min)}/min</b> of estimated pickup time, day halt <b>{haltText(c)}</b>.
          </p>
          <p className="m-0 text-gray-500">
            {active ? `v${active.version} will become inactive. ` : "Legacy distance-based pricing will be switched off (kept, not deleted). "}
            Rides already booked keep the pricing they were booked with.
          </p>
        </div>
      ),
      onOk: () => run(() => ridePricingApi.activate(c.id), `v${c.version} is now live`),
    });

  const confirmDeactivate = (c: RidePricingConfig) =>
    modalApi.confirm({
      title: `Take v${c.version} off?`,
      okText: "Take off and use legacy pricing",
      okButtonProps: { danger: true },
      content: (
        <p className="m-0 text-[13px]">
          New bookings will go back to the legacy distance-based pricing until another version is made live. Rides already booked on v
          {c.version} keep their pricing.
        </p>
      ),
      onOk: () => run(() => ridePricingApi.deactivate(c.id), `v${c.version} taken off. Legacy pricing is live again.`),
    });

  const confirmDelete = (c: RidePricingConfig) =>
    modalApi.confirm({
      title: `Delete draft v${c.version}?`,
      okText: "Delete draft",
      okButtonProps: { danger: true },
      content: <p className="m-0 text-[13px]">This draft was never live, so no ride uses it.</p>,
      onOk: () => run(() => ridePricingApi.remove(c.id), `Draft v${c.version} deleted`),
    });

  const columns: ColumnsType<RidePricingConfig> = [
    {
      title: "Version",
      key: "version",
      width: 220,
      render: (_, c) => (
        <div className="min-w-0">
          <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-100 truncate">
            v{c.version} · {c.name}
          </p>
          {c.notes && <p className="m-0 text-[11.5px] text-gray-500 truncate">{c.notes}</p>}
        </div>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 100,
      render: (s: RidePricingConfig["status"]) => (
        <Badge tone={STATUS_LABEL[s].tone} dot>
          {STATUS_LABEL[s].label}
        </Badge>
      ),
    },
    {
      title: "Ride rate",
      key: "rate",
      width: 140,
      render: (_, c) => (
        <span className="tabular-nums">
          {rupees(c.hourly_rate_paise)}/hr <span className="text-gray-400">· {perMin(c)}/min</span>
        </span>
      ),
    },
    { title: "Pickup", key: "pickup", width: 110, render: (_, c) => <span className="tabular-nums">{rupees(c.pickup_rate_paise_per_min)}/min</span> },
    { title: "Day halt", key: "halt", width: 130, render: (_, c) => <span className="tabular-nums">{haltText(c)}</span> },
    {
      title: "Live period",
      key: "period",
      width: 220,
      render: (_, c) =>
        c.effective_from ? (
          <span className="text-[12px] text-gray-600 dark:text-gray-300">
            {formatDate(c.effective_from)} → {c.effective_until ? formatDate(c.effective_until) : "now"}
          </span>
        ) : (
          <span className="text-[12px] text-gray-400">Never live</span>
        ),
    },
    {
      title: "Created",
      key: "created",
      width: 160,
      render: (_, c) => (
        <div className="text-[12px]">
          <p className="m-0 text-gray-700 dark:text-gray-300">{c.created_by_name || "—"}</p>
          <p className="m-0 text-gray-400">{formatDate(c.created_at)}</p>
        </div>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 150,
      fixed: "right",
      render: (_, c) => {
        const primary =
          c.status === "DRAFT" && canUpdate ? (
            <Button size="small" icon={<Pencil size={13} />} onClick={() => setDrawer({ open: true, editing: c })}>
              Edit
            </Button>
          ) : null;
        const items = [
          c.status !== "ACTIVE" && canManage && { key: "live", icon: <Rocket size={14} />, label: "Make live", onClick: () => confirmActivate(c) },
          c.status === "ACTIVE" && canManage && { key: "off", icon: <Power size={14} />, label: "Take off", danger: true, onClick: () => confirmDeactivate(c) },
          canCreate && { key: "copy", icon: <Copy size={14} />, label: "New version from this", onClick: () => setDrawer({ open: true, copyFrom: c }) },
          c.status === "DRAFT" && canDelete && { key: "del", icon: <Trash2 size={14} />, label: "Delete draft", danger: true, onClick: () => confirmDelete(c) },
        ].filter(Boolean) as NonNullable<MenuProps["items"]>;
        return (
          <div className="flex items-center justify-end gap-1">
            {primary}
            {items.length > 0 && (
              <Dropdown menu={{ items }} trigger={["click"]}>
                <Button size="small" type="text" aria-label="More actions" icon={<MoreHorizontal size={16} />} />
              </Dropdown>
            )}
          </div>
        );
      },
    },
  ];

  if (location.pathname !== "/PricingAndFareRules") return <Outlet />;

  return (
    <div className="vd-page vd-page--scroll">
      <PageHeader
        title="Ride pricing"
        description="Switch between the new time-based pricing and the old distance-based pricing"
        icon={<CircleDollarSign size={20} />}
        actions={
          <>
            <Tooltip title="Refresh">
              <Button aria-label="Refresh" icon={<RefreshCw size={15} className={loading ? "animate-spin" : ""} />} onClick={load} />
            </Tooltip>
            {canCreate && (
              <Button type="primary" icon={<Plus size={15} />} onClick={() => setDrawer({ open: true, copyFrom: active })}>
                New version
              </Button>
            )}
          </>
        }
      />

      <div className="px-4 md:px-6 pb-6 space-y-4">
        {/* The switch: which pricing system new bookings use (one live at a time, both kept) */}
        <PricingSystemSwitch overview={overview} versions={versions} canManage={canManage} onSwitched={load} />

        {/* Old pricing: kept separately on top; still editable while off so it can be prepared for later */}
        <LegacyPricingSection
          enabled={legacyOn}
          switchedAt={overview?.legacy.updated_at}
          ruleCount={overview?.legacy.rule_count}
          loading={!overview}
        />

        {/* Live time-based pricing */}
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
          <SectionCard
            className="xl:col-span-3"
            title={
              <span className="flex items-center gap-2">
                Live pricing
                {active && (
                  <Badge tone="green" dot>
                    v{active.version} · Live
                  </Badge>
                )}
              </span>
            }
            description={active ? `${active.name} · live since ${formatDate(active.effective_from)}` : undefined}
            action={
              active && canManage ? (
                <Button size="small" danger icon={<Power size={13} />} onClick={() => confirmDeactivate(active)}>
                  Take off
                </Button>
              ) : null
            }
          >
            {active ? (
              <dl className="m-0 grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3">
                <Field label="Ride rate" value={`${rupees(active.hourly_rate_paise)} per hour`} />
                <Field label="Per minute" value={`${perMin(active)} · charged per second`} />
                <Field label="Normal waiting" value="Included in ride time" />
                <Field label="Pickup allowance" value={`${rupees(active.pickup_rate_paise_per_min)} per min`} />
                <Field label="Pickup time used" value="Estimated, locked on driver accept" />
                <Field label="Day halt" value={active.day_halt_enabled ? `${rupees(active.day_halt_amount_paise)} per approved halt` : "Off"} />
                <Field label="Timer during halt" value="Paused" />
                <Field label="Currency" value={active.currency} />
                <Field label="Created by" value={active.created_by_name || undefined} />
              </dl>
            ) : (
              <EmptyState
                icon={<Clock size={20} />}
                title={loading ? "Loading…" : "No time-based version is live yet"}
                description={
                  loading
                    ? undefined
                    : versions.some((v) => v.status === "DRAFT")
                      ? "New bookings still use legacy pricing. Make a draft live from the list below."
                      : "New bookings still use legacy pricing. Create a version (₹60/hour, ₹1/min pickup) and make it live."
                }
                action={
                  !loading && canCreate && !versions.length ? (
                    <Button type="primary" icon={<Plus size={15} />} onClick={() => setDrawer({ open: true })}>
                      Create first version
                    </Button>
                  ) : undefined
                }
              />
            )}
          </SectionCard>

          <SectionCard className="xl:col-span-2" title="Fare calculator" description={active ? `Uses live v${active.version}` : "Available once a version is live"}>
            {active ? (
              <FareCalculator configId={active.id} dayHaltEnabled={active.day_halt_enabled} />
            ) : (
              <p className="m-0 text-[12.5px] text-gray-400">Open a draft to try its rates before making it live.</p>
            )}
          </SectionCard>
        </div>

        {/* All versions */}
        <SectionCard
          title="Pricing versions"
          description="A live version can't be edited. To change pricing, create a new version and make it live. Every ride keeps the version it was booked with."
          bodyClassName="p-0"
        >
          <Table
            className="vd-table"
            columns={columns}
            dataSource={versions}
            rowKey="id"
            loading={loading}
            size="middle"
            pagination={false}
            scroll={{ x: 1200 }}
            locale={{ emptyText: <EmptyState title="No versions yet" description="Create the first time-based pricing version." /> }}
          />
        </SectionCard>

        {/* Change log */}
        <SectionCard
          title={
            <span className="flex items-center gap-2">
              <History size={15} /> Change history
            </span>
          }
          action={
            <Button size="small" type="text" onClick={() => setShowHistory((s) => !s)}>
              {showHistory ? "Hide" : `Show (${history.length})`}
            </Button>
          }
          bodyClassName={showHistory ? "p-0" : "hidden"}
        >
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
            {history.length === 0 && <li className="px-4 py-3 text-[12.5px] text-gray-400">No changes yet.</li>}
            {history.map((h) => {
              const v = versions.find((x) => x.id === h.config_id);
              return (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[12.5px]">
                  <span className="text-gray-800 dark:text-gray-200">
                    <b>{AUDIT_LABEL[h.action] ?? h.action}</b>
                    {v && <span className="text-gray-500"> · v{v.version}</span>}
                  </span>
                  <span className="text-gray-500">
                    {h.actor_name || "—"} · {formatDate(h.created_at)}
                  </span>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      </div>

      <PricingVersionDrawer
        open={drawer.open}
        editing={drawer.editing}
        copyFrom={drawer.copyFrom}
        onClose={() => setDrawer({ open: false })}
        onSaved={() => {
          setDrawer({ open: false });
          load();
        }}
      />
    </div>
  );
};

export default PricingAndFareRules;
