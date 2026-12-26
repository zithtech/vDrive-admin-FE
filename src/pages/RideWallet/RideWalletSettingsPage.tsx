import React, { useEffect, useMemo, useState } from "react";
import { Button, InputNumber, Select, Spin, Switch, Tag } from "antd";
import { Calculator, RefreshCw, Save, Settings2 } from "lucide-react";
import { rideWalletApi, type RideWalletConfig } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { useHasPermission } from "../../hooks/usePermission";
import { asApiError } from "../../utils/apiError";

const RideWalletSettingsPage: React.FC = () => {
  const canUpdate = useHasPermission("recharge", "update");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cfg, setCfg] = useState<RideWalletConfig>({
    low_balance_threshold: 100,
    min_required_balance: 1,
    default_conversion_multiplier: 10,
    deduction_mode: "PERCENTAGE",
    commission_percentage: 10,
    flat_ride_charge: 0,
    min_ride_charge: 0,
    max_ride_charge: null,
    use_trip_platform_fee: false,
  });

  // Live preview inputs
  const [simTripFare, setSimTripFare] = useState<number>(500);
  const [simPlatformFee, setSimPlatformFee] = useState<number>(1);
  const [simStartBalance, setSimStartBalance] = useState<number>(1000);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const data = await rideWalletApi.getConfig();
      if (data) setCfg(data);
    } catch (caught) {
      const err = asApiError(caught);
      messageApi.error(err?.response?.data?.message || "Failed to load ride wallet config");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const simulatedCharge = useMemo(() => {
    let raw = 0;
    if (cfg.deduction_mode === "FLAT") {
      raw = cfg.flat_ride_charge || 0;
    } else if (cfg.deduction_mode === "PLATFORM_FEE") {
      raw = simPlatformFee || 0;
    } else if (cfg.deduction_mode === "TOTAL_FARE") {
      raw = simTripFare || 0;
    } else {
      if (cfg.use_trip_platform_fee && simPlatformFee > 0) {
        raw = simPlatformFee;
      } else {
        raw = Math.round((simTripFare * (cfg.commission_percentage || 0))) / 100;
      }
    }
    if (simTripFare > 0 && cfg.min_ride_charge > 0) {
      raw = Math.max(raw, cfg.min_ride_charge);
    }
    if (cfg.max_ride_charge !== null && cfg.max_ride_charge > 0) {
      raw = Math.min(raw, cfg.max_ride_charge);
    }
    return Math.max(0, Math.round(raw * 100) / 100);
  }, [cfg, simTripFare, simPlatformFee]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const updated = await rideWalletApi.updateConfig(cfg);
      setCfg(updated);
      messageApi.success("Ride wallet configuration saved to backend system_config");
    } catch (caught) {
      const err = asApiError(caught);
      messageApi.error(err?.response?.data?.message || "Failed to update config");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <Spin />
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-y-auto p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Settings2 className="w-6 h-6 text-indigo-500" />
            Wallet &amp; Post-Ride Deduction Rules
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Server-side thresholds and completed-ride settlement formula stored in PostgreSQL{" "}
            <code>system_config</code>.
          </p>
        </div>

        <div className="flex gap-2">
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchConfig}>
            Reload
          </Button>
          {canUpdate && (
            <Button
              type="primary"
              icon={<Save className="w-4 h-4" />}
              loading={saving}
              onClick={handleSave}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              Save Settings
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          {/* Thresholds Card */}
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <h2 className="font-bold text-base text-slate-800 dark:text-white">
              Driver Eligibility &amp; Balance Thresholds
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Minimum Required Balance (₹)
                </label>
                <InputNumber
                  min={0}
                  precision={2}
                  disabled={!canUpdate}
                  value={cfg.min_required_balance}
                  onChange={(v) => setCfg({ ...cfg, min_required_balance: Number(v ?? 0) })}
                  className="w-full"
                />
                <div className="text-[11px] text-slate-400 mt-1">
                  Required to go online &amp; accept rides
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Low Balance Alert Threshold (₹)
                </label>
                <InputNumber
                  min={0}
                  precision={2}
                  disabled={!canUpdate}
                  value={cfg.low_balance_threshold}
                  onChange={(v) => setCfg({ ...cfg, low_balance_threshold: Number(v ?? 0) })}
                  className="w-full"
                />
                <div className="text-[11px] text-slate-400 mt-1">
                  Triggers dashboard &amp; push low-balance alert
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Default Multiplier (x)
                </label>
                <InputNumber
                  min={1}
                  precision={2}
                  disabled={!canUpdate}
                  value={cfg.default_conversion_multiplier}
                  onChange={(v) =>
                    setCfg({ ...cfg, default_conversion_multiplier: Number(v ?? 10) })
                  }
                  className="w-full"
                />
                <div className="text-[11px] text-slate-400 mt-1">Standard 1:10 ratio = 10x</div>
              </div>
            </div>
          </div>

          {/* Settlement Formula Card */}
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-slate-800 dark:text-white">
                Completed-Ride Settlement Calculation
              </h2>
              <Tag color="green">Executed Only After Ride Completion</Tag>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Deduction Mode
                </label>
                <Select
                  disabled={!canUpdate}
                  value={cfg.deduction_mode}
                  onChange={(val) => setCfg({ ...cfg, deduction_mode: val })}
                  className="w-full"
                  options={[
                    { label: "Percentage of Completed Trip Fare", value: "PERCENTAGE" },
                    { label: "Flat Charge per Completed Ride", value: "FLAT" },
                    { label: "Use Trip platform_fee Column", value: "PLATFORM_FEE" },
                    { label: "Full Trip Total Fare (100%)", value: "TOTAL_FARE" },
                  ]}
                />
              </div>

              {cfg.deduction_mode === "PERCENTAGE" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Ride Charge Percentage (%)
                  </label>
                  <InputNumber
                    min={0}
                    max={100}
                    precision={2}
                    disabled={!canUpdate}
                    value={cfg.commission_percentage}
                    onChange={(v) => setCfg({ ...cfg, commission_percentage: Number(v ?? 0) })}
                    className="w-full"
                  />
                </div>
              )}

              {cfg.deduction_mode === "FLAT" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Flat Charge per Ride (₹)
                  </label>
                  <InputNumber
                    min={0}
                    precision={2}
                    disabled={!canUpdate}
                    value={cfg.flat_ride_charge}
                    onChange={(v) => setCfg({ ...cfg, flat_ride_charge: Number(v ?? 0) })}
                    className="w-full"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Minimum Ride Charge Cap (₹)
                </label>
                <InputNumber
                  min={0}
                  precision={2}
                  disabled={!canUpdate}
                  value={cfg.min_ride_charge}
                  onChange={(v) => setCfg({ ...cfg, min_ride_charge: Number(v ?? 0) })}
                  className="w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Maximum Ride Charge Cap (₹)
                </label>
                <InputNumber
                  min={0}
                  precision={2}
                  placeholder="No cap"
                  disabled={!canUpdate}
                  value={cfg.max_ride_charge}
                  onChange={(v) => setCfg({ ...cfg, max_ride_charge: v !== null ? Number(v) : null })}
                  className="w-full"
                />
              </div>

              <div className="flex items-center justify-between pt-4 px-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Prefer Trip platform_fee if &gt; 0
                </span>
                <Switch
                  disabled={!canUpdate || cfg.deduction_mode !== "PERCENTAGE"}
                  checked={cfg.use_trip_platform_fee}
                  onChange={(checked) => setCfg({ ...cfg, use_trip_platform_fee: checked })}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Live Settlement Simulator */}
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-5 space-y-4 h-fit">
          <h2 className="font-bold text-base text-slate-800 dark:text-white flex items-center gap-2">
            <Calculator className="w-4 h-4 text-indigo-500" />
            Settlement Preview
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Starting Driver Ride Balance (₹)
            </label>
            <InputNumber
              min={0}
              value={simStartBalance}
              onChange={(v) => setSimStartBalance(Number(v ?? 0))}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Completed Trip Total Fare (₹)
            </label>
            <InputNumber
              min={0}
              value={simTripFare}
              onChange={(v) => setSimTripFare(Number(v ?? 0))}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Trip platform_fee Field (₹)
            </label>
            <InputNumber
              min={0}
              value={simPlatformFee}
              onChange={(v) => setSimPlatformFee(Number(v ?? 0))}
              className="w-full"
            />
          </div>

          <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Calculated Ride Deduction</span>
              <span className="font-bold text-rose-600">-₹{simulatedCharge.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Actual Deducted (No Negative Cap)</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                ₹{Math.min(simStartBalance, simulatedCharge).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-base pt-1">
              <span className="font-semibold text-slate-800 dark:text-white">Remaining Balance</span>
              <span className="font-extrabold text-emerald-600">
                ₹{Math.max(0, simStartBalance - simulatedCharge).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RideWalletSettingsPage;
