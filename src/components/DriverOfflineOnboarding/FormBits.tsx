import React from "react";

/** Shared building blocks for the offline-onboarding wizard steps. */

export const StepHeading = ({ title, description }: { title: string; description: string }) => (
  <div className="mb-5">
    <h3 className="!m-0 text-[16px] font-semibold text-gray-900 dark:text-gray-50">{title}</h3>
    <p className="m-0 mt-0.5 text-[12.5px] text-gray-500 dark:text-gray-400">{description}</p>
  </div>
);

interface FormGroupProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

/** A titled group of fields: heading row (icon, title, description) above a two-column grid. */
export const FormGroup = ({ title, description, icon, children }: FormGroupProps) => {
  const headingId = title ? `fg-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : undefined;
  return (
    <section role="group" aria-labelledby={headingId} className="min-w-0">
      {title && (
        <div className="flex items-start gap-2.5 pb-3 mb-4 border-b border-gray-100 dark:border-gray-800">
          {icon && (
            <span className="w-7 h-7 rounded-md bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-300 flex items-center justify-center shrink-0">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h4 id={headingId} className="!m-0 text-[13.5px] font-semibold leading-5 text-gray-900 dark:text-gray-50">
              {title}
            </h4>
            {description && <p className="m-0 text-[12px] leading-4 text-gray-500 dark:text-gray-400">{description}</p>}
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">{children}</div>
    </section>
  );
};

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  wide?: boolean;
  children: React.ReactNode;
}

/** Label + control + hint/error, wired with htmlFor / aria-describedby for screen readers. */
export const FormField = ({ id, label, required, error, hint, wide, children }: FormFieldProps) => (
  <div className={`flex flex-col gap-1 min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
    <label htmlFor={id} className="text-[12.5px] font-medium text-gray-700 dark:text-gray-300">
      {label}
      {required ? <span className="text-rose-500 ml-0.5" aria-hidden>*</span> : <span className="ml-1 font-normal text-gray-400">(optional)</span>}
    </label>
    {children}
    {error ? (
      <span id={`${id}-error`} role="alert" className="text-[11.5px] text-rose-600 dark:text-rose-400">
        {error}
      </span>
    ) : hint ? (
      <span id={`${id}-hint`} className="text-[11.5px] text-gray-400">
        {hint}
      </span>
    ) : null}
  </div>
);
