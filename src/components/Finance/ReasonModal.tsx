import React, { useEffect, useState } from "react";
import { Alert, Input, Modal } from "antd";

export interface ReasonAction {
  title: string;
  /** What will happen, in plain words (shown above the reason box). */
  effect: React.ReactNode;
  okText: string;
  danger?: boolean;
  /** true: a reason of 5+ characters is required. false: an optional note. */
  reasonRequired: boolean;
  placeholder?: string;
  run: (reason: string) => Promise<unknown>;
}

/**
 * Confirm step for every finance action. The reason goes into the audit log
 * under the signed-in admin.
 */
const ReasonModal: React.FC<{ action: ReasonAction | null; onClose: () => void; onDone: () => void }> = ({
  action,
  onClose,
  onDone,
}) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setReason(""), [action]);

  const tooShort = !!action?.reasonRequired && reason.trim().length < 5;
  const submit = async () => {
    if (!action || tooShort) return;
    setBusy(true);
    try {
      await action.run(reason.trim());
      onDone();
    } catch {
      // the API interceptor shows the error; keep the dialog open to retry
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!action}
      title={action?.title}
      okText={action?.okText}
      okButtonProps={{ danger: action?.danger, disabled: tooShort, loading: busy }}
      cancelButtonProps={{ disabled: busy }}
      onOk={submit}
      onCancel={() => !busy && onClose()}
      destroyOnHidden
    >
      {action && (
        <div className="flex flex-col gap-3">
          <Alert type={action.danger ? "warning" : "info"} showIcon message={action.effect} />
          <div>
            <label className="mb-1 block text-[12px] font-medium text-gray-600 dark:text-gray-300">
              {action.reasonRequired ? "Reason (kept in the audit log)" : "Note (optional, kept in the audit log)"}
            </label>
            <Input.TextArea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              showCount
              placeholder={action.placeholder ?? "Why are you doing this?"}
              autoFocus
            />
            {action.reasonRequired && reason.length > 0 && tooShort && (
              <p className="m-0 mt-1 text-[12px] text-rose-600">Write at least 5 characters.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};

export default ReasonModal;
