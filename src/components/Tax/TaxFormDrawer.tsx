import React, { useEffect, useMemo } from "react";
import { Button, Drawer, Form, Input, InputNumber, Select, Switch } from "antd";
import { AlertTriangle, Percent, X } from "lucide-react";
import dayjs from "dayjs";
import type { Tax, TaxPayload, TaxType } from "../../store/slices/taxSlice";
import { useHasPermission } from "../../hooks/usePermission";
import { useAppSelector } from "../../store/hooks";
import { Badge } from "../ui";
import { KIND_META, TAX_NAMES, gstConflict, kindOf } from "./taxUtils";

// ── Constants (unchanged rules) ───────────────────────────────────────────────

const INDIAN_TAXES = Object.entries(TAX_NAMES).map(([value, name]) => ({ value, label: `${value} — ${name}` }));

const TAX_TYPE_MAP: Record<string, TaxType> = {
  GST: "COMPOSITE",
  CGST: "CENTRAL",
  IGST: "CENTRAL",
  TDS: "CENTRAL",
  TCS: "CENTRAL",
  SURCHARGE: "CENTRAL",
  SGST: "STATE",
  VAT: "STATE",
  PT: "STATE",
  UTGST: "UNION_TERRITORY",
};

const TYPE_LABEL: Record<TaxType, string> = { CENTRAL: "Central", STATE: "State", UNION_TERRITORY: "Union territory", COMPOSITE: "Composite" };

function generateTaxCode(selectedTax: string, percentage: number | undefined): string {
  if (!selectedTax || percentage == null || percentage <= 0) return "";
  return `${selectedTax}_${String(percentage).replace(".", "_")}`;
}

function generateTaxName(selectedTax: string, percentage: number | undefined): string {
  if (!selectedTax || percentage == null || percentage <= 0) return "";
  return `${selectedTax} – ${percentage}%`;
}

interface TaxFormDrawerProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (values: TaxPayload) => void;
  initialValues?: Tax | null;
  loading?: boolean;
  /** All taxes, to warn about duplicate codes and clashing GST options. */
  allTaxes?: Tax[];
}

