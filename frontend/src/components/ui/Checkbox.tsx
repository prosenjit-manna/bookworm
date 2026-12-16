import type { InputHTMLAttributes, ReactNode } from 'react';

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
}

/** Checkbox with its label to the right. */
export function Checkbox({ label, className = '', ...rest }: Readonly<CheckboxProps>) {
  return (
    <label className={`flex items-center gap-3 text-body text-fg ${className}`}>
      <input type="checkbox" className="h-4 w-4 accent-primary" {...rest} />
      <span>{label}</span>
    </label>
  );
}
