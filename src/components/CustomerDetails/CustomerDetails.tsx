import React from "react";
import { Drawer, Button, Avatar, Modal, Input, Dropdown, message } from "antd";
import type { MenuProps } from "antd";
import dayjs from "dayjs";
import type { Customer } from "../../pages/Customers";
import { ExclamationCircleOutlined } from "@ant-design/icons";
import { Ban, CheckCircle2, ChevronDown, Copy, PauseCircle, Phone, Trash2, X } from "lucide-react";
import { Badge, Field, SectionCard, type Tone } from "../ui";
import { formatStatusLabel } from "../../utils/driverStatus";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { useHasPermission } from "../../hooks/usePermission";
import CallHistory from "../Calls/CallHistory";
import {
  blockCustomer,
  unblockCustomer,
  disableCustomer,
  enableCustomer,
  deleteCustomer,
} from "../../store/slices/customerSlice";


interface CustomerDetailsProps {
  customer: Customer | null;
  onClose: () => void;
  open: boolean;
  isSuperAdmin?: boolean;
}

// ─── Confirmation modal helper ────────────────────────────────────────────────
const showConfirm = ({
  title,
  description,
  confirmLabel,
  danger = false,
  requireReason = false,
  reasonPlaceholder,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  onConfirm: (reason?: string) => void;
}) => {
  let reason = "";

  Modal.confirm({
    title,
    icon: <ExclamationCircleOutlined className={danger ? "text-red-500" : "text-green-500"} />,
    content: (
      <div className="mt-2">
        <p className="text-gray-500 text-sm mb-3">{description}</p>
        {requireReason && (
          <Input.TextArea
            rows={3}
            placeholder={reasonPlaceholder ?? "Enter reason..."}
            onChange={(e) => {
              reason = e.target.value;
            }}
          />
        )}
      </div>
    ),
    okText: confirmLabel,
    okType: danger ? "danger" : "primary",
    cancelText: "Cancel",
    onOk() {
      if (requireReason && !reason.trim()) {
        message.error("Reason is required.");
        return Promise.reject(); // keep modal open
      }
      onConfirm(reason.trim() || undefined);
    },
  });
};

