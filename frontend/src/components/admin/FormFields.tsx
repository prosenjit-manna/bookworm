import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { ChevronDownIcon } from '../ui/icons';

/** Ids a field's control needs: its own id and the ids of its hint and error lines. */
export interface FieldIds {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  'aria-required'?: true;
}

interface FieldShellProps {
  label: string;
  /** Helper text under the control, e.g. "Shown on the product page". */
  hint?: string;
  /** Inline error; marks the control invalid and is read out with it. */
  error?: string;
  required?: boolean;
  id?: string;
  className?: string;
  /** Extra text at the right of the label row, e.g. a character counter. */
  aside?: ReactNode;
  children: (ids: FieldIds) => ReactNode;
}

/**
 * Label, hint and inline error around any control (FR-ADM-02, NFR-01). The control gets
 * `aria-describedby` for the hint and error and `aria-invalid` when there is an error.
 */
export function FieldShell({
  label,
  hint,
  error,
  required = false,
  id,
  className = '',
  aside,
  children,
}: Readonly<FieldShellProps>) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={fieldId} className="text-label text-fg-secondary">
          {label}
          {required && (
            <span aria-hidden="true" className="ml-1 text-error">
              *
            </span>
          )}
        </label>
        {aside}
      </div>
      {children({
        id: fieldId,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-required': required ? true : undefined,
      })}
      {error && (
        <p id={errorId} className="text-label text-error">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-label text-fg-placeholder">
          {hint}
        </p>
      )}
    </div>
  );
}

const controlClass = (error?: string) =>
  `w-full border-b bg-field px-4 text-body text-fg outline-none placeholder:text-fg-placeholder focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
    error ? 'border-error' : 'border-line-strong'
  }`;

interface CommonProps {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
}

export type TextInputProps = CommonProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'aria-invalid'>;

/** One-line input for admin forms: label, hint, required mark and inline error. */
export function TextInput({
  label,
  hint,
  error,
  className,
  required,
  id,
  ...rest
}: Readonly<TextInputProps>) {
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      id={id}
      className={className}
    >
      {(ids) => (
        <input {...ids} required={required} className={`h-10 ${controlClass(error)}`} {...rest} />
      )}
    </FieldShell>
  );
}

export type TextAreaProps = CommonProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'aria-invalid'>;

/** Multi-line input; with `maxLength` it shows a "used / max" counter beside the label. */
export function TextArea({
  label,
  hint,
  error,
  className,
  required,
  id,
  maxLength,
  value,
  rows = 4,
  ...rest
}: Readonly<TextAreaProps>) {
  const used = typeof value === 'string' ? value.length : 0;
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      id={id}
      className={className}
      aside={
        maxLength ? (
          <span className="text-label text-fg-placeholder" aria-hidden="true">
            {used} / {maxLength}
          </span>
        ) : undefined
      }
    >
      {(ids) => (
        <textarea
          {...ids}
          required={required}
          maxLength={maxLength}
          value={value}
          rows={rows}
          className={`py-3 ${controlClass(error)} resize-y`}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export type SelectProps = CommonProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'aria-invalid' | 'multiple'> & {
    options: SelectOption[];
    /** First, empty option such as "Choose a category". */
    placeholder?: string;
  };

/** Native single select with label, placeholder option and inline error. */
export function Select({
  label,
  hint,
  error,
  className,
  required,
  id,
  options,
  placeholder,
  ...rest
}: Readonly<SelectProps>) {
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      id={id}
      className={className}
    >
      {(ids) => (
        <div className="relative">
          <select
            {...ids}
            required={required}
            className={`h-10 appearance-none pr-10 ${controlClass(error)}`}
            {...rest}
          >
            {placeholder !== undefined && (
              <option value="" className="bg-layer text-fg">
                {placeholder}
              </option>
            )}
            {options.map((o) => (
              <option
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className="bg-layer text-fg"
              >
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon
            size={16}
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg"
          />
        </div>
      )}
    </FieldShell>
  );
}
