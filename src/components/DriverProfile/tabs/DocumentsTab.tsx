import { useState } from "react";
import { Button, Form, Input, Modal, Select, Spin, Tooltip, message } from "antd";
import dayjs from "dayjs";
import { CalendarClock, CheckCheck, CheckCircle2, Download, Eye, FileText, History, XCircle } from "lucide-react";
import type { Driver } from "../../../store/slices/driverSlice";
import { bulkVerifyDocuments, fetchDocumentHistory, fleetChanged, updateDocumentStatus } from "../../../store/slices/driverSlice";
import { useAppDispatch } from "../../../store/hooks";
import { useHasPermission } from "../../../hooks/usePermission";
import { capitalize } from "../../../utilities/capitalize";
import { formatStatusLabel } from "../../../utils/driverStatus";
import { getMediaUrl } from "../../../utils/mediaUrl";
import { Badge, EmptyState, type Tone } from "../../ui";
import { driverIdOf, errText } from "../profileUtils";
import { DocumentExpiryModal, ExpiryLine } from "../DocumentExpiry";
import { effectiveExpiry, EXPIRING_DOC_TYPES, type EffectiveExpiry } from "../expiryUtils";

interface DocRow {
  id?: string;
  document_id?: string;
  document_type?: string;
  type?: string;
  document_url?: unknown;
  document_number?: string;
  license_status?: string;
  rejection_reason?: string;
  expiry_date?: string;
  ocr_extracted_expiry?: string | null;
  extracted_data?: { extracted_number?: string; extracted_expiry?: string };
}

interface ReviewEntry {
  id?: string;
  status: string;
  reason?: string;
  created_at: string;
}

const REJECTION_TEMPLATES = [
  { label: "Image is blurry or unreadable", value: "The uploaded image is blurry, too dark, or unreadable. Please upload a clear, well-lit photo." },
  { label: "Expired Document", value: "The document provided has expired. Please upload a valid and current document." },
  {
    label: "Wrong Side Uploaded",
    value: "You have uploaded the wrong side of the document. Please ensure you upload the front/back as requested.",
  },
  {
    label: "Name/Details Mismatch",
    value: "The name or details on the document do not match your profile information. Please verify your profile details.",
  },
  { label: "Document Cut Off", value: "Part of the document is not visible in the photo. Please ensure all four corners are visible." },
  {
    label: "Invalid Document Type",
    value:
      "The document uploaded is not the correct type (e.g., uploaded Pan Card instead of License). Please upload the correct document.",
  },
  {
    label: "Watermark/Overlays",
    value: "The document has watermarks or overlays that block critical information. Please upload a clean photo.",
  },
  { label: "Other (Custom)", value: "" },
];

const DOC_STATUS_TONE: Record<string, Tone> = {
  verified: "green",
  pending: "amber",
  pending_verification: "amber",
  submitted: "sky",
  rejected: "red",
};

const getDocFiles = (rawDoc: DocRow): { label: string; url: string }[] => {
  let url: unknown = rawDoc?.document_url;
  if (typeof url === "string" && url.startsWith("{")) {
    try {
      url = JSON.parse(url);
    } catch {
      /* keep as string */
    }
  }
  if (!url) return [];
  const o = typeof url === "object" ? (url as { front?: string; back?: string; url?: string }) : null;
  if (o && (o.front || o.back)) {
    return [
      ...(o.front ? [{ label: "Front", url: getMediaUrl(o.front) }] : []),
      ...(o.back ? [{ label: "Back", url: getMediaUrl(o.back) }] : []),
    ];
  }
  const single = typeof url === "string" ? url : o?.url;
  return single ? [{ label: "Document", url: getMediaUrl(single) }] : [];
};

