import React, { useEffect, useState } from "react";
import { Button, Input, Pagination, Select, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import { Download, History, RefreshCw, Search } from "lucide-react";
import { rideWalletApi, type RideWalletTransactionRow } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { asApiError } from "../../utils/apiError";

const formatINR = (val: number | string | null | undefined) => {
  const num = Number(val || 0);
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const RideWalletTransactionsPage: React.FC = () => {
  const [rows, setRows] = useState<RideWalletTransactionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      const res = await rideWalletApi.getGlobalTransactions({
        page,
        limit: pageSize,
        search: debouncedSearch,
        type: typeFilter,
        source: sourceFilter,
      });
      setRows(res.data || []);
      setTotal(res.total || 0);
    } catch (caught) {
      const err = asApiError(caught);
      messageApi.error(err?.response?.data?.message || "Failed to fetch ride wallet ledger");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, debouncedSearch, typeFilter, sourceFilter]);

  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const res = await rideWalletApi.getGlobalTransactions({
        page: 1,
        limit: 5000,
        search: debouncedSearch,
        type: typeFilter,
        source: sourceFilter,
      });
      const exportRows = (res.data || []).map((t) => ({
        Reference: t.transaction_reference,
        Date: dayjs(t.created_at).format("YYYY-MM-DD HH:mm:ss"),
        Driver: t.driver_name || t.driver_id,
        Phone: t.driver_phone || "",
        Type: t.transaction_type,
        Source: t.source,
        Amount_RideValue: Number(t.amount),
        Actual_Payment_INR:
          t.actual_payment_amount != null ? Number(t.actual_payment_amount) : "",
        Balance_Before: Number(t.balance_before),
        Balance_After: Number(t.balance_after),
        Trip_Or_Payment_Ref: t.trip_code || t.payment_reference || "",
        Status: t.status,
        Description: t.description,
      }));
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "RideWalletLedger");
      XLSX.writeFile(wb, `Ride_Wallet_Ledger_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`);
    } catch {
      messageApi.error("Failed to export ledger");
    } finally {
      setExporting(false);
    }
  };

  const columns: ColumnsType<RideWalletTransactionRow> = [
    {
      title: "Ref & Timestamp",
      key: "ref",
      render: (_, r) => (
        <div>
          <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
            {r.transaction_reference}
          </div>
          <div className="text-[11px] text-slate-500">
            {dayjs(r.created_at).format("DD MMM YYYY, hh:mm A")}
          </div>
        </div>
      ),
    },
    {
      title: "Driver",
      key: "driver",
      render: (_, r) => (
        <div>
          <div className="font-semibold text-slate-800 dark:text-slate-100">
            {r.driver_name || "Driver"}
          </div>
          <div className="text-xs text-slate-500">
            {r.t2d_id || r.driver_id.slice(0, 8)} • {r.driver_phone || "-"}
          </div>
        </div>
      ),
    },
    {
      title: "Type / Source",
      key: "type_source",
      render: (_, r) => (
        <div className="flex flex-wrap gap-1">
          <Tag
            color={
              r.transaction_type === "CREDIT"
                ? "green"
                : r.transaction_type === "DEBIT"
                  ? "red"
                  : "purple"
            }
          >
            {r.transaction_type}
          </Tag>
          <Tag color="blue">{r.source}</Tag>
        </div>
      ),
    },
    {
      title: "Ride Value Delta",
      key: "amount",
      render: (_, r) => {
        const isDebit =
          r.transaction_type === "DEBIT" ||
          (r.transaction_type === "ADJUSTMENT" && Number(r.balance_after) < Number(r.balance_before));
        return (
          <div>
            <span className={`font-bold ${isDebit ? "text-rose-600" : "text-emerald-600"}`}>
              {isDebit ? "-" : "+"}
              {formatINR(r.amount)}
            </span>
            {r.actual_payment_amount && (
              <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                Paid: {formatINR(r.actual_payment_amount)}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: "Balance Transition",
      key: "balances",
      render: (_, r) => (
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <span>{formatINR(r.balance_before)}</span>
          <span className="mx-1.5 text-slate-400">→</span>
          <span className="font-bold text-slate-900 dark:text-white">{formatINR(r.balance_after)}</span>
        </div>
      ),
    },
    {
      title: "Details / Ref",
      key: "desc",
      render: (_, r) => (
        <div className="max-w-xs">
          <div className="text-xs text-slate-700 dark:text-slate-200">{r.description}</div>
          {(r.trip_code || r.payment_reference) && (
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
              {r.trip_code || r.payment_reference}
            </div>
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
            <History className="w-6 h-6 text-indigo-500" />
            Immutable Ride Wallet Ledger
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Auditable ledger of 10x recharge credits, completed-ride deductions, and manual admin adjustments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchTransactions} loading={loading}>
            Refresh
          </Button>
          <Button
            type="primary"
            icon={<Download className="w-4 h-4" />}
            loading={exporting}
            onClick={handleExportExcel}
          >
            Export Excel
          </Button>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-4">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <Input
            allowClear
            prefix={<Search className="w-4 h-4 text-slate-400" />}
            placeholder="Search reference, driver name, phone, description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="sm:max-w-sm"
          />

          <div className="flex flex-wrap gap-2">
            <Select
              value={typeFilter}
              onChange={(val) => {
                setTypeFilter(val);
                setPage(1);
              }}
              style={{ width: 150 }}
              options={[
                { label: "All Types", value: "ALL" },
                { label: "CREDIT", value: "CREDIT" },
                { label: "DEBIT", value: "DEBIT" },
                { label: "ADJUSTMENT", value: "ADJUSTMENT" },
              ]}
            />
            <Select
              value={sourceFilter}
              onChange={(val) => {
                setSourceFilter(val);
                setPage(1);
              }}
              style={{ width: 185 }}
              options={[
                { label: "All Sources", value: "ALL" },
                { label: "RECHARGE (10x)", value: "RECHARGE" },
                { label: "PROMO_BONUS", value: "PROMO_BONUS" },
                { label: "REFERRAL_REWARD", value: "REFERRAL_REWARD" },
                { label: "COMPLETED_RIDE", value: "COMPLETED_RIDE" },
                { label: "ADMIN_ADJUSTMENT", value: "ADMIN_ADJUSTMENT" },
              ]}
            />
          </div>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={false}
          scroll={{ x: 900 }}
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
    </div>
  );
};

export default RideWalletTransactionsPage;
