import React, { useState, useCallback, useEffect } from "react";
import {
  Drawer,
  Tag,
  Typography,
  Button,
  Tooltip,
  Avatar,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  Radio,
  message,
  Spin,
  Progress,
  Image,
  Dropdown,
  Segmented,
} from "antd";
import type { MenuProps } from "antd";
import dayjs from "dayjs";
import type { Driver, DriverStatus } from "../../store/slices/driverSlice";
import { getDriverVerificationSummary } from "../../utils/driverOnboarding";
import OnboardingStageStepper from "../DriverApplications/OnboardingStageStepper";
import { useAppDispatch } from "../../store/hooks";
import {
  updateDriverStatus,
  updateDriverProfile,
  updateDocumentStatus,
  bulkVerifyDocuments,
  fetchDocumentHistory,
  verifyDriverAccount,
} from "../../store/slices/driverSlice";
import { useHasPermission } from "../../hooks/usePermission";
import axiosIns from "../../api/axios";
import {
  rideWalletApi,
  type RideWalletTransactionRow,
  type RideRechargePaymentRow,
} from "../../api/rideWalletApi";
import {
  calculatePerformanceMetrics,
  type PerformanceMetrics,
} from "../../utilities/performanceUtils";
const { Text } = Typography;
import {
  CloseCircleOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  StopOutlined,
  HistoryOutlined,
} from "@ant-design/icons";
import { capitalize } from "../../utilities/capitalize";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  PhoneCall,
  BarChart3,
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FileText,
  History,
  Info,
  PauseCircle,
  Pencil,
  Route,
  Star,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { Badge, EmptyState, Field, MiniStat, SectionCard, type Tone } from "../ui";
import { isDriverOnline, DRIVER_STATUS_TONE, formatStatusLabel } from "../../utils/driverStatus";
import { getSignupSourceBadge } from "../../utils/driverSource";
import RechargePaymentList from "../RechargePlans/RechargePaymentList";
import CallHistory from "../Calls/CallHistory";
import "./DriverDetails.css";

