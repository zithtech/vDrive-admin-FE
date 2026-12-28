import React from "react";
import { Input, Select, DatePicker, Segmented } from "antd";
import dayjs from "dayjs";
import { CalendarDays, Phone, UserRound } from "lucide-react";
import { FormField, FormGroup, StepHeading } from "./FormBits";
import { fieldAria } from "./fieldAria";

export interface PersonalDetails {
  first_name: string;
  last_name: string;
  phone_number: string;
  alternate_contact: string;
  email: string;
  date_of_birth: string;
  gender: string;
  language: string;
}

interface Props {
  data: PersonalDetails;
  onChange: (data: Partial<PersonalDetails>) => void;
  errors: Record<string, string>;
}

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "ta", label: "Tamil" },
  { value: "te", label: "Telugu" },
  { value: "kn", label: "Kannada" },
  { value: "ml", label: "Malayalam" },
  { value: "mr", label: "Marathi" },
  { value: "bn", label: "Bengali" },
  { value: "gu", label: "Gujarati" },
];

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 10);

const PersonalDetailsStep: React.FC<Props> = ({ data, onChange, errors }) => {
  const age = data.date_of_birth ? dayjs().diff(dayjs(data.date_of_birth), "year") : null;
  const phoneHint = "The driver signs in with this number";
  const dobHint = age != null ? `${age} years old` : "Driver must be 18 or older";

  return (
    <div className="space-y-7">
      <StepHeading title="Personal details" description="As written on the driver's Aadhaar or driving licence." />

      <FormGroup title="Full name" description="Exactly as printed on their ID" icon={<UserRound size={15} />}>
        <FormField id="ob-first-name" label="First name" required error={errors.first_name}>
          <Input
            {...fieldAria("ob-first-name", errors.first_name)}
            autoFocus
            autoComplete="given-name"
            placeholder="e.g. Ravi"
            value={data.first_name}
            onChange={(e) => onChange({ first_name: e.target.value })}
          />
        </FormField>
        <FormField id="ob-last-name" label="Last name" required error={errors.last_name}>
          <Input
            {...fieldAria("ob-last-name", errors.last_name)}
            autoComplete="family-name"
            placeholder="e.g. Kumar"
            value={data.last_name}
            onChange={(e) => onChange({ last_name: e.target.value })}
          />
        </FormField>
      </FormGroup>

      <FormGroup title="Contact details" description="How the driver signs in and how we reach them" icon={<Phone size={15} />}>
        <FormField id="ob-phone" label="Mobile number" required error={errors.phone_number} hint={phoneHint}>
          <Input
            {...fieldAria("ob-phone", errors.phone_number, phoneHint)}
            addonBefore="+91"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            maxLength={10}
            value={data.phone_number}
            onChange={(e) => onChange({ phone_number: digits(e.target.value) })}
            suffix={<span className="text-[11px] text-gray-400 tabular-nums">{data.phone_number.length}/10</span>}
          />
        </FormField>
        <FormField id="ob-alt-phone" label="Alternate number">
          <Input
            id="ob-alt-phone"
            addonBefore="+91"
            inputMode="numeric"
            placeholder="Family member or second phone"
            maxLength={10}
            value={data.alternate_contact}
            onChange={(e) => onChange({ alternate_contact: digits(e.target.value) })}
          />
        </FormField>
        <FormField id="ob-email" label="Email" required error={errors.email} wide>
          <Input
            {...fieldAria("ob-email", errors.email)}
            type="email"
            autoComplete="email"
            placeholder="driver@example.com"
            value={data.email}
            onChange={(e) => onChange({ email: e.target.value.trim() })}
          />
        </FormField>
      </FormGroup>

      <FormGroup title="Personal information" description="Used for eligibility and app preferences" icon={<CalendarDays size={15} />}>
        <FormField id="ob-dob" label="Date of birth" required error={errors.date_of_birth} hint={dobHint}>
          <DatePicker
            {...fieldAria("ob-dob", errors.date_of_birth, dobHint)}
            className="w-full"
            placeholder="DD/MM/YYYY"
            format="DD/MM/YYYY"
            value={data.date_of_birth ? dayjs(data.date_of_birth) : null}
            onChange={(date) => onChange({ date_of_birth: date ? date.format("YYYY-MM-DD") : "" })}
            disabledDate={(current) => current && current > dayjs().subtract(18, "year")}
            defaultPickerValue={dayjs().subtract(25, "year")}
          />
        </FormField>
        <FormField id="ob-gender" label="Gender" required error={errors.gender}>
          <Segmented
            id="ob-gender"
            block
            value={data.gender || ""}
            onChange={(val) => onChange({ gender: String(val) })}
            options={GENDER_OPTIONS}
            className={errors.gender ? "ring-1 ring-rose-400" : ""}
          />
        </FormField>
        <FormField id="ob-language" label="App language" hint="Used for driver app notifications">
          <Select
            id="ob-language"
            options={LANGUAGE_OPTIONS}
            value={data.language || undefined}
            onChange={(val) => onChange({ language: val })}
            className="w-full"
            showSearch
            optionFilterProp="label"
          />
        </FormField>
      </FormGroup>
    </div>
  );
};

export default PersonalDetailsStep;
