import { Button } from './Button';
import { Spinner } from './Spinner';

interface QueryFallbackProps {
  /** What is being loaded, e.g. "your orders". */
  label: string;
  /** Set when the query failed; otherwise a spinner is shown. */
  error?: unknown;
  onRetry?: () => void;
}

/** Spinner while a query loads, or an error panel with Try again when it fails. */
export function QueryFallback({ label, error, onRetry }: Readonly<QueryFallbackProps>) {
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 bg-layer p-6">
        <p className="text-body text-fg">We couldn’t load {label}. Please try again.</p>
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="flex justify-center py-16">
      <Spinner size={24} label={`Loading ${label}`} />
    </div>
  );
}