export const getMediaUrl = (path: any) => {
  if (!path) return "";

  if (typeof path === "string" && path.startsWith("{")) {
    try {
      path = JSON.parse(path);
    } catch (e) {
      // ignore
    }
  }

  if (typeof path === "object" && path !== null) {
    path = path.url || path.front || path.back || "";
  }

  if (typeof path !== "string" || !path) return "";

  const baseUrl = import.meta.env.VITE_MEDIA_URL || import.meta.env.VITE_BACKEND_URL || "http://localhost:5006";
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;

  if (path.includes("localhost:")) {
    try {
      const urlObj = new URL(path);
      return `${normalizedBase}${urlObj.pathname}${urlObj.search}`;
    } catch (e) {
      // ignore
    }
  }

  if (path.includes("/api/media/proxy")) {
    if (path.startsWith("http")) return path;
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${normalizedBase}${normalizedPath}`;
  }

  if (path.includes("amazonaws.com")) {
    return `${normalizedBase}/api/media/proxy?url=${encodeURIComponent(path)}`;
  }

  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:"))
    return path;

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
};

interface DriverDetailsProps {
  driver: Driver | null;
  onClose: () => void;
  open: boolean;
}

const DriverDetails: React.FC<DriverDetailsProps> = ({ driver, onClose, open }) => {
  const canUpdateDriver = useHasPermission("drivers", "update");
  const canSeeCalls = useHasPermission("support_tickets", "read");
  // const actionLabels: Record<string, string> = {
  //   trip_started: "Trip Started",
  //   trip_completed: "Trip Completed",
  //   trip_cancelled: "Trip Cancelled",
  // };

  const dispatch = useAppDispatch();
  const [form] = Form.useForm();
  const [activeKey, setActiveKey] = useState("1");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    url: string;
    type: string;
  } | null>(null);
  const [rejectModalDoc, setRejectModalDoc] = useState<{
    id: string;
    type: string;
  } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [historyModalDoc, setHistoryModalDoc] = useState<{
    id: string;
    type: string;
  } | null>(null);
  const [documentHistory, setDocumentHistory] = useState<any[]>([]);

  // Dynamic Performance State
  type Period = "Today" | "Week" | "Month";
  const [perfPeriod, setPerfPeriod] = useState<Period>("Week");
  const [dynamicMetrics, setDynamicMetrics] = useState<PerformanceMetrics | null>(null);
  const [isPerfLoading, setIsPerfLoading] = useState(false);

  // Activity History State
  const [rideHistory, setRideHistory] = useState<any[]>([]);
  const [historyPeriod, setHistoryPeriod] = useState<Period>("Week");
  const [historyStatus, setHistoryStatus] = useState<string>("all");
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyMetrics, setHistoryMetrics] = useState<PerformanceMetrics | null>(null);

  // Status Action State
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusAction, setStatusAction] = useState<DriverStatus | null>(null);
  const [statusReason, setStatusReason] = useState("");

  // Ride Wallet State (separate from legacy driver_wallets & earnings)
  const canAdjustRideWallet = useHasPermission("recharge", "update");
  const [rideWalletLoading, setRideWalletLoading] = useState(false);
  const [rideWalletSummary, setRideWalletSummary] = useState<{
    available_balance: number;
    total_credited: number;
    total_deducted: number;
    last_recharge_at: string | null;
  }>({
    available_balance: Number(driver?.ride_wallet?.available_balance || 0),
    total_credited: Number(driver?.ride_wallet?.total_credited || 0),
    total_deducted: Number(driver?.ride_wallet?.total_deducted || 0),
    last_recharge_at: driver?.ride_wallet?.last_recharge_at || null,
  });
  const [rideWalletTxns, setRideWalletTxns] = useState<RideWalletTransactionRow[]>([]);
  const [rideWalletPayments, setRideWalletPayments] = useState<RideRechargePaymentRow[]>([]);
  const [rwAdjustOpen, setRwAdjustOpen] = useState(false);
  const [rwAdjustType, setRwAdjustType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [rwAdjustAmount, setRwAdjustAmount] = useState<string>("100");
  const [rwAdjustReason, setRwAdjustReason] = useState<string>("");
  const [rwAdjustSaving, setRwAdjustSaving] = useState(false);

  const loadDriverRideWallet = useCallback(async () => {
    const id = driver?.driverId || driver?.driver_id || driver?.id;
    if (!id) return;
    try {
      setRideWalletLoading(true);
      const data = await rideWalletApi.getDriverWallet(String(id), { limit: 25, offset: 0 });
      if (data?.wallet) {
        setRideWalletSummary({
          available_balance: Number(data.wallet.available_balance || 0),
          total_credited: Number(data.wallet.total_credited || 0),
          total_deducted: Number(data.wallet.total_deducted || 0),
          last_recharge_at: data.wallet.last_recharge_at || null,
        });
      }
      setRideWalletTxns(data?.transactions || []);
      setRideWalletPayments(data?.recharge_payments || []);
    } catch {
      // ignore fallback to driver.ride_wallet
    } finally {
      setRideWalletLoading(false);
    }
  }, [driver?.driverId, driver?.driver_id, driver?.id]);

  useEffect(() => {
    if (open && (driver?.driverId || driver?.driver_id || driver?.id)) {
      loadDriverRideWallet();
    }
  }, [open, loadDriverRideWallet, driver?.driverId, driver?.driver_id, driver?.id]);

  // Subscription tier gating was retired under the 10x Ride Wallet system.

  const BLOCK_REASONS = [
    "Serious safety violation or physical altercation.",
    "Fraudulent activity or trip manipulation detected.",
    "Sharing account with unauthorized persons.",
    "Repeat offenses after multiple suspensions.",
  ];

  const SUSPEND_REASONS = [
    "Pending investigation of a recent customer complaint.",
    "Low completion rate consistently below threshold.",
    "Vehicle maintenance or document audit required.",
    "Inappropriate behavior reported by passenger.",
  ];

  const getDatesForPeriod = useCallback((p: Period) => {
    const to = new Date();
    const from = new Date();
    if (p === "Today") {
      from.setHours(0, 0, 0, 0);
    } else if (p === "Week") {
      from.setDate(to.getDate() - 7);
    } else if (p === "Month") {
      from.setDate(to.getDate() - 30);
    }
    return {
      from: from.toISOString().split("T")[0],
      to: to.toISOString().split("T")[0],
    };
  }, []);

  useEffect(() => {
    if (!driver || activeKey !== "4") return; // Only fetch if on performance tab

    const fetchPerformance = async () => {
      setIsPerfLoading(true);
      try {
        const driverId = driver.driverId || driver.driver_id || driver.id || "";
        const dates = getDatesForPeriod(perfPeriod);

        // Fetch ride activity
        const activityRes = await axiosIns.get(`/api/drivers/activity/${driverId}`, {
          params: { from: dates.from, to: dates.to },
        });

        const rides = Array.isArray(activityRes.data?.data) ? activityRes.data.data : [];
        const metrics = calculatePerformanceMetrics(rides);

        // Fetch today overview for more accurate online time if period is 'Today'
        if (perfPeriod === "Today") {
          try {
            const overviewRes = await axiosIns.get(`/api/drivers/today-overview/${driverId}`);
            if (overviewRes.data?.data?.onlineMinutes !== undefined) {
              metrics.onlineMinutes = overviewRes.data.data.onlineMinutes;
            }
          } catch (e) {
            console.error("Failed to fetch today overview", e);
          }
        }

        setDynamicMetrics(metrics);
      } catch (err) {
        console.error("Failed to fetch performance data", err);
      } finally {
        setIsPerfLoading(false);
      }
    };

    fetchPerformance();
  }, [driver, activeKey, perfPeriod, getDatesForPeriod]);

  // Fetch Ride History
  useEffect(() => {
    if (!driver || activeKey !== "7") return;

    const fetchHistory = async () => {
      setIsHistoryLoading(true);
      try {
        const driverId = driver.driverId || driver.driver_id || driver.id || "";
        const dates = getDatesForPeriod(historyPeriod);

        const params: any = {
          from: dates.from,
          to: dates.to,
        };
        if (historyStatus !== "all") params.status = historyStatus;

        const res = await axiosIns.get(`/api/drivers/activity/${driverId}`, {
          params,
        });
        const rides = Array.isArray(res.data?.data) ? res.data.data : [];
        setRideHistory(rides);

        // Calculate metrics for the selected period
        setHistoryMetrics(calculatePerformanceMetrics(rides));
      } catch (err) {
        console.error("Failed to fetch ride history", err);
      } finally {
        setIsHistoryLoading(false);
      }
    };

    fetchHistory();
  }, [driver, activeKey, historyPeriod, historyStatus, getDatesForPeriod]);

  const REJECTION_TEMPLATES = [
    {
      label: "Image is blurry or unreadable",
      value:
        "The uploaded image is blurry, too dark, or unreadable. Please upload a clear, well-lit photo.",
    },
    {
      label: "Expired Document",
      value: "The document provided has expired. Please upload a valid and current document.",
    },
    {
      label: "Wrong Side Uploaded",
      value:
        "You have uploaded the wrong side of the document. Please ensure you upload the front/back as requested.",
    },
    {
      label: "Name/Details Mismatch",
      value:
        "The name or details on the document do not match your profile information. Please verify your profile details.",
    },
    {
      label: "Document Cut Off",
      value:
        "Part of the document is not visible in the photo. Please ensure all four corners are visible.",
    },
    {
      label: "Invalid Document Type",
      value:
        "The document uploaded is not the correct type (e.g., uploaded Pan Card instead of License). Please upload the correct document.",
    },
    {
      label: "Watermark/Overlays",
      value:
        "The document has watermarks or overlays that block critical information. Please upload a clean photo.",
    },
    { label: "Other (Custom)", value: "" },
  ];

  if (!driver) {
    return (
      <Drawer
        title="Driver Details"
        placement="right"
        width={720}
        onClose={onClose}
        open={open}
        closable={true}
        destroyOnClose={true}
        className="driver-details-drawer"
      >
        <EmptyState
          icon={<UserRound size={20} />}
          title="Driver not found"
          description="We couldn't load this driver. Refresh the list and try again."
          action={<Button onClick={onClose}>Close</Button>}
        />
      </Drawer>
    );
  }
  const handleStatusUpdate = (status: DriverStatus) => {
    if (!driver) return;

    if (status === "blocked" || status === "suspended" || status === "rejected") {
      setStatusAction(status);
      setStatusReason("");
      setStatusModalOpen(true);
    } else {
      Modal.confirm({
        title: `${capitalize(status)} Driver`,
        content: `Are you sure you want to change this driver's status to ${status}?`,
        onOk: async () => {
          setLoadingAction(status);
          try {
            await dispatch(
              updateDriverStatus({
                driver_id: driver.driverId || driver.driver_id || driver.id || "",
                status,
              }),
            ).unwrap();
            message.success(`Driver ${status} successfully`);
          } catch (err: any) {
            message.error(err || `Failed to ${status} driver`);
          } finally {
            setLoadingAction(null);
          }
        },
      });
    }
  };

  const handleStatusSubmit = async () => {
    if (!driver || !statusAction) return;

    if (
      (statusAction === "rejected" || statusAction === "blocked" || statusAction === "suspended") &&
      !statusReason?.trim()
    ) {
      message.error("Please provide a reason for this action");
      return;
    }

    setLoadingAction(statusAction);
    try {
      await dispatch(
        updateDriverStatus({
          driver_id: driver.driverId || driver.driver_id || driver.id || "",
          status: statusAction,
          status_reason: statusReason,
        }),
      ).unwrap();

      message.success(`Driver ${statusAction} successfully`);
      setStatusModalOpen(false);
      setStatusReason("");
    } catch (err: any) {
      message.error(err || `Failed to ${statusAction} driver`);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleApproveAccount = () => {
    if (!driver) return;
    const summary = getDriverVerificationSummary(driver);
    Modal.confirm({
      title: summary.allStagesVerified ? "Activate Driver Account" : "Approve Driver Documents",
      content: summary.allStagesVerified
        ? "All verification stages (Documents, Video KYC, and Driving Test) are complete. Activate this driver account?"
        : "This will verify all documents and keep the driver in onboarding until Video KYC and Driving Test are completed. Continue?",
      onOk: async () => {
        setLoadingAction("approve-account");
        try {
          const updated = await dispatch(
            verifyDriverAccount(driver.driverId || driver.driver_id || driver.id || ""),
          ).unwrap();
          if (updated?.status === "active") {
            message.success("Driver account approved and activated");
          } else {
            message.success("Documents approved. Video KYC and Driving Test remain required before activation.");
          }
        } catch (err: any) {
          message.error(err || "Failed to approve account");
        } finally {
          setLoadingAction(null);
        }
      },
    });
  };

  const handleUpdateProfile = async (values: any) => {
    if (!driver) return;
    setLoadingAction("update-profile");
    try {
      // Auto-compute full_name from first_name + last_name
      const fullName = `${values.first_name || ""} ${values.last_name || ""}`.trim();

      await dispatch(
        updateDriverProfile({
          driver_id: driver.driverId || driver.driver_id || driver.id || "",
          data: {
            ...values,
            full_name: fullName,
            date_of_birth: values.date_of_birth ? values.date_of_birth.toISOString() : undefined,
          },
        }),
      ).unwrap();

      message.success("Profile updated successfully");
      setIsEditModalOpen(false);
    } catch (err: any) {
      message.error(err || "Failed to update profile");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDocumentApprove = (documentId: string) => {
    if (!driver) return;
    Modal.confirm({
      title: "Approve Document",
      content: "Are you sure you want to approve this document?",
      onOk: async () => {
        setLoadingAction(`approve-${documentId}`);
        try {
          await dispatch(
            updateDocumentStatus({
              driver_id: driver.driverId || driver.driver_id || driver.id || "",
              document_id: documentId,
              status: "verified",
            }),
          ).unwrap();

          message.success("Document approved");
        } catch (err: any) {
          message.error(err || "Failed to approve document");
        } finally {
          setLoadingAction(null);
        }
      },
    });
  };

  const handleDocumentReject = async () => {
    if (!rejectModalDoc || !driver) return;
    setLoadingAction(`reject-${rejectModalDoc.id}`);
    try {
      await dispatch(
        updateDocumentStatus({
          driver_id: driver.driverId || driver.driver_id || driver.id || "",
          document_id: rejectModalDoc.id,
          status: "rejected",
          reason: rejectionReason,
        }),
      ).unwrap();

      message.success("Document rejected");
      setRejectModalDoc(null);
      setRejectionReason("");
    } catch (err: any) {
      message.error(err || "Failed to reject document");
    } finally {
      setLoadingAction(null);
    }
  };

  const getStatusColor = (status: any) => {
    if (typeof status !== "string") return "default";
    switch (status.toLowerCase()) {
      case "active":
      case "verified":
        return "success";
      case "pending":
      case "pending_verification":
        return "warning";
      case "blocked":
      case "rejected":
      case "suspended":
        return "error";
      default:
        return "default";
    }
  };

  const fullName =
    driver?.first_name || driver?.last_name
      ? `${driver.first_name || ""} ${driver.last_name || ""}`.trim()
      : driver?.full_name || "Unnamed driver";
  const displayId = driver?.t2driver || driver?.driverId || driver?.driver_id || driver?.id || "";
  const online = isDriverOnline(driver);
  const formatDate = (d?: string | null, fmt = "DD MMM YYYY") => (d ? dayjs(d).format(fmt) : undefined);
  const addressText = [driver?.address?.street, driver?.address?.city, driver?.address?.state]
    .filter(Boolean)
    .join(", ")
    .concat(driver?.address?.pincode ? ` – ${driver.address.pincode}` : "");
  const sourceBadge = getSignupSourceBadge(driver?.signup_source);
  const insuranceExpired = driver?.vehicle?.insurance_expiry
    ? dayjs(driver.vehicle.insurance_expiry).isBefore(dayjs())
    : false;

  const openEditProfile = () => {
    let firstName = driver?.first_name || "";
    let lastName = driver?.last_name || "";
    if (!firstName && !lastName && driver?.full_name) {
      const names = driver.full_name.split(" ");
      firstName = names[0];
      lastName = names.slice(1).join(" ");
    }
    form.setFieldsValue({
      ...driver,
      first_name: firstName,
      last_name: lastName,
      date_of_birth:
        driver?.dob || driver?.date_of_birth ? dayjs(driver.dob || driver.date_of_birth) : null,
    });
    setIsEditModalOpen(true);
  };

  const basicInfo = (
    <div className="space-y-4">
      {driver && <OnboardingStageStepper driver={driver} />}

      <SectionCard
        title="Personal details"
        action={
          canUpdateDriver && (
            <Button size="small" icon={<Pencil size={13} />} onClick={openEditProfile}>
              Edit
            </Button>
          )
        }
      >
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
          <Field label="Full name" value={fullName} />
          <Field label="Membership" value={capitalize(driver?.role || "normal")} />
          <Field label="Phone" value={driver?.phone_number} />
          <Field label="Alternate phone" value={driver?.alternate_contact} />
          <Field label="Email" value={driver?.email} />
          <Field label="Gender" value={driver?.gender ? capitalize(driver.gender) : undefined} />
          <Field label="Date of birth" value={formatDate(driver?.dob || driver?.date_of_birth)} />
          <Field label="Language" value={driver?.language ? capitalize(driver.language) : undefined} />
          <Field label="Address" value={addressText || undefined} className="col-span-2" />
        </dl>
      </SectionCard>

      <SectionCard title="Vehicle">
        {driver?.vehicle ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
            <Field
              label="Registration number"
              value={
                driver.vehicle.vehicle_number && (
                  <span className="font-mono tracking-wide">{driver.vehicle.vehicle_number}</span>
                )
              }
            />
            <Field label="Model" value={driver.vehicle.vehicle_model} />
            <Field label="Type" value={driver.vehicle.vehicle_type ? capitalize(driver.vehicle.vehicle_type) : undefined} />
            <Field label="Fuel" value={driver.vehicle.fuel_type ? capitalize(driver.vehicle.fuel_type) : undefined} />
            <Field label="Registered on" value={formatDate(driver.vehicle.registration_date)} />
            <Field
              label="Insurance expiry"
              value={
                driver.vehicle.insurance_expiry && (
                  <span className="inline-flex items-center gap-2">
                    {formatDate(driver.vehicle.insurance_expiry)}
                    {insuranceExpired && <Badge tone="red">Expired</Badge>}
                  </span>
                )
              }
            />
          </dl>
        ) : (
          <p className="m-0 text-[13px] text-gray-400">No vehicle details on file.</p>
        )}
      </SectionCard>

      <SectionCard title="Account">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 m-0">
          <Field label="Signup source" value={sourceBadge?.label.replace(/^[^\p{L}]+/u, "")} />
          <Field
            label="Onboarding status"
            value={driver?.onboarding_status ? formatStatusLabel(driver.onboarding_status) : undefined}
          />
          <Field label="Account created" value={formatDate(driver?.created_at)} />
          <Field label="Last updated" value={formatDate(driver?.updated_at)} />
          <Field
            label="Last active"
            value={formatDate(driver?.availability?.last_active || driver?.performance?.last_active, "DD MMM YYYY, h:mm A")}
          />
        </dl>
      </SectionCard>
    </div>
  );

  const handleBulkVerify = () => {
    if (!driver) return;
    Modal.confirm({
      title: "Bulk Approve Documents",
      content: "Are you sure you want to approve all pending documents for this driver?",
      okText: "Approve All",
      okButtonProps: {
        className: "bg-green-600 hover:bg-green-700 border-none shadow-sm rounded-xl px-6",
      },
      onOk: async () => {
        setLoadingAction("bulk-verify");
        try {
          await dispatch(
            bulkVerifyDocuments(driver.driverId || driver.driver_id || driver.id || ""),
          ).unwrap();
          message.success("All documents verified successfully");
        } catch (err: any) {
          message.error(err || "Failed to bulk verify documents");
        } finally {
          setLoadingAction(null);
        }
      },
    });
  };

  const handleShowHistory = async (docId: string, type: string) => {
    setHistoryModalDoc({ id: docId, type });
    setLoadingAction(`history-${docId}`);
    try {
      const result = await dispatch(fetchDocumentHistory(docId)).unwrap();
      setDocumentHistory(result);
    } catch (err: any) {
      message.error(err || "Failed to fetch history");
    } finally {
      setLoadingAction(null);
    }
  };

  const DOC_STATUS_TONE: Record<string, Tone> = {
    verified: "green",
    pending: "amber",
    pending_verification: "amber",
    submitted: "sky",
    rejected: "red",
  };

  const getDocFiles = (rawDoc: any): { label: string; url: string }[] => {
    let url = rawDoc?.document_url;
    if (typeof url === "string" && url.startsWith("{")) {
      try {
        url = JSON.parse(url);
      } catch {
        /* keep as string */
      }
    }
    if (!url) return [];
    if (typeof url === "object" && (url.front || url.back)) {
      return [
        ...(url.front ? [{ label: "Front", url: getMediaUrl(url.front) }] : []),
        ...(url.back ? [{ label: "Back", url: getMediaUrl(url.back) }] : []),
      ];
    }
    const single = typeof url === "string" ? url : url?.url;
    return single ? [{ label: "Document", url: getMediaUrl(single) }] : [];
  };

  const docList = driver?.documents || [];
  const verifiedDocCount = docList.filter((d: any) => d.license_status === "verified").length;

  const documents = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Documents</p>
          <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
            {verifiedDocCount} of {docList.length} verified
          </p>
        </div>
        {canUpdateDriver && docList.some((d: any) => d.license_status !== "verified") && (
          <Button
            type="primary"
            icon={<CheckCheck size={15} />}
            onClick={handleBulkVerify}
            loading={loadingAction === "bulk-verify"}
          >
            Verify all
          </Button>
        )}
      </div>

      {docList.length === 0 ? (
        <div className="vd-card">
          <EmptyState icon={<FileText size={20} />} title="No documents uploaded" description="Documents appear here once the driver submits them." />
        </div>
      ) : (
        docList.map((doc: any) => {
          const docId = doc.document_id || doc.id;
          const files = getDocFiles(doc);
          const type = (doc?.document_type || "").toLowerCase();
          const showNumber = !type.includes("selfie") && !type.includes("police");
          const isLicense = type.includes("license") || type.includes("dl");
          const expiry = doc?.extracted_data?.extracted_expiry || (doc?.expiry_date ? dayjs(doc.expiry_date).format("DD MMM YYYY") : null);
          const status = (doc?.license_status || "pending").toLowerCase();
          return (
            <div key={docId} className="vd-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0">
                    <FileText size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 truncate">
                      {capitalize((doc?.document_type || "Document").replace(/_/g, " "))}
                    </p>
                    <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 flex flex-wrap gap-x-2">
                      {showNumber && (
                        <span className="font-mono">
                          {doc?.extracted_data?.extracted_number || doc?.document_number || "No number"}
                        </span>
                      )}
                      {isLicense && expiry && <span>Expires {expiry}</span>}
                    </p>
                  </div>
                </div>
                <Badge tone={DOC_STATUS_TONE[status] || "gray"} dot>
                  {formatStatusLabel(status)}
                </Badge>
              </div>

              {status === "rejected" && doc?.rejection_reason && (
                <div className="mt-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[12px] px-3 py-2">
                  <b>Rejected:</b> {doc.rejection_reason}
                </div>
              )}

              <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2">
                {files.length === 0 ? (
                  <span className="text-[12px] text-gray-400 italic">No file uploaded</span>
                ) : (
                  <>
                    {files.map((f) => (
                      <Button
                        key={f.label}
                        size="small"
                        icon={<Eye size={13} />}
                        onClick={() => {
                          setPreviewDoc({
                            url: f.url,
                            type: f.label === "Document" ? doc?.document_type : `${doc?.document_type} (${f.label})`,
                          });
                          setIsPreviewModalOpen(true);
                        }}
                      >
                        {f.label === "Document" ? "View" : `View ${f.label.toLowerCase()}`}
                      </Button>
                    ))}
                    <Tooltip title="Open original file(s)">
                      <Button
                        size="small"
                        type="text"
                        icon={<Download size={13} />}
                        onClick={() => files.forEach((f) => window.open(f.url, "_blank"))}
                      />
                    </Tooltip>
                  </>
                )}
                <Tooltip title="Review history">
                  <Button
                    size="small"
                    type="text"
                    icon={<History size={13} />}
                    onClick={() => handleShowHistory(docId, doc.document_type)}
                  />
                </Tooltip>

                {canUpdateDriver && status !== "verified" && (
                  <div className="ml-auto flex gap-2">
                    <Button
                      size="small"
                      danger
                      loading={loadingAction === `reject-${docId}`}
                      onClick={() => setRejectModalDoc({ id: docId, type: doc.document_type || doc.type })}
                    >
                      Reject
                    </Button>
                    <Button
                      size="small"
                      type="primary"
                      className="!bg-emerald-600 hover:!bg-emerald-700"
                      loading={loadingAction === `approve-${docId}`}
                      onClick={() => handleDocumentApprove(docId)}
                    >
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );

  const periodOptions: Period[] = ["Today", "Week", "Month"];
  const inr = (n: number | string | undefined, digits = 0) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;

  const performance = (
    <SectionCard
      title="Performance"
      description="Based on trips in the selected period"
      action={
        <Segmented
          size="small"
          options={periodOptions}
          value={perfPeriod}
          onChange={(v) => setPerfPeriod(v as Period)}
        />
      }
    >
      {isPerfLoading ? (
        <div className="flex justify-center py-12">
          <Spin />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-5">
            <Progress
              type="circle"
              percent={dynamicMetrics?.completionRate || 0}
              size={96}
              strokeWidth={9}
              strokeColor="#3b82f6"
              format={(p) => <span className="text-[20px] font-bold text-gray-900 dark:text-gray-50">{p}%</span>}
            />
            <div className="min-w-0">
              <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Completion rate</p>
              <p className="m-0 mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
                {dynamicMetrics?.completedTrips || 0} completed · {dynamicMetrics?.cancelledTrips || 0} cancelled ·{" "}
                {dynamicMetrics?.totalTrips || 0} total
              </p>
              <p className="m-0 mt-2 text-[12px] text-gray-500 dark:text-gray-400">
                Last active{" "}
                <b className="text-gray-700 dark:text-gray-200">
                  {formatDate(driver?.performance?.last_active, "DD MMM YYYY, h:mm A") || "—"}
                </b>
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <MiniStat label="Earnings" value={inr(dynamicMetrics?.totalEarnings)} tone="green" />
            <MiniStat label="Online time" value={`${((dynamicMetrics?.onlineMinutes || 0) / 60).toFixed(1)} h`} tone="sky" />
            <MiniStat
              label="Rating"
              value={
                <span className="inline-flex items-center gap-1">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  {Number(dynamicMetrics?.rating || driver?.rating || 0).toFixed(1)}
                </span>
              }
            />
            <MiniStat label="Acceptance rate" value={`${dynamicMetrics?.acceptanceRate || 0}%`} tone="brand" />
          </div>
        </div>
      )}
    </SectionCard>
  );

  const handleDriverRideWalletAdjust = async () => {
    const id = driver?.driverId || driver?.driver_id || driver?.id;
    const amt = Number(rwAdjustAmount);
    if (!id) return;
    if (!amt || amt <= 0) {
      message.warning("Amount must be greater than ₹0");
      return;
    }
    if (rwAdjustReason.trim().length < 3) {
      message.warning("Please provide a reason (at least 3 characters)");
      return;
    }
    if (rwAdjustType === "DEBIT" && rideWalletSummary.available_balance - amt < 0) {
      message.error("Debit cannot result in a negative ride wallet balance");
      return;
    }
    try {
      setRwAdjustSaving(true);
      await rideWalletApi.adjustDriverWallet(String(id), {
        adjustment_type: rwAdjustType,
        amount: amt,
        reason: rwAdjustReason.trim(),
        idempotency_key: `drv_dtl_adj_${id}_${Date.now()}`,
      });
      message.success("Ride wallet balance adjusted");
      setRwAdjustOpen(false);
      setRwAdjustReason("");
      await loadDriverRideWallet();
    } catch (err: any) {
      message.error(err?.response?.data?.message || "Failed to adjust ride wallet");
    } finally {
      setRwAdjustSaving(false);
    }
  };

  const rechargePlanInfo = (
    <div className="space-y-4">
      <SectionCard
        title="Ride wallet"
        description="10x value · never expires · deducted after each completed ride"
        action={
          <>
            {rideWalletSummary.available_balance > 0 ? (
              <Badge tone="green" dot>Ride eligible</Badge>
            ) : (
              <Badge tone="red" dot>Recharge required</Badge>
            )}
            {canAdjustRideWallet && (
              <Button
                size="small"
                onClick={() => {
                  setRwAdjustType("CREDIT");
                  setRwAdjustAmount("100");
                  setRwAdjustReason("");
                  setRwAdjustOpen(true);
                }}
              >
                Adjust
              </Button>
            )}
          </>
        }
      >
        {rideWalletLoading ? (
          <div className="flex justify-center py-8">
            <Spin />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">Available balance</p>
              <p className="m-0 text-[28px] leading-9 font-bold tabular-nums text-gray-900 dark:text-gray-50">
                {inr(rideWalletSummary.available_balance, 2)}
              </p>
              <p className="m-0 text-[12px] text-gray-400">
                Last recharge {formatDate(rideWalletSummary.last_recharge_at, "DD MMM YYYY, h:mm A") || "—"}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <MiniStat label="Total credited (10x)" value={inr(rideWalletSummary.total_credited, 2)} />
              <MiniStat label="Deducted for rides" value={inr(rideWalletSummary.total_deducted, 2)} tone="red" />
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Earnings">
        <div className="grid grid-cols-3 gap-3">
          <MiniStat label="Total earnings" value={inr(driver?.payments?.total_earnings)} tone="green" />
          <MiniStat label="Pending payout" value={inr(driver?.payments?.pending_payout)} />
          <MiniStat label="Commission paid" value={inr(driver?.payments?.commission_paid)} />
        </div>
      </SectionCard>

      <SectionCard title="Recent ledger activity" description={`${rideWalletTxns.length} transactions`} bodyClassName="">
        {rideWalletTxns.length === 0 ? (
          <p className="m-0 px-4 py-6 text-center text-[13px] text-gray-400">No ride wallet transactions yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800 max-h-80 overflow-y-auto">
            {rideWalletTxns.slice(0, 10).map((tx) => {
              const isDebit =
                tx.transaction_type === "DEBIT" ||
                (tx.transaction_type === "ADJUSTMENT" && Number(tx.balance_after) < Number(tx.balance_before));
              return (
                <li key={tx.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isDebit ? "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"}`}
                    >
                      {isDebit ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                    </span>
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 truncate">{tx.description}</p>
                      <p className="m-0 text-[11px] text-gray-400">
                        {tx.source} · {dayjs(tx.created_at).format("DD MMM, h:mm A")}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`m-0 text-[13px] font-semibold tabular-nums ${isDebit ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                      {isDebit ? "−" : "+"}
                      {inr(tx.amount)}
                    </p>
                    <p className="m-0 text-[11px] text-gray-400 tabular-nums">Bal {inr(tx.balance_after)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      {rideWalletPayments.length > 0 && (
        <SectionCard title="Recharge payments" bodyClassName="p-3">
          <RechargePaymentList
            payments={rideWalletPayments}
            limit={5}
            driver={{ name: fullName, t2dId: driver?.t2driver, phone: driver?.phone_number }}
            searchKey={driver?.phone_number || driver?.t2driver || null}
          />
        </SectionCard>
      )}

      <p className="m-0 px-1 text-[12px] text-gray-400 flex gap-1.5">
        <Info size={14} className="shrink-0 mt-px" />
        Subscription tiers are retired. Every verified driver can take any ride type while their ride wallet has a balance.
      </p>
    </div>
  );
  const activity = (
    <SectionCard
      title="Trips"
      action={
        <>
          <Select
            size="small"
            value={historyStatus}
            onChange={setHistoryStatus}
            className="w-32"
            options={[
              { label: "All statuses", value: "all" },
              { label: "Completed", value: "Completed" },
              { label: "Cancelled", value: "Cancelled" },
            ]}
          />
          <Segmented
            size="small"
            options={periodOptions}
            value={historyPeriod}
            onChange={(v) => setHistoryPeriod(v as Period)}
          />
        </>
      }
    >
      {isHistoryLoading ? (
        <div className="flex justify-center py-12">
          <Spin />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <MiniStat label="Trips" value={historyMetrics?.totalTrips || 0} />
            <MiniStat label="Earnings" value={inr(historyMetrics?.totalEarnings)} tone="green" />
            <MiniStat label="Success rate" value={`${historyMetrics?.completionRate || 0}%`} tone="brand" />
          </div>

          {rideHistory.length === 0 ? (
            <EmptyState icon={<History size={20} />} title="No trips in this period" description="Try a longer period or another status." />
          ) : (
            <ul className="m-0 p-0 list-none space-y-2">
              {rideHistory.map((trip: any) => {
                const cancelled = trip.status === "Cancelled";
                return (
                  <li key={trip.id} className="rounded-lg border border-gray-100 dark:border-gray-800 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[12px] font-mono text-gray-500 dark:text-gray-400">
                          #{trip.trip_code || trip.id?.toString().slice(-6).toUpperCase()}
                        </span>
                        <span className="text-[12px] text-gray-400">
                          {trip.date} · {trip.time}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone={cancelled ? "red" : "green"}>{trip.status}</Badge>
                        <span
                          className={`text-[14px] font-semibold tabular-nums ${cancelled ? "text-gray-400 line-through" : "text-gray-900 dark:text-gray-50"}`}
                        >
                          {inr(trip.amount)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 grid grid-cols-[12px_1fr] gap-x-2 gap-y-1 items-center text-[13px] text-gray-700 dark:text-gray-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 justify-self-center" />
                      <span className="truncate">{trip.pickup}</span>
                      <span className="w-2 h-2 rounded-sm bg-rose-500 justify-self-center" />
                      <span className="truncate">{trip.drop}</span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-gray-500 dark:text-gray-400">
                      {trip.distance && <span>{trip.distance}</span>}
                      {trip.customer?.name && <span>{trip.customer.name}</span>}
                      {trip.customer?.rating && (
                        <span className="inline-flex items-center gap-1">
                          <Star size={12} className="fill-amber-400 text-amber-400" />
                          {Number(trip.customer.rating).toFixed(1)}
                        </span>
                      )}
                      {trip.customer?.feedback && (
                        <span className="italic truncate max-w-[260px]">“{trip.customer.feedback}”</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </SectionCard>
  );

  const pendingDocCount = docList.filter((d: any) => d.license_status !== "verified").length;

  const driverUuid = driver.driverId || driver.driver_id || driver.id || "";
  const segments = [
    { key: "1", label: "Overview", icon: <UserRound size={15} />, content: basicInfo },
    { key: "3", label: "Documents", icon: <FileText size={15} />, content: documents, count: pendingDocCount },
    { key: "4", label: "Performance", icon: <BarChart3 size={15} />, content: performance },
    { key: "7", label: "Trips", icon: <Route size={15} />, content: activity },
    { key: "6", label: "Wallet", icon: <Wallet size={15} />, content: rechargePlanInfo },
    ...(canSeeCalls && driverUuid
      ? [{ key: "8", label: "Calls", icon: <PhoneCall size={15} />, content: <CallHistory party="driver" personId={driverUuid} phone={driver.phone_number} /> }]
      : []),
  ];

  const getStatusMenuItems = (): MenuProps["items"] => {
    const isAwaitingVerification =
      driver?.onboarding_status === "DOCS_SUBMITTED" ||
      driver?.onboarding_status === "DOCS_REJECTED";

    if (
      driver?.status === "pending" ||
      driver?.status === "pending_verification" ||
      isAwaitingVerification
    ) {
      return [
        {
          key: "approve",
          label: "Approve Driver",
          icon: <CheckCircleOutlined />,
          onClick: handleApproveAccount,
          className: "text-green-600 font-medium",
        },
        {
          key: "reject",
          label: "Reject Profile",
          icon: <CloseCircleOutlined />,
          onClick: () => handleStatusUpdate("rejected"),
          danger: true,
        },
      ];
    }

    switch (driver?.status) {
      case "blocked":
      case "suspended":
        return [
          {
            key: "activate",
            label: "Activate Driver",
            icon: <CheckCircleOutlined />,
            onClick: () => handleStatusUpdate("active"),
            className: "text-green-600 font-medium",
          },
        ];
      default:
        return [
          {
            key: "suspend",
            label: "Suspend",
            icon: <SyncOutlined />,
            onClick: () => handleStatusUpdate("suspended"),
            danger: true,
          },
          {
            key: "block",
            label: "Block",
            icon: <StopOutlined />,
            onClick: () => handleStatusUpdate("blocked"),
            danger: true,
          },
        ];
    }
  };
  const restricted = driver?.status === "blocked" || driver?.status === "suspended";
  const totalTrips = driver?.total_trips ?? driver?.performance?.total_trips ?? 0;
  const pic = getMediaUrl(driver?.profilePicUrl || driver?.profile_pic_url);

  return (
    <>
      <Drawer
        title={null}
        placement="right"
        width={760}
        onClose={onClose}
        open={open}
        closable={false}
        destroyOnClose={true}
        className="driver-details-drawer"
        styles={{ body: { padding: 0, display: "flex", flexDirection: "column", overflow: "hidden" } }}
      >
        {/* Header */}
        <div className="shrink-0 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-start justify-between gap-4 px-6 pt-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                {pic ? (
                  <Image
                    width={60}
                    height={60}
                    src={pic}
                    rootClassName="rounded-full overflow-hidden"
                    style={{ objectFit: "cover", borderRadius: "50%" }}
                    preview={{ mask: <Eye size={16} /> }}
                  />
                ) : (
                  <Avatar size={60} className="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/15 dark:!text-brand-300 !text-[22px] font-semibold">
                    {fullName.charAt(0).toUpperCase()}
                  </Avatar>
                )}
                <span
                  className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full ring-2 ring-white dark:ring-gray-900 ${online ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"}`}
                />
              </div>
              <div className="min-w-0">
                <h2 className="!m-0 text-[20px] leading-7 font-bold text-gray-900 dark:text-gray-50 truncate">{fullName}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {displayId && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(displayId);
                        message.success("Driver ID copied");
                      }}
                      className="inline-flex items-center gap-1 p-0 border-0 bg-transparent cursor-pointer text-[12px] font-mono text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-300"
                      title="Copy driver ID"
                    >
                      {displayId}
                      <Copy size={11} />
                    </button>
                  )}
                  <Badge tone={DRIVER_STATUS_TONE[driver?.status?.toLowerCase()] || "gray"} dot>
                    {formatStatusLabel(driver?.status)}
                  </Badge>
                  <Badge tone={online ? "green" : "gray"}>{online ? "Online" : "Offline"}</Badge>
                  <Badge tone="brand">{capitalize(driver?.role || "normal")}</Badge>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {canUpdateDriver && (
                <Dropdown menu={{ items: getStatusMenuItems() }} trigger={["click"]} placement="bottomRight">
                  <Button>
                    <span className="inline-flex items-center gap-1.5">
                      Actions <ChevronDown size={14} />
                    </span>
                  </Button>
                </Dropdown>
              )}
              <Button type="text" aria-label="Close" icon={<X size={18} />} onClick={onClose} />
            </div>
          </div>

          {/* Quick facts */}
          <div className="grid grid-cols-5 gap-px mx-6 mt-4 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-100 dark:bg-gray-800">
            {[
              {
                label: "Rating",
                value: (
                  <span className="inline-flex items-center gap-1">
                    <Star size={13} className="fill-amber-400 text-amber-400" />
                    {Number(driver?.rating || 0) > 0 ? Number(driver?.rating).toFixed(1) : "New"}
                  </span>
                ),
              },
              { label: "Trips", value: Number(totalTrips).toLocaleString("en-IN") },
              { label: "Earnings", value: inr(driver?.payments?.total_earnings) },
              { label: "Ride wallet", value: inr(rideWalletSummary.available_balance) },
              { label: "Joined", value: formatDate(driver?.created_at, "MMM YYYY") || "—" },
            ].map((f) => (
              <div key={f.label} className="bg-white dark:bg-gray-900 px-3 py-2">
                <p className="m-0 text-[11px] text-gray-500 dark:text-gray-400">{f.label}</p>
                <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 tabular-nums truncate">{f.value}</p>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <nav role="tablist" className="flex gap-1 px-4 mt-3 overflow-x-auto">
            {segments.map((tab) => {
              const active = activeKey === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveKey(tab.key)}
                  className={`relative inline-flex items-center gap-1.5 px-3 h-10 text-[13px] font-medium border-0 bg-transparent cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? "text-brand-700 dark:text-brand-300"
                      : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                  {!!tab.count && (
                    <span className="text-[10px] font-semibold px-1.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      {tab.count}
                    </span>
                  )}
                  {active && <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-brand-600 dark:bg-brand-300" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#f6f7f9] dark:bg-[#0b1120] px-6 py-5">
          {restricted && (
            <div
              className={`mb-4 rounded-xl border px-4 py-3 flex gap-3 ${driver.status === "blocked" ? "bg-rose-50 border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/25" : "bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/25"}`}
            >
              <span className={driver.status === "blocked" ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"}>
                {driver.status === "blocked" ? <Ban size={18} /> : <PauseCircle size={18} />}
              </span>
              <div className="min-w-0">
                <p className={`m-0 text-[13px] font-semibold ${driver.status === "blocked" ? "text-rose-800 dark:text-rose-300" : "text-amber-800 dark:text-amber-300"}`}>
                  Account {driver.status === "blocked" ? "blocked" : "suspended"}
                  {driver.status_updated_at && (
                    <span className="font-normal opacity-75"> · {dayjs(driver.status_updated_at).format("DD MMM YYYY, h:mm A")}</span>
                  )}
                </p>
                <p className={`m-0 mt-0.5 text-[13px] ${driver.status === "blocked" ? "text-rose-700 dark:text-rose-300/90" : "text-amber-700 dark:text-amber-300/90"}`}>
                  {driver.status_reason || "No reason was recorded."}
                </p>
              </div>
            </div>
          )}

          <div key={activeKey} className="animate-in fade-in duration-200">
            {segments.find((tab) => tab.key === activeKey)?.content}
          </div>
        </div>

        {/* Edit Profile Modal */}
        <Modal
          open={isEditModalOpen}
          onCancel={() => setIsEditModalOpen(false)}
          title={
            <div>
              <p className="m-0 text-[16px] font-semibold">Edit driver profile</p>
              <p className="m-0 text-[12px] font-normal text-gray-500">{fullName}{displayId ? ` · ${displayId}` : ""}</p>
            </div>
          }
          width={680}
          centered
          className="vd-modal"
          footer={
            <div className="flex justify-end gap-2">
              <Button onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
              <Button type="primary" onClick={() => form.submit()} loading={loadingAction === "update-profile"}>
                Save changes
              </Button>
            </div>
          }
        >
          <Form form={form} layout="vertical" onFinish={handleUpdateProfile} initialValues={driver || {}} requiredMark={false}>
            <p className="m-0 mb-3 text-[12px] font-semibold text-gray-500 uppercase tracking-wide">Basic details</p>
            <div className="grid grid-cols-2 gap-x-4">
              <Form.Item name="first_name" label="First name">
                <Input placeholder="First name" />
              </Form.Item>
              <Form.Item name="last_name" label="Last name">
                <Input placeholder="Last name" />
              </Form.Item>
              <Form.Item name="email" label="Email">
                <Input placeholder="name@example.com" />
              </Form.Item>
              <Form.Item name="phone_number" label="Phone">
                <Input placeholder="+91 98765 43210" />
              </Form.Item>
              <Form.Item name="alternate_contact" label="Alternate phone">
                <Input placeholder="+91 98765 00000" />
              </Form.Item>
              <Form.Item name="date_of_birth" label="Date of birth">
                <DatePicker className="w-full" format="DD/MM/YYYY" />
              </Form.Item>
              <Form.Item name="gender" label="Gender">
                <Select
                  placeholder="Select gender"
                  options={[
                    { value: "male", label: "Male" },
                    { value: "female", label: "Female" },
                    { value: "other", label: "Other" },
                  ]}
                />
              </Form.Item>
              <Form.Item name="role" label="Membership">
                <Select
                  placeholder="Select membership"
                  options={[
                    { value: "normal", label: "Normal" },
                    { value: "premium", label: "Premium" },
                    { value: "elite", label: "Elite" },
                  ]}
                />
              </Form.Item>
            </div>

            <p className="m-0 mb-3 mt-1 text-[12px] font-semibold text-gray-500 uppercase tracking-wide">Address</p>
            <div className="grid grid-cols-2 gap-x-4">
              <Form.Item name={["address", "street"]} label="Street" className="col-span-2">
                <Input placeholder="Street address" />
              </Form.Item>
              <Form.Item name={["address", "city"]} label="City">
                <Input placeholder="City" />
              </Form.Item>
              <Form.Item name={["address", "state"]} label="State">
                <Input placeholder="State" />
              </Form.Item>
              <Form.Item name={["address", "pincode"]} label="PIN code">
                <Input placeholder="600001" />
              </Form.Item>
              <Form.Item name={["address", "country"]} label="Country">
                <Input placeholder="India" />
              </Form.Item>
            </div>
          </Form>
        </Modal>

        {/* Document Preview Modal */}
        <Modal
          title={`${capitalize(previewDoc?.type || "")} Preview`}
          open={isPreviewModalOpen}
          footer={null}
          onCancel={() => setIsPreviewModalOpen(false)}
          width={800}
          centered
          className="vd-modal"
        >
          <div className="flex justify-center bg-gray-50 dark:bg-gray-950 p-4 rounded-xl overflow-hidden min-h-[400px]">
            {previewDoc?.url?.endsWith(".pdf") ? (
              <iframe
                src={previewDoc.url}
                className="w-full h-[600px] rounded-lg border-none"
                title="Document PDF"
              />
            ) : (
              <img
                src={previewDoc?.url}
                alt="Preview"
                className="max-w-full max-h-[70vh] object-contain shadow-2xl rounded-lg"
              />
            )}
          </div>
        </Modal>

        <Modal
          title={`Reject ${capitalize(rejectModalDoc?.type || "")} Document`}
          open={!!rejectModalDoc}
          onCancel={() => {
            setRejectModalDoc(null);
            setRejectionReason("");
            setSelectedTemplate(null);
          }}
          onOk={handleDocumentReject}
          confirmLoading={loadingAction === `reject-${rejectModalDoc?.id}`}
          okText="Confirm Reject"
          okButtonProps={{
            danger: true,
            size: "large",
            className: "rounded-xl",
          }}
          cancelButtonProps={{ size: "large", className: "rounded-xl" }}
          className="vd-modal"
        >
          <div className="mb-6">
            <Text type="secondary" className="text-sm">
              Please provide a clear reason for rejecting the **
              {rejectModalDoc?.type}** document. This information will be sent directly to the
              driver to help them correct the issue.
            </Text>
          </div>
          <Form layout="vertical">
            <Form.Item label="Select Template" className="mb-4">
              <Select
                placeholder="Select a common reason to populate"
                onChange={(value) => {
                  setSelectedTemplate(value);
                  if (value) setRejectionReason(value);
                }}
                value={selectedTemplate}
                className="premium-select rounded-xl"
                size="large"
                allowClear
              >
                {REJECTION_TEMPLATES.map((tpl) => (
                  <Select.Option key={tpl.label} value={tpl.value}>
                    {tpl.label}
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              label="Detailed Reason (Sent to Driver)"
              required
              help="You can edit the template text above to be more specific."
              className="mb-0"
            >
              <Input.TextArea
                placeholder="Provide more specific details or select a template above..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={5}
                className="rounded-xl premium-textarea"
              />
            </Form.Item>
          </Form>
        </Modal>

        {/* Document History Modal */}
        <Modal
          title={
            <div className="flex items-center gap-2">
              <HistoryOutlined className="text-indigo-600" />
              <span>Document History: {capitalize(historyModalDoc?.type || "")}</span>
            </div>
          }
          open={!!historyModalDoc}
          onCancel={() => {
            setHistoryModalDoc(null);
            setDocumentHistory([]);
          }}
          footer={null}
          width={500}
          className="vd-modal"
        >
          <div className="py-4">
            {loadingAction?.startsWith("history-") ? (
              <div className="flex flex-col items-center py-10 gap-4">
                <Spin size="large" />
                <Text type="secondary">Fetching audit trail...</Text>
              </div>
            ) : documentHistory.length > 0 ? (
              <div className="space-y-4">
                {documentHistory.map((item, index) => (
                  <div
                    key={item.id || index}
                    className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 flex gap-4"
                  >
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${item.status === "verified"
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                          }`}
                      >
                        {item.status === "verified" ? (
                          <CheckCircleOutlined />
                        ) : (
                          <CloseCircleOutlined />
                        )}
                      </div>
                      {index !== documentHistory.length - 1 && (
                        <div className="w-[1px] h-full bg-gray-200 my-1" />
                      )}
                    </div>
                    <div className="flex-grow">
                      <div className="flex justify-between items-center mb-1">
                        <Tag
                          color={getStatusColor(item.status)}
                          className="text-[10px] m-0 border-none px-2 rounded-lg uppercase font-bold"
                        >
                          {item.status}
                        </Tag>
                        <Text type="secondary" className="text-[10px]">
                          {dayjs(item.created_at).format("MMM D, YYYY • hh:mm A")}
                        </Text>
                      </div>
                      {item.reason && (
                        <div className="bg-white dark:bg-gray-900 p-2 rounded-lg border border-gray-100 dark:border-gray-800 mt-2">
                          <Text className="text-xs text-gray-600 italic">"{item.reason}"</Text>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-10 opacity-50 flex flex-col items-center gap-2">
                <HistoryOutlined style={{ fontSize: 32 }} />
                <Text>No prior history found for this document.</Text>
              </div>
            )}
          </div>
        </Modal>
      </Drawer>

      <Modal
        title={
          <span className="flex items-center gap-2">
            {statusAction === "blocked" ? (
              <StopOutlined className="text-red-500" />
            ) : (
              <SyncOutlined className="text-orange-500" />
            )}
            {statusAction === "blocked"
              ? "Block Driver Account"
              : statusAction === "suspended"
                ? "Suspend Driver Account"
                : "Reject Driver Profile"}
          </span>
        }
        open={statusModalOpen}
        onOk={handleStatusSubmit}
        onCancel={() => setStatusModalOpen(false)}
        okText={
          statusAction === "blocked"
            ? "Block Driver"
            : statusAction === "suspended"
              ? "Suspend Driver"
              : "Reject Profile"
        }
        confirmLoading={loadingAction === statusAction}
        okButtonProps={{
          danger: statusAction === "blocked" || statusAction === "rejected",
          className:
            statusAction === "suspended"
              ? "bg-orange-500 hover:bg-orange-600 border-none"
              : "rounded-xl",
          style: { borderRadius: "12px" },
        }}
        cancelButtonProps={{ className: "rounded-xl" }}
        className="vd-modal"
      >
        <div className="py-4">
          <p className="mb-4 text-slate-600 dark:text-slate-300 text-sm">
            You are about to{" "}
            {statusAction === "blocked"
              ? "permanently block"
              : statusAction === "suspended"
                ? "temporarily suspend"
                : "reject"}{" "}
            <span className="font-bold text-slate-800 dark:text-slate-100">{driver?.full_name}</span>. The driver will
            be notified immediately.
          </p>
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Reason <span className="text-red-500">*</span>
            </label>
            <Input.TextArea
              rows={3}
              placeholder={`Enter the reason for ${statusAction}...`}
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              className="rounded-xl border-gray-200"
            />
            <div className="flex flex-wrap gap-1.5 mt-3">
              {(statusAction === "blocked" ? BLOCK_REASONS : SUSPEND_REASONS).map((reason, idx) => (
                <Tag
                  key={idx}
                  className="cursor-pointer hover:border-blue-400 hover:text-blue-600 transition-all m-0 px-3 py-1 text-[10px] rounded-full bg-slate-50 border-slate-100 text-slate-500 font-bold uppercase tracking-tight"
                  onClick={() => setStatusReason(reason)}
                >
                  {reason}
                </Tag>
              ))}
            </div>
          </div>
        </div>
      </Modal>
      {/* Ride Wallet Audited Adjustment Modal */}
      <Modal
        open={rwAdjustOpen}
        onCancel={() => setRwAdjustOpen(false)}
        onOk={handleDriverRideWalletAdjust}
        confirmLoading={rwAdjustSaving}
        title={`Adjust Ride Wallet — ${driver?.full_name || "Driver"}`}
        okText="Apply Audited Adjustment"
        destroyOnClose
      >
        <div className="space-y-4 pt-2">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex justify-between text-sm">
            <span className="text-slate-500">Current Ride Balance</span>
            <span className="font-bold">
              ₹{rideWalletSummary.available_balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Adjustment Type
            </label>
            <Radio.Group
              value={rwAdjustType}
              onChange={(e) => setRwAdjustType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio.Button value="CREDIT">Credit (+)</Radio.Button>
              <Radio.Button value="DEBIT">Debit (-)</Radio.Button>
            </Radio.Group>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Amount (₹ Ride Value)
            </label>
            <Input
              type="number"
              min="1"
              step="0.01"
              value={rwAdjustAmount}
              onChange={(e) => setRwAdjustAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Mandatory Audit Reason
            </label>
            <Input.TextArea
              rows={2}
              placeholder="Explain why this manual balance adjustment is needed..."
              value={rwAdjustReason}
              onChange={(e) => setRwAdjustReason(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </>
  );
};

export default DriverDetails;
