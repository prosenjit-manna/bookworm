import { useMutation } from '@apollo/client/react';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ADMIN_SET_BOOK_STOCK_MUTATION,
  evictShopCatalogue,
} from '../../graphql/operations/adminBooks';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { StatusBadge } from './StatusBadge';

/** Highest stock the API accepts. */
const MAX_STOCK = 1_000_000;

/** Same rule as the API (whole number 0–1,000,000); undefined when the text is fine. */
export function stockError(text: string): string | undefined {
  const value = text.trim();
  if (value === '') return 'Enter the number of copies';
  if (!/^-?\d+$/.test(value)) return 'Use a whole number';
  const n = Number(value);
  if (n < 0) return 'Stock cannot be negative';
  if (n > MAX_STOCK) return 'At most 1,000,000';
  return undefined;
}

/** Out of stock, low stock (at or below the threshold) or nothing, for printed books. */
export function StockBadge({
  stockQty,
  threshold,
}: Readonly<{ stockQty: number; threshold: number }>) {
  if (stockQty === 0) return <StatusBadge label="Out of stock" tone="danger" />;
  if (stockQty <= threshold) return <StatusBadge label="Low stock" tone="warning" />;
  return null;
}

interface StockEditorProps {
  book: { id: string; title: string; stockQty: number };
  /** inventory.lowStockThreshold from the server (AdminConsole). */
  threshold: number;
}

const linkButton =
  'text-body whitespace-nowrap text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50';

/**
 * Stock cell of the admin book list (T-11.8, FR-ADM-09): the count with an Out of stock or
 * Low stock badge, and an Edit button that turns it into a small form. Enter (or Save)
 * saves, Escape (or Cancel) leaves it unchanged; focus goes back to Edit either way.
 * The row stays in place after a save, even when it no longer matches the stock filter.
 */
export function StockEditor({ book, threshold }: Readonly<StockEditorProps>) {
  const { showToast } = useToast();
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const [save, { loading }] = useMutation(ADMIN_SET_BOOK_STOCK_MUTATION, {
    update: evictShopCatalogue,
  });

  useEffect(() => {
    if (editing) inputRef.current?.select();
    else if (returnFocus.current) {
      returnFocus.current = false;
      editRef.current?.focus();
    }
  }, [editing]);

  const open = () => {
    setText(String(book.stockQty));
    setError(undefined);
    setEditing(true);
  };
  const close = () => {
    returnFocus.current = true;
    setEditing(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const problem = stockError(text);
    if (problem) {
      setError(problem);
      inputRef.current?.focus();
      return;
    }
    const stockQty = Number(text.trim());
    if (stockQty === book.stockQty) return close();
    try {
      await save({ variables: { id: book.id, stockQty } });
      close();
      showToast({ message: `Stock of “${book.title}” is now ${stockQty}.` });
    } catch (err) {
      setError(apiErrorMessage(err, 'The stock could not be saved. Please try again.'));
      inputRef.current?.focus();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  if (!editing)
    return (
      <span className="flex flex-col items-end gap-1">
        <span className="flex items-center gap-3">
          <span className="tabular-nums">{book.stockQty}</span>
          <button ref={editRef} type="button" onClick={open} className={linkButton}>
            Edit<span className="sr-only"> stock of “{book.title}”</span>
          </button>
        </span>
        <StockBadge stockQty={book.stockQty} threshold={threshold} />
      </span>
    );

  const errorId = `${id}-error`;
  return (
    <form
      noValidate
      onSubmit={(e) => void submit(e)}
      onKeyDown={onKeyDown}
      aria-label={`Stock of “${book.title}”`}
      className="flex flex-col items-end gap-1"
    >
      <span className="flex items-center gap-2">
        <label htmlFor={`${id}-input`} className="sr-only">
          Copies in stock of “{book.title}”
        </label>
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_STOCK}
          step={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(undefined);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          disabled={loading}
          className={`h-8 w-24 border-b bg-field px-2 text-right text-body text-fg tabular-nums focus-visible:outline-2 focus-visible:outline-focus ${
            error ? 'border-b-2 border-error' : 'border-line-strong'
          }`}
        />
      </span>
      <span className="flex items-center gap-3">
        <button type="submit" disabled={loading} className={linkButton}>
          {loading ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={close} disabled={loading} className={linkButton}>
          Cancel
        </button>
      </span>
      {error && (
        <span id={errorId} role="alert" className="max-w-40 text-right text-label text-error">
          {error}
        </span>
      )}
    </form>
  );
}
