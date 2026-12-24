import React, { useEffect, useMemo, useState } from "react";
import { Button, Modal, Select } from "antd";
import { Mail, Send } from "lucide-react";
import dayjs from "dayjs";
import axiosIns from "../../api/axios";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { fetchCustomers } from "../../store/slices/customerSlice";
import type { Coupon } from "../../store/slices/couponSlice";
import { useHasPermission } from "../../hooks/usePermission";
import { messageApi } from "../../utilities/antdStaticHolder";
import { Badge } from "../ui";
import { NOTIFY_META, discountLabel } from "./couponUtils";

interface Props {
  open: boolean;
  coupon: Coupon | null;
  onClose: () => void;
  onSent: () => void;
}

type Target = "ALL" | "TOP_RIDE" | "LOW_RIDE" | "SPECIFIC";

// Thresholds come from system_config on the rider API; these are its defaults.
const TARGETS: { key: Target; title: string; text: string }[] = [
  { key: "ALL", title: "All riders", text: "Every active rider with an email" },
  { key: "TOP_RIDE", title: "Frequent riders", text: "10 or more trips (default)" },
  { key: "LOW_RIDE", title: "New or rare riders", text: "Fewer than 2 trips (default)" },
  { key: "SPECIFIC", title: "Pick riders", text: "Only the riders you choose" },
];

const NotifyModal: React.FC<Props> = ({ open, coupon, onClose, onSent }) => {
  const dispatch = useAppDispatch();
  const { customers, loading: customersLoading } = useAppSelector((s) => s.customers);
  const canReadRiders = useHasPermission("customers", "read");
  const [target, setTarget] = useState<Target>("ALL");
  const [ids, setIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setTarget("ALL");
      setIds([]);
    }
  }, [open]);

  useEffect(() => {
    if (open && target === "SPECIFIC" && canReadRiders && !customers.length) dispatch(fetchCustomers());
  }, [open, target, canReadRiders, customers.length, dispatch]);

  const options = useMemo(
    () =>
      customers
        .filter((c) => !!c.email)
        .map((c) => ({ value: c.id, label: `${c.full_name || "Unnamed rider"}${c.phone_number ? ` · ${c.phone_number}` : ""}`, search: `${c.full_name} ${c.phone_number} ${c.email}`.toLowerCase() })),
    [customers],
  );

  if (!coupon) return null;
  const last = coupon.notify_status && coupon.notify_status !== "NONE" ? NOTIFY_META[coupon.notify_status] : null;
  const running = coupon.notify_status === "PENDING" || coupon.notify_status === "PROCESSING";

  const send = async () => {
    if (target === "SPECIFIC" && !ids.length) {
      messageApi.warning("Pick at least one rider");
      return;
    }
    setSending(true);
    try {
      await axiosIns.post(`/api/coupons/notify/${coupon.id}`, { target, userIds: target === "SPECIFIC" ? ids : [] });
      messageApi.success(`Email for ${coupon.code} queued`);
      onSent();
      onClose();
    } catch {
      // the global API error toast explains what went wrong
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={520}
      className="vd-modal"
      title={
        <span className="flex items-center gap-2">
          <Mail size={16} className="text-gray-400" />
          Email riders about {coupon.code}
        </span>
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" icon={<Send size={14} />} loading={sending} onClick={send} disabled={running}>
            Send email
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] text-gray-600 dark:text-gray-300">
          Sends an email about <span className="font-semibold text-gray-900 dark:text-white">{discountLabel(coupon)}</span>. Riders without an email address are skipped, and nobody gets the same coupon email twice.
        </p>

        {last && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-[12px] text-gray-600 dark:bg-white/5 dark:text-gray-300">
            <Badge tone={last.tone} dot>
              {last.label}
            </Badge>
            {Number(coupon.notify_count) > 0 && <span>{Number(coupon.notify_count).toLocaleString("en-IN")} sent</span>}
            {coupon.notify_sent_at && <span className="text-gray-400">· {dayjs(coupon.notify_sent_at).format("D MMM, h:mm A")}</span>}
            {running && <span className="w-full text-amber-700 dark:text-amber-300">Wait for this email to finish before sending another.</span>}
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          {TARGETS.map((t) => {
            const on = target === t.key;
            const disabled = t.key === "SPECIFIC" && !canReadRiders;
            return (
              <button
                key={t.key}
                type="button"
                disabled={disabled}
                onClick={() => setTarget(t.key)}
                className={`rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  on ? "border-brand-500 bg-brand-50/60 dark:border-brand-400 dark:bg-brand-500/10" : "border-gray-200 hover:border-gray-300 dark:border-gray-700"
                }`}
              >
                <p className={`text-[13px] font-semibold ${on ? "text-brand-700 dark:text-brand-200" : "text-gray-900 dark:text-white"}`}>{t.title}</p>
                <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">{disabled ? "Needs access to riders" : t.text}</p>
              </button>
            );
          })}
        </div>

        {target === "SPECIFIC" && (
          <Select
            mode="multiple"
            className="w-full"
            placeholder="Search riders by name, phone or email"
            loading={customersLoading}
            value={ids}
            onChange={setIds}
            options={options}
            filterOption={(input, opt) => !!opt?.search.includes(input.toLowerCase())}
            maxTagCount="responsive"
            notFoundContent={customersLoading ? "Loading riders…" : "No riders with an email found"}
          />
        )}
      </div>
    </Modal>
  );
};

export default NotifyModal;
