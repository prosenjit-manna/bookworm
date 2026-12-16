import { useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { BookActiveButton } from '../../components/admin/BookActiveButton';
import { DataTable, type Column, type SortState } from '../../components/admin/DataTable';
import { Select } from '../../components/admin/FormFields';
import { SearchBox } from '../../components/admin/SearchBox';
import { ActiveBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { StockEditor } from '../../components/admin/StockEditor';
import { BookCover } from '../../components/book/BookCover';
import { AddIcon } from '../../components/ui/icons';
import { ADMIN_CONSOLE_QUERY } from '../../graphql/operations/admin';
import {
  ADMIN_BOOKS_QUERY,
  audienceLabel,
  toAdminBookRow,
  type AdminBookRow,
  type AdminBookSort,
  type AdminBookStatus,
  type AdminBookStock,
} from '../../graphql/operations/adminBooks';
import { formatPrice } from '../../utils/format';
import { routes } from '../../utils/routes';

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

// Column headers map to the API's sort options; NEWEST (the default) has no column.
const SORTS: Record<Exclude<AdminBookSort, 'newest'>, SortState> = {
  title: { key: 'title', direction: 'asc' },
  title_desc: { key: 'title', direction: 'desc' },
  price_low: { key: 'price', direction: 'asc' },
  price_high: { key: 'price', direction: 'desc' },
  stock_low: { key: 'stock', direction: 'asc' },
  stock_high: { key: 'stock', direction: 'desc' },
  sold_low: { key: 'sold', direction: 'asc' },
  sold_high: { key: 'sold', direction: 'desc' },
};
const stateToSort = ({ key, direction }: SortState): AdminBookSort => {
  const match = Object.entries(SORTS).find(([, s]) => s.key === key && s.direction === direction);
  return (match?.[0] as AdminBookSort | undefined) ?? 'newest';
};

/** Used until the console's start-up query has answered (the server's default too). */
const DEFAULT_LOW_STOCK = 10;

/** `books`: every book. `inventory`: the same list, opening on low-stock books (T-11.8). */
export type BookListMode = 'books' | 'inventory';
type StockChoice = AdminBookStock | 'all';
const defaultStock: Record<BookListMode, StockChoice> = { books: 'all', inventory: 'low' };

const statusOptions = [
  { value: 'active', label: 'Active (in the shop)' },
  { value: 'inactive', label: 'Inactive (hidden)' },
];

/** Filters live in the URL, so the back button and shared links keep them. */
function useBookFilters(mode: BookListMode) {
  const [params, setParams] = useSearchParams();
  const status = params.get('status');
  const stock = params.get('stock');
  const sort = params.get('sort');
  const pageSize = Number(params.get('size'));
  const filters = {
    search: params.get('q') ?? '',
    status: status === 'active' || status === 'inactive' ? (status as AdminBookStatus) : '',
    format: params.get('format') ?? '',
    // Not in the URL: the screen's default (all books, or low stock on Inventory).
    stock: (stock === 'all' || stock === 'low' || stock === 'out'
      ? stock
      : defaultStock[mode]) as StockChoice,
    sort: (sort && sort in SORTS ? sort : 'newest') as AdminBookSort,
    page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };

  /** Changes some filters; any change other than the page goes back to page 1. */
  const update = (
    changes: Partial<
      Record<'q' | 'status' | 'format' | 'stock' | 'sort' | 'page' | 'size', string>
    >,
  ) =>
    setParams(
      () => {
        // From the URL as it is now: React Router's `prev` is the last render's, so two
        // changes in quick succession (a search firing as a filter changes) lost one.
        const next = new URLSearchParams(globalThis.location.search);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );

  return { filters, update };
}

/**
 * Admin book list (T-11.7, FR-ADM-07): every book, also hidden and members-only ones, with
 * cover, title, writer, format, price, stock, copies sold and status; search, filters,
 * sortable columns and pages. Each row can be hidden or shown in the shop (BR-10).
 * Stock is edited in the row and marked Low stock / Out of stock; the stock filter lists
 * printed books at or below inventory.lowStockThreshold (T-11.8, FR-ADM-09). The Inventory
 * screen is this list opening on that filter.
 */
export function AdminBooksPage({ mode = 'books' }: Readonly<{ mode?: BookListMode }>) {
  const location = useLocation();
  const { filters, update } = useBookFilters(mode);
  const stockFiltered = filters.stock !== defaultStock[mode];
  const hasFilters = Boolean(filters.search || filters.status || filters.format || stockFiltered);
  const { data: consoleData } = useQuery(ADMIN_CONSOLE_QUERY);
  const threshold = consoleData?.adminConsole.lowStockThreshold ?? DEFAULT_LOW_STOCK;
  const stockOptions = [
    { value: 'all', label: 'All stock levels' },
    { value: 'low', label: `Low stock (${threshold} or fewer)` },
    { value: 'out', label: 'Out of stock' },
  ];

  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_BOOKS_QUERY, {
    variables: {
      filter: {
        search: filters.search || undefined,
        status: filters.status ? filters.status.toUpperCase() : undefined,
        formatCode: filters.format || undefined,
        stock: filters.stock === 'all' ? undefined : filters.stock.toUpperCase(),
      },
      sort: filters.sort.toUpperCase(),
      page: { page: filters.page, pageSize: filters.pageSize },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const result = data ?? previousData;
  const rows = result?.adminBooks.items.map(toAdminBookRow);
  const formatOptions = (result?.bookFormats ?? []).map((f) => ({ value: f.code, label: f.name }));

  // A page past the end (an old link, or books changed meanwhile) moves to the last page.
  const lastPage = result?.adminBooks.pageInfo.totalPages ?? 0;
  const pastEnd = lastPage > 0 && filters.page > lastPage;
  useEffect(() => {
    if (pastEnd) update({ page: lastPage > 1 ? String(lastPage) : '' });
  }, [pastEnd, lastPage]); // `update` is re-created each render; these two decide

  const columns: Column<AdminBookRow>[] = [
    {
      key: 'cover',
      header: <span className="sr-only">Cover</span>,
      className: 'w-16',
      cell: (b) => (
        <BookCover
          book={{
            slug: b.slug,
            title: b.title,
            coverFrontUrl: b.coverFrontUrl,
            author: { name: b.authorName },
          }}
          className="w-10"
        />
      ),
    },
    {
      key: 'title',
      header: 'Title',
      sortable: true,
      rowHeader: true,
      className: 'min-w-56',
      cell: (b) => (
        <span className="flex flex-col items-start gap-1">
          <Link
            to={routes.adminBook(b.id)}
            state={{ listSearch: location.search, listPath: location.pathname }}
            className="font-semibold text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          >
            {b.title}
          </Link>
          {b.audience !== 'everyone' && (
            <StatusBadge
              label={audienceLabel[b.audience]}
              tone={b.audience === 'members' ? 'info' : 'warning'}
            />
          )}
        </span>
      ),
    },
    { key: 'writer', header: 'Writer', cell: (b) => b.authorName },
    { key: 'format', header: 'Format', className: 'whitespace-nowrap', cell: (b) => b.formatName },
    {
      key: 'price',
      header: 'Price',
      sortable: true,
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (b) => formatPrice(b.price, true),
    },
    {
      key: 'stock',
      header: 'Stock',
      sortable: true,
      align: 'end',
      cell: (b) =>
        b.isDigital ? (
          <span className="text-fg-secondary">
            <span aria-hidden="true">—</span>
            <span className="sr-only">Not used for eBooks</span>
          </span>
        ) : (
          <StockEditor book={b} threshold={threshold} />
        ),
    },
    { key: 'sold', header: 'Sold', sortable: true, align: 'end', cell: (b) => b.copiesSold },
    { key: 'active', header: 'Status', cell: (b) => <ActiveBadge active={b.isActive} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (b) => <BookActiveButton book={b} />,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={mode === 'inventory' ? 'Inventory' : 'Books'}
        description={
          mode === 'inventory'
            ? `Printed books with ${threshold} or fewer copies, newest first. Use Edit in the Stock column to change a count; eBooks have no stock.`
            : 'Every book, also hidden and members-only ones, newest first. Open a book to edit it and its covers; use Edit in the Stock column to change a count.'
        }
        actions={
          <Link
            to={routes.adminNewBook}
            className="inline-flex min-h-12 items-center justify-between gap-8 bg-primary px-4 text-body text-fg-on-primary hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Add book
            <AddIcon size={16} />
          </Link>
        }
      />

      <section
        aria-label="Filter books"
        className="grid gap-4 bg-layer p-4 md:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_13rem_13rem_13rem]"
      >
        <div className="flex flex-col gap-2 md:col-span-3 xl:col-span-1">
          <span className="text-label text-fg-secondary" aria-hidden="true">
            Search
          </span>
          <SearchBox
            label="Title, writer, publisher or ISBN"
            value={filters.search}
            onSearch={(q) => update({ q })}
          />
        </div>
        <Select
          label="Status"
          options={statusOptions}
          placeholder="All books"
          value={filters.status}
          onChange={(e) => update({ status: e.target.value })}
        />
        <Select
          label="Format"
          options={formatOptions}
          placeholder="All formats"
          value={filters.format}
          onChange={(e) => update({ format: e.target.value })}
        />
        <Select
          label="Stock"
          options={stockOptions}
          value={filters.stock}
          onChange={(e) =>
            update({ stock: e.target.value === defaultStock[mode] ? '' : e.target.value })
          }
        />
        {hasFilters && (
          <div className="md:col-span-3 xl:col-span-4">
            <button
              type="button"
              onClick={() => update({ q: '', status: '', format: '', stock: '' })}
              className="text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            >
              Clear all filters
            </button>
          </div>
        )}
      </section>

      <DataTable
        caption="Books"
        columns={columns}
        rows={error ? undefined : rows}
        rowKey={(b) => b.id}
        sort={filters.sort === 'newest' ? undefined : SORTS[filters.sort]}
        onSortChange={(s) => {
          const next = stateToSort(s);
          update({ sort: next === 'newest' ? '' : next });
        }}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={emptyMessage(mode, hasFilters, filters.stock, threshold)}
        pagination={
          result
            ? {
                page: filters.page,
                pageSize: filters.pageSize,
                total: result.adminBooks.pageInfo.totalCount,
                onPageChange: (p) => update({ page: p > 1 ? String(p) : '' }),
                onPageSizeChange: (s) => update({ size: s === DEFAULT_PAGE_SIZE ? '' : String(s) }),
                pageSizes: PAGE_SIZES,
                itemLabel: 'books',
              }
            : undefined
        }
      />
    </div>
  );
}

function emptyMessage(
  mode: BookListMode,
  hasFilters: boolean,
  stock: StockChoice,
  threshold: number,
): string {
  if (mode === 'inventory' && !hasFilters && stock === 'low')
    return `No printed book has ${threshold} or fewer copies. Stock is fine.`;
  return hasFilters || stock !== 'all'
    ? 'No books match these filters.'
    : 'There are no books yet.';
}