// ─── Component ────────────────────────────────────────────────────────────────
const CustomerDetails: React.FC<CustomerDetailsProps> = ({
  customer,
  onClose,
  open,
  isSuperAdmin = false,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const { actionLoading } = useSelector((state: RootState) => state.customers);
  const canUpdateCustomer = useHasPermission("customers", "update");
  const canDeleteCustomer = useHasPermission("customers", "delete");
  const canSeeCalls = useHasPermission("support_tickets", "read");

  if (!customer) return null;

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const handleBlock = () => {
    showConfirm({
      title: "Block this rider?",
      description:
        "The rider will be permanently prevented from using the app until manually unblocked.",
      confirmLabel: "Block",
      danger: true,
      requireReason: true,
      reasonPlaceholder: "e.g. Fraud, repeated policy violations...",
      onConfirm: async (reason) => {
        try {
          await dispatch(blockCustomer({ id: customer.id, reason: reason! })).unwrap();
          message.success("Rider has been blocked.");
          onClose();
        } catch (error: any) {
          console.log("block error:", error);
          message.error("Failed to block rider.");
          onClose();
        }
      },
    });
  };

  const handleUnblock = () => {
    showConfirm({
      title: "Unblock this rider?",
      description: "This will restore the rider's access to the app.",
      confirmLabel: "Unblock",
      danger: false,
      onConfirm: async () => {
        try {
          await dispatch(unblockCustomer(customer.id)).unwrap();
          message.success("Rider has been unblocked.");
          onClose();
        } catch (error: any) {
          console.log("unblock error:", error);
          message.error("Failed to unblock rider.");
          onClose();
        }
      },
    });
  };

  const handleDisable = () => {
    showConfirm({
      title: "Suspend this rider?",
      description: "The rider will be temporarily restricted from using the app.",
      confirmLabel: "Suspend",
      danger: true,
      requireReason: true,
      reasonPlaceholder: "e.g. Suspicious activity, complaint under review...",
      onConfirm: async (reason) => {
        try {
          await dispatch(disableCustomer({ id: customer.id, reason: reason! })).unwrap();
          message.success("Rider has been suspended.");
          onClose();
        } catch (error: any) {
          console.log("disable error:", error);
          message.error("Failed to suspend rider.");
          onClose();
        }
      },
    });
  };

  const handleEnable = () => {
    showConfirm({
      title: "Activate this rider?",
      description: "This will restore full access to the rider's account.",
      confirmLabel: "Activate",
      danger: false,
      onConfirm: async () => {
        try {
          await dispatch(enableCustomer(customer.id)).unwrap();
          message.success("Rider has been activated.");
          onClose();
        } catch (error: any) {
          console.log("enable error:", error);
          message.error("Failed to activate rider.");
          onClose();
        }
      },
    });
  };

  const handleDelete = () => {
    showConfirm({
      title: "Delete this rider?",
      description: "This action cannot be undone. The rider's data will be permanently removed.",
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        try {
          await dispatch(deleteCustomer(customer.id)).unwrap();
          message.success("Rider has been deleted.");
          onClose();
        } catch (error: any) {
          console.log("delete error:", error);
          message.error("Failed to delete rider.");
        }
      },
    });
  };

  // ─── Status-aware actions ──────────────────────────────────────────────────
  const canUpdate = isSuperAdmin || canUpdateCustomer;
  const canDelete = isSuperAdmin || canDeleteCustomer;

  const actionItems: MenuProps["items"] = (() => {
    switch (customer.status) {
      case "blocked":
        return [
          ...(canUpdate ? [{ key: "unblock", icon: <CheckCircle2 size={14} />, label: "Unblock rider", onClick: handleUnblock }] : []),
          ...(canDelete ? [{ type: "divider" as const }, { key: "delete", icon: <Trash2 size={14} />, label: "Delete rider data", danger: true, onClick: handleDelete }] : []),
        ];
      case "inactive":
      case "suspended":
        return canUpdate
          ? [
              { key: "enable", icon: <CheckCircle2 size={14} />, label: "Activate rider", onClick: handleEnable },
              { type: "divider" as const },
              { key: "block", icon: <Ban size={14} />, label: "Block rider", danger: true, onClick: handleBlock },
            ]
          : [];
      default:
        return canUpdate
          ? [
              { key: "suspend", icon: <PauseCircle size={14} />, label: "Suspend rider", style: { color: "#d97706" }, onClick: handleDisable },
              { key: "block", icon: <Ban size={14} />, label: "Block rider", danger: true, onClick: handleBlock },
            ]
          : [];
    }
  })().filter(Boolean);

  const statusTone: Tone =
    customer.status === "active" ? "green" : customer.status === "blocked" ? "red" : customer.status === "suspended" ? "amber" : "gray";
  const contacts = customer.emergency_contacts || [];
  const fmt = (d?: string) => (d ? dayjs(d).format("DD MMM YYYY, h:mm A") : undefined);

  return (
    <Drawer
      placement="right"
      width={640}
      onClose={onClose}
      open={open}
      closable={false}
      rootClassName="customer-details-drawer"
      styles={{ header: { display: "none" }, body: { padding: 0, display: "flex", flexDirection: "column" } }}
    >
      {/* Header */}
      <div className="shrink-0 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 px-6 py-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar size={56} className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 !text-[20px] font-semibold shrink-0">
              {customer.full_name?.charAt(0)?.toUpperCase() || "R"}
            </Avatar>
            <div className="min-w-0">
              <h2 className="!m-0 text-[20px] leading-7 font-bold text-gray-900 dark:text-gray-50 truncate">{customer.full_name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {customer.user_code && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(customer.user_code || "");
                      message.success("Rider ID copied");
                    }}
                    className="inline-flex items-center gap-1 p-0 border-0 bg-transparent cursor-pointer text-[12px] font-mono text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-300"
                    title="Copy rider ID"
                  >
                    {customer.user_code}
                    <Copy size={11} />
                  </button>
                )}
                <Badge tone={statusTone} dot>
                  {formatStatusLabel(customer.status)}
                </Badge>
                {customer.role && <Badge tone="brand">{formatStatusLabel(customer.role)}</Badge>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {actionItems.length > 0 && (
              <Dropdown menu={{ items: actionItems }} trigger={["click"]} placement="bottomRight">
                <Button loading={actionLoading}>
                  <span className="inline-flex items-center gap-1.5">
                    Actions <ChevronDown size={14} />
                  </span>
                </Button>
              </Dropdown>
            )}
            <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-px mt-4 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-100 dark:bg-gray-800">
          {[
            { label: "Trips", value: (customer.total_trips ?? 0).toLocaleString("en-IN") },
            { label: "Joined", value: customer.created_at ? dayjs(customer.created_at).format("DD MMM YYYY") : "—" },
            { label: "Emergency contacts", value: contacts.length },
          ].map((f) => (
            <div key={f.label} className="bg-white dark:bg-gray-900 px-3 py-2">
              <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">{f.label}</p>
              <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 tabular-nums">{f.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#f6f7f9] dark:bg-[#0b1120] px-6 py-5 space-y-4">
        {(customer.status === "blocked" || customer.status === "suspended") && (
          <div
            className={`rounded-xl border px-4 py-3 flex items-center gap-3 text-[13px] ${customer.status === "blocked" ? "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/25 dark:text-rose-300" : "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/25 dark:text-amber-300"}`}
          >
            {customer.status === "blocked" ? <Ban size={16} /> : <PauseCircle size={16} />}
            This rider is {customer.status} and can't book rides.
          </div>
        )}

        <SectionCard title="Personal details">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
            <Field label="Full name" value={customer.full_name} />
            <Field label="Gender" value={customer.gender ? formatStatusLabel(customer.gender) : undefined} />
            <Field
              label="Phone"
              value={
                customer.phone_number && (
                  <a href={`tel:${customer.phone_number}`} className="text-gray-900 dark:text-gray-100 hover:text-brand-600 tabular-nums">
                    {customer.phone_number}
                  </a>
                )
              }
            />
            <Field
              label="Email"
              value={
                customer.email && (
                  <a href={`mailto:${customer.email}`} className="text-gray-900 dark:text-gray-100 hover:text-brand-600 break-all">
                    {customer.email}
                  </a>
                )
              }
            />
          </dl>
        </SectionCard>

        <SectionCard title="Emergency contacts" description={contacts.length ? `${contacts.length} registered` : undefined} bodyClassName="">
          {contacts.length === 0 ? (
            <p className="m-0 px-4 py-5 text-[13px] text-gray-400">No emergency contacts registered.</p>
          ) : (
            <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
              {contacts.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar size={32} className="!bg-gray-100 !text-gray-600 dark:!bg-gray-800 dark:!text-gray-300 shrink-0">
                      {c.name?.charAt(0)?.toUpperCase()}
                    </Avatar>
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{c.name}</p>
                      {c.relationship && <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">{formatStatusLabel(c.relationship)}</p>}
                    </div>
                  </div>
                  <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 text-[13px] text-gray-700 dark:text-gray-300 hover:text-brand-600 tabular-nums">
                    <Phone size={13} /> {c.phone}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Account">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
            <Field label="Rider ID" value={customer.user_code && <span className="font-mono">{customer.user_code}</span>} />
            <Field label="Status" value={formatStatusLabel(customer.status)} />
            <Field label="Created" value={fmt(customer.created_at)} />
            <Field label="Last updated" value={fmt(customer.updated_at)} />
          </dl>
        </SectionCard>

        {canSeeCalls && customer.id && <CallHistory party="user" personId={customer.id} phone={customer.phone_number} />}
      </div>
    </Drawer>
  );
};

export default CustomerDetails;
