import React, { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import dayjs from "dayjs";
import { Button, Modal, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Archive, ChevronDown, Download, Eye, Pencil, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import {
  fetchPricingFareRules,
  fetchPricingFareRuleById,
  setPage,
  setPageSize,
} from "../../store/slices/pricingFareRulesSlice";
import type { PricingFareRule } from "../../store/slices/pricingFareRulesSlice";
import { useHasPermission } from "../../hooks/usePermission";
import { messageApi } from "../../utilities/antdStaticHolder";
import { Badge } from "../ui";
import PricingPreview from "../DriverPricing/PricingPreview";
import type { UserType, RateCards, TimeSlabs, UserTimeSlots } from "../DriverPricing/DriverTimeSlotsAndPricing";
import { formatDate } from "./ridePricingUtils";

/* ---------- mapping the old rule shape into the old preview component ---------- */

const emptyByType = <T,>(): Record<UserType, T[]> => ({ "normal-driver": [], "premium-driver": [], "elite-driver": [] });
const isType = <T extends object>(m: T, t: string): t is Extract<keyof T, string> => t in m;

const toRateCards = (rule: PricingFareRule): RateCards => {
  const blank = { perHourRate: 0, perKmRate: 0, freeKm: 0, minimumFare: 0 };
  const c: RateCards = { "normal-driver": { ...blank }, "premium-driver": { ...blank }, "elite-driver": { ...blank } };
  (rule.rate_cards ?? []).forEach((x) => {
    if (isType(c, x.driver_types))
      c[x.driver_types] = {
        perHourRate: Number(x.per_hour_rate),
        perKmRate: Number(x.per_km_rate),
        freeKm: Number(x.free_km),
        minimumFare: Number(x.minimum_fare),
      };
  });
  return c;
};

const toTimeSlabs = (rule: PricingFareRule): TimeSlabs => {
  const s = emptyByType<TimeSlabs[UserType][number]>() as TimeSlabs;
  [...(rule.time_slabs ?? [])]
    .sort((a, b) => a.from_hours - b.from_hours)
    .forEach((x, i) => {
      if (isType(s, x.driver_types)) s[x.driver_types].push({ uid: i + 1, fromHours: Number(x.from_hours), perHourRate: Number(x.per_hour_rate) });
    });
  return s;
};

const toTimeSlots = (rule: PricingFareRule): UserTimeSlots => {
  const s = emptyByType<UserTimeSlots[UserType][number]>() as UserTimeSlots;
  (rule.time_slots ?? []).forEach((x, i) => {
    if (isType(s, x.driver_types))
      s[x.driver_types].push({
        id: i + 1,
        day: x.day,
        timeRange: [dayjs(x.from_time, "HH:mm:ss"), dayjs(x.to_time, "HH:mm:ss")],
        perKmRate: Number(x.per_km_rate),
        perHourRate: Number(x.per_hour_rate),
      } as UserTimeSlots[UserType][number]);
  });
  return s;
};

const pct = (v: number | string) => `${Number(v || 0).toFixed(0)}%`;

interface Props {
  /** True while the old pricing is still what new bookings are charged. */
  enabled: boolean;
  /** When it was last switched on/off. */
  switchedAt?: string | null;
  ruleCount?: number | null;
  loading?: boolean;
}

/**
 * The old distance-based pricing (region rules with per-km rates, slabs, night %).
 * Never deleted. While it is off it stays editable, so it can be prepared before switching back.
 */
const LegacyPricingSection: React.FC<Props> = ({ enabled, switchedAt, ruleCount, loading }) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const canCreate = useHasPermission("pricing", "create");
  const canUpdate = useHasPermission("pricing", "update");
  const { fareRules, isLoading, total, currentPage, pageSize } = useAppSelector((s) => s.pricingFareRules);

  const [open, setOpen] = useState(false);
  const [previewRule, setPreviewRule] = useState<PricingFareRule | null>(null);

  // While the old pricing is live, keep it expanded as before; once switched off, tuck it away.
  useEffect(() => {
    if (!loading) setOpen(enabled);
  }, [enabled, loading]);

  useEffect(() => {
    if (!open) return;
    dispatch(fetchPricingFareRules({ page: currentPage, limit: pageSize, include_time_slots: true }));
  }, [dispatch, open, currentPage, pageSize]);

  const handleView = async (record: PricingFareRule) => {
    try {
      setPreviewRule((await dispatch(fetchPricingFareRuleById(record.id)).unwrap()) as PricingFareRule);
    } catch {
      setPreviewRule(record);
    }
  };

  const exportRows = () =>
    fareRules.map((r) => ({
      Country: "India",
      State: r.state_name || "-",
      District: r.district_name || "All",
      Area: r.area_name || "All",
      "Hotspot Name": r.hotspot_name || "-",
      "Is Hotspot": r.is_hotspot ? "Yes" : "No",
      "One-way Return %": pct(r.one_way_return_pct),
      "Night %": pct(r.night_charge_pct),
    }));

  const exportExcel = () => {
    if (!fareRules.length) return void messageApi.warning("No data to export");
    const rows = exportRows();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = Object.keys(rows[0] || {}).map(() => ({ wch: 15 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Legacy Pricing Rules");
    XLSX.writeFile(wb, `Legacy_Pricing_Rules_${dayjs().format("YYYYMMDD")}.xlsx`);
  };

  const exportCSV = () => {
    if (!fareRules.length) return void messageApi.warning("No data to export");
    const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(exportRows()));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `Legacy_Pricing_Rules_${dayjs().format("YYYYMMDD")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: ColumnsType<PricingFareRule> = [
    { title: "State", key: "state", width: 120, render: (_, r) => r.state_name || "—" },
    { title: "District", key: "district", width: 150, ellipsis: true, render: (_, r) => r.district_name || "All" },
    { title: "Area", dataIndex: "area_name", width: 150, ellipsis: true, render: (t) => t || "All" },
    { title: "Hotspot", dataIndex: "hotspot_name", width: 150, ellipsis: true, render: (t) => t || "—" },
    {
      title: "Is hotspot",
      dataIndex: "is_hotspot",
      width: 100,
      align: "center",
      render: (v: boolean) => <Tag color={v ? "blue" : "default"}>{v ? "Yes" : "No"}</Tag>,
    },
    { title: "One-way return", dataIndex: "one_way_return_pct", width: 120, align: "right", render: pct },
    { title: "Night %", dataIndex: "night_charge_pct", width: 90, align: "right", render: pct },
    {
      title: "",
      key: "actions",
      width: 150,
      fixed: "right",
      render: (_, r) => (
        <div className="flex items-center gap-1">
          <Button type="text" size="small" icon={<Eye size={14} />} onClick={() => handleView(r)}>
            View
          </Button>
          {canUpdate && (
            <Button type="text" size="small" icon={<Pencil size={14} />} onClick={() => navigate(`/PricingAndFareRules/pricing/${r.id}`)}>
              Edit
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className={`vd-card overflow-hidden ${enabled ? "" : "bg-gray-50/60 dark:bg-gray-900/40"}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex flex-wrap items-center gap-3 px-4 py-3 text-left bg-transparent border-0 cursor-pointer"
      >
        <div className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-500 flex items-center justify-center shrink-0">
          <Archive size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="!m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Legacy pricing (distance-based)</h3>
            {loading ? null : enabled ? (
              <Badge tone="amber" dot>
                Live — used for new bookings
              </Badge>
            ) : (
              <Badge tone="red" dot>
                Off · kept
              </Badge>
            )}
          </div>
          <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
            {enabled
              ? "Region rules with per-km rates, hourly slabs and night %. Used for new bookings right now."
              : `Off since ${formatDate(switchedAt)}. Not used for new bookings; kept and editable so you can switch back later.`}
            {ruleCount != null && ` · ${ruleCount} rule${ruleCount === 1 ? "" : "s"}`}
          </p>
        </div>
        <ChevronDown size={18} className={`text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="border-t border-gray-100 dark:border-gray-800">
          <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-2.5">
            {!enabled && (
              <span className="text-[12px] text-gray-500 mr-auto">Off: changes here apply only after you switch back to the old pricing.</span>
            )}
            {canCreate && (
              <Button size="small" icon={<Plus size={14} />} onClick={() => navigate("/PricingAndFareRules/pricing")}>
                Add rule
              </Button>
            )}
            <Button size="small" icon={<Download size={14} />} onClick={exportCSV}>
              CSV
            </Button>
            <Button size="small" icon={<Download size={14} />} onClick={exportExcel}>
              Excel
            </Button>
          </div>
          <Table
            className="vd-table"
            columns={columns}
            dataSource={fareRules}
            loading={isLoading}
            rowKey="id"
            size="small"
            scroll={{ x: 1000 }}
            pagination={{
              current: currentPage,
              pageSize,
              total,
              showSizeChanger: true,
              pageSizeOptions: ["10", "20", "50"],
              showTotal: (t, [a, b]) => `${a}-${b} of ${t}`,
            }}
            onChange={(p) => {
              if (p.current && p.current !== currentPage) dispatch(setPage(p.current));
              if (p.pageSize && p.pageSize !== pageSize) dispatch(setPageSize(p.pageSize));
            }}
          />
        </div>
      )}

      <Modal title="Legacy pricing rule" open={!!previewRule} onCancel={() => setPreviewRule(null)} footer={null} width={800}>
        {previewRule && (
          <div className="max-h-[70vh] overflow-y-auto">
            <PricingPreview
              country={previewRule.country_name || ""}
              state={previewRule.state_name || ""}
              district={previewRule.district_name || ""}
              area={previewRule.area_name || ""}
              pincode={previewRule.pincode || ""}
              oneWayReturnPct={Number(previewRule.one_way_return_pct) || 0}
              nightChargePct={Number(previewRule.night_charge_pct) || 0}
              nightStart={dayjs(previewRule.night_start || "22:00:00", "HH:mm:ss")}
              nightEnd={dayjs(previewRule.night_end || "06:00:00", "HH:mm:ss")}
              outstationAllowancePerDay={Number(previewRule.outstation_allowance_per_day) || 0}
              hotspotEnabled={previewRule.is_hotspot}
              hotspotId={previewRule.hotspot_id || ""}
              multiplier={Number(previewRule.multiplier || 1)}
              rateCards={toRateCards(previewRule)}
              timeSlabs={toTimeSlabs(previewRule)}
              timeSlots={toTimeSlots(previewRule)}
            />
          </div>
        )}
      </Modal>
    </section>
  );
};

export default LegacyPricingSection;
