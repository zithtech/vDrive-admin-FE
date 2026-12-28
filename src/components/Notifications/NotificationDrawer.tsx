import React, { useEffect } from "react";
import dayjs from "dayjs";
import { Button, Drawer, Form, Input, Select } from "antd";
import { Bell, Lock, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { useHasPermission } from "../../hooks/usePermission";
import { fetchCoupons } from "../../store/slices/couponSlice";
import { fetchPromos } from "../../store/slices/promoSlice";
import { fetchCustomers } from "../../store/slices/customerSlice";
import { fetchDrivers } from "../../store/slices/driverSlice";
import type { Notification } from "../../store/slices/notificationSlice";
import PushPreview from "./PushPreview";
import AudiencePicker from "./AudiencePicker";
import { BODY_MAX, TITLE_MAX, who, type Audience, type PersonOption, type Target } from "./notificationUtils";

export interface ComposerValues {
  title: string;
  body: string;
  target_audience: Audience;
  specific_user_id?: string[] | null;
  attached_offer?: string | number | null;
  coupon_code?: string | null;
  promo_code?: string | null;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onSubmit: (values: ComposerValues) => void;
  /** Existing notification to edit; or a draft (no id) to prefill, e.g. a duplicate. */
  initialValues?: Partial<Notification> | null;
  defaultTarget?: Target;
  loading?: boolean;
}

type Offer = { id: string | number; code: string; disabled: boolean; note?: string };

const Counter = ({ value, max }: { value?: string; max: number }) => {
  const n = value?.length || 0;
  return <span className={`text-[11.5px] tabular-nums ${n > max ? "text-rose-600" : n > max * 0.85 ? "text-amber-600" : "text-gray-400"}`}>{n}/{max}</span>;
};

const NotificationDrawer: React.FC<Props> = ({ visible, onClose, onSubmit, initialValues, defaultTarget = "CUSTOMER", loading }) => {
  const dispatch = useAppDispatch();
  const [form] = Form.useForm<ComposerValues>();
  const { coupons } = useAppSelector((s) => s.coupon);
  const { promos } = useAppSelector((s) => s.promo);
  const { customers } = useAppSelector((s) => s.customers);
  const { drivers } = useAppSelector((s) => s.drivers);
  const role = useAppSelector((s) => s.auth.role);
  const isSuperAdmin = role === "super_admin";
  const canCreate = useHasPermission("notifications", "create");
  const canUpdate = useHasPermission("notifications", "update");
  const hasCouponsRead = useHasPermission("coupons", "read");
  const hasPromosRead = useHasPermission("promos", "read");
  const hasCustomersRead = useHasPermission("customers", "read");
  const hasDriversRead = useHasPermission("drivers", "read");

  const editing = !!initialValues?.id;
  const isAllowed = isSuperAdmin || (editing ? canUpdate : canCreate);
  const isCustomer = defaultTarget === "CUSTOMER";

  const title = Form.useWatch("title", form);
  const body = Form.useWatch("body", form);
  const audience = Form.useWatch("target_audience", form);
  const offerId = Form.useWatch("attached_offer", form);

  // Load what the form needs, only when it opens / needs it.
  useEffect(() => {
    if (!visible) return;
    if (isCustomer && !coupons.length && (isSuperAdmin || hasCouponsRead)) dispatch(fetchCoupons());
    if (!isCustomer && !promos.length && (isSuperAdmin || hasPromosRead)) dispatch(fetchPromos());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, isCustomer]);

  useEffect(() => {
    if (!visible || audience !== "SPECIFIC") return;
    if (isCustomer && !customers.length && (isSuperAdmin || hasCustomersRead)) dispatch(fetchCustomers());
    if (!isCustomer && !drivers.length && (isSuperAdmin || hasDriversRead)) dispatch(fetchDrivers());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, audience, isCustomer]);

  useEffect(() => {
    if (!visible) return;
    if (initialValues) {
      let attached = (initialValues as { attached_offer?: string | null }).attached_offer ?? null;
      if (!attached && initialValues.coupon_code) attached = coupons.find((c) => c.code === initialValues.coupon_code)?.id ?? null;
      if (!attached && initialValues.promo_code) attached = (promos.find((p) => p.code === initialValues.promo_code)?.id as unknown as string) ?? null;
      form.setFieldsValue({
        title: initialValues.title,
        body: initialValues.body,
        target_audience: initialValues.target_audience || "ALL",
        specific_user_id: initialValues.specific_user_id || [],
        attached_offer: attached,
        coupon_code: initialValues.coupon_code ?? null,
        promo_code: initialValues.promo_code ?? null,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ target_audience: "ALL", specific_user_id: [] });
    }
  }, [visible, initialValues, form, coupons, promos]);

  const offers: Offer[] = isCustomer
    ? coupons.map((c) => {
        const expired = !!c.valid_until && dayjs(c.valid_until).isBefore(dayjs());
        return { id: c.id, code: c.code, disabled: !c.is_active || expired, note: !c.is_active ? "Off" : expired ? "Expired" : undefined };
      })
    : promos.map((p) => {
        const expired = !!p.expiry_date && dayjs(p.expiry_date).isBefore(dayjs());
        return { id: p.id, code: p.code, disabled: !p.is_active || expired, note: !p.is_active ? "Off" : expired ? "Expired" : undefined };
      });

  const onOfferChange = (id: string | number | null) => {
    const o = offers.find((x) => x.id === id);
    form.setFieldsValue(isCustomer ? { coupon_code: o?.code ?? null, promo_code: null } : { promo_code: o?.code ?? null, coupon_code: null });
  };

  const people = (isCustomer ? customers : drivers) as unknown as PersonOption[];
  const offerCode = offers.find((o) => o.id === offerId)?.code ?? null;

  return (
    <Drawer
      open={visible}
      onClose={onClose}
      placement="right"
      width="min(920px, 100vw)"
      closable={false}
      destroyOnClose
      styles={{ header: { display: "none" }, body: { padding: 0 } }}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-gray-500 dark:text-gray-400">{isAllowed ? "Saving doesn't send it — use Send from the list when you're ready." : ""}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>{isAllowed ? "Cancel" : "Close"}</Button>
            {isAllowed && (
              <Button type="primary" loading={loading} onClick={() => form.submit()}>
                {editing ? "Save changes" : "Save notification"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="h-full flex flex-col">
        <header className="shrink-0 flex items-start gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-800">
          <span className="w-9 h-9 rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Bell size={17} />
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="m-0 text-[16px] font-semibold text-gray-900 dark:text-gray-50">
              {editing ? (isAllowed ? "Edit notification" : "Notification") : "New notification"}
            </h2>
            <p className="m-0 text-[12.5px] text-gray-500 dark:text-gray-400">Push message to {who(defaultTarget)}</p>
          </div>
          <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 p-5">
            <Form form={form} layout="vertical" requiredMark={false} disabled={!isAllowed} onFinish={onSubmit} className="min-w-0">
              {!isAllowed && (
                <p className="m-0 mb-4 flex items-center gap-2 rounded-lg bg-gray-50 dark:bg-white/[0.03] px-3 py-2 text-[12.5px] text-gray-600 dark:text-gray-300">
                  <Lock size={13} /> You can view this notification but not change it.
                </p>
              )}
              <Form.Item name="coupon_code" hidden>
                <Input />
              </Form.Item>
              <Form.Item name="promo_code" hidden>
                <Input />
              </Form.Item>

              <h3 className="m-0 mb-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Message</h3>
              <Form.Item
                name="title"
                label={
                  <span className="flex w-full justify-between gap-2">
                    Title <Counter value={title} max={TITLE_MAX} />
                  </span>
                }
                rules={[
                  { required: true, whitespace: true, message: "Add a title" },
                  { max: TITLE_MAX, message: `Keep it under ${TITLE_MAX} characters` },
                ]}
                className="[&_.ant-form-item-label>label]:w-full"
              >
                <Input placeholder="e.g. Weekend rides, 20% off" maxLength={TITLE_MAX + 20} />
              </Form.Item>
              <Form.Item
                name="body"
                label={
                  <span className="flex w-full justify-between gap-2">
                    Message <Counter value={body} max={BODY_MAX} />
                  </span>
                }
                rules={[
                  { required: true, whitespace: true, message: "Write the message" },
                  { max: BODY_MAX, message: `Keep it under ${BODY_MAX} characters` },
                ]}
                className="[&_.ant-form-item-label>label]:w-full"
              >
                <Input.TextArea rows={4} placeholder="What should they know? One clear action works best." maxLength={BODY_MAX + 60} />
              </Form.Item>

              <h3 className="m-0 mb-2 mt-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Who gets it</h3>
              <Form.Item name="target_audience" rules={[{ required: true }]} className="!mb-3">
                <AudiencePicker target={defaultTarget} disabled={!isAllowed} />
              </Form.Item>
              {audience === "SPECIFIC" && (
                <Form.Item
                  name="specific_user_id"
                  label={`Choose ${who(defaultTarget)}`}
                  rules={[{ required: true, type: "array", min: 1, message: `Pick at least one ${who(defaultTarget, false)}` }]}
                >
                  <Select
                    mode="multiple"
                    showSearch
                    placeholder="Search by name or phone"
                    optionFilterProp="label"
                    maxTagCount="responsive"
                    loading={!people.length}
                    options={people.map((p) => ({ value: p.id, label: `${p.full_name || p.name || "Unnamed"}${p.phone_number ? ` · ${p.phone_number}` : ""}` }))}
                  />
                </Form.Item>
              )}

              <h3 className="m-0 mb-2 mt-2 text-[13px] font-semibold text-gray-900 dark:text-gray-50">
                Attach a {isCustomer ? "coupon" : "promo"} <span className="font-normal text-gray-400">(optional)</span>
              </h3>
              <Form.Item name="attached_offer" extra={`Tapping the notification opens this ${isCustomer ? "coupon" : "promo"}.`}>
                <Select
                  allowClear
                  showSearch
                  placeholder={`No ${isCustomer ? "coupon" : "promo"}`}
                  optionFilterProp="label"
                  onChange={onOfferChange}
                  options={offers.map((o) => ({
                    value: o.id,
                    label: o.code,
                    disabled: o.disabled,
                  }))}
                  optionRender={(opt) => {
                    const o = offers.find((x) => x.id === opt.value);
                    return (
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[12.5px]">{o?.code}</span>
                        {o?.note && <span className="text-[11px] text-gray-400">{o.note}</span>}
                      </span>
                    );
                  }}
                />
              </Form.Item>
            </Form>

            <aside className="lg:sticky lg:top-0 self-start">
              <p className="m-0 mb-2 text-[12px] font-medium text-gray-500 dark:text-gray-400">How it looks</p>
              <PushPreview title={title} body={body} offer={offerCode} />
            </aside>
          </div>
        </div>
      </div>
    </Drawer>
  );
};

export default NotificationDrawer;
