import { useEffect, useId, useRef, useState } from 'react';
import { CloseIcon, SearchIcon } from '../ui/icons';

interface SearchBoxProps {
  /** Read by screen readers and used as the placeholder, e.g. "Search orders". */
  label: string;
  /** Current search; the box follows it when it changes from outside (e.g. the URL). */
  value: string;
  /** Called after the user stops typing for `delay` ms, and at once on Enter or clear. */
  onSearch: (value: string) => void;
  delay?: number;
  className?: string;
}

/**
 * Search box for admin lists: waits until the user stops typing, Enter searches at once,
 * Escape or the clear button empties it.
 */
export function SearchBox({
  label,
  value,
  onSearch,
  delay = 300,
  className = '',
}: Readonly<SearchBoxProps>) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(value);
  // Last search sent to the parent, and the last `value` seen from it.
  const [searched, setSearched] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  // Follow outside changes (back button, a "Clear filters" link) without an effect.
  if (value !== prevValue) {
    setPrevValue(value);
    setSearched(value);
    // Keep what the user typed (e.g. a trailing space) when it is the same search.
    if (value !== text.trim()) setText(value);
  }

  // Keep the latest callback without restarting the timer when the parent re-renders.
  const onSearchRef = useRef(onSearch);
  useEffect(() => {
    onSearchRef.current = onSearch;
  });

  const send = (next: string) => {
    setSearched(next);
    onSearchRef.current(next);
  };

  useEffect(() => {
    const next = text.trim();
    if (next === searched) return;
    const timer = setTimeout(() => {
      setSearched(next);
      onSearchRef.current(next);
    }, delay);
    return () => clearTimeout(timer);
  }, [text, searched, delay]);

  const searchNow = (next: string) => {
    setText(next);
    send(next.trim());
  };

  return (
    <div role="search" className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <SearchIcon
        size={16}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-secondary"
      />
      <input
        ref={inputRef}
        id={id}
        type="search"
        value={text}
        placeholder={label}
        autoComplete="off"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            searchNow(text);
          } else if (e.key === 'Escape' && text) {
            e.preventDefault();
            searchNow('');
          }
        }}
        className="h-10 w-full border-b border-line-strong bg-field pr-10 pl-10 text-body text-fg outline-none placeholder:text-fg-placeholder focus-visible:outline-2 focus-visible:outline-focus [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            searchNow('');
            inputRef.current?.focus();
          }}
          className="absolute top-0 right-0 flex h-10 w-10 items-center justify-center text-fg hover:bg-layer-hover focus-visible:outline-2 focus-visible:outline-focus"
        >
          <CloseIcon size={16} />
        </button>
      )}
    </div>
  );
}
