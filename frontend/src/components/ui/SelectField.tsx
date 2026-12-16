import { useId, type SelectHTMLAttributes } from 'react';
import { ChevronDownIcon } from './icons';

interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: SelectOption[];
  /** Carbon "fluid" style: label inside a tall box on the page background (filter bar). */
  fluid?: boolean;
}

/** Native select styled as a Carbon dropdown. */
export function SelectField({
  label,
  options,
  fluid = false,
  className = '',
  id,
  ...rest
}: Readonly<SelectFieldProps>) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className={`flex flex-col gap-2 ${fluid ? 'relative' : ''} ${className}`}>
      <label
        htmlFor={selectId}
        className={`text-label text-fg-secondary ${
          fluid ? 'pointer-events-none absolute top-3 right-4 left-4 z-10 truncate' : ''
        }`}
      >
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          className={`w-full appearance-none border-b border-line-strong pr-10 pl-4 text-body text-fg outline-none focus-visible:outline-2 focus-visible:outline-focus ${
            fluid ? 'h-16 bg-field-on-background pt-6' : 'h-10 bg-field'
          }`}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} className="bg-layer text-fg">
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          size={16}
          className={`pointer-events-none absolute right-3 -translate-y-1/2 text-fg ${
            fluid ? 'top-9' : 'top-1/2'
          }`}
        />
      </div>
    </div>
  );
}
