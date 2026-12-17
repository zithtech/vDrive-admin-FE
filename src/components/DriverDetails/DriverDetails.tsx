import React, { useState, useCallback, useEffect } from "react";
import {
  Drawer,
  Tag,
  Typography,
  Button,
  Space,
  Tooltip,
  Avatar,
  Rate,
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
const { Text, Title } = Typography;
import {
  UserOutlined,
  FileTextOutlined,
  BarChartOutlined,
  LineChartOutlined,
  EditOutlined,
  CloseOutlined,
  CloseCircleOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  PhoneOutlined,
  MailOutlined,
  ClockCircleOutlined,
  DownloadOutlined,
  EyeOutlined,
  StopOutlined,
  SafetyCertificateOutlined,
  CalendarOutlined,
  EnvironmentOutlined,
  WalletOutlined,
  RocketOutlined,
  HistoryOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { capitalize } from "../../utilities/capitalize";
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
        <div className="flex flex-col items-center justify-center h-full p-8 text-center bg-gray-50 dark:bg-slate-900">
          <div className="bg-white dark:bg-slate-800 p-12 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700">
            <UserOutlined style={{ fontSize: 64, color: "#cbd5e1", marginBottom: 24 }} />
            <Title level={3} className="text-gray-400 dark:text-slate-500">
              Driver Not Found
            </Title>
            <Text type="secondary" className="text-lg">
              We couldn't find the details for this driver. <br /> Please try refreshing the list.
            </Text>
            <Button
              type="primary"
              size="large"
              onClick={onClose}
              className="mt-8 px-8 h-12 rounded-xl text-lg font-medium"
            >
              Close
            </Button>
          </div>
        </div>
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

  const basicInfo = (
    <div className="space-y-6">
      {driver && <OnboardingStageStepper driver={driver} />}
      <div className="content-card p-6">
        <div className="flex justify-between items-start mb-6">
          <Title
            level={4}
            className="m-0 flex items-center gap-2 text-gray-800 dark:text-slate-100"
          >
            <UserOutlined className="text-blue-500" /> Driver Information
          </Title>
          {canUpdateDriver && (
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => {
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
                    driver?.dob || driver?.date_of_birth
                      ? dayjs(driver.dob || driver.date_of_birth)
                      : null,
                });
                setIsEditModalOpen(true);
              }}
              className="flex items-center gap-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg font-medium px-4 h-9"
            >
              Edit Profile
            </Button>
          )}
        </div>

        <div className="info-grid">
          <div className="info-item">
            <div className="info-icon-wrapper">
              <UserOutlined />
            </div>
            <div className="info-content">
              <span className="info-label">Full Name</span>
              <span className="info-value font-bold text-lg">
                {driver?.first_name || driver?.last_name
                  ? `${driver.first_name || ""} ${driver.last_name || ""}`.trim()
                  : driver?.full_name || "N/A"}
              </span>
              {driver?.t2driver && (
                <span className="text-[10px] font-bold bg-blue-50 text-blue-600 px-2 py-0.5 rounded mt-1 inline-block w-fit">
                  ID: {driver.t2driver}
                </span>
              )}
            </div>
          </div>

          <div className="info-item">
            <div className="info-icon-wrapper">
              <RocketOutlined />
            </div>
            <div className="info-content">
              <span className="info-label">Role & Status</span>
              <Space direction="vertical" size={4} className="mt-1">
                <Tag color="purple" className="premium-tag rounded-lg px-3 m-0">
                  {capitalize(driver?.role || "Normal")}
                </Tag>
                {driver?.onboarding_status && (
                  <Tag color="blue" className="rounded-lg text-[10px] m-0">
                    Onboarding: {capitalize(driver.onboarding_status)}
                  </Tag>
                )}
              </Space>
            </div>
          </div>

          <div className="info-item">
            <div className="info-icon-wrapper">
              <PhoneOutlined />
            </div>
            <div className="info-content">
              <span className="info-label">Phone Number</span>
              <span className="info-value">{driver?.phone_number || "N/A"}</span>
              <Text type="secondary" className="text-[10px]">
                Primary Contact
              </Text>
            </div>
          </div>

          <div className="info-item">
            <div className="info-icon-wrapper">
              <PhoneOutlined />
            </div>
            <div className="info-content">
              <span className="info-label">Alt Phone Number</span>
              <span className="info-value">{driver?.alternate_contact || "N/A"}</span>
              <Text type="secondary" className="text-[10px]">
                Alternative Contact
              </Text>
            </div>
          </div>

          <div className="info-item">
            <div className="info-icon-wrapper">
              <MailOutlined />
            </div>
            <div className="info-content">
              <span className="info-label">Email Address</span>
              <span className="info-value truncate max-w-[180px]">{driver?.email || "N/A"}</span>
            </div>
          </div>

          <div className="info-item">
            <div className="info-icon-wrapper">
              <CalendarOutlined />
            </div>
            <div className="info-content">
              <span className="info-label">Date of Birth</span>
              <span className="info-value">
                {driver?.dob || driver?.date_of_birth
                  ? dayjs(driver.dob || driver.date_of_birth).format("MMM D, YYYY")
                  : "N/A"}
              </span>
            </div>
          </div>

          <div className="info-item">
            <div className="info-icon-wrapper">
              <EnvironmentOutlined />
            </div>
            <div className="info-content">
              <span className="info-label">Address</span>
              <span className="info-value text-xs">
                {driver?.address?.street}, {driver?.address?.city},<br />
                {driver?.address?.state} - {driver?.address?.pincode}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="content-card p-4 bg-blue-50/30 dark:bg-blue-900/20 border-blue-100/50 dark:border-blue-800/30">
          <span className="info-label text-blue-400 dark:text-blue-300">Account Created</span>
          <p className="m-0 text-sm font-bold text-blue-900 dark:text-blue-100 mt-1">
            {driver?.created_at ? dayjs(driver.created_at).format("MMMM D, YYYY") : "N/A"}
          </p>
        </div>
        <div className="content-card p-4 bg-indigo-50/30 dark:bg-indigo-900/20 border-indigo-100/50 dark:border-indigo-800/30">
          <span className="info-label text-indigo-400 dark:text-indigo-300">Last Updated</span>
          <p className="m-0 text-sm font-bold text-indigo-900 dark:text-indigo-100 mt-1">
            {driver?.updated_at ? dayjs(driver.updated_at).format("MMMM D, YYYY") : "N/A"}
          </p>
        </div>
      </div>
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

  const documents = (
    <div className="grid grid-cols-1 gap-4">
      {driver?.documents && driver.documents.some((d: any) => d.license_status !== "verified") && (
        <div className="flex justify-end mb-2">
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            onClick={handleBulkVerify}
            loading={loadingAction === "bulk-verify"}
            className="bg-green-600 hover:bg-green-700 border-none shadow-md rounded-xl px-6 h-10 font-bold"
          >
            Verify All Documents
          </Button>
        </div>
      )}
      {driver?.documents?.map((originalDoc: any) => {
        const doc = { ...originalDoc };
        if (typeof doc.document_url === "string" && doc.document_url.startsWith("{")) {
          try { doc.document_url = JSON.parse(doc.document_url); } catch (e) { }
        }
        return (
          <div key={doc?.document_id} className="content-card p-2 document-preview-card">
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <FileTextOutlined />
                </div>
                <div>
                  <Title level={5} className="m-0 text-gray-800 dark:text-slate-100">
                    {capitalize(doc?.document_type?.replace(/_/g, " "))} Document
                  </Title>
                  {!doc?.document_type?.toLowerCase().includes("selfie") &&
                    !doc?.document_type?.toLowerCase().includes("police") && (
                      <Text type="secondary" className="text-[10px] font-mono tracking-wider">
                        #{doc?.extracted_data?.extracted_number || doc?.document_number || "N/A"}
                      </Text>
                    )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Tag color={getStatusColor(doc?.license_status)} className="status-badge m-0">
                  {capitalize(doc?.license_status)}
                </Tag>
                <Button
                  type="link"
                  size="small"
                  icon={<HistoryOutlined />}
                  onClick={() => handleShowHistory(doc.document_id || doc.id, doc.document_type)}
                  className="text-[10px] h-auto p-0 flex items-center gap-1 opacity-70 hover:opacity-100"
                >
                  View History
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-3">
                {doc?.document_url ? (
                  <>
                    {typeof doc.document_url === "object" &&
                      doc.document_url !== null &&
                      (doc.document_url.front || doc.document_url.back) ? (
                      <>
                        {doc.document_url.front && (
                          <Button
                            type="primary"
                            ghost
                            icon={<EyeOutlined />}
                            onClick={() => {
                              setPreviewDoc({
                                url: getMediaUrl(doc.document_url.front),
                                type: `${doc?.document_type} (Front)`,
                              });
                              setIsPreviewModalOpen(true);
                            }}
                            className="font-semibold rounded-lg dark:!text-blue-400 dark:!border-blue-500 dark:hover:!text-blue-300 dark:hover:!border-blue-400"
                          >
                            View Front
                          </Button>
                        )}
                        {doc.document_url.back && (
                          <Button
                            type="primary"
                            ghost
                            icon={<EyeOutlined />}
                            onClick={() => {
                              setPreviewDoc({
                                url: getMediaUrl(doc.document_url.back),
                                type: `${doc?.document_type} (Back)`,
                              });
                              setIsPreviewModalOpen(true);
                            }}
                            className="font-semibold rounded-lg dark:!text-blue-400 dark:!border-blue-500 dark:hover:!text-blue-300 dark:hover:!border-blue-400"
                          >
                            View Back
                          </Button>
                        )}
                      </>
                    ) : (
                      <Button
                        type="primary"
                        ghost
                        icon={<EyeOutlined />}
                        onClick={() => {
                          setPreviewDoc({
                            url: getMediaUrl(
                              typeof doc.document_url === "string"
                                ? doc.document_url
                                : doc.document_url?.url,
                            ),
                            type: doc?.document_type,
                          });
                          setIsPreviewModalOpen(true);
                        }}
                        className="font-semibold rounded-lg dark:!text-blue-400 dark:!border-blue-500 dark:hover:!text-blue-300 dark:hover:!border-blue-400"
                      >
                        View Document
                      </Button>
                    )}
                  </>
                ) : (
                  <Text type="secondary" className="text-[12px] italic">
                    No document file
                  </Text>
                )}

                {doc?.document_url && (
                  <Button
                    type="default"
                    icon={<DownloadOutlined />}
                    onClick={() => {
                      if (typeof doc?.document_url === "object" && doc.document_url !== null) {
                        if (doc.document_url.front)
                          window.open(getMediaUrl(doc.document_url.front), "_blank");
                        if (doc.document_url.back)
                          window.open(getMediaUrl(doc.document_url.back), "_blank");
                      } else {
                        window.open(
                          getMediaUrl(
                            typeof doc?.document_url === "string"
                              ? doc.document_url
                              : doc?.document_url?.url,
                          ),
                          "_blank",
                        );
                      }
                    }}
                    className="rounded-lg font-semibold dark:!bg-slate-700 dark:!text-slate-200 dark:!border-slate-600 dark:hover:!bg-slate-600 dark:hover:!text-white dark:hover:!border-slate-500"
                  >
                    Download
                  </Button>
                )}
              </div>
              <div>
                {(doc?.document_type?.toLowerCase().includes("license") ||
                  doc?.document_type?.toLowerCase().includes("dl")) && (
                    <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0">
                      <CalendarOutlined className="text-red-400" />
                      <div className="flex items-center gap-2">
                        <Text
                          type="secondary"
                          className="text-[10px] uppercase font-bold tracking-tighter whitespace-nowrap"
                        >
                          Expiry:
                        </Text>
                        <Text strong className="text-[12px] whitespace-nowrap">
                          {doc?.extracted_data?.extracted_expiry
                            ? doc.extracted_data.extracted_expiry
                            : doc?.expiry_date
                              ? dayjs(doc.expiry_date).format("MMM D, YYYY")
                              : "N/A"}
                        </Text>
                      </div>
                    </div>
                  )}
              </div>
            </div>

            <div className="flex justify-end items-center pt-3 mt-4 border-t border-gray-100 gap-3">
              {doc?.license_status !== "verified" && (
                <>
                  <Button
                    danger
                    ghost
                    icon={<CloseCircleOutlined />}
                    loading={loadingAction === `reject-${doc.document_id || doc.id}`}
                    onClick={() =>
                      setRejectModalDoc({
                        id: doc.document_id || doc.id,
                        type: doc.document_type || doc.type,
                      })
                    }
                    className="rounded-xl px-6"
                  >
                    Reject
                  </Button>
                  <Button
                    type="primary"
                    icon={<CheckCircleOutlined />}
                    className="bg-green-600 hover:bg-green-700 border-none shadow-sm rounded-xl px-6"
                    loading={loadingAction === `approve-${doc.document_id || doc.id}`}
                    onClick={() => handleDocumentApprove(doc.document_id || doc.id)}
                  >
                    Approve
                  </Button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const performance = (
    <div className="space-y-6">
      <div className="content-card p-6">
        <div className="flex justify-between items-center mb-6">
          <Title
            level={4}
            className="m-0 flex items-center gap-2 text-gray-800 dark:text-slate-100"
          >
            <BarChartOutlined className="text-blue-500" /> Performance Analytics
          </Title>
          <Radio.Group
            value={perfPeriod}
            onChange={(e) => setPerfPeriod(e.target.value)}
            buttonStyle="solid"
            size="small"
            className="period-toggle"
          >
            <Radio.Button value="Today">Today</Radio.Button>
            <Radio.Button value="Week">Week</Radio.Button>
            <Radio.Button value="Month">Month</Radio.Button>
          </Radio.Group>
        </div>

        {isPerfLoading ? (
          <div className="flex justify-center items-center py-12">
            <Spin size="large" />
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center justify-center mb-8">
              <div className="perf-score-container">
                <Progress
                  type="dashboard"
                  percent={dynamicMetrics?.completionRate || 0}
                  strokeColor={{ "0%": "#2563EB", "100%": "#3B82F6" }}
                  width={160}
                  strokeWidth={10}
                  gapDegree={60}
                  format={(percent) => (
                    <div className="flex flex-col items-center">
                      <span className="text-3xl font-extrabold text-gray-800 dark:text-slate-100">
                        {percent}%
                      </span>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500 font-bold uppercase tracking-widest mt-1">
                        Score
                      </span>
                    </div>
                  )}
                />
              </div>
              <Text type="secondary" className="mt-4 text-center text-sm px-8 max-w-xs mx-auto">
                Overall performance based on accepted and completed trips for the selected period.
              </Text>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="stat-box perf-metric-card bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-800/30 flex items-center gap-2 p-4">
                <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                  <WalletOutlined className="text-emerald-600 dark:text-emerald-400 text-lg" />
                </div>
                <div>
                  <Text
                    type="secondary"
                    className="info-label text-[10px] text-emerald-600 dark:text-emerald-400"
                  >
                    Earnings
                  </Text>
                  <div className="text-xl font-bold text-emerald-800 dark:text-emerald-100 mt-0.5 perf-stat-value">
                    ₹{(dynamicMetrics?.totalEarnings || 0).toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              <div className="stat-box perf-metric-card bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-800/30 flex items-center gap-2 p-4">
                <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
                  <ClockCircleOutlined className="text-blue-600 dark:text-blue-400 text-lg" />
                </div>
                <div>
                  <Text
                    type="secondary"
                    className="info-label text-[10px] text-blue-600 dark:text-blue-400"
                  >
                    Online Time
                  </Text>
                  <div className="text-xl font-bold text-blue-800 dark:text-blue-100 mt-0.5 perf-stat-value">
                    {((dynamicMetrics?.onlineMinutes || 0) / 60).toFixed(1)}h
                  </div>
                </div>
              </div>

              <div className="stat-box perf-metric-card bg-amber-50 dark:bg-amber-900/20 border-amber-100 dark:border-amber-800/30 flex items-center gap-2 p-4">
                <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
                  <UserOutlined className="text-amber-600 dark:text-amber-400 text-lg" />
                </div>
                <div>
                  <Text
                    type="secondary"
                    className="info-label text-[10px] text-amber-600 dark:text-amber-400"
                  >
                    Rating
                  </Text>
                  <div className="text-xl font-bold text-amber-800 dark:text-amber-100 mt-0.5 flex items-center gap-1 perf-stat-value">
                    {Number(dynamicMetrics?.rating || driver?.rating || 0).toFixed(1)}
                    <Rate
                      disabled
                      allowHalf
                      value={Number(dynamicMetrics?.rating || driver?.rating || 0)}
                      style={{ fontSize: 12, marginLeft: 4 }}
                    />
                  </div>
                </div>
              </div>

              <div className="stat-box perf-metric-card bg-purple-50 dark:bg-purple-900/20 border-purple-100 dark:border-purple-800/30 flex items-center gap-2 p-4">
                <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center">
                  <CheckCircleOutlined className="text-purple-600 dark:text-purple-400 text-lg" />
                </div>
                <div>
                  <Text
                    type="secondary"
                    className="info-label text-[10px] text-purple-600 dark:text-purple-400"
                  >
                    Acceptance
                  </Text>
                  <div className="text-xl font-bold text-purple-800 dark:text-purple-100 mt-0.5 perf-stat-value">
                    {dynamicMetrics?.acceptanceRate || 0}%
                  </div>
                </div>
              </div>
            </div>

            <div className="perf-summary-bar mb-6">
              <div className="perf-summary-item">
                <Text type="secondary" className="text-[10px] uppercase font-bold block mb-1">
                  Total
                </Text>
                <Text className="text-lg font-bold text-gray-700 dark:text-slate-200 perf-stat-value">
                  {dynamicMetrics?.totalTrips || 0}
                </Text>
              </div>
              <div className="perf-summary-item">
                <Text
                  type="secondary"
                  className="text-[10px] uppercase font-bold text-green-600 dark:text-green-400 block mb-1"
                >
                  Completed
                </Text>
                <Text className="text-lg font-bold text-green-600 dark:text-green-400 perf-stat-value">
                  {dynamicMetrics?.completedTrips || 0}
                </Text>
              </div>
              <div className="perf-summary-item">
                <Text
                  type="secondary"
                  className="text-[10px] uppercase font-bold text-red-500 dark:text-red-400 block mb-1"
                >
                  Cancelled
                </Text>
                <Text className="text-lg font-bold text-red-500 dark:text-red-400 perf-stat-value">
                  {dynamicMetrics?.cancelledTrips || 0}
                </Text>
              </div>
            </div>

            <div className="content-card p-4 bg-gray-50 dark:bg-slate-800 flex items-center gap-2 shadow-none border-dashed dark:border-slate-700 mt-auto">
              <div className="w-10 h-10 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center shadow-sm">
                <ClockCircleOutlined className="text-gray-400 dark:text-slate-500" />
              </div>
              <div>
                <Text
                  type="secondary"
                  className="text-[10px] font-bold block uppercase tracking-tight"
                >
                  Last Active
                </Text>
                <Text className="text-sm font-medium text-gray-600 dark:text-slate-300">
                  {driver?.performance?.last_active
                    ? dayjs(driver?.performance?.last_active)?.format("MMM D, YYYY • hh:mm A")
                    : "N/A"}
                </Text>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );

  const payments = (
    <div className="space-y-6">
      <div className="content-card p-6">
        <Title level={4} className="mb-6 flex items-center gap-2 text-gray-800 dark:text-slate-100">
          <WalletOutlined className="text-emerald-500" /> Payment Summary
        </Title>

        <div className="grid grid-cols-1 gap-4">
          <div className="stat-box bg-emerald-50/30 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-800/30">
            <Text
              type="secondary"
              className="info-label text-[10px] text-emerald-600 dark:text-emerald-400"
            >
              Total Earnings
            </Text>
            <div className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1">
              ₹{driver?.payments?.total_earnings?.toLocaleString() || 0}
            </div>
          </div>

          <div className="stat-box bg-blue-50/30 dark:bg-blue-900/20 border-blue-100 dark:border-blue-800/30 flex justify-between items-center">
            <div>
              <Text
                type="secondary"
                className="info-label text-[10px] text-blue-600 dark:text-blue-400"
              >
                Available Ride Wallet Balance (10x Value)
              </Text>
              <div className="text-xl font-bold text-blue-800 dark:text-blue-300 mt-1">
                ₹{rideWalletSummary.available_balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
              <Text type="secondary" className="text-[11px]">
                Never expires • Separate from earnings &amp; cash wallet
              </Text>
            </div>
            <WalletOutlined className="text-blue-200 dark:text-blue-800 text-3xl" />
          </div>
        </div>
      </div>
    </div>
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
    <div className="space-y-6">
      <div className="content-card p-6">
        <div className="flex justify-between items-center mb-6">
          <Title
            level={4}
            className="m-0 flex items-center gap-2 text-gray-800 dark:text-slate-100"
          >
            <WalletOutlined className="text-indigo-500" /> Ride Wallet (10x Value)
          </Title>
          <div className="flex items-center gap-2">
            {rideWalletSummary.available_balance > 0 ? (
              <Tag color="#4ade80" className="status-badge border-none text-green-900">
                Ride Eligible
              </Tag>
            ) : (
              <Tag color="#f87171" className="status-badge border-none text-white">
                Recharge Required
              </Tag>
            )}
            {canAdjustRideWallet && (
              <Button
                size="small"
                type="primary"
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
          </div>
        </div>

        {rideWalletLoading ? (
          <div className="flex justify-center py-8">
            <Spin />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="stat-box">
                <Text type="secondary" className="info-label text-[10px]">
                  Available
                </Text>
                <div className="font-bold text-base text-emerald-600 dark:text-emerald-400 mt-1">
                  ₹{rideWalletSummary.available_balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="stat-box">
                <Text type="secondary" className="info-label text-[10px]">
                  Credited (10x)
                </Text>
                <div className="font-bold text-base text-gray-800 dark:text-slate-100 mt-1">
                  ₹{rideWalletSummary.total_credited.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="stat-box">
                <Text type="secondary" className="info-label text-[10px]">
                  Ride Deducted
                </Text>
                <div className="font-bold text-base text-rose-600 dark:text-rose-400 mt-1">
                  ₹{rideWalletSummary.total_deducted.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div>
              <Text strong className="block text-xs uppercase text-gray-500 mb-2">
                Recent Ledger Activity ({rideWalletTxns.length})
              </Text>
              {rideWalletTxns.length === 0 ? (
                <div className="text-xs text-gray-400 py-4 text-center border border-dashed rounded-xl">
                  No ride wallet transactions yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {rideWalletTxns.slice(0, 10).map((tx) => {
                    const isDebit =
                      tx.transaction_type === "DEBIT" ||
                      (tx.transaction_type === "ADJUSTMENT" &&
                        Number(tx.balance_after) < Number(tx.balance_before));
                    return (
                      <div
                        key={tx.id}
                        className="p-2.5 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-gray-800 dark:text-slate-100 truncate">
                            {tx.description}
                          </div>
                          <div className="text-[11px] text-gray-400">
                            {tx.source} • {dayjs(tx.created_at).format("DD MMM, hh:mm A")}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`font-bold ${isDebit ? "text-rose-600" : "text-emerald-600"}`}>
                            {isDebit ? "-" : "+"}₹{Number(tx.amount).toLocaleString("en-IN")}
                          </div>
                          <div className="text-[10px] text-gray-400">
                            Bal: ₹{Number(tx.balance_after).toLocaleString("en-IN")}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {rideWalletPayments.length > 0 && (
              <div>
                <Text strong className="block text-xs uppercase text-gray-500 mb-2">
                  Actual Recharge Payments ({rideWalletPayments.length})
                </Text>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {rideWalletPayments.slice(0, 5).map((p) => (
                    <div
                      key={p.id}
                      className="p-2 rounded-lg bg-gray-50 dark:bg-slate-800/50 flex justify-between text-xs"
                    >
                      <span>
                        Paid ₹{Number(p.actual_payment_amount)} → ₹{Number(p.ride_value)}
                      </span>
                      <Tag color={p.payment_status === "PAID" ? "green" : "default"} className="m-0">
                        {p.payment_status}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
  const activity = (
    <div className="space-y-6">
      <div className="content-card p-6">
        <div className="flex justify-between items-center mb-6">
          <Title
            level={4}
            className="m-0 flex items-center gap-2 text-gray-800 dark:text-slate-100"
          >
            <LineChartOutlined className="text-blue-500" /> Ride Activity
          </Title>
          <div className="flex gap-2">
            <Select
              size="small"
              value={historyStatus}
              onChange={setHistoryStatus}
              className="w-32"
              options={[
                { label: "All Status", value: "all" },
                { label: "Completed", value: "Completed" },
                { label: "Cancelled", value: "Cancelled" },
              ]}
            />
            <Radio.Group
              value={historyPeriod}
              onChange={(e) => setHistoryPeriod(e.target.value)}
              buttonStyle="solid"
              size="small"
              className="period-toggle"
            >
              <Radio.Button value="Today">Today</Radio.Button>
              <Radio.Button value="Week">Week</Radio.Button>
              <Radio.Button value="Month">Month</Radio.Button>
            </Radio.Group>
          </div>
        </div>

        {isHistoryLoading ? (
          <div className="flex justify-center items-center py-12">
            <Spin size="large" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Activity Summary Header */}
            <div className="grid grid-cols-3 gap-2 mb-2">
              <div className="bg-gray-50 dark:bg-slate-800/50 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                <Text type="secondary" className="text-[10px] uppercase font-bold block">
                  Total Trips
                </Text>
                <Text className="text-lg font-bold text-gray-800 dark:text-slate-100">
                  {historyMetrics?.totalTrips || 0}
                </Text>
              </div>
              <div className="bg-emerald-50/50 dark:bg-emerald-900/20 p-3 rounded-xl border border-emerald-100 dark:border-emerald-800/30">
                <Text
                  type="secondary"
                  className="text-[10px] uppercase font-bold block text-emerald-600 dark:text-emerald-400"
                >
                  Earnings
                </Text>
                <Text className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                  ₹{(historyMetrics?.totalEarnings || 0).toLocaleString()}
                </Text>
              </div>
              <div className="bg-blue-50/50 dark:bg-blue-900/20 p-3 rounded-xl border border-blue-100 dark:border-blue-800/30">
                <Text
                  type="secondary"
                  className="text-[10px] uppercase font-bold block text-blue-600 dark:text-blue-400"
                >
                  Success Rate
                </Text>
                <Text className="text-lg font-bold text-blue-700 dark:text-blue-300">
                  {historyMetrics?.completionRate || 0}%
                </Text>
              </div>
            </div>

            <div className="space-y-4">
              {rideHistory.length > 0 ? (
                rideHistory.map((trip: any) => (
                  <div
                    key={trip.id}
                    className="trip-card bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <Text type="secondary" className="text-[10px] font-mono block">
                          #{trip.trip_code || trip.id?.toString().slice(-6).toUpperCase()} •{" "}
                          {trip.date}
                        </Text>
                        <Text strong className="text-gray-800 dark:text-slate-200">
                          {trip.time}
                        </Text>
                      </div>
                      <Tag
                        color={trip.status === "Completed" ? "success" : "error"}
                        className="m-0 px-3 rounded-full font-bold text-[10px]"
                      >
                        {trip.status.toUpperCase()}
                      </Tag>
                    </div>

                    <div className="relative pl-6 py-1 space-y-3">
                      <div className="absolute left-1.5 top-2.5 bottom-2.5 w-[1.5px] bg-gray-100 dark:bg-slate-700 dashed-line"></div>

                      <div className="relative">
                        <div className="absolute -left-[22px] top-1.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-800 shadow-sm"></div>
                        <Text className="text-sm text-gray-700 dark:text-slate-300 line-clamp-1">
                          {trip.pickup}
                        </Text>
                      </div>

                      <div className="relative">
                        <div className="absolute -left-[22px] top-1.5 w-3 h-3 rounded-full bg-red-500 border-2 border-white dark:border-slate-800 shadow-sm"></div>
                        <Text className="text-sm text-gray-700 dark:text-slate-300 line-clamp-1">
                          {trip.drop}
                        </Text>
                      </div>
                    </div>

                    <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-50 dark:border-slate-700">
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1">
                          <RocketOutlined className="text-gray-400 dark:text-slate-500 text-xs" />
                          <Text type="secondary" className="text-xs">
                            {trip.distance}
                          </Text>
                        </div>
                        <div className="flex items-center gap-1">
                          <UserOutlined className="text-gray-400 dark:text-slate-500 text-xs" />
                          <Text type="secondary" className="text-xs">
                            {trip.customer?.name}
                          </Text>
                        </div>
                      </div>
                      <Text
                        className={`text-lg font-black ${trip.status === "Cancelled" ? "text-gray-400 dark:text-slate-500 line-through" : "text-emerald-600 dark:text-emerald-400"}`}
                      >
                        ₹{trip.amount?.toLocaleString()}
                      </Text>
                    </div>

                    {trip.customer?.rating && (
                      <div className="mt-2 flex items-center gap-2">
                        <Rate
                          disabled
                          allowHalf
                          value={trip.customer.rating}
                          style={{ fontSize: 10 }}
                        />
                        {trip.customer.feedback && (
                          <Text
                            type="secondary"
                            className="text-[10px] italic overflow-hidden text-ellipsis whitespace-nowrap max-w-[200px]"
                          >
                            "{trip.customer.feedback}"
                          </Text>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="w-16 h-16 rounded-full bg-gray-50 dark:bg-slate-800 flex items-center justify-center mb-4">
                    <HistoryOutlined style={{ fontSize: 32, color: "#cbd5e1" }} />
                  </div>
                  <Text type="secondary" className="font-medium">
                    No ride activity found for this period.
                  </Text>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
  // ── Subscription Eligibility Tab ──────────────────────────────────────

  const subscriptionEligibilityContent = (
    <div className="space-y-6">
      <div className="content-card p-6">
        <div className="flex justify-between items-center mb-4">
          <Title
            level={4}
            className="m-0 flex items-center gap-2 text-gray-800 dark:text-slate-100"
          >
            <SafetyCertificateOutlined className="text-emerald-500" /> Ride Eligibility Policy
          </Title>
          <Tag color="#10b981" className="status-badge border-none text-white">
            Ride Wallet Active
          </Tag>
        </div>

        <Text type="secondary" className="block mb-4 text-sm">
          Subscription tier restrictions (Basic / Elite / Premium) have been permanently removed.
          All verified drivers are eligible for every ride type anytime, subject to having a
          sufficient non-expiring Ride Wallet balance.
        </Text>

        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-between">
          <div>
            <Text strong className="block text-emerald-900 dark:text-emerald-200">
              Current Available Ride Value
            </Text>
            <Text type="secondary" className="text-xs">
              Deducted only after a ride is successfully completed
            </Text>
          </div>
          <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
            ₹{rideWalletSummary.available_balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>
    </div>
  );

  const segments = [
    {
      label: (
        <Tooltip title="Basic Information">
          <UserOutlined />
        </Tooltip>
      ),
      key: "1",
      content: basicInfo,
    },

    {
      label: (
        <Tooltip title="Documents">
          <FileTextOutlined />
        </Tooltip>
      ),
      key: "3",
      content: documents,
    },
    {
      label: (
        <Tooltip title="Performance">
          <BarChartOutlined />
        </Tooltip>
      ),
      key: "4",
      content: performance,
    },
    {
      label: (
        <Tooltip title="Payments">
          <WalletOutlined />
        </Tooltip>
      ),
      key: "5",
      content: payments,
    },
    {
      label: (
        <Tooltip title="Ride Wallet">
          <SyncOutlined />
        </Tooltip>
      ),
      key: "6",
      content: rechargePlanInfo,
    },
    {
      label: (
        <Tooltip title="Activity Log">
          <LineChartOutlined />
        </Tooltip>
      ),
      key: "7",
      content: activity,
    },
    {
      label: (
        <Tooltip title="Ride Eligibility">
          <SafetyCertificateOutlined />
        </Tooltip>
      ),
      key: "8",
      content: subscriptionEligibilityContent,
    },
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
  return (
    <>
      <Drawer
        title={null}
        placement="right"
        width={720}
        onClose={onClose}
        open={open}
        closable={false}
        destroyOnClose={true}
        className="driver-details-drawer"
        styles={{
          body: {
            padding: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          },
        }}
      >
        <div className="flex-shrink-0">
          <div className="driver-details-header">
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-6">
                <div className="driver-avatar-wrapper overflow-hidden rounded-full border-4 border-white/20 shadow-xl group cursor-pointer">
                  <Image
                    width={100}
                    height={100}
                    src={getMediaUrl(driver?.profilePicUrl || driver?.profile_pic_url)}
                    className="object-cover rounded-full"
                    rootClassName="rounded-full"
                    style={{
                      objectFit: "cover",
                      borderRadius: "50%",
                      aspectRatio: "1/1",
                    }}
                    preview={{
                      mask: (
                        <div className="text-[10px] font-bold rounded-full flex items-center justify-center h-full w-full">
                          PREVIEW
                        </div>
                      ),
                    }}
                    fallback="https://ui-avatars.com/api/?name=${encodeURIComponent(driver?.full_name || 'Driver')}&background=6366f1&color=fff"
                  />
                </div>
                <div className="text-white">
                  <div className="text-3xl font-extrabold tracking-tight">
                    {driver?.first_name || driver?.last_name
                      ? `${driver.first_name || ""} ${driver.last_name || ""}`.trim()
                      : driver?.full_name || "N/A"}
                  </div>
                  <p className="m-0 text-blue-100/80 text-sm font-medium mt-1 flex items-center gap-2">
                    <SafetyCertificateOutlined className="text-blue-300" />
                    DRIVER ID: {driver?.driverId || driver?.driver_id || driver?.id || "N/A"}
                  </p>
                  <div className="mt-3 flex gap-2">
                    {driver?.availability?.online ? (
                      <Tag
                        color="#4ade80"
                        className="m-0 border-none px-3 font-bold rounded-full text-green-900 shadow-sm"
                      >
                        <SyncOutlined spin className="mr-1" /> ONLINE
                      </Tag>
                    ) : (
                      <Tag
                        color="#94a3b8"
                        className="m-0 border-none px-3 font-bold rounded-full text-white shadow-sm"
                      >
                        OFFLINE
                      </Tag>
                    )}
                    <Tag
                      color="#6366f1"
                      className="m-0 border-none px-3 font-bold rounded-full text-white shadow-sm uppercase"
                    >
                      {driver?.role || "Normal"}
                    </Tag>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Dropdown
                  menu={{ items: getStatusMenuItems() }}
                  trigger={["click"]}
                  placement="bottomRight"
                >
                  <Button
                    type="primary"
                    shape="circle"
                    icon={<SettingOutlined />}
                    className="bg-white/10 hover:bg-white/20 border-white/20 text-white backdrop-blur-md"
                  />
                </Dropdown>
                <Button
                  type="primary"
                  shape="circle"
                  icon={<CloseOutlined />}
                  onClick={onClose}
                  className="bg-white/10 hover:bg-white/20 border-white/20 text-white backdrop-blur-md"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 py-6 overflow-y-auto custom-scrollbar bg-slate-50 dark:bg-[#0f172a]">
          {(driver?.status === "blocked" || driver?.status === "suspended") && (
            <div className="mx-6 mb-6">
              <div
                className={`p-4 rounded-xl border flex items-start gap-4 ${driver.status === "blocked" ? "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/30" : "bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800/30"}`}
              >
                <div
                  className={`text-2xl mt-1 ${driver.status === "blocked" ? "text-red-500" : "text-orange-500"}`}
                >
                  {driver.status === "blocked" ? <StopOutlined /> : <ClockCircleOutlined />}
                </div>
                <div>
                  <h3
                    className={`font-bold m-0 text-lg ${driver.status === "blocked" ? "text-red-700 dark:text-red-400" : "text-orange-700 dark:text-orange-400"}`}
                  >
                    Account {driver.status === "blocked" ? "Blocked" : "Suspended"}
                  </h3>
                  <p
                    className={`mt-1 mb-0 text-sm ${driver.status === "blocked" ? "text-red-600 dark:text-red-300" : "text-orange-600 dark:text-orange-300"}`}
                  >
                    <strong>Reason: </strong>{" "}
                    {(driver as any).status_reason || "No specific reason provided."}
                  </p>
                  {(driver as any).status_updated_at && (
                    <p
                      className={`mt-1 mb-0 text-xs ${driver.status === "blocked" ? "text-red-400 dark:text-red-500" : "text-orange-400 dark:text-orange-500"}`}
                    >
                      Applied on:{" "}
                      {dayjs((driver as any).status_updated_at).format("MMM D, YYYY • hh:mm A")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="custom-navigation mb-8">
            {segments.map(({ key }) => (
              <div
                key={key}
                className={`nav-item ${activeKey === key ? "active" : ""}`}
                onClick={() => setActiveKey(key)}
              >
                <div className="nav-icon">
                  {key === "1" && <UserOutlined />}
                  {key === "3" && <FileTextOutlined />}
                  {key === "4" && <BarChartOutlined />}
                  {key === "5" && <WalletOutlined />}
                  {key === "6" && <SyncOutlined />}
                  {key === "7" && <LineChartOutlined />}
                  {key === "8" && <SafetyCertificateOutlined />}
                </div>
                <span className="nav-label">
                  {key === "1" && "BASIC"}
                  {key === "3" && "DOCS"}
                  {key === "4" && "STATS"}
                  {key === "5" && "WALLET"}
                  {key === "6" && "PLAN"}
                  {key === "7" && "ACTIVITY"}
                  {key === "8" && "ACCESS"}
                </span>
              </div>
            ))}
          </div>

          <div className="px-6 pb-24">
            <div key={activeKey} className="animate-in fade-in slide-in-from-bottom-4 duration-300">
              {segments.find((tab) => tab.key === activeKey)?.content}
            </div>
          </div>
        </div>

        {/* Edit Profile Modal - Redesigned to match screenshot */}
        <Modal
          open={isEditModalOpen}
          onCancel={() => setIsEditModalOpen(false)}
          footer={null}
          width={1200}
          centered
          closable={false}
          className="screenshot-style-modal"
          bodyStyle={{ padding: 0, overflow: "hidden" }}
        >
          <div className="flex h-[560px]">
            {/* Left Sidebar - Purple */}
            <div className="w-[280px] bg-[#9c6cf2] px-8 py-8 flex flex-col justify-between text-white relative overflow-hidden flex-shrink-0">
              <div className="relative z-10">
                <span className="text-[9px] font-bold tracking-[0.2em] opacity-70 uppercase">
                  Account
                </span>
                <h2 className="text-xl font-bold mt-1 mb-2 leading-tight">Edit your profile</h2>
                <p className="text-[11px] opacity-80 leading-relaxed font-medium">
                  Keep your details fresh — it helps us deliver a more tailored experience.
                </p>

                <div className="flex flex-col items-center mt-10">
                  <div className="relative">
                    <Avatar
                      size={100}
                      src={getMediaUrl(driver?.profilePicUrl || driver?.profile_pic_url)}
                      className="bg-[#b492f5] border-[3px] border-[#b492f5]/30 text-2xl font-bold shadow-2xl"
                    >
                      {driver?.first_name?.charAt(0)}
                      {driver?.last_name?.charAt(0)}
                    </Avatar>
                    <div className="absolute bottom-1 right-1 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-lg cursor-pointer hover:scale-105 transition-transform">
                      <EditOutlined className="text-[#9c6cf2] text-sm" />
                    </div>
                  </div>
                  <div className="mt-4 text-center">
                    <h3 className="text-base font-bold m-0">
                      {driver?.first_name} {driver?.last_name}
                    </h3>
                    <span className="text-[10px] opacity-70 font-medium capitalize">
                      {driver?.role || "Normal"} member
                    </span>
                  </div>
                </div>
              </div>

              {/* Background decorative circle */}
              <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>

              <div className="relative z-10 flex items-center gap-2 text-[9px] opacity-70 font-bold tracking-tight">
                <SafetyCertificateOutlined className="text-white" />
                Your information is encrypted & private.
              </div>
            </div>

            {/* Right Content Area */}
            <div className="flex-1 bg-white dark:bg-slate-800 flex flex-col">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-bold text-[#1e293b] dark:text-slate-100 m-0">
                    Personal information
                  </h2>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 font-medium">
                    Update your details below
                  </p>
                </div>
                <Button
                  type="text"
                  icon={<CloseOutlined />}
                  onClick={() => setIsEditModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg"
                />
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-4 custom-scrollbar">
                <Form
                  form={form}
                  layout="vertical"
                  onFinish={handleUpdateProfile}
                  initialValues={driver || {}}
                  className="screenshot-form"
                >
                  <div className="mb-5">
                    <span className="text-[9px] font-black text-slate-400 tracking-[0.12em] uppercase block mb-4">
                      Basic Details
                    </span>
                    <div className="grid grid-cols-4 gap-3">
                      <Form.Item name="first_name" label="First Name" className="col-span-2">
                        <Input prefix={<UserOutlined />} placeholder="First Name" />
                      </Form.Item>
                      <Form.Item name="last_name" label="Last Name" className="col-span-2">
                        <Input prefix={<UserOutlined />} placeholder="Last Name" />
                      </Form.Item>
                      <Form.Item name="email" label="Email Address" className="col-span-2">
                        <Input prefix={<MailOutlined />} placeholder="you@example.com" />
                      </Form.Item>
                      <Form.Item name="phone_number" label="Phone Number" className="col-span-1">
                        <Input prefix={<PhoneOutlined />} placeholder="+91 98765 43210" />
                      </Form.Item>
                      <Form.Item name="alternate_contact" label="Alt Phone" className="col-span-1">
                        <Input prefix={<PhoneOutlined />} placeholder="+91 98765 00000" />
                      </Form.Item>
                      <Form.Item name="date_of_birth" label="Date of Birth" className="col-span-1">
                        <DatePicker className="w-full" placeholder="dd/mm/yyyy" />
                      </Form.Item>
                      <Form.Item name="gender" label="Gender" className="col-span-1">
                        <Select placeholder="Select gender">
                          <Select.Option value="male">Male</Select.Option>
                          <Select.Option value="female">Female</Select.Option>
                          <Select.Option value="other">Other</Select.Option>
                        </Select>
                      </Form.Item>
                      <Form.Item name="role" label="Membership" className="col-span-2">
                        <Select placeholder="Select role">
                          <Select.Option value="normal">Normal</Select.Option>
                          <Select.Option value="premium">Premium</Select.Option>
                          <Select.Option value="elite">Elite</Select.Option>
                        </Select>
                      </Form.Item>
                    </div>
                  </div>

                  <div className="mb-2">
                    <span className="text-[9px] font-black text-slate-400 tracking-[0.12em] uppercase block mb-4">
                      Address
                    </span>
                    <div className="grid grid-cols-4 gap-3">
                      <Form.Item name={["address", "street"]} label="Street" className="col-span-4">
                        <Input prefix={<EnvironmentOutlined />} placeholder="221B Baker Street" />
                      </Form.Item>
                      <Form.Item name={["address", "city"]} label="City" className="col-span-1">
                        <Input prefix={<EnvironmentOutlined />} placeholder="Mumbai" />
                      </Form.Item>
                      <Form.Item name={["address", "state"]} label="State" className="col-span-1">
                        <Input prefix={<EnvironmentOutlined />} placeholder="Maharashtra" />
                      </Form.Item>
                      <Form.Item
                        name={["address", "pincode"]}
                        label="PIN Code"
                        className="col-span-1"
                      >
                        <Input
                          prefix={<span className="text-slate-400 font-bold ml-1 mr-1">#</span>}
                          placeholder="400001"
                        />
                      </Form.Item>
                      <Form.Item
                        name={["address", "country"]}
                        label="Country"
                        className="col-span-1"
                      >
                        <Input prefix={<EnvironmentOutlined />} placeholder="India" />
                      </Form.Item>
                    </div>
                  </div>
                </Form>
              </div>

              <div className="px-6 py-3 border-t border-gray-100 dark:border-slate-700 flex justify-between items-center bg-gray-50/30 dark:bg-slate-800/50">
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                  Changes will be saved to your account.
                </span>
                <div className="flex gap-2">
                  <Button
                    onClick={() => setIsEditModalOpen(false)}
                    className="rounded-lg h-9 px-6 font-semibold text-xs border-gray-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 dark:bg-slate-800"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="primary"
                    onClick={() => form.submit()}
                    loading={loadingAction === "update-profile"}
                    className="bg-[#9c6cf2] hover:bg-[#8a5bd9] border-none rounded-lg h-9 px-6 font-semibold text-xs flex items-center gap-1.5"
                  >
                    <DownloadOutlined />
                    Save changes
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Modal>

        {/* Document Preview Modal */}
        <Modal
          title={`${capitalize(previewDoc?.type || "")} Preview`}
          open={isPreviewModalOpen}
          footer={null}
          onCancel={() => setIsPreviewModalOpen(false)}
          width={800}
          centered
          className="premium-modal"
        >
          <div className="flex justify-center bg-gray-50 p-6 rounded-2xl overflow-hidden min-h-[400px]">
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
          className="premium-modal"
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
          className="premium-modal"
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
                    className="p-4 rounded-xl bg-gray-50 border border-gray-100 flex gap-4"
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
                        <div className="bg-white p-2 rounded-lg border border-gray-100 mt-2">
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
        className="premium-modal"
      >
        <div className="py-4">
          <p className="mb-4 text-slate-600 text-sm">
            You are about to{" "}
            {statusAction === "blocked"
              ? "permanently block"
              : statusAction === "suspended"
                ? "temporarily suspend"
                : "reject"}{" "}
            <span className="font-bold text-slate-800">{driver?.full_name}</span>. The driver will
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
