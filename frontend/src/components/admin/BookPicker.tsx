import { useQuery } from '@apollo/client/react';
import { useId, useState } from 'react';
import { ADMIN_BOOKS_QUERY, toAdminBookRow } from '../../graphql/operations/adminBooks';
import type { CatalogBook } from '../../graphql/operations/adminStore';
import { pluralize } from '../../utils/format';
import { BookCover } from '../book/BookCover';
import { ChevronLeftIcon, ChevronRightIcon } from '../ui/icons';
import { Spinner } from '../ui/Spinner';
import { SearchBox } from './SearchBox';
import { StatusBadge } from './StatusBadge';

const PAGE_SIZE = 8;

interface BookPickerProps {
  /** The books chosen so far (shown in the "In this catalog" list). */
  value: CatalogBook[];
  onChange: (books: CatalogBook[]) => void;
  error?: string;
  /** Most books allowed. */
  max: number;
}

const smallButton =
  'inline-flex min-h-10 items-center px-3 text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50 disabled:no-underline';

function BookLine({ book }: Readonly<{ book: CatalogBook }>) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <BookCover book={book} className="w-8 shrink-0" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-body text-fg">{book.title}</span>
        <span className="flex flex-wrap items-center gap-2 text-label text-fg-secondary">
          {book.author.name}
          {!book.isActive && <StatusBadge label="Hidden book" tone="neutral" />}
        </span>
      </span>
    </span>
  );
}

/**
 * Choose a catalog's books (T-11.17, FR-CAT-05): search every book (also hidden ones) and tick
 * it in or out; the chosen ones are listed with Remove, and can be filtered.
 */
export function BookPicker({ value, onChange, error, max }: Readonly<BookPickerProps>) {
  const headingId = useId();
  const errorId = useId();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('');
  const { data, previousData, loading } = useQuery(ADMIN_BOOKS_QUERY, {
    variables: {
      filter: { search: search || undefined },
      sort: 'TITLE',
      page: { page, pageSize: PAGE_SIZE },
    },
    fetchPolicy: 'cache-and-network',
  });
  const result = (data ?? previousData)?.adminBooks;
  const results = result?.items.map(toAdminBookRow) ?? [];
  const chosen = new Set(value.map((b) => b.id));
  const lastPage = result?.pageInfo.totalPages ?? 1;

  const toggle = (book: CatalogBook, on: boolean) =>
    onChange(
      on
        ? [...value, book].sort((a, b) => a.title.localeCompare(b.title))
        : value.filter((b) => b.id !== book.id),
    );

  const shown = filter.trim()
    ? value.filter((b) =>
        `${b.title} ${b.author.name}`.toLowerCase().includes(filter.trim().toLowerCase()),
      )
    : value;

  return (
    <div
      role="group"
      aria-labelledby={headingId}
      aria-describedby={error ? errorId : undefined}
      className="flex flex-col gap-4"
      data-invalid={error ? 'true' : undefined}
    >
      <h3 id={headingId} className="sr-only">
        Books in this catalog
      </h3>
      {error && (
        <p id={errorId} className="text-label text-error">
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <span className="text-label text-fg-secondary" aria-hidden="true">
            Find books to add
          </span>
          <SearchBox
            label="Title, writer, publisher or ISBN"
            value={search}
            onSearch={(q) => {
              setSearch(q);
              setPage(1);
            }}
          />
          <ul className="flex flex-col divide-y divide-line border border-line" aria-busy={loading}>
            {results.map((row) => {
              const book: CatalogBook = {
                id: row.id,
                slug: row.slug,
                title: row.title,
                coverFrontUrl: row.coverFrontUrl,
                isActive: row.isActive,
                author: { name: row.authorName },
              };
              const on = chosen.has(row.id);
              return (
                <li key={row.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-layer-hover">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!on && value.length >= max}
                      onChange={(e) => toggle(book, e.target.checked)}
                      className="h-5 w-5 shrink-0 accent-interactive"
                    />
                    <BookLine book={book} />
                  </label>
                </li>
              );
            })}
            {result && results.length === 0 && (
              <li className="px-3 py-4 text-body text-fg-secondary">No book matches the search.</li>
            )}
            {!result && (
              <li className="flex justify-center px-3 py-4">
                <Spinner label="Loading books" />
              </li>
            )}
          </ul>
          {result && lastPage > 1 && (
            <div className="flex items-center justify-between gap-2 text-body text-fg-secondary">
              <button
                type="button"
                className={smallButton}
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeftIcon size={16} />
                Previous
              </button>
              <span>
                Page {page} of {lastPage} ({pluralize(result.pageInfo.totalCount, 'book')})
              </span>
              <button
                type="button"
                className={smallButton}
                disabled={page >= lastPage}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRightIcon size={16} />
              </button>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-label text-fg-secondary">
              In this catalog: {pluralize(value.length, 'book')} (at most{' '}
              {max.toLocaleString('en-IN')})
            </span>
            {value.length > 0 && (
              <button type="button" className={smallButton} onClick={() => onChange([])}>
                Remove all
              </button>
            )}
          </div>
          {value.length > 8 && (
            <input
              type="search"
              aria-label="Filter the chosen books"
              placeholder="Filter the chosen books"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-10 w-full border-b border-line-strong bg-field px-4 text-body text-fg outline-none placeholder:text-fg-placeholder focus-visible:outline-2 focus-visible:outline-focus"
            />
          )}
          {value.length === 0 ? (
            <p className="border border-line px-3 py-4 text-body text-fg-secondary">
              No books yet. Tick books on the left to add them.
            </p>
          ) : (
            <ul
              aria-label="Chosen books"
              className="flex max-h-[28rem] flex-col divide-y divide-line overflow-y-auto border border-line"
            >
              {shown.map((book) => (
                <li key={book.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <BookLine book={book} />
                  <button type="button" className={smallButton} onClick={() => toggle(book, false)}>
                    Remove<span className="sr-only"> {book.title}</span>
                  </button>
                </li>
              ))}
              {shown.length === 0 && (
                <li className="px-3 py-4 text-body text-fg-secondary">
                  No chosen book matches the filter.
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
