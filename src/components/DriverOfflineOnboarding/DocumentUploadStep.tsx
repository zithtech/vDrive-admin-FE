import React, { useState, useCallback, useRef } from "react";
import { Input, message } from "antd";
import { Camera, CarFront, CheckCircle2, CreditCard, IdCard, ImagePlus, Loader2, RefreshCw, Trash2, Fingerprint } from "lucide-react";
import axiosIns from "../../api/axios";
import { Badge } from "../ui";
import { StepHeading } from "./FormBits";

export interface DocumentItem {
  document_type: string;
  document_number: string;
  document_url: any;
  expiry_date?: string;
  label: string;
  hasFrontBack: boolean;
  frontUrl?: string;
  backUrl?: string;
  previewFrontUrl?: string;
  previewBackUrl?: string;
}

interface Props {
  documents: DocumentItem[];
  onChange: (documents: DocumentItem[]) => void;
  errors: Record<string, string>;
}

interface DocumentConfig {
  type: string;
  label: string;
  hasFrontBack: boolean;
  icon: React.ReactNode;
  numberLabel?: string;
  numberPlaceholder?: string;
  hint: string;
  optional?: boolean;
}

const DOCUMENT_CONFIGS: DocumentConfig[] = [
  {
    type: "aadhaar_card",
    label: "Aadhaar card",
    hasFrontBack: true,
    icon: <Fingerprint size={16} />,
    numberLabel: "Aadhaar number",
    numberPlaceholder: "1234 5678 9012",
    hint: "Both sides, all four corners visible",
  },
  {
    type: "pan_card",
    label: "PAN card",
    hasFrontBack: false,
    icon: <CreditCard size={16} />,
    numberLabel: "PAN",
    numberPlaceholder: "ABCDE1234F",
    hint: "Front side only",
  },
  {
    type: "driving_license",
    label: "Driving licence",
    hasFrontBack: true,
    icon: <IdCard size={16} />,
    numberLabel: "Licence number",
    numberPlaceholder: "TN01 20200012345",
    hint: "Both sides; check the validity date",
  },
  {
    type: "profile_selfie",
    label: "Profile photo",
    hasFrontBack: false,
    icon: <Camera size={16} />,
    hint: "Clear face, plain background, no sunglasses",
  },
  {
    type: "rc_document",
    label: "Vehicle RC",
    hasFrontBack: false,
    icon: <CarFront size={16} />,
    numberLabel: "Registration number",
    numberPlaceholder: "TN 01 AB 1234",
    hint: "Only if the driver brings their own vehicle",
    optional: true,
  },
];

/** One image slot: empty drop zone, uploading, or preview with visible Replace / Remove. */
const UploadSlot: React.FC<{
  label: string;
  docLabel: string;
  imageUrl?: string;
  uploading: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
  portrait?: boolean;
}> = ({ label, docLabel, imageUrl, uploading, onUpload, onRemove, portrait }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const accept = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      message.error("Only image files are allowed");
      return;
    }
    if (file.size / 1024 / 1024 >= 5) {
      message.error("Image must be smaller than 5MB");
      return;
    }
    onUpload(file);
  };

  const picker = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      capture={portrait ? "user" : undefined}
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        accept(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );
  const height = portrait ? "h-40" : "h-32";

  if (imageUrl) {
    return (
      <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 overflow-hidden bg-white dark:bg-gray-900">
        {picker}
        <div className={`relative ${height} bg-gray-100 dark:bg-gray-950`}>
          <img src={imageUrl} alt={`${docLabel} — ${label}`} className="w-full h-full object-contain" />
          {uploading && (
            <span className="absolute inset-0 flex items-center justify-center bg-white/70 dark:bg-black/50">
              <Loader2 size={20} className="animate-spin text-brand-600" />
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 px-2 py-1.5 border-t border-gray-100 dark:border-gray-800">
          <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
          <span className="text-[11.5px] font-medium text-gray-700 dark:text-gray-300 flex-1 truncate">{label}</span>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            aria-label={`Replace ${docLabel} ${label}`}
            className="w-7 h-7 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <RefreshCw size={13} />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${docLabel} ${label}`}
            className="w-7 h-7 rounded-md flex items-center justify-center border-0 bg-transparent cursor-pointer text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {picker}
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          accept(e.dataTransfer.files?.[0]);
        }}
        aria-label={`Upload ${docLabel} ${label}`}
        className={`w-full ${height} rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${
          dragOver
            ? "border-brand-400 bg-brand-50 dark:bg-brand-500/10"
            : "border-gray-200 bg-gray-50 hover:border-brand-300 hover:bg-brand-50/50 dark:border-gray-700 dark:bg-white/[0.02] dark:hover:border-brand-500/50"
        }`}
      >
        {uploading ? (
          <>
            <Loader2 size={20} className="animate-spin text-brand-600" />
            <span className="text-[11.5px] text-gray-500">Uploading…</span>
          </>
        ) : (
          <>
            <ImagePlus size={20} className="text-gray-400" />
            <span className="text-[12px] font-medium text-gray-700 dark:text-gray-300">{label}</span>
            <span className="text-[11px] text-gray-400">Click or drop · max 5 MB</span>
          </>
        )}
      </button>
    </>
  );
};

