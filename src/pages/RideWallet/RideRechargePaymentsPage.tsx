import React, { useEffect, useState } from "react";
import { Button, Input, Modal, Pagination, Select, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Eye,
  IndianRupee,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { rideWalletApi, type RideRechargePaymentRow } from "../../api/rideWalletApi";
import axios from "../../api/axios";
import { messageApi } from "../../utilities/antdStaticHolder";

const formatINR = (val: number | string | null | undefined) => {
  const num = Number(val || 0);
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const RideRechargePaymentsPage: React.FC = () => {
  const [viewMode, setViewMode] = useState<"RIDE_WALLET" | "LEGACY">("RIDE_WALLET");
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [stats, setStats] = useState({
    total_actual_collected: 0,
    total_ride_value_credited: 0,
    paid_count: 0,
    pending_count: 0,
    failed_count: 0,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [detailModalRow, setDetailModalRow] = useState<RideRechargePaymentRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const fetchPayments = async () => {
    try {
      setLoading(true);
      if (viewMode === "RIDE_WALLET") {
        const res = await rideWalletApi.getRechargePayments({
          page,
          limit: pageSize,
          search: debouncedSearch,
          status: statusFilter,
        });
        setRows(res.data || []);
        setTotal(res.total || 0);
        if (res.stats) {
          setStats({
            total_actual_collected: Number(res.stats.total_actual_collected || 0),
            total_ride_value_credited: Number(res.stats.total_ride_value_credited || 0),
            paid_count: Number(res.stats.paid_count || 0),
            pending_count: Number(res.stats.pending_count || 0),
            failed_count: Number(res.stats.failed_count || 0),
          });
        }
      } else {
        const res = await axios.get("/api/recharge-plans/payments", {
          params: {
            page,
            limit: pageSize,
            search: debouncedSearch,
            status: statusFilter === "ALL" ? "" : statusFilter,
          },
        });
        setRows(res.data?.data?.data || []);
        setTotal(res.data?.data?.total || 0);
      }
    } catch (err: any) {
      messageApi.error(err?.response?.data?.message || "Failed to fetch recharge payments");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, page, pageSize, debouncedSearch, statusFilter]);

  const handleExport = async () => {
    try {
      setExporting(true);
      const res = await rideWalletApi.getRechargePayments({
        page: 1,
        limit: 5000,
        search: debouncedSearch,
        status: statusFilter,
      });
      const exportRows = (res.data || []).map((p) => ({
        Date: dayjs(p.created_at).format("YYYY-MM-DD HH:mm:ss"),
        Driver: p.driver_name || p.driver_id,
        Phone: p.driver_phone || "",
        Plan: p.plan_name || "",
        Actual_Paid_INR: Number(p.actual_payment_amount),
        Ride_Value_10x_INR: Number(p.ride_value),
        Order_ID: p.gateway_order_id,
        Payment_ID: p.gateway_payment_id || "",
        Payment_Status: p.payment_status,
        Wallet_Credit_Status: p.wallet_credit_status,
        Signature_Verified: p.gateway_signature_verified ? "YES" : "NO",
      }));
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "RechargePayments");
      XLSX.writeFile(wb, `Ride_Recharge_Payments_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`);
    } catch {
      messageApi.error("Failed to export recharge payments");
    } finally {
      setExporting(false);
    }
  };

  const columns: ColumnsType<RideRechargePaymentRow> = [
    {
      title: "Driver",
      key: "driver",
      render: (_, r) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {r.driver_name || "Driver"}
          </div>
          <div className="text-xs text-slate-500">
            {r.t2d_id || r.driver_id.slice(0, 8)} • {r.driver_phone || "-"}
          </div>
        </div>
      ),
    },
    {
      title: "Recharge Plan",
      key: "plan",
      render: (_, r) => (
        <div>
          <div className="font-medium text-slate-800 dark:text-slate-100">
            {r.plan_name || "Recharge Pack"}
          </div>
          <div className="text-xs text-slate-400">{Number(r.conversion_multiplier || 10)}x Ratio</div>
        </div>
      ),
    },
    {
      title: "Actual Paid (Razorpay)",
      dataIndex: "actual_payment_amount",
      render: (val) => (
        <span className="font-bold text-slate-900 dark:text-white">{formatINR(val)}</span>
      ),
    },
    {
      title: "10x Ride Value (+ Bonus)",
      dataIndex: "ride_value",
      render: (val, r) => (
        <div>
          <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatINR(val)}
          </span>
          {Number(r.bonus_ride_value || 0) > 0 && (
            <div className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
              +{formatINR(r.bonus_ride_value)} ({r.promo_code || "PROMO"})
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Gateway References",
      key: "gateway",
      render: (_, r) => (
        <div className="font-mono text-xs text-slate-600 dark:text-slate-300">
          <div>Ord: {r.gateway_order_id}</div>
          {r.gateway_payment_id && <div className="text-slate-400">Pay: {r.gateway_payment_id}</div>}
        </div>
      ),
    },
    {
      title: "Payment / Credit Status",
      key: "status",
      render: (_, r) => (
        <div className="flex flex-col gap-1 items-start">
          <Tag
            color={
              r.payment_status === "PAID"
                ? "green"
                : r.payment_status === "FAILED" || r.payment_status === "CANCELLED"
                  ? "red"
                  : "gold"
            }
          >
            {r.payment_status}
          </Tag>
          <Tag color={r.wallet_credit_status === "CREDITED" ? "blue" : "default"}>
            Wallet: {r.wallet_credit_status}
          </Tag>
        </div>
      ),
    },
    {
      title: "Timestamp",
      dataIndex: "created_at",
      render: (val) => (
        <span className="text-xs text-slate-500">
          {dayjs(val).format("DD MMM YYYY, hh:mm A")}
        </span>
      ),
    },
    {
      title: "Inspect",
      key: "inspect",
      width: 75,
      render: (_, r) => (
        <Tooltip title="Payment Details">
          <Button
            type="text"
            icon={<Eye className="w-4 h-4" />}
            onClick={() => setDetailModalRow(r)}
          />
        </Tooltip>
      ),
    },
  ];

  const legacyColumns: ColumnsType<any> = [
    {
      title: "Driver",
      render: (_, r) => (
        <div>
          <div className="font-semibold">{r.driver_name || "Driver"}</div>
          <div className="text-xs text-slate-400">{r.driver_phone || "-"}</div>
        </div>
      ),
    },
    { title: "Legacy Plan", dataIndex: "plan_name" },
    { title: "Amount", dataIndex: "amount", render: (v) => formatINR(v) },
    { title: "Status", dataIndex: "payment_status", render: (v) => <Tag>{v}</Tag> },
    { title: "Order ID", dataIndex: "razorpay_order_id" },
    {
      title: "Date",
      dataIndex: "created_at",
      render: (v) => dayjs(v).format("DD MMM YYYY, hh:mm A"),
    },
  ];

  return (
    <div className="w-full h-full overflow-y-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-indigo-500" />
            Recharge Payments History
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Actual Razorpay collections reconciled separately from 10x ride-value wallet credits.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="small"
            type={viewMode === "RIDE_WALLET" ? "primary" : "default"}
            onClick={() => {
              setViewMode("RIDE_WALLET");
              setPage(1);
            }}
          >
            Ride Wallet Recharges
          </Button>
          <Button
            size="small"
            type={viewMode === "LEGACY" ? "primary" : "default"}
            onClick={() => {
              setViewMode("LEGACY");
              setPage(1);
            }}
          >
            Legacy Subscription Archive
          </Button>
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchPayments} loading={loading}>
            Refresh
          </Button>
          {viewMode === "RIDE_WALLET" && (
            <Button
              type="primary"
              icon={<Download className="w-4 h-4" />}
              loading={exporting}
              onClick={handleExport}
            >
              Export Excel
            </Button>
          )}
        </div>
      </div>

      {viewMode === "RIDE_WALLET" && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs font-medium text-slate-500">Total Cash Collected</div>
            <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1 flex items-center gap-1">
              <IndianRupee className="w-5 h-5" />
              {stats.total_actual_collected.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs font-medium text-slate-500">10x Ride Value Credited</div>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
              {formatINR(stats.total_ride_value_credited)}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs font-medium text-slate-500">Successful Recharges</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
              {stats.paid_count}
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs font-medium text-slate-500">Pending / Failed</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-3">
              <span className="flex items-center gap-1 text-amber-600">
                <Clock className="w-4 h-4" /> {stats.pending_count}
              </span>
              <span className="flex items-center gap-1 text-rose-600">
                <XCircle className="w-4 h-4" /> {stats.failed_count}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-4">
        <div className="flex flex-wrap gap-3 justify-between">
          <Input
            allowClear
            prefix={<Search className="w-4 h-4 text-slate-400" />}
            placeholder="Search driver, phone, order ID, payment ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="sm:max-w-sm"
          />

          <Select
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            style={{ width: 170 }}
            options={[
              { label: "All Statuses", value: "ALL" },
              { label: "PAID", value: "PAID" },
              { label: "PENDING", value: "PENDING" },
              { label: "CREATED", value: "CREATED" },
              { label: "FAILED", value: "FAILED" },
            ]}
          />
        </div>

        <Table
          rowKey="id"
          columns={viewMode === "RIDE_WALLET" ? columns : legacyColumns}
          dataSource={rows}
          loading={loading}
          pagination={false}
          scroll={{ x: 880 }}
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

      <Modal
        open={!!detailModalRow}
        onCancel={() => setDetailModalRow(null)}
        footer={null}
        title="Recharge Payment Audit Record"
      >
        {detailModalRow && (
          <div className="space-y-3 text-sm pt-2">
            <div className="flex justify-between">
              <span className="text-slate-500">Driver</span>
              <span className="font-semibold">{detailModalRow.driver_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Actual Amount Paid</span>
              <span className="font-bold">{formatINR(detailModalRow.actual_payment_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">10x Ride Value Credited</span>
              <span className="font-extrabold text-emerald-600">
                {formatINR(detailModalRow.ride_value)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Gateway Order ID</span>
              <span className="font-mono text-xs">{detailModalRow.gateway_order_id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Gateway Payment ID</span>
              <span className="font-mono text-xs">{detailModalRow.gateway_payment_id || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Signature Verified</span>
              <Tag color={detailModalRow.gateway_signature_verified ? "green" : "orange"}>
                {detailModalRow.gateway_signature_verified ? "Verified" : "Pending / Unverified"}
              </Tag>
            </div>
            {detailModalRow.failure_reason && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs">
                Failure Reason: {detailModalRow.failure_reason}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RideRechargePaymentsPage;
