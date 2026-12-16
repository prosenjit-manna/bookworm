import { useId } from 'react';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from '../ui/icons';

export interface PaginationProps {
  /** 1-based page number. */
  page: number;
  pageSize: number;
  /** Number of rows across all pages. */
  total: number;
  onPageChange: (page: number) => void;
  /** Shows a "Rows per page" select when given. */
  onPageSizeChange?: (pageSize: number) => void;
  pageSizes?: number[];
  /** Used in the label, e.g. "orders". */
  itemLabel?: string;
}

const navButton =
  'flex h-10 w-10 items-center justify-center text-fg hover:bg-layer-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';

/** Carbon pagination bar: rows per page, "1–20 of 134 orders", page x of y, previous / next. */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizes = [10, 20, 50],
  itemLabel = 'items',
}: Readonly<PaginationProps>) {
  const sizeId = useId();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const first = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const last = Math.min(total, current * pageSize);

  return (
    <nav
      aria-label={`Pages of ${itemLabel}`}
      className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line bg-layer text-body text-fg-secondary"
    >
      <div className="flex items-center gap-4 pl-4">
        {onPageSizeChange && (
          <div className="flex items-center gap-2">
            <label htmlFor={sizeId} className="whitespace-nowrap">
              Rows per page
            </label>
            <div className="relative">
              <select
                id={sizeId}
                value={pageSize}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                className="h-10 appearance-none bg-transparent pr-8 pl-2 text-fg outline-none hover:bg-layer-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
              >
                {pageSizes.map((s) => (
                  <option key={s} value={s} className="bg-layer text-fg">
                    {s}
                  </option>
                ))}
              </select>
              <ChevronDownIcon
                size={16}
                className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-fg"
              />
            </div>
          </div>
        )}
        <p aria-live="polite" className="py-3 whitespace-nowrap">
          {first}–{last} of {total} {itemLabel}
        </p>
      </div>

      <div className="flex items-center">
        <span className="px-4 whitespace-nowrap">
          Page {current} of {pages}
        </span>
        <button
          type="button"
          className={`${navButton} border-l border-line`}
          aria-label="Previous page"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
        >
          <ChevronLeftIcon size={16} />
        </button>
        <button
          type="button"
          className={`${navButton} border-l border-line`}
          aria-label="Next page"
          disabled={current >= pages}
          onClick={() => onPageChange(current + 1)}
        >
          <ChevronRightIcon size={16} />
        </button>
      </div>
    </nav>
  );
}

/** Rows for one page of an in-memory list (screens that load the whole list at once). */
export const pageSlice = <T,>(rows: readonly T[], page: number, pageSize: number): T[] =>
  rows.slice((page - 1) * pageSize, page * pageSize);
