import React, { useState } from "react";
import { Button, message } from "antd";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, FileText, MapPin, UserPlus, UserRound } from "lucide-react";
import { PageHeader } from "../components/ui";

import PersonalDetailsStep from "../components/DriverOfflineOnboarding/PersonalDetailsStep";
import type { PersonalDetails } from "../components/DriverOfflineOnboarding/PersonalDetailsStep";
import AddressStep from "../components/DriverOfflineOnboarding/AddressStep";
import type { AddressDetails } from "../components/DriverOfflineOnboarding/AddressStep";
import DocumentUploadStep, { DOCUMENT_CONFIGS } from "../components/DriverOfflineOnboarding/DocumentUploadStep";
import type { DocumentItem } from "../components/DriverOfflineOnboarding/DocumentUploadStep";
import ReviewStep from "../components/DriverOfflineOnboarding/ReviewStep";

import { useAppDispatch } from "../store/hooks";
import { createDriverOffline, type OfflineOnboardingPayload } from "../store/slices/driverSlice";

const DriverOfflineOnboarding: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const [currentStep, setCurrentStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdDriverId, setCreatedDriverId] = useState<string | null>(null);

  // Form Data State
  const [personalDetails, setPersonalDetails] = useState<PersonalDetails>({
    first_name: "",
    last_name: "",
    phone_number: "",
    alternate_contact: "",
    email: "",
    date_of_birth: "",
    gender: "",
    language: "en",
  });

  const [address, setAddress] = useState<AddressDetails>({
    street: "",
    city: "",
    state: "",
    country: "India",
    pincode: "",
  });

  const [documents, setDocuments] = useState<DocumentItem[]>(
    DOCUMENT_CONFIGS.map(c => ({
      document_type: c.type,
      document_number: "",
      document_url: "",
      label: c.label,
      hasFrontBack: c.hasFrontBack,
    }))
  );

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Validation
  const validateStep = (step: number): boolean => {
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

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const nextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => prev + 1);
      window.scrollTo(0, 0);
    } else {
      message.error("Please fix the errors before proceeding");
    }
  };

  const prevStep = () => {
    setCurrentStep(prev => prev - 1);
    window.scrollTo(0, 0);
  };

  const handleSubmit = async () => {
    if (!validateStep(3)) { // validate documents step
      message.error("Validation failed. Please check previous steps.");
      return;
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
    return (
      <div className="vd-page items-center justify-center p-6">
        <div className="vd-card max-w-lg w-full p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 size={28} />
          </div>
          <h2 className="!mt-4 !mb-1 text-[20px] font-bold text-gray-900 dark:text-gray-50">Driver registered</h2>
          <p className="m-0 text-[13px] text-gray-500 dark:text-gray-400">
            Driver <b className="font-mono text-gray-800 dark:text-gray-200">{createdDriverId}</b> is active and can now sign in to the driver app.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button
              onClick={() => {
                setIsSuccess(false);
                setCurrentStep(0);
                window.location.reload(); // Simple way to reset all state for now
              }}
            >
              Register another
            </Button>
            <Button type="primary" onClick={() => navigate("/drivers")}>
              Go to drivers
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const steps = [
    { title: "Personal details", description: "Name, contact, date of birth", icon: <UserRound size={16} />, content: <PersonalDetailsStep data={personalDetails} onChange={(d) => setPersonalDetails({ ...personalDetails, ...d })} errors={errors} /> },
    { title: "Address", description: "Where the driver lives", icon: <MapPin size={16} />, content: <AddressStep data={address} onChange={(d) => setAddress({ ...address, ...d })} errors={errors} /> },
    { title: "Documents", description: "Licence, ID and photos", icon: <FileText size={16} />, content: <DocumentUploadStep documents={documents} onChange={setDocuments} errors={errors} /> },
    { title: "Review & submit", description: "Check everything once", icon: <ClipboardCheck size={16} />, content: <ReviewStep personalDetails={personalDetails} address={address} documents={documents} onEditStep={setCurrentStep} /> },
  ];

  const goToStep = (step: number) => {
    // Going back needs no validation; going forward runs the current step's checks.
    if (step < currentStep) setCurrentStep(step);
    else if (step === currentStep + 1) nextStep();
  };

  return (
    <div className="vd-page">
      <PageHeader
        title="Offline onboarding"
        description="Register a driver manually on their behalf"
        icon={<UserPlus size={20} />}
        actions={
          <Button icon={<ArrowLeft size={15} />} onClick={() => navigate(-1)}>
            Back
          </Button>
        }
      />

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-6 pb-6">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-5 items-start">
          {/* Step list */}
          <nav className="vd-card p-2 lg:sticky lg:top-0" aria-label="Onboarding steps">
            <ol className="m-0 p-0 list-none">
              {steps.map((s, i) => {
                const done = i < currentStep;
                const active = i === currentStep;
                const reachable = i <= currentStep + 1;
                return (
                  <li key={s.title}>
                    <button
                      type="button"
                      disabled={!reachable || isSubmitting}
                      onClick={() => goToStep(i)}
                      aria-current={active ? "step" : undefined}
                      className={`w-full flex items-start gap-3 text-left rounded-lg px-3 py-2.5 border-0 transition-colors ${
                        active ? "bg-brand-50 dark:bg-brand-500/10" : "bg-transparent hover:bg-gray-50 dark:hover:bg-gray-800/50"
                      } ${reachable ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[12px] font-semibold ${
                          done
                            ? "bg-emerald-500 text-white"
                            : active
                              ? "bg-brand-600 text-white"
                              : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                        }`}
                      >
                        {done ? <Check size={14} /> : i + 1}
                      </span>
                      <span className="min-w-0">
                        <span className={`block text-[13px] font-semibold ${active ? "text-brand-800 dark:text-brand-200" : "text-gray-800 dark:text-gray-200"}`}>
                          {s.title}
                        </span>
                        <span className="block text-[12px] text-gray-500 dark:text-gray-400">{s.description}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="mx-3 mt-2 mb-1 h-1 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
              <div
                className="h-full bg-brand-600 dark:bg-brand-400 transition-all"
                style={{ width: `${(currentStep / (steps.length - 1)) * 100}%` }}
              />
            </div>
            <p className="m-0 mx-3 mt-1.5 mb-1 text-[11px] text-gray-400">
              Step {currentStep + 1} of {steps.length}
            </p>
          </nav>

          {/* Form */}
          <section className="vd-card flex flex-col min-h-[480px]">
            <div className="flex-1 p-6">{steps[currentStep].content}</div>
            <div className="sticky bottom-0 flex items-center justify-between gap-3 px-6 py-3 border-t border-gray-100 dark:border-gray-800 bg-white/95 dark:bg-gray-900/95 backdrop-blur rounded-b-xl">
              <Button onClick={prevStep} disabled={currentStep === 0 || isSubmitting} icon={<ArrowLeft size={15} />}>
                Previous
              </Button>
              {currentStep < steps.length - 1 ? (
                <Button type="primary" onClick={nextStep}>
                  <span className="inline-flex items-center gap-1.5">
                    Continue <ArrowRight size={15} />
                  </span>
                </Button>
              ) : (
                <Button
                  type="primary"
                  onClick={handleSubmit}
                  loading={isSubmitting}
                  icon={<Check size={15} />}
                  className="!bg-emerald-600 hover:!bg-emerald-700"
                >
                  Register driver
                </Button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default DriverOfflineOnboarding;
