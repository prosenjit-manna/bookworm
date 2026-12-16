interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
}

/** Quantity "1 − | +" control from the cart wireframe. FR-CRT-03 */
export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = 99,
  label,
}: Readonly<QuantityStepperProps>) {
  return (
    <fieldset
      aria-label={label}
      className="inline-flex h-10 w-40 items-center border-b border-line-strong text-body text-fg"
    >
      <output aria-live="polite" className="flex-1 px-4">
        {value}
      </output>
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="h-full w-10 hover:bg-layer-hover disabled:opacity-40"
      >
        −
      </button>
      <span className="h-5 w-px bg-line-strong" aria-hidden="true" />
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="h-full w-10 hover:bg-layer-hover disabled:opacity-40"
      >
        +
      </button>
    </fieldset>
  );
}
