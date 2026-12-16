import { useQuery } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { AccountActiveButton } from '../../components/admin/AccountActiveButton';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column, type SortState } from '../../components/admin/DataTable';
import {
  DateRangeField,
  isRangeInvalid,
  type DateRange,
} from '../../components/admin/DateRangeField';
import { Select } from '../../components/admin/FormFields';
import { SearchBox } from '../../components/admin/SearchBox';
import { ActiveBadge, StatusBadge } from '../../components/admin/StatusBadge';
import {
  ADMIN_CUSTOMERS_QUERY,
  accountName,
  toAdminAccount,
  type AdminAccount,
  type AdminCustomerSort,
} from '../../graphql/operations/adminCustomers';
import { formatDateOf, formatPrice } from '../../utils/format';
import { routes } from '../../utils/routes';

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Column headers map to the API's sort options (newest first is the default).
const sortToState: Record<AdminCustomerSort, SortState> = {
  newest: { key: 'joined', direction: 'desc' },
  oldest: { key: 'joined', direction: 'asc' },
  name: { key: 'name', direction: 'asc' },
  name_desc: { key: 'name', direction: 'desc' },
  orders_high: { key: 'orders', direction: 'desc' },
  orders_low: { key: 'orders', direction: 'asc' },
  spent_high: { key: 'spent', direction: 'desc' },
  spent_low: { key: 'spent', direction: 'asc' },
  points_high: { key: 'points', direction: 'desc' },
  points_low: { key: 'points', direction: 'asc' },
};
const stateToSort = ({ key, direction }: SortState): AdminCustomerSort =>
  (Object.entries(sortToState).find(([, s]) => s.key === key && s.direction === direction)?.[0] as
    AdminCustomerSort | undefined) ?? 'newest';

/** `customer` (the default, not in the URL), `admin`, or `all` accounts. */
type RoleChoice = 'customer' | 'admin' | 'all';
const roleOptions = [
  { value: 'customer', label: 'Customers' },
  { value: 'admin', label: 'Admins' },
  { value: 'all', label: 'All accounts' },
];
const statusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive (cannot log in)' },
];

