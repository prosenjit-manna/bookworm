interface SpinnerProps {
  /** Diameter in px. */
  size?: number;
  /** Text for screen readers. */
  label?: string;
  className?: string;
}

/** Carbon-style loading indicator (spinning arc). */
export function Spinner({ size = 16, label = 'Loading', className = '' }: Readonly<SpinnerProps>) {
  return (
    <span role="status" className={`inline-flex items-center ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="animate-spin motion-reduce:animate-none"
      >
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
