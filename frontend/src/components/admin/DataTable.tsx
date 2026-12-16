import { useId, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { ArrowDownIcon, ArrowsVerticalIcon, ArrowUpIcon } from '../ui/icons';
import { Spinner } from '../ui/Spinner';
import { Pagination, type PaginationProps } from './Pagination';

export type SortDirection = 'asc' | 'desc';

export interface SortState {
  key: string;
  direction: SortDirection;
}

export interface Column<T> {
  /** Unique key; also the sort key when the column is sortable. */
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  align?: 'start' | 'end';
  /** Extra classes for the column's cells, e.g. a width. */
  className?: string;
  /** Marks the column whose cell names the row, read first by screen readers (`<th scope="row">`). */
  rowHeader?: boolean;
}

interface DataTableProps<T> {
  /** Table name for screen readers, e.g. "Orders". */
  caption: string;
  /** Show the caption as a visible title above the table. */
  showCaption?: boolean;
  columns: Column<T>[];
  rows: readonly T[] | undefined;
  rowKey: (row: T) => string;
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;
  /** First load shows a spinner; reloads with rows keep them visible but dimmed. */
  loading?: boolean;
  /** Set when loading failed: shows an error panel with Try again. */
  error?: unknown;
  onRetry?: () => void;
  /** Shown when there are no rows, e.g. "No orders match these filters." */
  emptyMessage?: ReactNode;
  /** Search box, filters and buttons shown above the table. */
  toolbar?: ReactNode;
  pagination?: PaginationProps;
}

const nextSort = (sort: SortState | undefined, key: string): SortState =>
  sort?.key === key
    ? { key, direction: sort.direction === 'asc' ? 'desc' : 'asc' }
    : { key, direction: 'asc' };

const alignClass = (align: Column<unknown>['align']) =>
  align === 'end' ? 'text-right' : 'text-left';

/**
 * Admin list table (FR-ADM-02, NFR-01): sortable headers with `aria-sort`, loading, empty
 * and error states, an optional toolbar (search, filters, actions) and pagination. The
 * table scrolls sideways on small screens; the scroll area can be focused and scrolled
 * with the arrow keys.
 */
export function DataTable<T>({
  caption,
  showCaption = false,
  columns,
  rows,
  rowKey,
  sort,
  onSortChange,
  loading = false,
  error,
  onRetry,
  emptyMessage = 'Nothing to show.',
  toolbar,
  pagination,
}: Readonly<DataTableProps<T>>) {
  const captionId = useId();
  const firstLoad = loading && !rows;

  let body: ReactNode;
  if (error) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-3 p-6">
        <p className="text-body text-fg">
          We couldn’t load {caption.toLowerCase()}. Please try again.
        </p>
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  } else if (firstLoad) {
    body = (
      <div className="flex justify-center py-16">
        <Spinner size={24} label={`Loading ${caption.toLowerCase()}`} />
      </div>
    );
  } else if (!rows?.length) {
    body = <p className="p-6 text-body text-fg-secondary">{emptyMessage}</p>;
  }

  return (
    <div className="flex min-w-0 flex-col bg-layer">
      {!showCaption && (
        <span id={captionId} className="sr-only">
          {caption}
        </span>
      )}
      {(showCaption || toolbar) && (
        <div className="flex flex-wrap items-end justify-between gap-4 p-4">
          {showCaption && (
            <h2 id={captionId} className="text-heading text-fg">
              {caption}
            </h2>
          )}
          {toolbar && (
            <div className="flex flex-1 flex-wrap items-end justify-end gap-4">{toolbar}</div>
          )}
        </div>
      )}

      {body ?? (
        <div
          // Focusable so keyboard users can scroll a wide table (WCAG 2.1.1). `relative`
          // keeps screen-reader-only text in cells (absolutely positioned) inside the
          // scroll area, so it cannot widen the page on phones.
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          aria-busy={loading || undefined}
          className={`relative overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
            loading ? 'opacity-60' : ''
          }`}
        >
          <table className="w-full border-collapse text-body">
            <caption className="sr-only">
              {caption}
              {sort && onSortChange ? ', column headers with buttons are sortable' : ''}
            </caption>
            <thead className="bg-layer-selected text-fg">
              <tr>
                {columns.map((c) => {
                  const active = sort?.key === c.key;
                  let ariaSort: 'ascending' | 'descending' | undefined;
                  if (active) ariaSort = sort.direction === 'asc' ? 'ascending' : 'descending';
                  let SortIcon = ArrowsVerticalIcon;
                  if (active) SortIcon = sort.direction === 'asc' ? ArrowUpIcon : ArrowDownIcon;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={c.sortable ? (ariaSort ?? 'none') : undefined}
                      className={`h-12 font-semibold whitespace-nowrap ${alignClass(c.align)} ${
                        c.sortable && onSortChange ? '' : 'px-4'
                      }`}
                    >
                      {c.sortable && onSortChange ? (
                        <button
                          type="button"
                          onClick={() => onSortChange(nextSort(sort, c.key))}
                          className={`group flex h-12 w-full items-center gap-2 px-4 font-semibold hover:bg-layer-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
                            c.align === 'end' ? 'justify-end' : ''
                          }`}
                        >
                          {c.header}
                          <SortIcon
                            size={16}
                            className={
                              active ? 'text-fg' : 'text-fg-placeholder group-hover:text-fg'
                            }
                          />
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows?.map((row) => (
                <tr key={rowKey(row)} className="border-t border-line hover:bg-layer-hover">
                  {columns.map((c) => {
                    const cls = `px-4 py-3 align-middle text-fg ${alignClass(c.align)} ${c.className ?? ''}`;
                    return c.rowHeader ? (
                      <th key={c.key} scope="row" className={`font-normal ${cls}`}>
                        {c.cell(row)}
                      </th>
                    ) : (
                      <td key={c.key} className={cls}>
                        {c.cell(row)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && !error && !firstLoad && pagination.total > 0 && <Pagination {...pagination} />}
    </div>
  );
}

/** Sorts an in-memory list by a column value (screens that load the whole list at once). */
export function sortRows<T>(
  rows: readonly T[],
  sort: SortState | undefined,
  value: (row: T, key: string) => string | number | null | undefined,
): T[] {
  if (!sort) return [...rows];
  const factor = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a, sort.key);
    const y = value(b, sort.key);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * factor;
    return (
      String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * factor
    );
  });
}
