import React, { useEffect, useState } from "react";
import {
  Avatar,
  Button,
  Drawer,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Radio,
  Spin,
  Table,
  Tag,
  Tooltip,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Eye,
  IndianRupee,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserCheck,
  Wallet,
} from "lucide-react";
import {
  rideWalletApi,
  type DriverRideWalletRow,
  type RideRechargePaymentRow,
  type RideWalletConfig,
  type RideWalletKpis,
  type RideWalletTransactionRow,
} from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { useHasPermission } from "../../hooks/usePermission";
import { getMediaUrl } from "../../components/DriverDetails/DriverDetails";

const formatINR = (val: number | string | null | undefined) => {
  const num = Number(val || 0);
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const DriverRideWalletsPage: React.FC = () => {
  const canAdjust = useHasPermission("recharge", "update");

  const [rows, setRows] = useState<DriverRideWalletRow[]>([]);
  const [total, setTotal] = useState(0);
  const [kpis, setKpis] = useState<RideWalletKpis | null>(null);
  const [walletConfig, setWalletConfig] = useState<RideWalletConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [balanceFilter, setBalanceFilter] = useState<"ALL" | "SUFFICIENT" | "LOW" | "ZERO">("ALL");

  // Inspect Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<DriverRideWalletRow | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [driverTransactions, setDriverTransactions] = useState<RideWalletTransactionRow[]>([]);
  const [driverPayments, setDriverPayments] = useState<RideRechargePaymentRow[]>([]);

  // Admin Adjustment Modal state
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<DriverRideWalletRow | null>(null);
  const [adjustType, setAdjustType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [adjustAmount, setAdjustAmount] = useState<number>(100);
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchWallets = async () => {
    try {
      setLoading(true);
      const data = await rideWalletApi.getWalletsOverview({
        page,
        limit: pageSize,
        search: debouncedSearch,
        balanceFilter,
      });
      setRows(data.data || []);
      setTotal(data.total || 0);
      setKpis(data.kpis || null);
      setWalletConfig(data.config || null);
    } catch (err: any) {
      messageApi.error(err?.response?.data?.message || "Failed to load driver ride wallets");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWallets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, debouncedSearch, balanceFilter]);

  const openInspectDrawer = async (record: DriverRideWalletRow) => {
    setSelectedDriver(record);
    setDrawerOpen(true);
    setDrawerLoading(true);
    try {
      const details = await rideWalletApi.getDriverWallet(record.driver_id, { limit: 50, offset: 0 });
      setDriverTransactions(details.transactions || []);
      setDriverPayments(details.recharge_payments || []);
      if (details.wallet) {
        setSelectedDriver((prev) =>
          prev
            ? {
                ...prev,
                available_balance: details.wallet!.available_balance,
                total_credited: details.wallet!.total_credited,
                total_deducted: details.wallet!.total_deducted,
                last_recharge_at: details.wallet!.last_recharge_at,
              }
            : prev,
        );
      }
    } catch (err: any) {
      messageApi.error(err?.response?.data?.message || "Failed to load driver wallet ledger");
    } finally {
      setDrawerLoading(false);
    }
  };

  const openAdjustModal = (record: DriverRideWalletRow) => {
    setAdjustTarget(record);
    setAdjustType("CREDIT");
    setAdjustAmount(100);
    setAdjustReason("");
    setAdjustModalOpen(true);
  };

  const currentAdjustBalance = Number(adjustTarget?.available_balance || 0);
  const projectedBalance =
    adjustType === "CREDIT"
      ? currentAdjustBalance + (adjustAmount || 0)
      : currentAdjustBalance - (adjustAmount || 0);

  const handleAdjustSubmit = async () => {
    if (!adjustTarget) return;
    if (!adjustAmount || adjustAmount <= 0) {
      messageApi.warning("Adjustment amount must be greater than ₹0");
      return;
    }
    if (adjustReason.trim().length < 3) {
      messageApi.warning("Please enter an audit reason (minimum 3 characters)");
      return;
    }
    if (adjustType === "DEBIT" && projectedBalance < 0) {
      messageApi.error("Debit adjustment cannot create a negative ride wallet balance");
      return;
    }

    try {
      setAdjustSubmitting(true);
      await rideWalletApi.adjustDriverWallet(adjustTarget.driver_id, {
        adjustment_type: adjustType,
        amount: adjustAmount,
        reason: adjustReason.trim(),
        idempotency_key: `adm_adj_${adjustTarget.driver_id}_${Date.now()}`,
      });
      messageApi.success("Ride wallet adjusted and logged to audit ledger");
      setAdjustModalOpen(false);
      await fetchWallets();
      if (drawerOpen && selectedDriver?.driver_id === adjustTarget.driver_id) {
        openInspectDrawer(adjustTarget);
      }
    } catch (err: any) {
      messageApi.error(err?.response?.data?.message || "Adjustment failed");
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const columns: ColumnsType<DriverRideWalletRow> = [
    {
      title: "Driver",
      key: "driver",
      render: (_, r) => (
        <div className="flex items-center gap-3">
          <Avatar
            src={r.profile_pic_url ? getMediaUrl(r.profile_pic_url) : undefined}
            className="bg-indigo-600 text-white font-bold shrink-0"
          >
            {(r.full_name || "D").charAt(0).toUpperCase()}
          </Avatar>
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 dark:text-white truncate">
              {r.full_name || "Unnamed Driver"}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {r.t2d_id || r.driver_id.slice(0, 8)} • {r.phone_number || "No phone"}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Available Ride Balance",
      dataIndex: "available_balance",
      render: (val, r) => (
        <div>
          <span
            className={`font-extrabold text-base ${
              Number(val) <= 0
                ? "text-rose-600 dark:text-rose-400"
                : r.is_low_balance
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {formatINR(val)}
          </span>
        </div>
      ),
    },
    {
      title: "Total Credited (10x)",
      dataIndex: "total_credited",
      render: (val) => (
        <span className="font-medium text-slate-700 dark:text-slate-200">{formatINR(val)}</span>
      ),
    },
    {
      title: "Total Ride Deductions",
      dataIndex: "total_deducted",
      render: (val) => (
        <span className="font-medium text-slate-600 dark:text-slate-300">{formatINR(val)}</span>
      ),
    },
    {
      title: "Eligibility",
      key: "eligibility",
      render: (_, r) => {
        if (Number(r.available_balance) <= 0) {
          return <Tag color="red">Insufficient (₹0)</Tag>;
        }
        if (r.is_low_balance) {
          return <Tag color="orange">Low Balance</Tag>;
        }
        return r.is_eligible ? (
          <Tag color="green">Ride Eligible</Tag>
        ) : (
          <Tag color="red">Below Minimum</Tag>
        );
      },
    },
    {
      title: "Last Recharge",
      dataIndex: "last_recharge_at",
      render: (val) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {val ? dayjs(val).format("DD MMM YYYY, hh:mm A") : "Never"}
        </span>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 140,
      render: (_, record) => (
        <div className="flex items-center gap-1">
          <Tooltip title="View Wallet Ledger & Payments">
            <Button
              size="small"
              icon={<Eye className="w-3.5 h-3.5" />}
              onClick={() => openInspectDrawer(record)}
            >
              Ledger
            </Button>
          </Tooltip>
          {canAdjust && (
            <Tooltip title="Manual Admin Adjustment">
              <Button
                size="small"
                type="text"
                icon={<SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />}
                onClick={() => openAdjustModal(record)}
              />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="w-full h-full overflow-y-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Wallet className="w-6 h-6 text-emerald-500" />
            Driver Ride Wallets
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Monitor separate non-expiring ride-value balances, inspect ledgers, and perform audited balance adjustments.
          </p>
        </div>

        <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchWallets} loading={loading}>
          Refresh
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Available Ride Value (Liability)
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatINR(kpis?.total_available_ride_value)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Credited: {formatINR(kpis?.total_ride_value_credited)} • Deducted:{" "}
            {formatINR(kpis?.total_ride_value_deducted)}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Actual Cash Collected (Razorpay)
          </div>
          <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1 flex items-center gap-1.5">
            <IndianRupee className="w-5 h-5" />
            {Number(kpis?.total_actual_cash_collected || 0).toLocaleString("en-IN", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Tracked independently from 10x ride value
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ride-Eligible Drivers
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
            {kpis?.eligible_drivers_count ?? 0}
            <span className="text-xs font-normal text-slate-400">
              / {kpis?.total_drivers ?? 0}
            </span>
            <UserCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Min required: {formatINR(walletConfig?.min_required_balance ?? 1)}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Low / Zero Balance Alerts
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-2">
            {(kpis?.low_balance_drivers_count ?? 0) + (kpis?.zero_balance_drivers_count ?? 0)}
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Low (≤{formatINR(walletConfig?.low_balance_threshold ?? 100)}):{" "}
            {kpis?.low_balance_drivers_count ?? 0} • Zero: {kpis?.zero_balance_drivers_count ?? 0}
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3 justify-between">
          <Input
            allowClear
            prefix={<Search className="w-4 h-4 text-slate-400" />}
            placeholder="Search driver name, phone, T2D ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="md:max-w-sm"
          />

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "ALL", label: "All Drivers" },
                { key: "SUFFICIENT", label: "Ride Eligible" },
                { key: "LOW", label: "Low Balance" },
                { key: "ZERO", label: "Insufficient (₹0)" },
              ] as const
            ).map((f) => (
              <Button
                key={f.key}
                size="small"
                type={balanceFilter === f.key ? "primary" : "default"}
                onClick={() => {
                  setBalanceFilter(f.key);
                  setPage(1);
                }}
              >
                {f.label}
              </Button>
            ))}
          </div>
        </div>

        <Table
          rowKey="driver_id"
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={false}
          scroll={{ x: 850 }}
        />

        <div className="flex justify-end pt-2">
          <Pagination
            current={page}
            pageSize={pageSize}
            total={total}
            showSizeChanger
            onChange={(p, ps) => {
              setPage(p);
              setPageSize(ps);
            }}
          />
        </div>
      </div>

      {/* Driver Wallet Ledger Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={680}
        title={
          selectedDriver ? (
            <div className="flex items-center justify-between pr-4">
              <div>
                <div className="font-bold text-base">{selectedDriver.full_name}</div>
                <div className="text-xs text-slate-500 font-normal">
                  {selectedDriver.t2d_id || selectedDriver.driver_id} • {selectedDriver.phone_number}
                </div>
              </div>
              {canAdjust && (
                <Button
                  type="primary"
                  size="small"
                  icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                  onClick={() => openAdjustModal(selectedDriver)}
                >
                  Adjust Balance
                </Button>
              )}
            </div>
          ) : (
            "Driver Ride Wallet"
          )
        }
      >
        {drawerLoading ? (
          <div className="flex justify-center py-12">
            <Spin />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                  AVAILABLE RIDE VALUE
                </div>
                <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">
                  {formatINR(selectedDriver?.available_balance)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500 font-semibold">TOTAL CREDITED</div>
                <div className="text-xl font-bold text-slate-800 dark:text-white mt-1">
                  {formatINR(selectedDriver?.total_credited)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500 font-semibold">TOTAL DEDUCTED</div>
                <div className="text-xl font-bold text-slate-800 dark:text-white mt-1">
                  {formatINR(selectedDriver?.total_deducted)}
                </div>
              </div>
            </div>

            {/* Transaction Ledger */}
            <div>
              <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 mb-3">
                Ride Wallet Transaction Ledger ({driverTransactions.length})
              </h3>
              {driverTransactions.length === 0 ? (
                <div className="text-sm text-slate-400 py-6 text-center border border-dashed rounded-xl">
                  No ride wallet transactions recorded yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {driverTransactions.map((tx) => {
                    const isDebit =
                      tx.transaction_type === "DEBIT" ||
                      (tx.transaction_type === "ADJUSTMENT" &&
                        Number(tx.balance_after) < Number(tx.balance_before));
                    return (
                      <div
                        key={tx.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                              isDebit
                                ? "bg-rose-100 text-rose-600 dark:bg-rose-950/40"
                                : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40"
                            }`}
                          >
                            {isDebit ? (
                              <ArrowDownRight className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                              {tx.description}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-2">
                              <span>{tx.transaction_reference}</span>
                              <span>•</span>
                              <Tag className="m-0 text-[10px]">{tx.source}</Tag>
                              <span>•</span>
                              <span>{dayjs(tx.created_at).format("DD MMM YY, hh:mm A")}</span>
                            </div>
                            {tx.actual_payment_amount && (
                              <div className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-0.5">
                                Actual Razorpay Paid: {formatINR(tx.actual_payment_amount)}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`font-bold text-sm ${
                              isDebit ? "text-rose-600" : "text-emerald-600"
                            }`}
                          >
                            {isDebit ? "-" : "+"}
                            {formatINR(tx.amount)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Bal: {formatINR(tx.balance_after)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Actual Recharge Payments */}
            <div>
              <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 mb-3">
                Recharge Payment Attempts ({driverPayments.length})
              </h3>
              {driverPayments.length === 0 ? (
                <div className="text-sm text-slate-400 py-5 text-center border border-dashed rounded-xl">
                  No recharge payments recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {driverPayments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {p.plan_name || `Paid ${formatINR(p.actual_payment_amount)}`}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          Order: {p.gateway_order_id}
                          {p.gateway_payment_id ? ` • Pay: ${p.gateway_payment_id}` : ""}
                        </div>
                        <div className="text-slate-400">
                          {dayjs(p.created_at).format("DD MMM YYYY, hh:mm A")}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          Paid {formatINR(p.actual_payment_amount)} → {formatINR(p.ride_value)}
                        </div>
                        <div className="mt-1 flex gap-1 justify-end">
                          <Tag color={p.payment_status === "PAID" ? "green" : p.payment_status === "FAILED" ? "red" : "gold"}>
                            {p.payment_status}
                          </Tag>
                          <Tag color={p.wallet_credit_status === "CREDITED" ? "blue" : "default"}>
                            {p.wallet_credit_status}
                          </Tag>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Audited Adjustment Modal */}
      <Modal
        open={adjustModalOpen}
        onCancel={() => setAdjustModalOpen(false)}
        onOk={handleAdjustSubmit}
        confirmLoading={adjustSubmitting}
        title={`Adjust Ride Wallet — ${adjustTarget?.full_name || ""}`}
        okText="Apply Audited Adjustment"
        destroyOnClose
      >
        <div className="space-y-4 pt-2">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 flex justify-between text-sm">
            <span className="text-slate-500">Current Available Ride Balance:</span>
            <span className="font-bold">{formatINR(currentAdjustBalance)}</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Adjustment Type
            </label>
            <Radio.Group
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio.Button value="CREDIT">Credit (+ Add Ride Value)</Radio.Button>
              <Radio.Button value="DEBIT">Debit (- Deduct Ride Value)</Radio.Button>
            </Radio.Group>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Amount (₹ Ride Value) *
            </label>
            <InputNumber
              min={0.01}
              precision={2}
              value={adjustAmount}
              onChange={(val) => setAdjustAmount(Number(val || 0))}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Mandatory Audit Reason *
            </label>
            <Input.TextArea
              rows={2}
              placeholder="Explain why this manual balance adjustment is being applied..."
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
            />
          </div>

          <div
            className={`rounded-lg p-3 border text-sm flex justify-between items-center ${
              projectedBalance < 0
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : "bg-emerald-50 border-emerald-200 text-emerald-800"
            }`}
          >
            <span>Projected Balance After Adjustment:</span>
            <span className="font-extrabold">{formatINR(projectedBalance)}</span>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default DriverRideWalletsPage;
