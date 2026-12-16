import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** Icon shown at the right edge (Carbon style). */
  icon?: ReactNode;
  loading?: boolean;
  /** React 19 passes `ref` as a prop; it reaches the <button> through `rest`. */
  ref?: Ref<HTMLButtonElement>;
}

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-fg-on-primary hover:bg-primary-hover active:bg-primary-active',
  secondary: 'bg-secondary text-fg-on-primary hover:bg-secondary-hover',
  danger: 'bg-danger text-fg-on-color hover:bg-danger-hover',
};

/** Carbon button: label on the left, optional icon on the right. Shows a spinner while loading. */
export function Button({
  variant = 'primary',
  icon,
  loading = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: Readonly<ButtonProps>) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-12 items-center justify-between gap-8 px-4 text-body transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...rest}
    >
      <span>{loading ? 'Please wait…' : children}</span>
      {loading ? (
        <Spinner label="Working" className="shrink-0" />
      ) : (
        icon && <span className="shrink-0">{icon}</span>
      )}
    </button>
  );
}
