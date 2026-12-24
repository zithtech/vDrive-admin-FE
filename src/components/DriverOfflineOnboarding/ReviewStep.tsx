import React from "react";
import dayjs from "dayjs";
import { AlertTriangle, CheckCircle2, MinusCircle, PenLine, ShieldCheck, XCircle } from "lucide-react";
import type { PersonalDetails } from "./PersonalDetailsStep";
import type { AddressDetails } from "./AddressStep";
import type { DocumentItem } from "./DocumentUploadStep";
import { DOCUMENT_CONFIGS } from "./DocumentUploadStep";
import { StepHeading } from "./FormBits";

interface Props {
  personalDetails: PersonalDetails;
  address: AddressDetails;
  documents: DocumentItem[];
  onEditStep: (step: number) => void;
}

const LANGUAGE_LABEL: Record<string, string> = {
  en: "English", hi: "Hindi", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", mr: "Marathi", bn: "Bengali", gu: "Gujarati",
};

const Section: React.FC<{ title: string; onEdit: () => void; children: React.ReactNode }> = ({ title, onEdit, children }) => (
  <section className="rounded-xl border border-gray-200 dark:border-gray-800">
    <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 dark:border-gray-800">
      <h4 className="!m-0 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50">{title}</h4>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${title.toLowerCase()}`}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-medium text-brand-700 dark:text-brand-300 bg-transparent border-0 cursor-pointer hover:bg-brand-50 dark:hover:bg-brand-500/10"
      >
        <PenLine size={12} /> Edit
      </button>
    </div>
    <div className="px-4 py-3">{children}</div>
  </section>
);

const Row: React.FC<{ label: string; value?: React.ReactNode; wide?: boolean; mono?: boolean }> = ({ label, value, wide, mono }) => (
  <div className={wide ? "col-span-2 sm:col-span-3" : ""}>
    <dt className="text-[11.5px] text-gray-500 dark:text-gray-400">{label}</dt>
    <dd className={`m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100 break-words ${mono ? "font-mono" : ""}`}>
      {value || <span className="text-gray-400 font-normal">—</span>}
    </dd>
  </div>
);

const ReviewStep: React.FC<Props> = ({ personalDetails: p, address, documents, onEditStep }) => {
  const docState = DOCUMENT_CONFIGS.map((config) => {
    const doc = documents.find((d) => d.document_type === config.type);
    const uploaded = doc?.hasFrontBack ? !!(doc.frontUrl && doc.backUrl) : !!(doc?.frontUrl || doc?.document_url);
    const thumbs = doc?.hasFrontBack
      ? [doc.previewFrontUrl || doc.frontUrl, doc.previewBackUrl || doc.backUrl].filter(Boolean)
      : [doc?.previewFrontUrl || doc?.frontUrl].filter(Boolean);
    return { config, doc, uploaded, thumbs: thumbs as string[] };
  });
  const missing = docState.filter((d) => !d.config.optional && !d.uploaded);

  return (
    <div className="space-y-4">
      <StepHeading title="Review & submit" description="Check everything once. You can jump back to any step with Edit." />

      <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 px-3.5 py-3">
        <ShieldCheck size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-px" />
        <p className="m-0 text-[12.5px] text-emerald-800 dark:text-emerald-300">
          <strong>Auto-approved.</strong> The driver is created as <strong>Active</strong> with KYC verified and can sign in to the driver app straight away.
        </p>
      </div>

      {missing.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/10 px-3.5 py-3">
          <AlertTriangle size={18} className="text-rose-600 dark:text-rose-400 shrink-0 mt-px" />
          <div className="text-[12.5px] text-rose-800 dark:text-rose-300">
            Missing: {missing.map((m) => m.config.label).join(", ")}.{" "}
            <button type="button" onClick={() => onEditStep(2)} className="p-0 border-0 bg-transparent underline cursor-pointer text-inherit font-medium">
              Upload now
            </button>
          </div>
        </div>
      )}

      <Section title="Personal details" onEdit={() => onEditStep(0)}>
        <dl className="m-0 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
          <Row label="Full name" value={[p.first_name, p.last_name].filter(Boolean).join(" ")} />
          <Row label="Mobile" value={p.phone_number && `+91 ${p.phone_number}`} mono />
          <Row label="Alternate" value={p.alternate_contact && `+91 ${p.alternate_contact}`} mono />
          <Row label="Email" value={p.email} />
          <Row label="Date of birth" value={p.date_of_birth && dayjs(p.date_of_birth).format("D MMM YYYY")} />
          <Row label="Gender" value={p.gender && p.gender[0].toUpperCase() + p.gender.slice(1)} />
          <Row label="App language" value={LANGUAGE_LABEL[p.language] || p.language} />
        </dl>
      </Section>

      <Section title="Address" onEdit={() => onEditStep(1)}>
        <dl className="m-0 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
          <Row label="Street" value={address.street} wide />
          <Row label="City" value={address.city} />
          <Row label="State" value={address.state} />
          <Row label="PIN code" value={address.pincode} mono />
          <Row label="Country" value={address.country} />
        </dl>
      </Section>

      <Section title="Documents" onEdit={() => onEditStep(2)}>
        <ul className="m-0 p-0 list-none divide-y divide-gray-100 dark:divide-gray-800">
          {docState.map(({ config, doc, uploaded, thumbs }) => (
            <li key={config.type} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
              <span className="shrink-0">
                {uploaded ? (
                  <CheckCircle2 size={16} className="text-emerald-500" aria-label="Uploaded" />
                ) : config.optional ? (
                  <MinusCircle size={16} className="text-gray-400" aria-label="Skipped" />
                ) : (
                  <XCircle size={16} className="text-rose-500" aria-label="Missing" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[13px] font-medium text-gray-900 dark:text-gray-100">{config.label}</p>
                <p className="m-0 text-[11.5px] text-gray-500 dark:text-gray-400 font-mono truncate">
                  {doc?.document_number || (uploaded ? "" : config.optional ? "Skipped" : "Not uploaded")}
                </p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {thumbs.map((src, i) => (
                  <img key={i} src={src} alt={`${config.label} ${i === 0 ? "front" : "back"}`} className="w-12 h-9 rounded object-cover border border-gray-200 dark:border-gray-700" />
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
};

export default ReviewStep;
