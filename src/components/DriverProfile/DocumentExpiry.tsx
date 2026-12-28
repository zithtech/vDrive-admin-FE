import { useEffect, useState } from "react";
import { Button, DatePicker, Modal, message } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { CalendarClock } from "lucide-react";
import { setDocumentExpiry } from "../../api/driverProfileApi";
import { daysUntil, docLabel, EXPIRY_WARNING_DAYS } from "../../utils/compliance";
import type { EffectiveExpiry } from "./expiryUtils";
import { errText } from "./profileUtils";

/** "Expired 3 days ago" / "Expires in 10 days" / "Expires 12 Jan 2031", coloured by urgency. */
export const ExpiryLine = ({ expiry, tracked }: { expiry: EffectiveExpiry | null; tracked: boolean }) => {
  if (!expiry) return tracked ? <span className="italic text-gray-400">Expiry not recorded</span> : null;
  const n = daysUntil(expiry.date);
  const when = dayjs(expiry.date).format("DD MMM YYYY");
  const text =
    n < 0
      ? `Expired ${n === -1 ? "yesterday" : `${-n} days ago`} (${when})`
      : n <= EXPIRY_WARNING_DAYS
        ? `Expires ${n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`} (${when})`
        : `Expires ${when}`;
  const tone =
    n < 0 ? "text-rose-600 dark:text-rose-400 font-medium" : n <= EXPIRY_WARNING_DAYS ? "text-amber-600 dark:text-amber-400 font-medium" : "";
  return (
    <span className={tone}>
      {text}
      {expiry.source === "ocr" && <span className="font-normal text-gray-400"> · read from the document</span>}
    </span>
  );
};

interface ModalProps {
  driverId: string;
  doc: { id: string; type: string; expiry: EffectiveExpiry | null } | null;
  onClose: () => void;
  onSaved: (documentId: string, expiry: string | null) => void;
}

/** Record or clear the expiry date of one document. */
export const DocumentExpiryModal = ({ driverId, doc, onClose, onSaved }: ModalProps) => {
  const [value, setValue] = useState<Dayjs | null>(null);
  const [saving, setSaving] = useState<"save" | "clear" | null>(null);

  useEffect(() => {
    if (doc) setValue(doc.expiry ? dayjs(doc.expiry.date) : null);
  }, [doc]);

  const save = async (expiry: string | null, kind: "save" | "clear") => {
    if (!doc) return;
    setSaving(kind);
    try {
      const res = await setDocumentExpiry(driverId, doc.id, expiry);
      message.success(expiry ? "Expiry date saved" : "Expiry date cleared");
      onSaved(doc.id, res.expiry_date ? dayjs(res.expiry_date).format("YYYY-MM-DD") : null);
      onClose();
    } catch (err) {
      message.error(errText(err, "Couldn't save the expiry date"));
    } finally {
      setSaving(null);
    }
  };

  const adminDate = doc?.expiry?.source === "admin";
  return (
    <Modal
      open={!!doc}
      title={`${docLabel(doc?.type)} expiry`}
      onCancel={onClose}
      destroyOnHidden
      className="vd-modal"
      footer={
        <div className="flex justify-between gap-2">
          <span>
            {adminDate && (
              <Button danger type="text" loading={saving === "clear"} disabled={!!saving} onClick={() => save(null, "clear")}>
                Clear date
              </Button>
            )}
          </span>
          <span className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              type="primary"
              icon={<CalendarClock size={14} />}
              disabled={!value || !!saving}
              loading={saving === "save"}
              onClick={() => value && save(value.format("YYYY-MM-DD"), "save")}
            >
              Save
            </Button>
          </span>
        </div>
      }
    >
      <p className="m-0 mb-3 text-[13px] text-gray-500 dark:text-gray-400">
        Use the "valid till" date printed on the document. The driver is flagged {EXPIRY_WARNING_DAYS} days before it and on the
        day it passes.
        {doc?.expiry?.source === "ocr" && " The current date was read automatically from the upload; saving replaces it."}
      </p>
      <DatePicker
        className="w-full"
        format="DD MMM YYYY"
        value={value}
        onChange={setValue}
        disabledDate={(d) => d.year() < 2000 || d.year() > 2100}
        aria-label="Expiry date"
      />
    </Modal>
  );
};
