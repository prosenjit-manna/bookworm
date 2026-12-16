import { useQuery } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column, type SortState } from '../../components/admin/DataTable';
import {
  DateRangeField,
  isRangeInvalid,
  type DateRange,
} from '../../components/admin/DateRangeField';
import { Select } from '../../components/admin/FormFields';
import { paymentSummary } from '../../components/admin/orderLabels';
import { SearchBox } from '../../components/admin/SearchBox';
import { OrderStatusBadge } from '../../components/admin/StatusBadge';
import {
  ADMIN_ORDERS_QUERY,
  toAdminOrderRow,
  type AdminOrderRow,
  type AdminOrderSort,
} from '../../graphql/operations/adminOrders';
import type { OrderStatus } from '../../types';
import { formatDateTime, formatPrice, pluralize } from '../../utils/format';
import { orderStatusLabel } from '../../utils/orders';
import { routes } from '../../utils/routes';

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Sorting by a column header maps to the API's sort options.
const sortToState: Record<AdminOrderSort, SortState> = {
  newest: { key: 'date', direction: 'desc' },
  oldest: { key: 'date', direction: 'asc' },
  total_high: { key: 'total', direction: 'desc' },
  total_low: { key: 'total', direction: 'asc' },
};
const stateToSort = ({ key, direction }: SortState): AdminOrderSort => {
  if (key === 'total') return direction === 'asc' ? 'total_low' : 'total_high';
  return direction === 'asc' ? 'oldest' : 'newest';
};

const statusOptions = (Object.keys(orderStatusLabel) as OrderStatus[]).map((s) => ({
  value: s,
  label: orderStatusLabel[s],
}));

/** Filters live in the URL, so the back button and shared links keep them. */
function useOrderFilters() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const pageSize = Number(params.get('size'));
  const sort = params.get('sort') as AdminOrderSort | null;
  const date = (key: string) => {
    const v = params.get(key) ?? '';
    return ISO_DATE.test(v) ? v : '';
  };
  const filters = {
    search: params.get('q') ?? '',
    status: status in orderStatusLabel ? (status as OrderStatus) : '',
    from: date('from'),
    to: date('to'),
    sort: sort && sort in sortToState ? sort : 'newest',
    page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };

  /** Changes some filters; any change other than the page goes back to page 1. */
  const update = (
    changes: Partial<Record<'q' | 'status' | 'from' | 'to' | 'sort' | 'page' | 'size', string>>,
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

  /** Clears the filters; sort and page size stay. */
  const clear = () => update({ q: '', status: '', from: '', to: '' });

  return { filters, update, clear };
}

/**
 * Admin order list (T-11.3, FR-ADM-04): every customer's orders, newest first, with status
 * and date filters, search, sortable date and total, and pages.
 */
export function AdminOrdersPage() {
  const location = useLocation();
  const { filters, update, clear } = useOrderFilters();
  const hasFilters = Boolean(filters.search || filters.status || filters.from || filters.to);

  // The date range is edited here and written to the URL only when it is valid.
  const [range, setRange] = useState<DateRange>({ from: filters.from, to: filters.to });
  const [urlRange, setUrlRange] = useState({ from: filters.from, to: filters.to });
  if (urlRange.from !== filters.from || urlRange.to !== filters.to) {
    setUrlRange({ from: filters.from, to: filters.to });
    setRange({ from: filters.from, to: filters.to });
  }
  const changeRange = (next: DateRange) => {
    setRange(next);
    if (!isRangeInvalid(next)) update({ from: next.from, to: next.to });
  };

  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_ORDERS_QUERY, {
    variables: {
      filter: {
        status: filters.status ? filters.status.toUpperCase() : undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        search: filters.search || undefined,
      },
      sort: filters.sort.toUpperCase(),
      page: { page: filters.page, pageSize: filters.pageSize },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const result = (data ?? previousData)?.adminOrders;
  const rows = result?.items.map(toAdminOrderRow);
  // A page past the end (an old link, or orders changed meanwhile) moves to the last page.
  const lastPage = result?.pageInfo.totalPages ?? 0;
  const pastEnd = lastPage > 0 && filters.page > lastPage;
  useEffect(() => {
    if (pastEnd) update({ page: lastPage > 1 ? String(lastPage) : '' });
  }, [pastEnd, lastPage]); // `update` is re-created each render; these two decide

  const columns: Column<AdminOrderRow>[] = [
    {
      key: 'number',
      header: 'Order',
      rowHeader: true,
      className: 'whitespace-nowrap',
      cell: (o) => (
        <Link
          to={routes.adminOrder(o.id)}
          state={{ listSearch: location.search }}
          className="font-semibold text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
        >
          {o.orderNumber}
        </Link>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (o) => formatDateTime(o.placedAt),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (o) =>
        o.customer ? (
          <span className="flex flex-col">
            <span>{[o.customer.firstName, o.customer.lastName].filter(Boolean).join(' ')}</span>
            <span className="text-label text-fg-secondary">{o.customer.email}</span>
          </span>
        ) : (
          <span className="text-fg-secondary">Unknown customer</span>
        ),
    },
    {
      key: 'items',
      header: 'Items',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (o) => pluralize(o.pricing.itemCount, 'item'),
    },
    {
      key: 'total',
      header: 'Total',
      sortable: true,
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (o) => formatPrice(o.pricing.totalAmount, true),
    },
    {
      key: 'payment',
      header: 'Payment',
      className: 'whitespace-nowrap',
      cell: (o) => paymentSummary(o.payment),
    },
    { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge status={o.status} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Orders"
        description="Every customer's orders, newest first. Open an order to see its items, payments, shipments and history."
      />

      <section
        aria-label="Filter orders"
        className="grid gap-4 bg-layer p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_14rem_minmax(0,1.4fr)]"
      >
        <div className="flex flex-col gap-2">
          <span className="text-label text-fg-secondary" aria-hidden="true">
            Search
          </span>
          <SearchBox
            label="Order number, name, e-mail or phone"
            value={filters.search}
            onSearch={(q) => update({ q })}
          />
        </div>
        <Select
          label="Status"
          options={statusOptions}
          placeholder="All statuses"
          value={filters.status}
          onChange={(e) => update({ status: e.target.value })}
        />
        <DateRangeField
          label="Order date"
          value={range}
          onChange={changeRange}
          className="md:col-span-2 xl:col-span-1"
        />
        {hasFilters && (
          <div className="md:col-span-2 xl:col-span-3">
            <button
              type="button"
              onClick={() => {
                clear();
                setRange({ from: '', to: '' });
              }}
              className="text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            >
              Clear all filters
            </button>
          </div>
        )}
      </section>

      <DataTable
        caption="Orders"
        columns={columns}
        rows={error ? undefined : rows}
        rowKey={(o) => o.id}
        sort={sortToState[filters.sort]}
        onSortChange={(s) => update({ sort: stateToSort(s) === 'newest' ? '' : stateToSort(s) })}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={hasFilters ? 'No orders match these filters.' : 'There are no orders yet.'}
        pagination={
          result
            ? {
                page: filters.page,
                pageSize: filters.pageSize,
                total: result.pageInfo.totalCount,
                onPageChange: (p) => update({ page: p > 1 ? String(p) : '' }),
                onPageSizeChange: (s) => update({ size: s === DEFAULT_PAGE_SIZE ? '' : String(s) }),
                pageSizes: PAGE_SIZES,
                itemLabel: 'orders',
              }
            : undefined
        }
      />
    </div>
  );
}
