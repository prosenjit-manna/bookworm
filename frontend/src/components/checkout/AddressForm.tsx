import type { ChangeEvent } from 'react';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import type { Address } from '../../types';
import type { AddressErrors } from '../../utils/validation';
import { Checkbox } from '../ui/Checkbox';
import { SelectField } from '../ui/SelectField';
import { TextField } from '../ui/TextField';

interface AddressFormProps {
  value: Address;
  errors: AddressErrors;
  onChange: (patch: Partial<Address>) => void;
  useSaved: boolean;
  onUseSavedChange: (value: boolean) => void;
  hasSaved: boolean;
}

/** Delivery address panel. FR-CHK-01, FR-CHK-02, FR-CHK-05 */
export function AddressForm({
  value,
  errors,
  onChange,
  useSaved,
  onUseSavedChange,
  hasSaved,
}: Readonly<AddressFormProps>) {
  const { defaultCountry, defaultPhoneCode } = useStoreConfig();
  const field = (key: keyof Address) => ({
    value: value[key],
    error: errors[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => onChange({ [key]: e.target.value }),
    readOnly: useSaved,
  });

  return (
    <section aria-labelledby="address-heading" className="flex flex-col gap-6 bg-layer p-6">
      <h2 id="address-heading" className="text-heading text-fg">
        Address
      </h2>
      {hasSaved && (
        <Checkbox
          label="Use Saved Address"
          checked={useSaved}
          onChange={(e) => onUseSavedChange(e.target.checked)}
        />
      )}

      <div className="grid grid-cols-1 gap-x-4 gap-y-6 md:grid-cols-4">
        <TextField
          label="First Name"
          placeholder="First Name"
          autoComplete="given-name"
          {...field('firstName')}
        />
        <TextField
          label="Last Name"
          placeholder="Last Name"
          autoComplete="family-name"
          {...field('lastName')}
        />
        <TextField
          label="Address"
          placeholder="Address Line 1"
          autoComplete="address-line1"
          className="md:col-span-2"
          {...field('line1')}
        />

        <TextField
          label="e-mail"
          placeholder="e-mail"
          type="email"
          autoComplete="email"
          className="md:col-span-2"
          {...field('email')}
        />
        <TextField
          label="City"
          placeholder="City"
          autoComplete="address-level2"
          {...field('city')}
        />
        <TextField
          label="Pin"
          placeholder="000000"
          inputMode="numeric"
          maxLength={6}
          autoComplete="postal-code"
          {...field('pin')}
        />

        <div className="flex gap-2 md:col-span-2">
          <SelectField
            label="Phone Number"
            className="w-24 shrink-0"
            value={value.phoneCode}
            disabled={useSaved}
            onChange={(e) => onChange({ phoneCode: e.target.value })}
            options={[{ value: defaultPhoneCode, label: defaultPhoneCode }]}
          />
          <TextField
            label="Phone number digits"
            hideLabel
            placeholder="1234567890"
            inputMode="tel"
            autoComplete="tel-national"
            className="flex-1 justify-end"
            {...field('phone')}
          />
        </div>
        <TextField
          label="State"
          placeholder="State"
          autoComplete="address-level1"
          {...field('state')}
        />
        <SelectField
          label="Country"
          value={value.country}
          disabled={useSaved}
          onChange={(e) => onChange({ country: e.target.value })}
          options={[{ value: defaultCountry, label: defaultCountry }]}
        />
      </div>
    </section>
  );
}
