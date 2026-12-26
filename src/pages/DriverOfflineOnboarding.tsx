import React, { useEffect, useRef, useState } from "react";
import { Button, Tooltip, message } from "antd";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, FileText, MapPin, ShieldCheck, UserPlus, UserRound, Copy } from "lucide-react";

import PersonalDetailsStep from "../components/DriverOfflineOnboarding/PersonalDetailsStep";
import type { PersonalDetails } from "../components/DriverOfflineOnboarding/PersonalDetailsStep";
import AddressStep from "../components/DriverOfflineOnboarding/AddressStep";
import type { AddressDetails } from "../components/DriverOfflineOnboarding/AddressStep";
import DocumentUploadStep from "../components/DriverOfflineOnboarding/DocumentUploadStep";
import { DOCUMENT_CONFIGS } from "../components/DriverOfflineOnboarding/documentConfigs";
import type { DocumentItem } from "../components/DriverOfflineOnboarding/DocumentUploadStep";
import ReviewStep from "../components/DriverOfflineOnboarding/ReviewStep";

import { useAppDispatch } from "../store/hooks";
import { createDriverOffline, type OfflineOnboardingPayload } from "../store/slices/driverSlice";
import { outreachApi } from "../api/outreachApi";
import { useHasPermission } from "../hooks/usePermission";

const EMPTY_PERSONAL: PersonalDetails = {
  first_name: "",
  last_name: "",
  phone_number: "",
  alternate_contact: "",
  email: "",
  date_of_birth: "",
  gender: "",
  language: "en",
};

const EMPTY_ADDRESS: AddressDetails = { street: "", city: "", state: "", country: "India", pincode: "" };

const emptyDocuments = (): DocumentItem[] =>
  DOCUMENT_CONFIGS.map((c) => ({
    document_type: c.type,
    document_number: "",
    document_url: "",
    label: c.label,
    hasFrontBack: c.hasFrontBack,
  }));

const SummaryRow = ({ label, value, mono }: { label: string; value?: string; mono?: boolean }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5">
    <dt className="text-[12px] text-gray-500 dark:text-gray-400 shrink-0">{label}</dt>
    <dd className={`m-0 text-[12.5px] text-right truncate ${value ? "font-medium text-gray-900 dark:text-gray-100" : "text-gray-400"} ${mono ? "font-mono" : ""}`}>
      {value || "Not added"}
    </dd>
  </div>
);

