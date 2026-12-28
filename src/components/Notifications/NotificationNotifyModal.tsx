import React, { useEffect, useState } from "react";
import { Modal, Select } from "antd";
import { AlertTriangle, Send } from "lucide-react";
import dayjs from "dayjs";
import axios from "../../api/axios";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { useHasPermission } from "../../hooks/usePermission";
import { fetchCustomers } from "../../store/slices/customerSlice";
import { fetchDrivers } from "../../store/slices/driverSlice";
import { updateNotification, type Notification } from "../../store/slices/notificationSlice";
import { messageApi } from "../../utilities/antdStaticHolder";
import AudiencePicker from "./AudiencePicker";
import PushPreview from "./PushPreview";
import { AUDIENCES, offerCode, who, type Audience, type PersonOption, type Target } from "./notificationUtils";

interface Props {
  visible: boolean;
  onCancel: () => void;
  onSent?: () => void;
  notificationData: Notification;
  targetType: Target;
}

const NotificationNotifyModal: React.FC<Props> = ({ visible, onCancel, onSent, notificationData, targetType }) => {
  const dispatch = useAppDispatch();
  const { customers, loading: customersLoading } = useAppSelector((s) => s.customers);
  const { drivers, loading: driversLoading } = useAppSelector((s) => s.drivers);
  const role = useAppSelector((s) => s.auth.role);
  const isSuperAdmin = role === "super_admin";
  const canUpdate = useHasPermission("notifications", "update");
  const hasDriversRead = useHasPermission("drivers", "read");
  const hasCustomersRead = useHasPermission("customers", "read");
  const isAllowed = isSuperAdmin || canUpdate;

  const [target, setTarget] = useState<Audience>(notificationData.target_audience || "ALL");
  const [ids, setIds] = useState<string[]>(notificationData.specific_user_id || []);
  const [sending, setSending] = useState(false);

  const isCustomer = targetType === "CUSTOMER";
  const people = (isCustomer ? customers : drivers) as unknown as PersonOption[];
  const peopleLoading = isCustomer ? customersLoading : driversLoading;

  useEffect(() => {
    if (!visible) return;
    setTarget(notificationData.target_audience || "ALL");
    setIds(notificationData.specific_user_id || []);
  }, [visible, notificationData]);

  useEffect(() => {
    if (!visible || target !== "SPECIFIC") return;
    if (!isCustomer && !drivers.length && (isSuperAdmin || hasDriversRead)) dispatch(fetchDrivers());
    if (isCustomer && !customers.length && (isSuperAdmin || hasCustomersRead)) dispatch(fetchCustomers());
  }, [visible, target, isCustomer, drivers.length, customers.length, isSuperAdmin, hasDriversRead, hasCustomersRead, dispatch]);

  const send = async () => {
    setSending(true);
    try {
      await dispatch(
        updateNotification({
          id: notificationData.id,
          notificationData: { target_audience: target, specific_user_id: ids, target_type: targetType },
        }),
      ).unwrap();
      await axios.post("/api/notification-management/dispatch", {
        notificationId: notificationData.id,
        target_audience: target,
        specific_user_id: ids,
        target_type: targetType,
      });
      messageApi?.success(`"${notificationData.title}" is queued — it goes out in the next few minutes`);
      onSent?.();
      onCancel();
    } catch (err) {
      // Global API toast explains the failure.
      console.error("[Notifications] dispatch failed", err);
    } finally {
      setSending(false);
    }
  };

  const recipients =
    target === "SPECIFIC" ? `${ids.length} ${ids.length === 1 ? who(targetType, false) : who(targetType)}` : AUDIENCES.find((a) => a.value === target)?.label(targetType).toLowerCase();
  const sentBefore = notificationData.notify_status === "COMPLETED" && notificationData.notify_sent_at;
  const blocked = target === "SPECIFIC" && ids.length === 0;

  return (
    <Modal
      open={visible}
      onCancel={onCancel}
      onOk={send}
      okText={isAllowed ? `Send to ${recipients}` : undefined}
      cancelText={isAllowed ? "Cancel" : "Close"}
      okButtonProps={{ icon: <Send size={14} />, loading: sending, disabled: blocked, style: isAllowed ? undefined : { display: "none" } }}
      width={760}
      centered
      destroyOnClose
      className="vd-modal"
      title={
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Send size={16} />
          </span>
          <div>
            <p className="m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50">Send notification</p>
            <p className="m-0 text-[12px] font-normal text-gray-500 dark:text-gray-400">Pushes can't be recalled once they go out</p>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-[1fr_250px] gap-5 pt-2">
        <div className="min-w-0 space-y-3">
          {sentBefore && (
            <p className="m-0 flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5 text-[12.5px] text-amber-800 dark:text-amber-300">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                Already sent {dayjs(notificationData.notify_sent_at).format("D MMM, h:mm A")}
                {notificationData.notify_count ? ` to ${notificationData.notify_count.toLocaleString("en-IN")} people` : ""}. Sending again notifies them again.
              </span>
            </p>
          )}
          <p className="m-0 text-[13px] font-semibold text-gray-900 dark:text-gray-50">Who gets it</p>
          <AudiencePicker target={targetType} value={target} onChange={setTarget} disabled={!isAllowed} />
          {target === "SPECIFIC" && (
            <div>
              <label htmlFor="notify-people" className="block mb-1.5 text-[12.5px] text-gray-600 dark:text-gray-300">
                Choose {who(targetType)}
              </label>
              <Select
                id="notify-people"
                mode="multiple"
                showSearch
                value={ids}
                onChange={setIds}
                disabled={!isAllowed}
                loading={peopleLoading}
                className="w-full"
                maxTagCount="responsive"
                placeholder="Search by name or phone"
                optionFilterProp="label"
                options={people.map((p) => ({ value: p.id, label: `${p.full_name || p.name || "Unnamed"}${p.phone_number ? ` · ${p.phone_number}` : ""}` }))}
              />
            </div>
          )}
        </div>
        <div>
          <p className="m-0 mb-2 text-[12px] font-medium text-gray-500 dark:text-gray-400">Message</p>
          <div className="rounded-xl bg-gradient-to-b from-brand-600 to-sky-400 dark:from-brand-800 dark:to-sky-700 p-3">
            <PushPreview compact title={notificationData.title} body={notificationData.body} offer={offerCode(notificationData)} />
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default NotificationNotifyModal;
