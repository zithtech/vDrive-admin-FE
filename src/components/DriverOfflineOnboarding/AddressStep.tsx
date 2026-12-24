import React from "react";
import { Input, Select } from "antd";
import { MapPin } from "lucide-react";
import { FormField, FormGroup, StepHeading } from "./FormBits";
import { fieldAria } from "./fieldAria";

export interface AddressDetails {
  street: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
}

interface Props {
  data: AddressDetails;
  onChange: (data: Partial<AddressDetails>) => void;
  errors: Record<string, string>;
}

const STATE_OPTIONS = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Delhi", "Jammu & Kashmir", "Ladakh", "Puducherry", "Chandigarh",
  "Andaman and Nicobar Islands", "Dadra and Nagar Haveli and Daman and Diu",
  "Lakshadweep",
].map((s) => ({ value: s, label: s }));

const AddressStep: React.FC<Props> = ({ data, onChange, errors }) => (
  <div className="space-y-6">
    <StepHeading title="Address" description="Where the driver currently lives. Match the address proof if possible." />

    <FormGroup title="Residential address" description="Current home address of the driver" icon={<MapPin size={15} />}>
      <FormField id="ob-street" label="House no., street & landmark" required error={errors.street} wide>
        <Input.TextArea
          {...fieldAria("ob-street", errors.street)}
          autoFocus
          autoComplete="street-address"
          placeholder="e.g. 12, 3rd Cross Street, near Bus Depot"
          value={data.street}
          onChange={(e) => onChange({ street: e.target.value })}
          autoSize={{ minRows: 2, maxRows: 4 }}
        />
      </FormField>
      <FormField id="ob-city" label="City / town" required error={errors.city}>
        <Input
          {...fieldAria("ob-city", errors.city)}
          autoComplete="address-level2"
          placeholder="e.g. Chennai"
          value={data.city}
          onChange={(e) => onChange({ city: e.target.value })}
        />
      </FormField>
      <FormField id="ob-pincode" label="PIN code" required error={errors.pincode}>
        <Input
          {...fieldAria("ob-pincode", errors.pincode)}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="600001"
          maxLength={6}
          value={data.pincode}
          onChange={(e) => onChange({ pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })}
          suffix={<span className="text-[11px] text-gray-400 tabular-nums">{data.pincode.length}/6</span>}
        />
      </FormField>
      <FormField id="ob-state" label="State" required error={errors.state}>
        <Select
          {...fieldAria("ob-state", errors.state)}
          placeholder="Select state"
          options={STATE_OPTIONS}
          value={data.state || undefined}
          onChange={(val) => onChange({ state: val })}
          className="w-full"
          showSearch
          optionFilterProp="label"
        />
      </FormField>
      <FormField id="ob-country" label="Country" required error={errors.country}>
        <Input
          {...fieldAria("ob-country", errors.country)}
          autoComplete="country-name"
          value={data.country}
          onChange={(e) => onChange({ country: e.target.value })}
        />
      </FormField>
    </FormGroup>
  </div>
);

export default AddressStep;
