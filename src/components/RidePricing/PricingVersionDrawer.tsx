import React, { useEffect, useState } from "react";
import { Alert, Button, Drawer, Form, Input, InputNumber, Switch } from "antd";
import { ridePricingApi, type RidePricingConfig, type RidePricingInput } from "../../api/ridePricingApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import FareCalculator from "./FareCalculator";
import { toPaise, toRupees } from "./ridePricingUtils";

interface Props {
  open: boolean;
  /** Draft being edited. */
  editing?: RidePricingConfig | null;
  /** Version to copy values from when starting a new draft (usually the live one). */
  copyFrom?: RidePricingConfig | null;
  onClose: () => void;
  onSaved: (c: RidePricingConfig) => void;
}

interface FormValues {
  name: string;
  hourly_rate: number;
  pickup_rate: number;
  day_halt_enabled: boolean;
  day_halt_amount: number;
  notes?: string;
}

// Confirmed T2Drive defaults: ₹60/hour, ₹1/min pickup. Day-halt amount has no default — admin sets it.
const DEFAULTS: FormValues = { name: "Time-based pricing", hourly_rate: 60, pickup_rate: 1, day_halt_enabled: true, day_halt_amount: 0 };

const fromConfig = (c: RidePricingConfig): FormValues => ({
  name: c.name,
  hourly_rate: toRupees(c.hourly_rate_paise),
  pickup_rate: toRupees(c.pickup_rate_paise_per_min),
  day_halt_enabled: c.day_halt_enabled,
  day_halt_amount: toRupees(c.day_halt_amount_paise),
  notes: c.notes ?? "",
});

const toInput = (v: FormValues): RidePricingInput => ({
  name: v.name.trim(),
  hourly_rate_paise: toPaise(v.hourly_rate),
  pickup_rate_paise_per_min: toPaise(v.pickup_rate),
  day_halt_enabled: v.day_halt_enabled,
  day_halt_amount_paise: toPaise(v.day_halt_amount || 0),
  notes: v.notes?.trim() || null,
});

const PricingVersionDrawer: React.FC<Props> = ({ open, editing, copyFrom, onClose, onSaved }) => {
  const [form] = Form.useForm<FormValues>();
  const [saving, setSaving] = useState(false);
  const values = Form.useWatch([], form) as FormValues | undefined;

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (editing) form.setFieldsValue(fromConfig(editing));
    else if (copyFrom) form.setFieldsValue({ ...fromConfig(copyFrom), name: copyFrom.name, notes: "" });
    else form.setFieldsValue(DEFAULTS);
  }, [open, editing, copyFrom, form]);

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const body = toInput(v);
      const saved = editing ? await ridePricingApi.update(editing.id, body) : await ridePricingApi.create(body);
      messageApi.success(editing ? `Draft v${saved.version} saved` : `Draft v${saved.version} created. Make it live when ready.`);
      onSaved(saved);
    } catch {
      // axios interceptor already shows the error
    } finally {
      setSaving(false);
    }
  };

  const hourly = Number(values?.hourly_rate || 0);
  const haltOn = values?.day_halt_enabled ?? true;
  const previewRates =
    values && hourly > 0
      ? {
          hourly_rate_paise: toPaise(hourly),
          pickup_rate_paise_per_min: toPaise(values.pickup_rate),
          day_halt_enabled: haltOn,
          day_halt_amount_paise: toPaise(values.day_halt_amount),
        }
      : undefined;

  return (
    <Drawer
      title={editing ? `Edit draft v${editing.version}` : "New pricing version"}
      open={open}
      onClose={onClose}
      width={520}
      destroyOnHidden
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={saving} onClick={submit}>
            {editing ? "Save draft" : "Save as draft"}
          </Button>
        </div>
      }
    >
      <Alert
        type="info"
        showIcon
        className="!mb-4"
        message="Saved as a draft"
        description="A draft changes nothing for riders or drivers. Once a version is live its rates are locked — to change pricing, create a new version. Rides keep the version they were booked with."
      />
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true, message: "Give this version a name" }]}>
          <Input maxLength={120} placeholder="e.g. Time-based pricing — Jan 2027" />
        </Form.Item>

        <div className="grid grid-cols-2 gap-3">
          <Form.Item
            name="hourly_rate"
            label="Ride rate per hour"
            extra={hourly > 0 ? `= ₹${(hourly / 60).toFixed(4).replace(/\.?0+$/, "")} per minute, charged per second` : undefined}
            rules={[{ required: true, type: "number", min: 0.01, message: "Enter an hourly rate" }]}
          >
            <InputNumber className="!w-full" prefix="₹" min={0} max={100000} precision={2} />
          </Form.Item>
          <Form.Item
            name="pickup_rate"
            label="Pickup allowance per minute"
            extra="Applied to the estimated pickup time"
            rules={[{ required: true, type: "number", min: 0, message: "Enter a pickup rate (0 for none)" }]}
          >
            <InputNumber className="!w-full" prefix="₹" min={0} max={10000} precision={2} />
          </Form.Item>
        </div>

        <div className="rounded-lg border border-gray-200 dark:border-gray-700 px-3 pt-3 mb-4">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div>
              <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100">Day-halt charge</p>
              <p className="m-0 text-[11.5px] text-gray-500">Ride timer pauses during a halt. Each approved halt adds this fixed amount.</p>
            </div>
            <Form.Item name="day_halt_enabled" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
          <Form.Item
            name="day_halt_amount"
            label="Amount per halt"
            rules={[
              {
                validator: (_, v) =>
                  !haltOn || (typeof v === "number" && v > 0) ? Promise.resolve() : Promise.reject(new Error("Set the amount charged per halt")),
              },
            ]}
          >
            <InputNumber className="!w-full" prefix="₹" min={0} max={1000000} precision={2} disabled={!haltOn} />
          </Form.Item>
        </div>

        <Form.Item name="notes" label="Notes (optional)">
          <Input.TextArea rows={2} maxLength={1000} placeholder="Why this version, who approved it…" />
        </Form.Item>
      </Form>

      <div className="mt-2">
        <p className="m-0 mb-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Try it</p>
        {previewRates ? (
          <FareCalculator rates={previewRates} dayHaltEnabled={haltOn} />
        ) : (
          <p className="m-0 text-[12.5px] text-gray-400">Enter an hourly rate to see example fares.</p>
        )}
      </div>
    </Drawer>
  );
};

export default PricingVersionDrawer;
