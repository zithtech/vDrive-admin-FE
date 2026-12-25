import { useEffect, useState } from "react";
import { Alert, Input, Modal, Tag, message } from "antd";
import { useAppDispatch } from "../../store/hooks";
import { fleetChanged, updateDriverStatus } from "../../store/slices/driverSlice";
import { apiErrorMessage, bulkChangeStatus, forceDriverOffline, type ManagedStatus } from "../../api/driverAdminApi";

export type StatusAction = "activate" | "deactivate" | "suspend" | "block";

export interface TargetDriver {
  id: string;
  name: string;
}

const ACTIONS: Record<
  StatusAction,
  { status: ManagedStatus; title: string; verb: string; done: string; ok: string; danger: boolean; needsReason: boolean; presets: string[] }
> = {
  activate: {
    status: "active",
    title: "Activate",
    verb: "activate",
    done: "activated",
    ok: "Activate",
    danger: false,
    needsReason: false,
    presets: ["Investigation closed, no issue found.", "Documents re-verified.", "Suspension period over."],
  },
  deactivate: {
    status: "inactive",
    title: "Deactivate",
    verb: "deactivate",
    done: "deactivated",
    ok: "Deactivate",
    danger: false,
    needsReason: true,
    presets: ["Driver asked to pause their account.", "Vehicle maintenance or document audit required.", "Long inactivity."],
  },
  suspend: {
    status: "suspended",
    title: "Suspend",
    verb: "temporarily suspend",
    done: "suspended",
    ok: "Suspend",
    danger: true,
    needsReason: true,
    presets: [
      "Pending investigation of a recent customer complaint.",
      "Low completion rate consistently below threshold.",
      "Vehicle maintenance or document audit required.",
      "Inappropriate behaviour reported by a customer.",
    ],
  },
  block: {
    status: "blocked",
    title: "Block",
    verb: "permanently block",
    done: "blocked",
    ok: "Block",
    danger: true,
    needsReason: true,
    presets: [
      "Serious safety violation or physical altercation.",
      "Fraudulent activity or trip manipulation detected.",
      "Sharing the account with unauthorised people.",
      "Repeat offences after multiple suspensions.",
    ],
  },
};

interface StatusChangeModalProps {
  open: boolean;
  action: StatusAction | null;
  drivers: TargetDriver[];
  onClose: () => void;
  /** Called once every driver was changed (not after a partial failure). */
  onDone?: () => void;
}

