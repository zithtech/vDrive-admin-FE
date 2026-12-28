import { useEffect, useState } from "react";
import { Alert, Input, Modal, Tag, message } from "antd";
import { useAppDispatch } from "../../store/hooks";
import { ridersChanged } from "../../store/slices/customerSlice";
import { bulkChangeRiderStatus, changeRiderStatus, deleteRider, riderApiError } from "../../api/riderAdminApi";
import { RIDER_ACTIONS, type RiderAction, type TargetRider } from "./riderActions";

interface RiderStatusModalProps {
  open: boolean;
  action: RiderAction | null;
  riders: TargetRider[];
  onClose: () => void;
  /** Called once every rider was changed (not after a partial failure). */
  onDone?: () => void;
}

/** Changes the account status of one rider or a selection, with a reason the rider's app shows. */
export function RiderStatusModal({ open, action, riders: requested, onClose, onDone }: RiderStatusModalProps) {
  const dispatch = useAppDispatch();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failures, setFailures] = useState<{ name: string; error: string }[]>([]);
  // After a partial failure, "Try again" only retries the riders that failed.
  const [remaining, setRemaining] = useState<TargetRider[] | null>(null);
  const riders = remaining ?? requested;

  useEffect(() => {
    if (open) {
      setReason("");
      setFailures([]);
      setRemaining(null);
    }
  }, [open, action]);

  if (!action) return null;
  const meta = RIDER_ACTIONS[action];
  const many = riders.length > 1;
  const who = many ? `${riders.length} riders` : riders[0]?.name || "this rider";
  const reasonOk = !meta.needsReason || reason.trim().length >= 3;

  const onTripNote = (n: number) =>
    n === 1 && !many
      ? `${who} is on a trip. It carries on; they can't book another.`
      : `${n} of them ${n === 1 ? "is" : "are"} on a trip. Those trips carry on; they can't book another.`;

  const submit = async () => {
    if (!reasonOk || riders.length === 0) return;
    setSubmitting(true);
    try {
      if (!many) {
        const r = await changeRiderStatus(riders[0].id, meta.status, reason.trim());
        dispatch(ridersChanged());
        message.success(`${riders[0].name} ${meta.done}.`);
        if (r.onTrip && action !== "activate") message.info(onTripNote(1), 6);
        onDone?.();
        onClose();
        return;
      }
      const results = await bulkChangeRiderStatus(
        riders.map((r) => r.id),
        meta.status,
        reason.trim(),
      );
      dispatch(ridersChanged());
      const failed = results.filter((r) => !r.ok);
      const done = results.length - failed.length;
      const onTrip = results.filter((r) => r.ok && r.onTrip).length;
      if (onTrip && action !== "activate") message.info(onTripNote(onTrip), 6);
      if (failed.length === 0) {
        message.success(`${done} rider${done === 1 ? "" : "s"} ${meta.done}.`);
        onDone?.();
        onClose();
      } else {
        // Keep the dialog open so the admin sees who wasn't changed and why.
        const byId = new Map(riders.map((r) => [r.id, r]));
        setFailures(failed.map((f) => ({ name: byId.get(f.id)?.name || f.id, error: f.error || "Failed" })));
        setRemaining(failed.map((f) => byId.get(f.id) ?? { id: f.id, name: f.id }));
        if (done) message.warning(`${done} ${meta.done}, ${failed.length} couldn't be changed.`);
      }
    } catch (err) {
      message.error(riderApiError(err, `Couldn't ${meta.verb} ${who}.`));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`${meta.title} ${many ? `${riders.length} riders` : "rider"}`}
      open={open}
      onOk={() => void submit()}
      onCancel={onClose}
      okText={failures.length ? "Try again" : meta.ok}
      okButtonProps={{ danger: meta.danger, disabled: !reasonOk, loading: submitting }}
      destroyOnHidden
    >
      <div className="flex flex-col gap-3 py-2">
        <p className="m-0! text-[13px] text-gray-600 dark:text-gray-300">
          You're about to {meta.verb} <b className="text-gray-900 dark:text-gray-50">{who}</b>.
          {action === "activate"
            ? " They can book rides again straight away."
            : " They can't book rides from now on; the app shows them the reason below and signs them out when they next open it."}
        </p>
        {many && (
          <div className="max-h-24 overflow-auto flex flex-wrap gap-1">
            {riders.map((r) => (
              <Tag key={r.id} className="m-0!">
                {r.name}
              </Tag>
            ))}
          </div>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-gray-700 dark:text-gray-200">
            Reason{" "}
            {meta.needsReason ? (
              <span className="text-red-500">*</span>
            ) : (
              <span className="font-normal text-gray-400">(optional, kept in the history)</span>
            )}
          </span>
          <Input.TextArea
            rows={3}
            maxLength={500}
            showCount
            placeholder={`Why ${meta.verb} ${many ? "these riders" : "this rider"}?`}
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

interface DeleteRiderModalProps {
  rider: TargetRider | null;
  onClose: () => void;
  onDeleted?: () => void;
}

/** Deletes a rider's account (they can't sign in; trips and payments are kept), with a reason. */
export function DeleteRiderModal({ rider, onClose, onDeleted }: DeleteRiderModalProps) {
  const dispatch = useAppDispatch();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (rider) setReason("");
  }, [rider]);

  if (!rider) return null;
  const reasonOk = reason.trim().length >= 3;

  const submit = async () => {
    if (!reasonOk) return;
    setSubmitting(true);
    try {
      await deleteRider(rider.id, reason.trim());
      dispatch(ridersChanged());
      message.success(`${rider.name}'s account was deleted.`);
      onDeleted?.();
      onClose();
    } catch (err) {
      message.error(riderApiError(err, `Couldn't delete ${rider.name}'s account.`));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Delete rider account"
      open
      onOk={() => void submit()}
      onCancel={onClose}
      okText="Delete account"
      okButtonProps={{ danger: true, disabled: !reasonOk, loading: submitting }}
      destroyOnHidden
    >
      <div className="flex flex-col gap-3 py-2">
        <Alert
          type="warning"
          showIcon
          message={`${rider.name} won't be able to sign in, and leaves the Riders list.`}
          description="Their trips, payments and wallet history are kept for the records. This can't be undone from the admin panel."
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-gray-700 dark:text-gray-200">
            Reason <span className="text-red-500">*</span>
          </span>
          <Input.TextArea
            rows={3}
            maxLength={500}
            showCount
            placeholder="e.g. Rider asked for their account to be removed"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}
