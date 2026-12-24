import React, { useEffect, useRef, useState } from "react";
import { InputNumber, Spin } from "antd";
import { ridePricingApi, type FareBreakdown, type FarePreviewRequest } from "../../api/ridePricingApi";
import { rupees } from "./ridePricingUtils";

interface Props {
  /** Price a saved version... */
  configId?: string;
  /** ...or unsaved rates straight from the draft form. */
  rates?: FarePreviewRequest["rates"];
  dayHaltEnabled?: boolean;
}

const Row = ({ label, hint, value, strong }: { label: string; hint?: string; value: string; strong?: boolean }) => (
  <div className={`flex items-baseline justify-between gap-3 py-1.5 ${strong ? "border-t border-gray-200 dark:border-gray-700 mt-1 pt-2.5" : ""}`}>
    <div className="min-w-0">
      <p className={`m-0 text-[13px] ${strong ? "font-semibold text-gray-900 dark:text-gray-50" : "text-gray-700 dark:text-gray-300"}`}>{label}</p>
      {hint && <p className="m-0 text-[11px] text-gray-400">{hint}</p>}
    </div>
    <p className={`m-0 tabular-nums ${strong ? "text-[16px] font-bold text-gray-900 dark:text-gray-50" : "text-[13px] font-medium text-gray-900 dark:text-gray-100"}`}>
      {value}
    </p>
  </div>
);

/**
 * Try out a pricing version. The numbers come from the backend engine (POST /ride-pricing/preview),
 * the same one that will price real rides, so the admin panel never carries its own formula.
 */
const FareCalculator: React.FC<Props> = ({ configId, rates, dayHaltEnabled = true }) => {
  const [pickupMin, setPickupMin] = useState<number>(15);
  const [rideMin, setRideMin] = useState<number>(60);
  const [halts, setHalts] = useState<number>(0);
  const [result, setResult] = useState<FareBreakdown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);

  const ratesKey = JSON.stringify(rates ?? null);

  useEffect(() => {
    if (!configId && !rates) return;
    const id = ++reqId.current;
    const t = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await ridePricingApi.preview({
          pickup_seconds: Math.round((pickupMin || 0) * 60),
          ride_seconds: Math.round((rideMin || 0) * 60),
          day_halt_count: halts || 0,
          ...(configId ? { config_id: configId } : { rates }),
        });
        if (id === reqId.current) {
          setResult(res.breakdown);
          setError(null);
        }
      } catch (e) {
        const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
        if (id === reqId.current) setError(msg || "Couldn't calculate. Check the rates.");
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configId, ratesKey, pickupMin, rideMin, halts]);

  const input = (label: string, value: number, set: (v: number) => void, opts: { step: number; suffix: string; max: number }) => (
    <label className="block min-w-0">
      <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">{label}</span>
      <InputNumber
        className="!w-full"
        min={0}
        max={opts.max}
        step={opts.step}
        value={value}
        onChange={(v) => set(Number(v ?? 0))}
        suffix={opts.suffix}
      />
    </label>
  );

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {input("Pickup (estimated)", pickupMin, setPickupMin, { step: 1, suffix: "min", max: 1440 })}
        {input("Active ride", rideMin, setRideMin, { step: 0.5, suffix: "min", max: 86400 })}
        {input("Day halts", halts, setHalts, { step: 1, suffix: "", max: 100 })}
      </div>
      <Spin spinning={loading} size="small">
        <div className="mt-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 px-3 py-2">
          {error ? (
            <p className="m-0 py-2 text-[12.5px] text-rose-600">{error}</p>
          ) : (
            <>
              <Row label="Pickup allowance" hint="Estimated time, locked when the driver accepts" value={result ? rupees(result.pickup_fare_paise) : "—"} />
              <Row label="Ride fare" hint="Exact to the second · normal waiting included" value={result ? rupees(result.ride_fare_paise) : "—"} />
              <Row
                label="Day-halt charges"
                hint={dayHaltEnabled ? "Fixed amount per approved halt" : "Day-halt charging is off"}
                value={result ? rupees(result.day_halt_fare_paise) : "—"}
              />
              <Row label="Total fare" value={result ? rupees(result.total_fare_paise) : "—"} strong />
            </>
          )}
        </div>
      </Spin>
    </div>
  );
};

export default FareCalculator;