/** Filters live in the URL, so the back button, shared links and the dashboard keep them. */
function useCustomerFilters() {
  const [params, setParams] = useSearchParams();
  const role = params.get('role');
  const status = params.get('status');
  const sort = params.get('sort');
  const pageSize = Number(params.get('size'));
  const date = (key: string) => {
    const v = params.get(key) ?? '';
    return ISO_DATE.test(v) ? v : '';
  };
  const filters = {
    search: params.get('q') ?? '',
    role: (role === 'admin' || role === 'all' ? role : 'customer') as RoleChoice,
    status: status === 'active' || status === 'inactive' ? status : '',
    from: date('from'),
    to: date('to'),
    sort: (sort && sort in sortToState ? sort : 'newest') as AdminCustomerSort,
    page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };

  /** Changes some filters; any change other than the page goes back to page 1. */
  const update = (
    changes: Partial<
      Record<'q' | 'role' | 'status' | 'from' | 'to' | 'sort' | 'page' | 'size', string>
    >,
  ) =>
    setParams(
      () => {
        // From the URL as it is now (two quick changes must not lose one; see Orders).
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

const linkClass =
  'text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

/**
 * Customer list (T-11.13, FR-ADM-13): accounts with orders, amount spent, gift points, joined
 * date and status; search, role, status and joined filters, sortable columns, pages; open
 * one for its addresses, orders and points history; deactivate or reactivate.
 */
export function AdminCustomersPage() {
  const location = useLocation();
  const { filters, update } = useCustomerFilters();
  const hasFilters = Boolean(
    filters.search || filters.status || filters.from || filters.to || filters.role !== 'customer',
  );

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

  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_CUSTOMERS_QUERY, {
    variables: {
      filter: {
        search: filters.search || undefined,
        role: filters.role === 'all' ? undefined : filters.role.toUpperCase(),
        status: filters.status ? filters.status.toUpperCase() : undefined,
        joinedFrom: filters.from || undefined,
        joinedTo: filters.to || undefined,
      },
      sort: filters.sort.toUpperCase(),
      page: { page: filters.page, pageSize: filters.pageSize },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const result = (data ?? previousData)?.adminCustomers;
  const rows = result?.items.map(toAdminAccount);
  // A page past the end (an old link, or accounts changed meanwhile) moves to the last page.
  const lastPage = result?.pageInfo.totalPages ?? 0;
  const pastEnd = lastPage > 0 && filters.page > lastPage;
  useEffect(() => {
    if (pastEnd) update({ page: lastPage > 1 ? String(lastPage) : '' });
  }, [pastEnd, lastPage]); // `update` is re-created each render; these two decide

  const columns: Column<AdminAccount>[] = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      rowHeader: true,
      className: 'min-w-56',
      cell: (a) => (
        <span className="flex flex-col items-start gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <Link
              to={routes.adminCustomer(a.id)}
              state={{ listSearch: location.search }}
              className={`font-semibold ${linkClass}`}
            >
              {accountName(a)}
            </Link>
            {a.role === 'admin' && <StatusBadge label="Admin" tone="info" />}
          </span>
          <span className="text-label break-all text-fg-secondary">{a.email}</span>
        </span>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (a) => formatDateOf(a.createdAt),
    },
    {
      key: 'orders',
      header: 'Orders',
      sortable: true,
      align: 'end',
      cell: (a) => a.orderCount,
    },
    {
      key: 'spent',
      header: 'Spent',
      sortable: true,
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (a) => formatPrice(a.amountSpent, true),
    },
    {
      key: 'points',
      header: 'Gift points',
      sortable: true,
      align: 'end',
      cell: (a) => a.pointsBalance,
    },
    { key: 'status', header: 'Status', cell: (a) => <ActiveBadge active={a.isActive} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (a) => <AccountActiveButton account={a} />,
    },
  ];

  const roleNoun = { customer: 'customers', admin: 'admins', all: 'accounts' }[filters.role];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Customers"
        description="Customer accounts, newest first, with their orders, amount spent (paid orders minus refunds) and gift points. Open one for addresses, orders and points history."
      />

      <section
        aria-label="Filter customers"
        className="grid gap-4 bg-layer p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_12rem_12rem_minmax(0,1.4fr)]"
      >
        <div className="flex flex-col gap-2">
          <span className="text-label text-fg-secondary" aria-hidden="true">
            Search
          </span>
          <SearchBox
            label="Name, e-mail or phone"
            value={filters.search}
            onSearch={(q) => update({ q })}
          />
        </div>
        <Select
          label="Accounts"
          options={roleOptions}
          value={filters.role}
          onChange={(e) => update({ role: e.target.value === 'customer' ? '' : e.target.value })}
        />
        <Select
          label="Status"
          options={statusOptions}
          placeholder="Active and inactive"
          value={filters.status}
          onChange={(e) => update({ status: e.target.value })}
        />
        <DateRangeField
          label="Joined"
          value={range}
          onChange={changeRange}
          className="md:col-span-2 xl:col-span-1"
        />
        {hasFilters && (
          <div className="md:col-span-2 xl:col-span-4">
            <button
              type="button"
              onClick={() => {
                update({ q: '', role: '', status: '', from: '', to: '' });
                setRange({ from: '', to: '' });
              }}
              className={`text-body ${linkClass}`}
            >
              Clear all filters
            </button>
          </div>
        )}
      </section>

      <DataTable
        caption="Customers"
        columns={columns}
        rows={error ? undefined : rows}
        rowKey={(a) => a.id}
        sort={sortToState[filters.sort]}
        onSortChange={(s) => {
          const next = stateToSort(s);
          update({ sort: next === 'newest' ? '' : next });
        }}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={
          hasFilters ? `No ${roleNoun} match these filters.` : 'There are no customers yet.'
        }
        pagination={
          result
            ? {
                page: filters.page,
                pageSize: filters.pageSize,
                total: result.pageInfo.totalCount,
                onPageChange: (p) => update({ page: p > 1 ? String(p) : '' }),
                onPageSizeChange: (s) => update({ size: s === DEFAULT_PAGE_SIZE ? '' : String(s) }),
                pageSizes: PAGE_SIZES,
                itemLabel: roleNoun,
              }
            : undefined
        }
      />
    </div>
  );
}