const DocumentsTab = ({ driver }: { driver: Driver }) => {
  const dispatch = useAppDispatch();
  const canUpdateDriver = useHasPermission("drivers", "update");
  const driverId = driverIdOf(driver);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; type: string } | null>(null);
  const [rejectDoc, setRejectDoc] = useState<{ id: string; type: string } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [template, setTemplate] = useState<string | null>(null);
  const [historyDoc, setHistoryDoc] = useState<{ id: string; type: string } | null>(null);
  const [history, setHistory] = useState<ReviewEntry[]>([]);
  const [expiryDoc, setExpiryDoc] = useState<{ id: string; type: string; expiry: EffectiveExpiry | null } | null>(null);
  // Dates saved here, shown at once (the drawer's driver row isn't reloaded).
  const [expiryOverrides, setExpiryOverrides] = useState<Record<string, string | null>>({});

  const docList = (driver.documents || []) as DocRow[];
  const verifiedCount = docList.filter((d) => d.license_status === "verified").length;

  const approve = (documentId: string) =>
    Modal.confirm({
      title: "Approve Document",
      content: "Are you sure you want to approve this document?",
      onOk: async () => {
        setBusy(`approve-${documentId}`);
        try {
          await dispatch(updateDocumentStatus({ driver_id: driverId, document_id: documentId, status: "verified" })).unwrap();
          message.success("Document approved");
        } catch (err) {
          message.error(errText(err, "Failed to approve document"));
        } finally {
          setBusy(null);
        }
      },
    });

  const closeReject = () => {
    setRejectDoc(null);
    setRejectionReason("");
    setTemplate(null);
  };

  const reject = async () => {
    if (!rejectDoc) return;
    if (!rejectionReason.trim()) {
      message.warning("Give the driver a reason so they can fix it");
      return;
    }
    setBusy(`reject-${rejectDoc.id}`);
    try {
      await dispatch(
        updateDocumentStatus({ driver_id: driverId, document_id: rejectDoc.id, status: "rejected", reason: rejectionReason }),
      ).unwrap();
      message.success("Document rejected");
      closeReject();
    } catch (err) {
      message.error(errText(err, "Failed to reject document"));
    } finally {
      setBusy(null);
    }
  };

  const verifyAll = () =>
    Modal.confirm({
      title: "Bulk Approve Documents",
      content: "Are you sure you want to approve all pending documents for this driver?",
      okText: "Approve All",
      onOk: async () => {
        setBusy("bulk-verify");
        try {
          await dispatch(bulkVerifyDocuments(driverId)).unwrap();
          message.success("All documents verified successfully");
        } catch (err) {
          message.error(errText(err, "Failed to bulk verify documents"));
        } finally {
          setBusy(null);
        }
      },
    });

  const showHistory = async (docId: string, type: string) => {
    setHistoryDoc({ id: docId, type });
    setHistory([]);
    setBusy(`history-${docId}`);
    try {
      setHistory(await dispatch(fetchDocumentHistory(docId)).unwrap());
    } catch (err) {
      message.error(errText(err, "Failed to fetch history"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50">Documents</p>
          <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400">
            {verifiedCount} of {docList.length} verified
          </p>
        </div>
        {canUpdateDriver && docList.some((d) => d.license_status !== "verified") && (
          <Button type="primary" icon={<CheckCheck size={15} />} onClick={verifyAll} loading={busy === "bulk-verify"}>
            Verify all
          </Button>
        )}
      </div>

      {docList.length === 0 ? (
        <div className="vd-card">
          <EmptyState icon={<FileText size={20} />} title="No documents uploaded" description="Documents appear here once the driver submits them." />
        </div>
      ) : (
        docList.map((doc) => {
          const docId = String(doc.document_id || doc.id || "");
          const files = getDocFiles(doc);
          const type = (doc?.document_type || "").toLowerCase();
          const showNumber = !type.includes("selfie") && !type.includes("police");
          const expiry = effectiveExpiry(doc, expiryOverrides[docId]);
          const tracked = EXPIRING_DOC_TYPES.includes(type);
          const status = (doc?.license_status || "pending").toLowerCase();
          return (
            <div key={docId} className="vd-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0">
                    <FileText size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="m-0 text-[14px] font-semibold text-gray-900 dark:text-gray-50 truncate">
                      {capitalize((doc?.document_type || "Document").replace(/_/g, " "))}
                    </p>
                    <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 flex flex-wrap gap-x-2">
                      {showNumber && (
                        <span className="font-mono">{doc?.extracted_data?.extracted_number || doc?.document_number || "No number"}</span>
                      )}
                      <ExpiryLine expiry={expiry} tracked={tracked && status !== "rejected"} />
                    </p>
                  </div>
                </div>
                <Badge tone={DOC_STATUS_TONE[status] || "gray"} dot>
                  {formatStatusLabel(status)}
                </Badge>
              </div>

              {status === "rejected" && doc?.rejection_reason && (
                <div className="mt-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[12px] px-3 py-2">
                  <b>Rejected:</b> {doc.rejection_reason}
                </div>
              )}

              <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2">
                {files.length === 0 ? (
                  <span className="text-[12px] text-gray-400 italic">No file uploaded</span>
                ) : (
                  <>
                    {files.map((f) => (
                      <Button
                        key={f.label}
                        size="small"
                        icon={<Eye size={13} />}
                        onClick={() =>
                          setPreview({ url: f.url, type: f.label === "Document" ? doc.document_type || "" : `${doc.document_type || ""} (${f.label})` })
                        }
                      >
                        {f.label === "Document" ? "View" : `View ${f.label.toLowerCase()}`}
                      </Button>
                    ))}
                    <Tooltip title="Open original file(s)">
                      <Button
                        size="small"
                        type="text"
                        aria-label="Open original file"
                        icon={<Download size={13} />}
                        onClick={() => files.forEach((f) => window.open(f.url, "_blank", "noopener"))}
                      />
                    </Tooltip>
                  </>
                )}
                {canUpdateDriver && (tracked || expiry) && (
                  <Tooltip title={expiry ? "Change expiry date" : "Record expiry date"}>
                    <Button
                      size="small"
                      type="text"
                      aria-label={expiry ? "Change expiry date" : "Record expiry date"}
                      icon={<CalendarClock size={13} />}
                      onClick={() => setExpiryDoc({ id: docId, type: doc.document_type || "", expiry })}
                    />
                  </Tooltip>
                )}
                <Tooltip title="Review history">
                  <Button
                    size="small"
                    type="text"
                    aria-label="Review history"
                    icon={<History size={13} />}
                    onClick={() => showHistory(docId, doc.document_type || "")}
                  />
                </Tooltip>

                {canUpdateDriver && status !== "verified" && (
                  <div className="ml-auto flex gap-2">
                    <Button
                      size="small"
                      danger
                      loading={busy === `reject-${docId}`}
                      onClick={() => setRejectDoc({ id: docId, type: doc.document_type || doc.type || "" })}
                    >
                      Reject
                    </Button>
                    <Button
                      size="small"
                      type="primary"
                      className="!bg-emerald-600 hover:!bg-emerald-700"
                      loading={busy === `approve-${docId}`}
                      onClick={() => approve(docId)}
                    >
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}

      <Modal
        title={`${capitalize(preview?.type || "")} preview`}
        open={!!preview}
        footer={null}
        onCancel={() => setPreview(null)}
        width={800}
        centered
        destroyOnHidden
        className="vd-modal"
      >
        <div className="flex justify-center bg-gray-50 dark:bg-gray-950 p-4 rounded-xl overflow-hidden min-h-[400px]">
          {preview?.url?.toLowerCase().split("?")[0].endsWith(".pdf") ? (
            <iframe src={preview.url} className="w-full h-[600px] rounded-lg border-none" title="Document PDF" />
          ) : (
            <img src={preview?.url} alt="Document preview" className="max-w-full max-h-[70vh] object-contain shadow-2xl rounded-lg" />
          )}
        </div>
      </Modal>

      <Modal
        title={`Reject ${capitalize(rejectDoc?.type || "")} document`}
        open={!!rejectDoc}
        onCancel={closeReject}
        onOk={reject}
        confirmLoading={busy === `reject-${rejectDoc?.id}`}
        okText="Reject document"
        okButtonProps={{ danger: true, disabled: !rejectionReason.trim() }}
        destroyOnHidden
        className="vd-modal"
      >
        <p className="m-0 mb-4 text-[13px] text-gray-500 dark:text-gray-400">
          The driver sees this reason in the app, so say exactly what to fix.
        </p>
        <Form layout="vertical">
          <Form.Item label="Common reasons" className="mb-4">
            <Select
              placeholder="Pick a reason to start from"
              onChange={(value) => {
                setTemplate(value ?? null);
                if (value === "__custom") setRejectionReason("");
                else if (value) setRejectionReason(value);
              }}
              value={template}
              allowClear
              options={REJECTION_TEMPLATES.map((t) => ({ label: t.label, value: t.value || "__custom" }))}
            />
          </Form.Item>
          <Form.Item label="Reason sent to the driver" required className="mb-0">
            <Input.TextArea
              placeholder="Describe the problem with this document"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              rows={4}
              maxLength={500}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>

      <DocumentExpiryModal
        driverId={driverId}
        doc={expiryDoc}
        onClose={() => setExpiryDoc(null)}
        onSaved={(id, value) => {
          setExpiryOverrides((o) => ({ ...o, [id]: value }));
          dispatch(fleetChanged());
        }}
      />

      <Modal
        title={`Review history: ${capitalize(historyDoc?.type || "")}`}
        open={!!historyDoc}
        onCancel={() => setHistoryDoc(null)}
        footer={null}
        width={500}
        destroyOnHidden
        className="vd-modal"
      >
        {busy?.startsWith("history-") ? (
          <div className="flex justify-center py-10">
            <Spin />
          </div>
        ) : history.length === 0 ? (
          <EmptyState icon={<History size={20} />} title="No earlier reviews" description="Approvals and rejections of this document show here." />
        ) : (
          <ul className="m-0 p-0 list-none space-y-3 py-2">
            {history.map((item, i) => {
              const ok = item.status === "verified";
              return (
                <li key={item.id || i} className="flex gap-3 rounded-lg border border-gray-100 dark:border-gray-800 p-3">
                  <span className={ok ? "text-emerald-600" : "text-rose-600"}>{ok ? <CheckCircle2 size={18} /> : <XCircle size={18} />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={DOC_STATUS_TONE[item.status] || "gray"}>{formatStatusLabel(item.status)}</Badge>
                      <span className="text-[11px] text-gray-400">{dayjs(item.created_at).format("DD MMM YYYY, h:mm A")}</span>
                    </div>
                    {item.reason && <p className="m-0 mt-2 text-[12px] text-gray-600 dark:text-gray-300 italic">“{item.reason}”</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
    </div>
  );
};

export default DocumentsTab;