const Label = ({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) => (
  <span className="flex w-full items-baseline justify-between gap-2 text-xs font-medium text-gray-700 dark:text-gray-300">
    {children}
    {hint && <span className="text-[11px] font-normal text-gray-400">{hint}</span>}
  </span>
);

const TaxFormDrawer: React.FC<TaxFormDrawerProps> = ({ visible, onClose, onSubmit, initialValues, loading, allTaxes = [] }) => {
  const canCreateTax = useHasPermission("taxes", "create");
  const canUpdateTax = useHasPermission("taxes", "update");
  const { role } = useAppSelector((state) => state.auth);
  const isSuperAdmin = role === "super_admin";
  const isAllowed = isSuperAdmin || (initialValues ? canUpdateTax : canCreateTax);

  const [form] = Form.useForm<TaxPayload>();
  const watchedIndianTax: string = Form.useWatch("indian_tax", form);
  const watchedPercentage: number = Form.useWatch("percentage", form);
  const watchedActive: boolean = Form.useWatch("is_active", form);

  useEffect(() => {
    if (visible) {
      if (initialValues) {
        form.setFieldsValue({
          indian_tax: initialValues.indian_tax,
          tax_name: initialValues.tax_name,
          tax_code: initialValues.tax_code,
          tax_type: initialValues.tax_type,
          percentage: initialValues.percentage,
          description: initialValues.description,
          is_active: initialValues.is_active,
          is_default: initialValues.is_default,
        });
      } else {
        form.resetFields();
        form.setFieldsValue({ is_active: true, is_default: false });
      }
    }
  }, [visible, initialValues, form]);

  useEffect(() => {
    if (watchedIndianTax) {
      const autoType = TAX_TYPE_MAP[watchedIndianTax];
      if (autoType) form.setFieldValue("tax_type", autoType);
    }
    if (watchedIndianTax && watchedPercentage != null) {
      form.setFieldValue("tax_code", generateTaxCode(watchedIndianTax, watchedPercentage));
      form.setFieldValue("tax_name", generateTaxName(watchedIndianTax, watchedPercentage));
    }
  }, [watchedIndianTax, watchedPercentage, form]);

  const previewCode = generateTaxCode(watchedIndianTax, watchedPercentage);
  const previewName = generateTaxName(watchedIndianTax, watchedPercentage);
  const previewType = watchedIndianTax ? TAX_TYPE_MAP[watchedIndianTax] : null;
  const showPreview = !!previewCode;
  const kind = watchedIndianTax ? kindOf({ indian_tax: watchedIndianTax }) : null;

  const others = useMemo(() => allTaxes.filter((t) => t.id !== initialValues?.id), [allTaxes, initialValues]);
  const duplicate = previewCode ? others.find((t) => t.tax_code === previewCode) : undefined;
  const clash = useMemo(() => {
    if (!watchedIndianTax || !watchedActive || !showPreview) return null;
    const draft = { ...(initialValues || {}), indian_tax: watchedIndianTax, percentage: watchedPercentage, is_active: true } as Tax;
    return gstConflict([...others.filter((t) => t.is_active), draft]);
  }, [watchedIndianTax, watchedActive, watchedPercentage, showPreview, others, initialValues]);

  const title = initialValues ? (isAllowed ? `Edit ${initialValues.tax_name}` : initialValues.tax_name) : "New tax";

  return (
    <Drawer
      placement="right"
      width="min(500px, 100vw)"
      onClose={onClose}
      open={visible}
      closable={false}
      destroyOnHidden
      styles={{ header: { display: "none" }, body: { padding: 0 } }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          <div className="min-w-0">
            <p className="m-0 truncate text-base font-semibold text-gray-900 dark:text-white">{title}</p>
            <p className="m-0 text-xs text-gray-500 dark:text-gray-400">Pick the tax and its rate — the name and code are filled in for you</p>
          </div>
          <Button type="text" icon={<X size={16} />} onClick={onClose} aria-label="Close" />
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto p-5">
          {!isAllowed && (
            <div className="mb-4 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">You can view this tax but your role can't change it.</div>
          )}
          <Form form={form} layout="vertical" onFinish={onSubmit} requiredMark={false} disabled={!isAllowed}>
            <div className="grid grid-cols-[1fr_140px] gap-3">
              <Form.Item name="indian_tax" label={<Label>Tax</Label>} rules={[{ required: true, message: "Choose a tax" }]} className="!mb-3">
                <Select
                  placeholder="Choose…"
                  options={INDIAN_TAXES}
                  showSearch
                  filterOption={(input, option) => (option?.label as string)?.toLowerCase().includes(input.toLowerCase())}
                />
              </Form.Item>
              <Form.Item
                name="percentage"
                label={<Label>Rate</Label>}
                rules={[
                  { required: true, message: "Enter a rate" },
                  { type: "number", min: 0.01, max: 100, message: "0.01 – 100" },
                ]}
                className="!mb-3"
              >
                <InputNumber min={0.01} max={100} step={0.5} precision={2} suffix="%" className="!w-full" placeholder="18" />
              </Form.Item>
            </div>

            {kind && (
              <div className="mb-4 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-[12px] text-gray-600 dark:bg-white/5 dark:text-gray-300">
                <Badge tone={KIND_META[kind].tone}>{KIND_META[kind].label}</Badge>
                Applies to: <span className="font-medium text-gray-900 dark:text-white">{KIND_META[kind].appliesTo}</span>
              </div>
            )}

            {showPreview && (
              <div className="mb-4 grid grid-cols-3 gap-3 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                <div>
                  <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">Name</p>
                  <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-white">{previewName}</p>
                </div>
                <div>
                  <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">Code</p>
                  <p className="m-0 font-mono text-[12px] text-gray-900 dark:text-white">{previewCode}</p>
                </div>
                <div>
                  <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">Type</p>
                  <p className="m-0 text-[13px] text-gray-900 dark:text-white">{previewType ? TYPE_LABEL[previewType] : "—"}</p>
                </div>
              </div>
            )}

            {duplicate && (
              <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[12px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle size={14} className="mt-px shrink-0" />
                {duplicate.tax_name} already uses the code {duplicate.tax_code}.
              </div>
            )}
            {clash && (
              <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[12px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle size={14} className="mt-px shrink-0" />
                <span>If you turn this on: {clash}</span>
              </div>
            )}

            {/* Auto-filled fields the API needs */}
            <Form.Item name="tax_name" hidden rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="tax_code" hidden rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="tax_type" hidden rules={[{ required: true }]}>
              <Input />
            </Form.Item>

            <Form.Item name="description" label={<Label hint="for admins">Note</Label>} className="!mb-4">
              <Input.TextArea rows={2} maxLength={500} showCount placeholder="e.g. GST notification number, or why this rate applies" />
            </Form.Item>

            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-700">
                <div>
                  <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-white">On</p>
                  <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">Only taxes that are on are added to fares or payouts</p>
                </div>
                <Form.Item name="is_active" valuePropName="checked" className="!m-0">
                  <Switch />
                </Form.Item>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-700">
                <div>
                  <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-white">Mark as default</p>
                  <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">A label for the standard rate — it doesn't change how fares are taxed</p>
                </div>
                <Form.Item name="is_default" valuePropName="checked" className="!m-0">
                  <Switch />
                </Form.Item>
              </div>
            </div>
          </Form>

          {initialValues && (
            <p className="mt-4 text-[11px] text-gray-400">
              Created {dayjs(initialValues.created_at).format("D MMM YYYY, h:mm A")} · Updated {dayjs(initialValues.updated_at).format("D MMM YYYY, h:mm A")}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
          <Button onClick={onClose}>{isAllowed ? "Cancel" : "Close"}</Button>
          {isAllowed && (
            <Button type="primary" icon={<Percent size={14} />} onClick={() => form.submit()} loading={loading} disabled={!showPreview || !!duplicate}>
              {initialValues ? "Save changes" : "Create tax"}
            </Button>
          )}
        </div>
      </div>
    </Drawer>
  );
};

export default TaxFormDrawer;
