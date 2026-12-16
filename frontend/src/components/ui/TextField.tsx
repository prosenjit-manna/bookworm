import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  /**
   * Carbon "fluid" style: the label sits inside a tall box on the page background
   * (filter bar in the book-list wireframe).
   */
  fluid?: boolean;
  /** Element shown inside the field on the right, e.g. a search icon. */
  trailing?: ReactNode;
  hideLabel?: boolean;
}

/** Text input with label, error message and optional trailing icon (Carbon text input). */
export function TextField({
  label,
  error,
  fluid = false,
  trailing,
  hideLabel = false,
  className = '',
  id,
  ...rest
}: Readonly<TextFieldProps>) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;

  let labelClass = 'text-label text-fg-secondary';
  if (hideLabel) labelClass = 'sr-only';
  else if (fluid) labelClass += ' pointer-events-none absolute top-3 right-4 left-4 z-10 truncate';

  return (
    <div className={`flex flex-col gap-2 ${fluid ? 'relative' : ''} ${className}`}>
      <label htmlFor={inputId} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`w-full border-b px-4 text-body text-fg outline-none placeholder:text-fg-placeholder focus-visible:outline-2 focus-visible:outline-focus ${
            fluid ? 'h-16 bg-field-on-background pt-6' : 'h-10 bg-field'
          } ${error ? 'border-error' : 'border-line-strong'} ${trailing ? 'pr-10' : ''}`}
          {...rest}
        />
        {trailing && (
          <span
            className={`pointer-events-none absolute right-3 text-fg-secondary ${
              fluid ? 'top-9 -translate-y-1/2' : 'top-1/2 -translate-y-1/2'
            }`}
          >
            {trailing}
          </span>
        )}
      </div>
      {error && (
        <p id={errorId} className="text-label text-error">
          {error}
        </p>
      )}
    </div>
  );
}