const DriverOfflineOnboarding: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const [currentStep, setCurrentStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdDriverId, setCreatedDriverId] = useState<string | null>(null);

  // Form Data State
  const [personalDetails, setPersonalDetails] = useState<PersonalDetails>(EMPTY_PERSONAL);
  const [address, setAddress] = useState<AddressDetails>(EMPTY_ADDRESS);
  const [documents, setDocuments] = useState<DocumentItem[]>(emptyDocuments);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  // Opened from Driver outreach ("Onboard now"): fill the form from the lead, and link it back after.
  const [searchParams, setSearchParams] = useSearchParams();
  const canReadOutreach = useHasPermission("drivers_outreach", "read");
  const canUpdateOutreach = useHasPermission("drivers_outreach", "update");
  const leadParam = Number(searchParams.get("lead")) || null;
  const [lead, setLead] = useState<{ id: number; name: string } | null>(null);
  const [leadLinkMessage, setLeadLinkMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!leadParam || !canReadOutreach) return;
    let cancelled = false;
    outreachApi
      .detail(leadParam)
      .then(({ lead: l }) => {
        if (cancelled) return;
        const [first = "", ...rest] = (l.driver_name || "").trim().split(/\s+/);
        setLead({ id: l.id, name: l.driver_name || `+91 ${l.phone}` });
        setPersonalDetails((p) => ({
          ...p,
          first_name: p.first_name || first,
          last_name: p.last_name || rest.join(" "),
          phone_number: p.phone_number || (l.phone || "").slice(-10),
          email: p.email || l.mail || "",
          date_of_birth: p.date_of_birth || l.dob || "",
        }));
        setAddress((a) => ({
          ...a,
          street: a.street || [l.address, l.street, l.area].filter(Boolean).join(", "),
          city: a.city || l.district || "",
          state: a.state || l.state || "",
          pincode: a.pincode || l.pincode || "",
          country: l.country || a.country,
        }));
      })
      .catch(() => {
        if (!cancelled) message.warning("Could not load the outreach lead. Fill the details in by hand.");
      });
    return () => {
      cancelled = true;
    };
  }, [leadParam, canReadOutreach]);

  const isDirty =
    !isSuccess &&
    (Object.entries(personalDetails).some(([k, v]) => k !== "language" && v) ||
      Object.entries(address).some(([k, v]) => k !== "country" && v) ||
      documents.some((d) => d.frontUrl || d.backUrl || d.document_number));

  // Warn before closing / reloading the tab with unsaved data.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const scrollTop = () => scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });

  const resetAll = () => {
    setPersonalDetails(EMPTY_PERSONAL);
    setAddress(EMPTY_ADDRESS);
    setDocuments(emptyDocuments());
    setErrors({});
    setCreatedDriverId(null);
    setCurrentStep(0);
    setIsSuccess(false);
    setLead(null);
    setLeadLinkMessage(null);
    if (leadParam) setSearchParams({}, { replace: true });
  };

  // Validation
  const collectErrors = (step: number): Record<string, string> => {
    const newErrors: Record<string, string> = {};

    if (step === 0) {
      if (!personalDetails.first_name) newErrors.first_name = "First name is required";
      if (!personalDetails.last_name) newErrors.last_name = "Last name is required";
      if (!personalDetails.phone_number || personalDetails.phone_number.length < 10)
        newErrors.phone_number = "Valid phone number is required";
      if (!personalDetails.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalDetails.email))
        newErrors.email = "Valid email is required";
      if (!personalDetails.date_of_birth) newErrors.date_of_birth = "Date of birth is required";
      if (!personalDetails.gender) newErrors.gender = "Gender is required";
    }
    else if (step === 1) {
      if (!address.street) newErrors.street = "Street address is required";
      if (!address.city) newErrors.city = "City is required";
      if (!address.state) newErrors.state = "State is required";
      if (!address.country) newErrors.country = "Country is required";
      if (!address.pincode || address.pincode.length < 6) newErrors.pincode = "Valid pincode is required";
    }
    else if (step === 2) {
      DOCUMENT_CONFIGS.forEach(config => {
        if (config.optional) return;

        const doc = documents.find(d => d.document_type === config.type);
        if (!doc) {
          newErrors[config.type] = "Document is required";
          return;
        }

        if (config.hasFrontBack) {
          if (!doc.frontUrl || !doc.backUrl) {
            newErrors[config.type] = "Both front and back images are required";
          }
        } else {
          if (!doc.frontUrl && !doc.document_url) {
            newErrors[config.type] = "Image is required";
          }
        }

        // Check document number if required (assuming selfie doesn't need a number)
        if (config.type !== 'profile_selfie' && !doc.document_number) {
          newErrors[config.type] = newErrors[config.type] || "Document number is required";
        }
      });
    }

    return newErrors;
  };

  const validateStep = (step: number): boolean => {
    const newErrors = collectErrors(step);
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const nextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => prev + 1);
      scrollTop();
    } else {
      message.error("Please fix the highlighted fields");
    }
  };

  const prevStep = () => {
    setErrors({});
    setCurrentStep(prev => prev - 1);
    scrollTop();
  };

  const handleSubmit = async () => {
    // Re-check every data step; jump to the first one that still has problems.
    for (const step of [0, 1, 2]) {
      const stepErrors = collectErrors(step);
      if (Object.keys(stepErrors).length) {
        setErrors(stepErrors);
        setCurrentStep(step);
        scrollTop();
        message.error("Some details are missing. Please fix the highlighted fields.");
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const payload: OfflineOnboardingPayload = {
        ...personalDetails,
        address,
        documents: documents
          .filter(d => d.frontUrl || d.document_url || (d.frontUrl && d.backUrl)) // only send uploaded docs
          .map(d => ({
            document_type: d.document_type,
            document_number: d.document_number,
            document_url: d.hasFrontBack ? { front: d.frontUrl, back: d.backUrl } : (d.frontUrl || d.document_url),
            expiry_date: d.expiry_date
          }))
      };

      const resultAction = await dispatch(createDriverOffline(payload));

      if (createDriverOffline.fulfilled.match(resultAction)) {
        message.success("Driver onboarded successfully!");
        setCreatedDriverId(resultAction.payload.t2driver || resultAction.payload.id);
        setIsSuccess(true);
        if (lead && canUpdateOutreach) {
          outreachApi
            .refresh(lead.id)
            .then((r) => setLeadLinkMessage(r.message))
            .catch(() => setLeadLinkMessage("The driver was created, but the outreach lead could not be updated. Use “Check signup” on the lead."));
        }
      } else {
        message.error(resultAction.payload as string || "Failed to onboard driver");
      }
    } catch (error) {
      console.error(error);
      message.error("An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    const name = [personalDetails.first_name, personalDetails.last_name].filter(Boolean).join(" ");
    return (
      <div className="vd-page vd-page--scroll items-center justify-center p-6">
        <div className="vd-card max-w-md w-full p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 size={28} />
          </div>
          <h2 className="!mt-4 !mb-1 text-[20px] font-bold text-gray-900 dark:text-gray-50">Driver registered</h2>
          <p className="m-0 text-[13px] text-gray-500 dark:text-gray-400">
            {name || "The driver"} is active and can sign in to the driver app with +91 {personalDetails.phone_number}.
          </p>
          {createdDriverId && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(createdDriverId);
                message.success("Driver ID copied");
              }}
              className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-white/5 font-mono text-[13px] text-gray-800 dark:text-gray-200 cursor-pointer hover:border-gray-300"
              aria-label="Copy driver ID"
            >
              {createdDriverId} <Copy size={13} className="text-gray-400" />
            </button>
          )}
          {lead && leadLinkMessage && (
            <p className="m-0 mt-4 rounded-lg bg-gray-50 px-3 py-2 text-[12.5px] text-gray-700 dark:bg-white/5 dark:text-gray-200" role="status">
              Outreach lead {lead.name}: {leadLinkMessage}
            </p>
          )}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button onClick={resetAll} icon={<UserPlus size={15} />}>
              Register another
            </Button>
            {lead ? (
              <Button type="primary" onClick={() => navigate(`/driver-reconciliation?lead=${lead.id}`)}>
                Back to the lead
              </Button>
            ) : (
              <Button type="primary" onClick={() => navigate("/drivers")}>
                Go to drivers
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const steps = [
    { title: "Personal details", description: "Name, contact, date of birth", icon: <UserRound size={16} />, content: <PersonalDetailsStep data={personalDetails} onChange={(d) => setPersonalDetails({ ...personalDetails, ...d })} errors={errors} /> },
    { title: "Address", description: "Where the driver lives", icon: <MapPin size={16} />, content: <AddressStep data={address} onChange={(d) => setAddress({ ...address, ...d })} errors={errors} /> },
    { title: "Documents", description: "Aadhaar, PAN, licence, photo", icon: <FileText size={16} />, content: <DocumentUploadStep documents={documents} onChange={setDocuments} errors={errors} /> },
    { title: "Review & submit", description: "Check everything once", icon: <ClipboardCheck size={16} />, content: <ReviewStep personalDetails={personalDetails} address={address} documents={documents} onEditStep={(st) => { setErrors({}); setCurrentStep(st); scrollTop(); }} /> },
  ];

  const requiredConfigs = DOCUMENT_CONFIGS.filter((c) => !c.optional);
  const requiredDocsTotal = requiredConfigs.length;
  const requiredDocsDone = requiredConfigs.filter((c) => {
    const d = documents.find((x) => x.document_type === c.type);
    return d && (c.hasFrontBack ? d.frontUrl && d.backUrl : d.frontUrl || d.document_url);
  }).length;

  const goToStep = (step: number) => {
    // Going back needs no validation; going forward runs the current step's checks.
    if (step < currentStep) {
      setErrors({});
      setCurrentStep(step);
      scrollTop();
    }
    else if (step === currentStep + 1) nextStep();
  };

  const leave = () => {
    if (isDirty && !window.confirm("Leave this page? The details you entered will be lost.")) return;
    navigate(-1);
  };

  const fullName = [personalDetails.first_name, personalDetails.last_name].filter(Boolean).join(" ");
  const addressLine = [address.city, address.state].filter(Boolean).join(", ");
  const isLast = currentStep === steps.length - 1;
  const errorCount = Object.keys(errors).length;

  return (
    <div className="vd-page">
      {/* ── Top bar: title + stepper ───────────────────────── */}
      <header className="shrink-0 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center gap-3 px-4 md:px-6 h-14">
          <Tooltip title="Back">
            <button
              type="button"
              onClick={leave}
              aria-label="Back"
              className="w-8 h-8 rounded-lg flex items-center justify-center border-0 bg-transparent cursor-pointer text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <ArrowLeft size={18} />
            </button>
          </Tooltip>
          <span className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 flex items-center justify-center shrink-0">
            <UserPlus size={16} />
          </span>
          <div className="min-w-0">
            <h1 className="!m-0 text-[15px] font-semibold text-gray-900 dark:text-gray-50 truncate">Offline onboarding</h1>
            <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 truncate hidden sm:block">Register a driver on their behalf · they're activated immediately</p>
          </div>
          <span className="ml-auto text-[12px] text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
            Step {currentStep + 1} of {steps.length}
          </span>
        </div>

        {lead && (
          <div className="mx-4 md:mx-6 mb-2 rounded-lg bg-brand-50 px-3 py-2 text-[12.5px] text-brand-800 dark:bg-brand-500/10 dark:text-brand-200" role="status">
            Onboarding outreach lead <b>{lead.name}</b>. The details below came from the lead, so check them.{" "}
            <Link to={`/driver-reconciliation?lead=${lead.id}`}>Open the lead</Link>
          </div>
        )}

        <nav aria-label="Onboarding steps" className="px-4 md:px-6 pb-3 overflow-x-auto no-scrollbar">
          <ol className="m-0 p-0 list-none flex items-center gap-2 min-w-max">
            {steps.map((s, i) => {
              const done = i < currentStep;
              const active = i === currentStep;
              const reachable = i <= currentStep + 1 && !isSubmitting;
              return (
                <li key={s.title} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!reachable}
                    onClick={() => goToStep(i)}
                    aria-current={active ? "step" : undefined}
                    className={`flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full border transition-colors ${
                      active
                        ? "border-brand-300 bg-brand-50 dark:border-brand-500/50 dark:bg-brand-500/10"
                        : done
                          ? "border-transparent bg-transparent hover:bg-gray-100 dark:hover:bg-gray-800"
                          : "border-transparent bg-transparent"
                    } ${reachable ? "cursor-pointer" : "cursor-not-allowed"}`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11.5px] font-semibold shrink-0 ${
                        done
                          ? "bg-emerald-500 text-white"
                          : active
                            ? "bg-brand-600 text-white"
                            : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                      }`}
                    >
                      {done ? <Check size={13} /> : i + 1}
                    </span>
                    <span
                      className={`text-[13px] whitespace-nowrap ${
                        active ? "font-semibold text-brand-800 dark:text-brand-200" : done ? "font-medium text-gray-700 dark:text-gray-300" : "text-gray-400 dark:text-gray-500"
                      }`}
                    >
                      {s.title}
                    </span>
                  </button>
                  {i < steps.length - 1 && (
                    <span className={`w-8 lg:w-14 h-px ${i < currentStep ? "bg-emerald-400" : "bg-gray-200 dark:bg-gray-700"}`} aria-hidden />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="h-0.5 bg-gray-100 dark:bg-gray-800" aria-hidden>
          <div className="h-full bg-brand-600 dark:bg-brand-400 transition-all duration-300" style={{ width: `${((currentStep + 1) / steps.length) * 100}%` }} />
        </div>
      </header>

      {/* ── Body: form + live summary ──────────────────────── */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        <div className="max-w-[1180px] mx-auto px-4 md:px-6 py-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
          <section className="vd-card p-5 md:p-7 min-w-0" aria-labelledby="ob-step-title">
            <span id="ob-step-title" className="sr-only">{steps[currentStep].title}</span>
            {errorCount > 0 && (
              <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/10 px-3.5 py-2.5 text-[12.5px] text-rose-700 dark:text-rose-300">
                <AlertTriangle size={15} className="shrink-0 mt-px" />
                {errorCount === 1 ? "1 field needs attention." : `${errorCount} fields need attention.`} They're highlighted below.
              </div>
            )}
            {steps[currentStep].content}
          </section>

          <aside className="lg:sticky lg:top-5 space-y-3" aria-label="Registration summary">
            <div className="vd-card">
              <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-gray-100 dark:border-gray-800">
                <span className="w-10 h-10 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 flex items-center justify-center text-[13px] font-semibold shrink-0">
                  {fullName ? fullName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() : <UserRound size={18} />}
                </span>
                <div className="min-w-0">
                  <p className="m-0 text-[13.5px] font-semibold text-gray-900 dark:text-gray-50 truncate">{fullName || "New driver"}</p>
                  <p className="m-0 text-[12px] text-gray-500 dark:text-gray-400 font-mono truncate">
                    {personalDetails.phone_number ? `+91 ${personalDetails.phone_number}` : "No phone yet"}
                  </p>
                </div>
              </div>
              <dl className="m-0 px-4 py-2 divide-y divide-gray-100 dark:divide-gray-800">
                <SummaryRow label="Email" value={personalDetails.email} />
                <SummaryRow label="Lives in" value={addressLine} />
                <SummaryRow label="PIN code" value={address.pincode} mono />
              </dl>
            </div>

            <div className="vd-card px-4 py-3">
              <div className="flex items-center justify-between mb-2">
                <p className="m-0 text-[12.5px] font-semibold text-gray-900 dark:text-gray-50">Documents</p>
                <span className="text-[12px] text-gray-500 dark:text-gray-400 tabular-nums">
                  {requiredDocsDone}/{requiredDocsTotal} required
                </span>
              </div>
              <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden mb-2.5">
                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(requiredDocsDone / requiredDocsTotal) * 100}%` }} />
              </div>
              <ul className="m-0 p-0 list-none space-y-1.5">
                {DOCUMENT_CONFIGS.map((c) => {
                  const d = documents.find((x) => x.document_type === c.type);
                  const ok = !!d && !!(c.hasFrontBack ? d.frontUrl && d.backUrl : d.frontUrl || d.document_url);
                  return (
                    <li key={c.type} className="flex items-center gap-2 text-[12.5px]">
                      {ok ? (
                        <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border-[1.5px] border-gray-300 dark:border-gray-600 shrink-0" aria-hidden />
                      )}
                      <span className={ok ? "text-gray-800 dark:text-gray-200" : "text-gray-500 dark:text-gray-400"}>{c.label}</span>
                      {c.optional && <span className="ml-auto text-[11px] text-gray-400">Optional</span>}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 px-3.5 py-3">
              <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-px" />
              <p className="m-0 text-[12px] text-emerald-800 dark:text-emerald-300">
                Offline drivers skip video KYC and are created <strong>Active</strong>. Check the originals in person.
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* ── Action bar ─────────────────────────────────────── */}
      <footer className="shrink-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800">
        <div className="max-w-[1180px] mx-auto px-4 md:px-6 py-3 flex items-center gap-3">
          <Button onClick={prevStep} disabled={currentStep === 0 || isSubmitting} icon={<ArrowLeft size={15} />}>
            Previous
          </Button>
          <span className="text-[12px] text-gray-400 hidden md:inline">
            {isLast ? "Nothing is saved until you register." : `Next: ${steps[currentStep + 1].title}`}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button type="text" onClick={leave} disabled={isSubmitting} className="hidden sm:inline-flex">
              Cancel
            </Button>
            {!isLast ? (
              <Button type="primary" onClick={nextStep}>
                <span className="inline-flex items-center gap-1.5">
                  Continue <ArrowRight size={15} />
                </span>
              </Button>
            ) : (
              <Button type="primary" onClick={handleSubmit} loading={isSubmitting} icon={<Check size={15} />} className="!bg-emerald-600 hover:!bg-emerald-700">
                Register driver
              </Button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};

export default DriverOfflineOnboarding;