const DocumentUploadStep: React.FC<Props> = ({
  documents,
  onChange,
  errors,
}) => {
  const [uploadingState, setUploadingState] = useState<Record<string, boolean>>(
    {},
  );

  const uploadToS3 = useCallback(
    async (file: File, docType: string, side?: string): Promise<string> => {
      const key = `drivers/documents/${docType}/${Date.now()}_${side || "file"}_${file.name}`;
      const contentType = file.type || "image/jpeg";

      // 1. Get presigned URL
      const presignRes = await axiosIns.post("/api/generate-presigned-url", {
        key,
        contentType,
      });

      const presignData = presignRes.data?.data || presignRes.data;
      const uploadUrl = presignData?.uploadUrl || presignData?.url;
      const fileUrl = presignData?.fileUrl || presignData?.key;

      if (!uploadUrl) {
        throw new Error("Failed to get upload URL");
      }

      // 2. Upload to S3
      try {
        const uploadRes = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": contentType },
          body: file,
        });

        if (!uploadRes.ok) {
          throw new Error(`Upload failed with status: ${uploadRes.status} ${uploadRes.statusText}`);
        }
      } catch (err: any) {
        console.error("Fetch failed, possibly due to CORS or network issue. URL:", uploadUrl, "Error:", err);
        throw new Error(err.message === "Failed to fetch" ? "Network error or CORS issue. Please check S3 bucket CORS configuration." : err.message);
      }

      return fileUrl || key;
    },
    [],
  );

  const handleUpload = useCallback(
    async (
      docType: string,
      file: File,
      side?: "front" | "back",
    ) => {
      const uploadKey = `${docType}_${side || "file"}`;
      setUploadingState((prev) => ({ ...prev, [uploadKey]: true }));

      try {
        const fileUrl = await uploadToS3(file, docType, side);

        const updatedDocs = documents.map((doc) => {
          if (doc.document_type !== docType) return doc;

          if (doc.hasFrontBack && side) {
            const newDoc = { ...doc };
            const previewUrl = URL.createObjectURL(file);
            if (side === "front") {
              newDoc.frontUrl = fileUrl;
              newDoc.previewFrontUrl = previewUrl;
            } else {
              newDoc.backUrl = fileUrl;
              newDoc.previewBackUrl = previewUrl;
            }
            // Combine into document_url object
            newDoc.document_url = {
              front: newDoc.frontUrl || "",
              back: newDoc.backUrl || "",
            };
            return newDoc;
          } else {
            return { 
                ...doc, 
                document_url: fileUrl, 
                frontUrl: fileUrl, 
                previewFrontUrl: URL.createObjectURL(file) 
            };
          }
        });

        onChange(updatedDocs);
        message.success(`${side ? side[0].toUpperCase() + side.slice(1) : "Image"} uploaded`);
      } catch (err: any) {
        console.error("Upload error:", err);
        message.error(`Upload failed: ${err.message || "Unknown error"}`);
      } finally {
        setUploadingState((prev) => ({ ...prev, [uploadKey]: false }));
      }
    },
    [documents, onChange, uploadToS3],
  );

  const handleRemove = useCallback(
    (docType: string, side?: "front" | "back") => {
      const updatedDocs = documents.map((doc) => {
        if (doc.document_type !== docType) return doc;

        if (doc.hasFrontBack && side) {
          const newDoc = { ...doc };
            if (side === "front") {
              newDoc.frontUrl = undefined;
              newDoc.previewFrontUrl = undefined;
            } else {
              newDoc.backUrl = undefined;
              newDoc.previewBackUrl = undefined;
            }
            newDoc.document_url = {
              front: newDoc.frontUrl || "",
              back: newDoc.backUrl || "",
            };
            return newDoc;
          } else {
            return { ...doc, document_url: "", frontUrl: undefined, previewFrontUrl: undefined };
          }
      });
      onChange(updatedDocs);
    },
    [documents, onChange],
  );

  const handleNumberChange = useCallback(
    (docType: string, value: string) => {
      const updatedDocs = documents.map((doc) =>
        doc.document_type === docType
          ? { ...doc, document_number: value }
          : doc,
      );
      onChange(updatedDocs);
    },
    [documents, onChange],
  );

  const isComplete = (config: DocumentConfig, doc?: DocumentItem) => {
    if (!doc) return false;
    const images = config.hasFrontBack ? !!(doc.frontUrl && doc.backUrl) : !!(doc.frontUrl || doc.document_url);
    const number = !config.numberLabel || !!doc.document_number;
    return images && number;
  };
  const required = DOCUMENT_CONFIGS.filter((c) => !c.optional);
  const doneCount = required.filter((c) => isComplete(c, documents.find((d) => d.document_type === c.type))).length;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <StepHeading title="Documents" description="Photograph the originals in good light. Each image must be under 5 MB." />
        <Badge tone={doneCount === required.length ? "green" : "amber"} dot>
          {doneCount}/{required.length} required done
        </Badge>
      </div>

      <ul className="m-0 p-0 list-none space-y-3">
        {DOCUMENT_CONFIGS.map((config) => {
          const doc = documents.find((d) => d.document_type === config.type);
          const docError = errors[config.type];
          const complete = isComplete(config, doc);
          const numId = `ob-doc-${config.type}`;
          const portrait = config.type === "profile_selfie";

          return (
            <li
              key={config.type}
              className={`rounded-xl border p-4 transition-colors ${
                docError
                  ? "border-rose-300 bg-rose-50/40 dark:border-rose-500/40 dark:bg-rose-500/5"
                  : complete
                    ? "border-emerald-200 dark:border-emerald-500/25"
                    : "border-gray-200 dark:border-gray-800"
              }`}
            >
              <div className="flex items-start gap-3 mb-3">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    complete
                      ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                      : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                  }`}
                >
                  {complete ? <CheckCircle2 size={16} /> : config.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="!m-0 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50">{config.label}</h4>
                    {config.optional && <Badge tone="gray">Optional</Badge>}
                  </div>
                  <p className="m-0 text-[11.5px] text-gray-500 dark:text-gray-400">{config.hint}</p>
                </div>
                {docError && (
                  <span role="alert" className="text-[11.5px] font-medium text-rose-600 dark:text-rose-400 text-right">
                    {docError}
                  </span>
                )}
              </div>

              <div className={`grid gap-3 ${config.numberLabel ? "sm:grid-cols-[minmax(0,220px)_1fr]" : ""}`}>
                {config.numberLabel && (
                  <div className="flex flex-col gap-1">
                    <label htmlFor={numId} className="text-[12px] font-medium text-gray-700 dark:text-gray-300">
                      {config.numberLabel}
                      {!config.optional && <span className="text-rose-500 ml-0.5" aria-hidden>*</span>}
                    </label>
                    <Input
                      id={numId}
                      placeholder={config.numberPlaceholder}
                      value={doc?.document_number || ""}
                      onChange={(e) => handleNumberChange(config.type, e.target.value.toUpperCase())}
                      className="font-mono"
                      status={docError && !doc?.document_number ? "error" : undefined}
                    />
                  </div>
                )}
                <div className={`grid gap-3 ${config.hasFrontBack ? "grid-cols-2" : portrait ? "grid-cols-1 max-w-[180px]" : "grid-cols-1 max-w-[260px]"}`}>
                  {config.hasFrontBack ? (
                    <>
                      <UploadSlot
                        label="Front"
                        docLabel={config.label}
                        imageUrl={doc?.previewFrontUrl || doc?.frontUrl}
                        uploading={uploadingState[`${config.type}_front`] || false}
                        onUpload={(file) => handleUpload(config.type, file, "front")}
                        onRemove={() => handleRemove(config.type, "front")}
                      />
                      <UploadSlot
                        label="Back"
                        docLabel={config.label}
                        imageUrl={doc?.previewBackUrl || doc?.backUrl}
                        uploading={uploadingState[`${config.type}_back`] || false}
                        onUpload={(file) => handleUpload(config.type, file, "back")}
                        onRemove={() => handleRemove(config.type, "back")}
                      />
                    </>
                  ) : (
                    <UploadSlot
                      label={portrait ? "Photo" : "Image"}
                      docLabel={config.label}
                      portrait={portrait}
                      imageUrl={doc?.previewFrontUrl || doc?.frontUrl}
                      uploading={uploadingState[`${config.type}_file`] || false}
                      onUpload={(file) => handleUpload(config.type, file)}
                      onRemove={() => handleRemove(config.type)}
                    />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export { DOCUMENT_CONFIGS };
export type { DocumentConfig };
export default DocumentUploadStep;
