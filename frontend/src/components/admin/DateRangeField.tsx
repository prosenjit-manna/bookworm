import { useId } from 'react';

/** Dates as `YYYY-MM-DD` (the native date input format); empty means "no limit". */
export interface DateRange {
  from: string;
  to: string;
}

interface DateRangeFieldProps {
  /** Group label, e.g. "Order date". */
  label: string;
  value: DateRange;
  onChange: (value: DateRange) => void;
  /** Shows quick picks (Today, Last 7 days, …). */
  presets?: boolean;
  /** Error from the screen; an end date before the start date is reported here anyway. */
  error?: string;
  className?: string;
}

/** `YYYY-MM-DD` for a date in the user's time zone. */
export const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};

export const dateRangePresets: { label: string; range: () => DateRange }[] = [
  { label: 'Today', range: () => ({ from: toIsoDate(new Date()), to: toIsoDate(new Date()) }) },
  {
    label: 'Last 7 days',
    range: () => ({ from: toIsoDate(daysAgo(6)), to: toIsoDate(new Date()) }),
  },
  {
    label: 'Last 30 days',
    range: () => ({ from: toIsoDate(daysAgo(29)), to: toIsoDate(new Date()) }),
  },
  {
    label: 'This month',
    range: () => {
      const now = new Date();
      return {
        from: toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)),
        to: toIsoDate(now),
      };
    },
  },
];

/** True when both dates are set and the end is before the start. */
export const isRangeInvalid = ({ from, to }: DateRange) => Boolean(from && to && to < from);

const inputClass = (invalid: boolean) =>
  `h-10 w-full border-b bg-field px-4 text-body text-fg outline-none scheme-dark focus-visible:outline-2 focus-visible:outline-focus in-data-[theme=light]:scheme-light ${
    invalid ? 'border-error' : 'border-line-strong'
  }`;

/**
 * Start and end date for report and list filters (FR-ADM-04, FR-ADM-18). Uses native date
 * inputs (keyboard and screen-reader friendly), optional quick picks and a Clear button.
 * Each end limits the other, and an end before the start shows an inline error.
 */
export function DateRangeField({
  label,
  value,
  onChange,
  presets = true,
  error,
  className = '',
}: Readonly<DateRangeFieldProps>) {
  const id = useId();
  const errorId = `${id}-error`;
  const message =
    error ??
    (isRangeInvalid(value) ? 'The end date must be on or after the start date.' : undefined);
  const describedBy = message ? errorId : undefined;
  const activePreset = dateRangePresets.find((p) => {
    const r = p.range();
    return r.from === value.from && r.to === value.to;
  })?.label;

  return (
    <fieldset className={`flex min-w-0 flex-col gap-2 ${className}`} aria-describedby={describedBy}>
      <legend className="mb-2 text-label text-fg-secondary">{label}</legend>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-36 flex-1 flex-col gap-1">
          <label htmlFor={`${id}-from`} className="text-label text-fg-secondary">
            From
          </label>
          <input
            id={`${id}-from`}
            type="date"
            value={value.from}
            max={value.to || undefined}
            aria-invalid={message ? true : undefined}
            aria-describedby={describedBy}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className={inputClass(Boolean(message))}
          />
        </div>
        <div className="flex min-w-36 flex-1 flex-col gap-1">
          <label htmlFor={`${id}-to`} className="text-label text-fg-secondary">
            To
          </label>
          <input
            id={`${id}-to`}
            type="date"
            value={value.to}
            min={value.from || undefined}
            aria-invalid={message ? true : undefined}
            aria-describedby={describedBy}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className={inputClass(Boolean(message))}
          />
        </div>
      </div>
      {message && (
        <p id={errorId} className="text-label text-error">
          {message}
        </p>
      )}
      {presets && (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={`Quick picks for ${label.toLowerCase()}`}
        >
          {dateRangePresets.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={activePreset === p.label}
              onClick={() => onChange(p.range())}
              className="h-8 rounded-full border border-line-strong px-3 text-label text-fg hover:bg-layer-hover focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-interactive aria-pressed:bg-layer-selected"
            >
              {p.label}
            </button>
          ))}
          {(value.from || value.to) && (
            <button
              type="button"
              onClick={() => onChange({ from: '', to: '' })}
              className="h-8 px-3 text-label text-link hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            >
              Clear dates
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
