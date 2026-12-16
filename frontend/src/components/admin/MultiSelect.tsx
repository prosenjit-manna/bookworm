import { useEffect, useId, useRef, useState } from 'react';
import { CheckmarkIcon, ChevronDownIcon, CloseIcon } from '../ui/icons';
import type { SelectOption } from './FormFields';

interface MultiSelectProps {
  label: string;
  options: SelectOption[];
  /** Selected option values, in the order they were picked. */
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Show a filter box in the list (long lists such as writers or categories). */
  filterable?: boolean;
  className?: string;
}

/**
 * Pick several options, e.g. a book's writers or categories (FR-ADM-07, FR-ADM-10).
 * A button opens a list of checkboxes (with a filter box for long lists); picked options
 * show as chips that can be removed. Escape or clicking outside closes the list and
 * returns focus to the button.
 */
export function MultiSelect({
  label,
  options,
  value,
  onChange,
  placeholder = 'Choose…',
  hint,
  error,
  required = false,
  filterable = false,
  className = '',
}: Readonly<MultiSelectProps>) {
  const id = useId();
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');

  const close = (focusButton: boolean) => {
    setOpen(false);
    setFilter('');
    if (focusButton) buttonRef.current?.focus();
  };

  // Clicking or tabbing outside closes the list.
  useEffect(() => {
    if (!open) return;
    const onOutside = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setFilter('');
      }
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
    };
  }, [open]);

  const selected = value
    .map((v) => options.find((o) => o.value === v))
    .filter((o): o is SelectOption => Boolean(o));
  const needle = filter.trim().toLowerCase();
  const shown = needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options;

  const toggle = (v: string) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  let summary = placeholder;
  if (selected.length === 1) summary = selected[0].label;
  else if (selected.length > 1) summary = `${selected.length} selected`;

  return (
    <div
      ref={rootRef}
      className={`relative flex flex-col gap-2 ${className}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault();
          e.stopPropagation();
          close(true);
        }
      }}
    >
      <span id={labelId} className="text-label text-fg-secondary">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-error">
            *
          </span>
        )}
      </span>

      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={`${labelId} ${id}-summary`}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        className={`flex h-10 w-full items-center justify-between gap-2 border-b bg-field px-4 text-left text-body outline-none focus-visible:outline-2 focus-visible:outline-focus ${
          error ? 'border-error' : 'border-line-strong'
        }`}
      >
        <span
          id={`${id}-summary`}
          className={`truncate ${selected.length ? 'text-fg' : 'text-fg-placeholder'}`}
        >
          {summary}
        </span>
        <ChevronDownIcon
          size={16}
          className={`shrink-0 text-fg transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          id={listId}
          className="absolute top-full right-0 left-0 z-20 mt-1 flex max-h-72 flex-col border border-line bg-layer shadow-lg"
        >
          {filterable && (
            <div className="border-b border-line p-2">
              <label htmlFor={`${id}-filter`} className="sr-only">
                Filter {label.toLowerCase()}
              </label>
              <input
                id={`${id}-filter`}
                type="text"
                value={filter}
                autoFocus
                autoComplete="off"
                placeholder="Type to filter"
                onChange={(e) => setFilter(e.target.value)}
                className="h-8 w-full border-b border-line-strong bg-field px-3 text-body text-fg outline-none placeholder:text-fg-placeholder focus-visible:outline-2 focus-visible:outline-focus"
              />
            </div>
          )}
          <fieldset className="overflow-y-auto py-1" aria-labelledby={labelId}>
            {shown.map((o, i) => (
              <label
                key={o.value}
                className={`flex cursor-pointer items-center gap-3 px-4 py-2 text-body text-fg hover:bg-layer-hover has-focus-visible:bg-layer-hover ${
                  o.disabled ? 'cursor-not-allowed opacity-50' : ''
                }`}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={value.includes(o.value)}
                  disabled={o.disabled}
                  // Without a filter box, focus lands on the first option.
                  autoFocus={!filterable && i === 0}
                  onChange={() => toggle(o.value)}
                />
                <span className="truncate">{o.label}</span>
              </label>
            ))}
            {shown.length === 0 && (
              <p className="px-4 py-2 text-body text-fg-secondary">No matches for “{filter}”.</p>
            )}
          </fieldset>
          <div className="flex justify-end border-t border-line">
            <button
              type="button"
              onClick={() => close(true)}
              className="flex h-10 items-center gap-2 px-4 text-body text-link hover:bg-layer-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            >
              <CheckmarkIcon size={16} />
              Done
            </button>
          </div>
        </div>
      )}

      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`Selected ${label.toLowerCase()}`}>
          {selected.map((o) => (
            <li
              key={o.value}
              className="flex h-8 items-center gap-1 rounded-full bg-layer-selected pr-1 pl-3 text-label text-fg"
            >
              {o.label}
              <button
                type="button"
                aria-label={`Remove ${o.label}`}
                onClick={() => toggle(o.value)}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-layer-hover focus-visible:outline-2 focus-visible:outline-focus"
              >
                <CloseIcon size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}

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
