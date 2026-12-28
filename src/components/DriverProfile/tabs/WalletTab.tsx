import { useState } from "react";
import { Button, Input, Modal, Radio, Spin, message } from "antd";
import dayjs from "dayjs";
import { ArrowDownLeft, ArrowUpRight, Info } from "lucide-react";
import { rideWalletApi } from "../../../api/rideWalletApi";
import type { Driver } from "../../../store/slices/driverSlice";
import { useHasPermission } from "../../../hooks/usePermission";
import RechargePaymentList from "../../RechargePlans/RechargePaymentList";
import { Badge, MiniStat, SectionCard } from "../../ui";
import type { DriverRideWallet } from "../useDriverRideWallet";
import { driverIdOf, errText, formatDate, fullNameOf, inr } from "../profileUtils";

interface Props {
  driver: Driver;
  wallet: DriverRideWallet;
}

const WalletTab = ({ driver, wallet }: Props) => {
  const canAdjust = useHasPermission("recharge", "update");
  const { summary, transactions, payments, loading, reload } = wallet;
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const name = fullNameOf(driver);

  const adjust = async () => {
    const id = driverIdOf(driver);
    const amt = Number(amount);
    if (!id) return;
    if (!amt || amt <= 0) return message.warning("Amount must be greater than ₹0");
    if (reason.trim().length < 3) return message.warning("Please provide a reason (at least 3 characters)");
    if (type === "DEBIT" && summary.available_balance - amt < 0) return message.error("Debit cannot result in a negative ride wallet balance");
    try {
      setSaving(true);
      await rideWalletApi.adjustDriverWallet(id, {
        adjustment_type: type,
        amount: amt,
        reason: reason.trim(),
        idempotency_key: `drv_dtl_adj_${id}_${Date.now()}`,
      });
      message.success("Ride wallet balance adjusted");
      setOpen(false);
      setReason("");
      await reload();
    } catch (err) {
      message.error(errText(err, "Failed to adjust ride wallet"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Ride wallet"
        description="10x value · never expires · deducted after each completed ride"
        action={
          <>
            {summary.available_balance > 0 ? (
              <Badge tone="green" dot>
                Ride eligible
              </Badge>
            ) : (
              <Badge tone="red" dot>
                Recharge required
              </Badge>
            )}
            {canAdjust && (
              <Button
                size="small"
                onClick={() => {
                  setType("CREDIT");
                  setAmount("100");
                  setReason("");
                  setOpen(true);
                }}
              >
                Adjust
              </Button>
            )}
          </>
        }
      >
        {loading ? (
          <div className="flex justify-center py-8">
            <Spin />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">Available balance</p>
              <p className="m-0 text-[28px] leading-9 font-bold tabular-nums text-gray-900 dark:text-gray-50">
                {inr(summary.available_balance, 2)}
              </p>
              <p className="m-0 text-[12px] text-gray-400">
                Last recharge {formatDate(summary.last_recharge_at, "DD MMM YYYY, h:mm A") || "—"}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <MiniStat label="Total credited (10x)" value={inr(summary.total_credited, 2)} />
              <MiniStat label="Deducted for rides" value={inr(summary.total_deducted, 2)} tone="red" />
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Earnings">
        <div className="grid grid-cols-3 gap-3">
          <MiniStat label="Total earnings" value={inr(driver.payments?.total_earnings)} tone="green" />
          <MiniStat label="Pending payout" value={inr(driver.payments?.pending_payout)} />
          <MiniStat label="Commission paid" value={inr(driver.payments?.commission_paid)} />
        </div>
      </SectionCard>

      <SectionCard title="Recent ledger activity" description={`${transactions.length} transactions`} bodyClassName="">
        {transactions.length === 0 ? (
          <p className="m-0 px-4 py-6 text-center text-[13px] text-gray-400">No ride wallet transactions yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800 max-h-80 overflow-y-auto">
            {transactions.slice(0, 10).map((tx) => {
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
                    <p
                      className={`m-0 text-[13px] font-semibold tabular-nums ${isDebit ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}
                    >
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

      {payments.length > 0 && (
        <SectionCard title="Recharge payments" bodyClassName="p-3">
          <RechargePaymentList
            payments={payments}
            limit={5}
            driver={{ name, t2dId: driver.t2driver, phone: driver.phone_number }}
            searchKey={driver.phone_number || driver.t2driver || null}
          />
        </SectionCard>
      )}

      <p className="m-0 px-1 text-[12px] text-gray-400 flex gap-1.5">
        <Info size={14} className="shrink-0 mt-px" />
        Subscription tiers are retired. Every verified driver can take any ride type while their ride wallet has a balance.
      </p>

      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        onOk={adjust}
        confirmLoading={saving}
        title={`Adjust ride wallet: ${name}`}
        okText="Apply audited adjustment"
        destroyOnHidden
        className="vd-modal"
      >
        <div className="space-y-4 pt-2">
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex justify-between text-sm">
            <span className="text-gray-500">Current ride balance</span>
            <span className="font-bold">{inr(summary.available_balance, 2)}</span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">Adjustment type</label>
            <Radio.Group value={type} onChange={(e) => setType(e.target.value)} optionType="button" buttonStyle="solid">
              <Radio.Button value="CREDIT">Credit (+)</Radio.Button>
              <Radio.Button value="DEBIT">Debit (-)</Radio.Button>
            </Radio.Group>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Amount (₹ ride value)</label>
            <Input type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Audit reason (required)</label>
            <Input.TextArea
              rows={2}
              placeholder="Explain why this manual balance adjustment is needed"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default WalletTab;