/** Changes the account status of one driver or a selection, with a reason the driver will see. */
export function StatusChangeModal({ open, action, drivers: requested, onClose, onDone }: StatusChangeModalProps) {
  const dispatch = useAppDispatch();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failures, setFailures] = useState<{ name: string; error: string }[]>([]);
  // After a partial failure, "Try again" only retries the drivers that failed.
  const [remaining, setRemaining] = useState<TargetDriver[] | null>(null);
  const drivers = remaining ?? requested;

  useEffect(() => {
    if (open) {
      setReason("");
      setFailures([]);
      setRemaining(null);
    }
  }, [open, action]);

  if (!action) return null;
  const meta = ACTIONS[action];
  const many = drivers.length > 1;
  const who = many ? `${drivers.length} drivers` : drivers[0]?.name || "this driver";
  const reasonOk = !meta.needsReason || reason.trim().length >= 3;
  const takesOffline = action !== "activate";

  const submit = async () => {
    if (!reasonOk || drivers.length === 0) return;
    setSubmitting(true);
    try {
      if (!many) {
        await dispatch(
          updateDriverStatus({ driver_id: drivers[0].id, status: meta.status, status_reason: reason.trim() }),
        ).unwrap();
        message.success(`${drivers[0].name} ${meta.done}.`);
        onDone?.();
        onClose();
        return;
      }
      const results = await bulkChangeStatus(
        drivers.map((d) => d.id),
        meta.status,
        reason.trim(),
      );
      dispatch(fleetChanged());
      const failed = results.filter((r) => !r.ok);
      const done = results.length - failed.length;
      if (failed.length === 0) {
        message.success(`${done} driver${done === 1 ? "" : "s"} ${meta.done}.`);
        onDone?.();
        onClose();
      } else {
        // Keep the dialog open so the admin sees who wasn't changed and why.
        const byId = new Map(drivers.map((d) => [d.id, d]));
        setFailures(failed.map((f) => ({ name: byId.get(f.id)?.name || f.id, error: f.error || "Failed" })));
        setRemaining(failed.map((f) => byId.get(f.id) ?? { id: f.id, name: f.id }));
        if (done) message.warning(`${done} ${meta.done}, ${failed.length} couldn't be changed.`);
      }
    } catch (err) {
      message.error(apiErrorMessage(err, `Couldn't ${meta.verb} ${who}.`));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`${meta.title} ${many ? `${drivers.length} drivers` : "driver"}`}
      open={open}
      onOk={() => void submit()}
      onCancel={onClose}
      okText={failures.length ? "Try again" : meta.ok}
      okButtonProps={{ danger: meta.danger, disabled: !reasonOk, loading: submitting }}
      destroyOnHidden
    >
      <div className="flex flex-col gap-3 py-2">
        <p className="m-0! text-[13px] text-gray-600 dark:text-gray-300">
          You're about to {meta.verb} <b className="text-gray-900 dark:text-gray-50">{who}</b>. Their app is told straight
          away{meta.needsReason ? ", with the reason below" : ""}.
        </p>
        {takesOffline && (
          <Alert
            type="info"
            showIcon
            message="Online drivers are taken offline. Anyone on a ride or heading to a pickup stays online until it ends; they won't get new rides."
          />
        )}
        {many && (
          <div className="max-h-24 overflow-auto flex flex-wrap gap-1">
            {drivers.map((d) => (
              <Tag key={d.id} className="m-0!">
                {d.name}
              </Tag>
            ))}
          </div>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-gray-700 dark:text-gray-200">
            Reason {meta.needsReason ? <span className="text-red-500">*</span> : <span className="font-normal text-gray-400">(optional)</span>}
          </span>
          <Input.TextArea
            rows={3}
            maxLength={500}
            showCount
            placeholder={`Why ${meta.verb} ${many ? "these drivers" : "this driver"}?`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-1">
          {meta.presets.map((p) => (
            <Tag key={p} className="m-0! cursor-pointer text-[11px]!" onClick={() => setReason(p)}>
              {p}
            </Tag>
          ))}
        </div>
        {failures.length > 0 && (
          <Alert
            type="error"
            showIcon
            message={`${failures.length} couldn't be changed`}
            description={
              <ul className="m-0! pl-4! text-[12px]">
                {failures.map((f) => (
                  <li key={f.name}>
                    {f.name}: {f.error}
                  </li>
                ))}
              </ul>
            }
          />
        )}
      </div>
    </Modal>
  );
}

interface ForceOfflineModalProps {
  driver: TargetDriver | null;
  onClose: () => void;
}

/** Takes one online driver offline (refused by the server while they're on a ride). */
export function ForceOfflineModal({ driver, onClose }: ForceOfflineModalProps) {
  const dispatch = useAppDispatch();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => setReason(""), [driver]);

  const submit = async () => {
    if (!driver) return;
    setSubmitting(true);
    try {
      await forceDriverOffline(driver.id, reason.trim());
      message.success(`${driver.name} is being taken offline.`);
      dispatch(fleetChanged());
      onClose();
    } catch (err) {
      message.error(apiErrorMessage(err, `Couldn't take ${driver.name} offline.`));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Take driver offline"
      open={Boolean(driver)}
      onOk={() => void submit()}
      onCancel={onClose}
      okText="Take offline"
      okButtonProps={{ loading: submitting }}
      destroyOnHidden
    >
      <div className="flex flex-col gap-3 py-2">
        <p className="m-0! text-[13px] text-gray-600 dark:text-gray-300">
          <b className="text-gray-900 dark:text-gray-50">{driver?.name}</b> will go offline and stop getting rides. Their
          account stays active, so they can go online again from the app.
        </p>
        <Input.TextArea
          rows={2}
          maxLength={500}
          placeholder="Reason (optional), e.g. GPS keeps dropping"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </Modal>
  );
}
