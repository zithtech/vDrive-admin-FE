import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Input,
  InputNumber,
  Modal,
  Switch,
  Table,
  Tag,
  Tooltip,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  Coins,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { rideWalletApi, type RideRechargePlan } from "../../api/rideWalletApi";
import { messageApi } from "../../utilities/antdStaticHolder";
import { useHasPermission } from "../../hooks/usePermission";

const formatINR = (val: number | string) => {
  const num = Number(val || 0);
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

const RideRechargePlansPage: React.FC = () => {
  const canCreate = useHasPermission("recharge", "create");
  const canUpdate = useHasPermission("recharge", "update");

  const [plans, setPlans] = useState<RideRechargePlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingPlan, setEditingPlan] = useState<RideRechargePlan | null>(null);

  const [planName, setPlanName] = useState("");
  const [description, setDescription] = useState("");
  const [rechargeAmount, setRechargeAmount] = useState<number>(100);
  const [multiplier, setMultiplier] = useState<number>(10);
  const [customRideValue, setCustomRideValue] = useState<number | null>(null);
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const fetchPlans = async () => {
    try {
      setLoading(true);
      const list = await rideWalletApi.getPlans(true);
      setPlans(list);
    } catch (err: any) {
      messageApi.error(err?.response?.data?.message || "Failed to load recharge plans");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, []);

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (statusFilter === "ACTIVE" && !p.is_active) return false;
      if (statusFilter === "INACTIVE" && p.is_active) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        p.plan_name.toLowerCase().includes(q) ||
        String(p.recharge_amount).includes(q) ||
        String(p.ride_value).includes(q) ||
        (p.description || "").toLowerCase().includes(q)
      );
    });
  }, [plans, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    const activePlans = plans.filter((p) => p.is_active);
    const minRecharge =
      activePlans.length > 0
        ? Math.min(...activePlans.map((p) => Number(p.recharge_amount)))
        : 0;
    const maxRideValue =
      activePlans.length > 0
        ? Math.max(...activePlans.map((p) => Number(p.ride_value)))
        : 0;
    return {
      total: plans.length,
      active: activePlans.length,
      minRecharge,
      maxRideValue,
    };
  }, [plans]);

  const openCreateModal = () => {
    setEditingPlan(null);
    setPlanName("");
    setDescription("");
    setRechargeAmount(100);
    setMultiplier(10);
    setCustomRideValue(null);
    setDisplayOrder(plans.length + 1);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditModal = (plan: RideRechargePlan) => {
    setEditingPlan(plan);
    setPlanName(plan.plan_name);
    setDescription(plan.description || "");
    const amt = Number(plan.recharge_amount);
    const mult = Number(plan.conversion_multiplier) || 10;
    const val = Number(plan.ride_value);
    setRechargeAmount(amt);
    setMultiplier(mult);
    setCustomRideValue(Math.abs(val - amt * mult) > 0.01 ? val : null);
    setDisplayOrder(plan.display_order || 0);
    setIsActive(plan.is_active);
    setModalOpen(true);
  };

  const computedRideValue =
    customRideValue !== null && customRideValue > 0
      ? customRideValue
      : Math.round((rechargeAmount || 0) * (multiplier || 10) * 100) / 100;

  const handleSave = async () => {
    if (!planName.trim()) {
      messageApi.warning("Plan name is required");
      return;
    }
    if (!rechargeAmount || rechargeAmount <= 0) {
      messageApi.warning("Recharge amount must be greater than ₹0");
      return;
    }
    if (!multiplier || multiplier <= 0) {
      messageApi.warning("Conversion multiplier must be greater than 0");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        plan_name: planName.trim(),
        description: description.trim() || null,
        recharge_amount: rechargeAmount,
        conversion_multiplier: multiplier,
        ride_value: computedRideValue,
        display_order: displayOrder,
        is_active: isActive,
      };

      if (editingPlan) {
        await rideWalletApi.updatePlan(editingPlan.id, payload);
        messageApi.success("Recharge plan updated");
      } else {
        await rideWalletApi.createPlan(payload);
        messageApi.success("Recharge plan created");
      }
      setModalOpen(false);
      fetchPlans();
    } catch (err: any) {
      messageApi.error(err?.response?.data?.message || "Failed to save recharge plan");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (plan: RideRechargePlan, checked: boolean) => {
    try {
      setTogglingId(plan.id);
      await rideWalletApi.togglePlanStatus(plan.id, checked);
      setPlans((prev) =>
        prev.map((p) => (p.id === plan.id ? { ...p, is_active: checked } : p)),
      );
      messageApi.success(`Plan ${checked ? "activated" : "deactivated"}`);
    } catch (err: any) {
      messageApi.error(err?.response?.data?.message || "Failed to update status");
    } finally {
      setTogglingId(null);
    }
  };

  const columns: ColumnsType<RideRechargePlan> = [
    {
      title: "Order",
      dataIndex: "display_order",
      width: 75,
      render: (val) => (
        <span className="font-semibold text-slate-600 dark:text-slate-300">#{val}</span>
      ),
    },
    {
      title: "Plan Name",
      key: "plan_name",
      render: (_, record) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            {record.plan_name}
            <Tag color="blue" className="rounded-full text-[11px] font-bold">
              {Number(record.conversion_multiplier)}x Value
            </Tag>
          </div>
          {record.description && (
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
              {record.description}
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Driver Pays (Actual)",
      dataIndex: "recharge_amount",
      render: (val) => (
        <span className="font-bold text-slate-800 dark:text-slate-100">{formatINR(val)}</span>
      ),
    },
    {
      title: "Ride Wallet Receives",
      dataIndex: "ride_value",
      render: (val) => (
        <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-base">
          {formatINR(val)}
        </span>
      ),
    },
    {
      title: "Expiry / Refund",
      key: "policy",
      render: () => (
        <div className="flex flex-col text-xs text-slate-500 dark:text-slate-400">
          <span>Never Expires</span>
          <span>Non-Refundable</span>
        </div>
      ),
    },
    {
      title: "Status",
      key: "status",
      width: 130,
      render: (_, record) => (
        <div className="flex items-center gap-2">
          <Switch
            size="small"
            checked={record.is_active}
            loading={togglingId === record.id}
            disabled={!canUpdate}
            onChange={(checked) => handleToggleStatus(record, checked)}
          />
          <Tag color={record.is_active ? "green" : "default"}>
            {record.is_active ? "Active" : "Inactive"}
          </Tag>
        </div>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 90,
      render: (_, record) => (
        <Tooltip title={canUpdate ? "Edit Recharge Plan" : "No edit permission"}>
          <Button
            type="text"
            icon={<Edit3 className="w-4 h-4" />}
            disabled={!canUpdate}
            onClick={() => openEditModal(record)}
          />
        </Tooltip>
      ),
    },
  ];

  return (
    <div className="w-full h-full overflow-y-auto p-4 md:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-indigo-500" />
            10x Ride Recharge Plans
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure prepaid recharge denominations and ride-value conversion multipliers. Served directly to the Driver App.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchPlans} loading={loading}>
            Refresh
          </Button>
          {canCreate && (
            <Button
              type="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              Add Recharge Plan
            </Button>
          )}
        </div>
      </div>

      {/* Policy Banner */}
      <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/50 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm text-indigo-950 dark:text-indigo-200">
          <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>
            <strong>Active Business Model:</strong> Subscriptions &amp; auto-renewals are retired.
            Drivers pay via Razorpay one-time checkout and receive non-expiring 10x ride value in their separate{" "}
            <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 text-xs">driver_ride_wallets</code> ledger.
          </span>
        </div>
        <Tag color="geekblue" className="m-0 font-semibold">
          Deducted Only On Ride Completion
        </Tag>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Configured Plans</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
            {stats.total}
            <Coins className="w-4 h-4 text-indigo-500" />
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active On Driver App</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.active}
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Minimum Recharge</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {formatINR(stats.minRecharge)}
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Max Ride Value Pack</div>
          <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1 flex items-center gap-1">
            {formatINR(stats.maxRideValue)}
            <Zap className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Filters + Table */}
      <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <Input
            allowClear
            prefix={<Search className="w-4 h-4 text-slate-400" />}
            placeholder="Search plan name or amount..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="sm:max-w-xs"
          />
          <div className="flex gap-2">
            {(["ALL", "ACTIVE", "INACTIVE"] as const).map((status) => (
              <Button
                key={status}
                type={statusFilter === status ? "primary" : "default"}
                size="small"
                onClick={() => setStatusFilter(status)}
              >
                {status === "ALL" ? "All Plans" : status === "ACTIVE" ? "Active" : "Inactive"}
              </Button>
            ))}
          </div>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={filteredPlans}
          loading={loading}
          pagination={{ pageSize: 15, showSizeChanger: false }}
          scroll={{ x: 760 }}
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        title={editingPlan ? `Edit Plan: ${editingPlan.plan_name}` : "Create 10x Recharge Plan"}
        okText={editingPlan ? "Save Changes" : "Create Plan"}
        destroyOnClose
      >
        <div className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Plan Name *
            </label>
            <Input
              placeholder="e.g. ₹100 Recharge"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Driver Pays (₹) *
              </label>
              <InputNumber
                min={1}
                precision={2}
                value={rechargeAmount}
                onChange={(val) => setRechargeAmount(Number(val || 0))}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Multiplier (x) *
              </label>
              <InputNumber
                min={0.1}
                step={0.5}
                precision={2}
                value={multiplier}
                onChange={(val) => setMultiplier(Number(val || 10))}
                className="w-full"
              />
            </div>
          </div>

          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 flex items-center justify-between">
            <div>
              <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                Ride Wallet Credit Value
              </div>
              <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatINR(computedRideValue)}
              </div>
            </div>
            <div className="w-44">
              <label className="block text-[11px] text-slate-500 mb-1">
                Optional Custom Ride Value
              </label>
              <InputNumber
                min={1}
                precision={2}
                placeholder={String(rechargeAmount * multiplier)}
                value={customRideValue}
                onChange={(v) => setCustomRideValue(v ? Number(v) : null)}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Display Order
              </label>
              <InputNumber
                min={0}
                value={displayOrder}
                onChange={(v) => setDisplayOrder(Number(v || 0))}
                className="w-full"
              />
            </div>
            <div className="flex items-center justify-between pt-4 px-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Active Plan
              </span>
              <Switch checked={isActive} onChange={setIsActive} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Description
            </label>
            <Input.TextArea
              rows={2}
              placeholder="Pay ₹100 and receive ₹1,000 usable ride value (10x benefit, never expires)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default RideRechargePlansPage;
