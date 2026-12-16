import { useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { CouponActiveButton } from '../../components/admin/CouponActiveButton';
import { DataTable, type Column, type SortState } from '../../components/admin/DataTable';
import { Select } from '../../components/admin/FormFields';
import { SearchBox } from '../../components/admin/SearchBox';
import { StatusBadge, type BadgeTone } from '../../components/admin/StatusBadge';
import { AddIcon } from '../../components/ui/icons';
import {
  ADMIN_COUPONS_QUERY,
  couponStatusLabel,
  discountLabel,
  toAdminCoupon,
  validityLabel,
  type AdminCoupon,
  type AdminCouponSort,
  type CouponStatus,
} from '../../graphql/operations/adminCoupons';
import { formatPrice } from '../../utils/format';
import { routes } from '../../utils/routes';

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

// Column headers map to the API's sort options; NEWEST (the default) has no column.
const SORTS: Record<Exclude<AdminCouponSort, 'newest'>, SortState> = {
  code: { key: 'code', direction: 'asc' },
  code_desc: { key: 'code', direction: 'desc' },
  used_low: { key: 'used', direction: 'asc' },
  used_high: { key: 'used', direction: 'desc' },
};
const stateToSort = ({ key, direction }: SortState): AdminCouponSort => {
  const match = Object.entries(SORTS).find(([, s]) => s.key === key && s.direction === direction);
  return (match?.[0] as AdminCouponSort | undefined) ?? 'newest';
};

const STATUSES: CouponStatus[] = ['active', 'scheduled', 'expired', 'used_up', 'inactive'];
export const couponStatusTone: Record<CouponStatus, BadgeTone> = {
  active: 'success',
  scheduled: 'info',
  expired: 'neutral',
  used_up: 'warning',
  inactive: 'neutral',
};

/** Filters live in the URL, so the back button and shared links keep them. */
function useCouponFilters() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') as CouponStatus | null;
  const sort = params.get('sort');
  const pageSize = Number(params.get('size'));
  const filters = {
    search: params.get('q') ?? '',
    status: status && STATUSES.includes(status) ? status : '',
    sort: (sort && sort in SORTS ? sort : 'newest') as AdminCouponSort,
    page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };
  const update = (changes: Partial<Record<'q' | 'status' | 'sort' | 'page' | 'size', string>>) =>
    setParams(
      () => {
        // From the URL as it is now (see AdminBooksPage: `prev` can be a render behind).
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

/** "3 / 100" uses, or "3 / no limit". */
const usageLabel = (c: AdminCoupon) => `${c.usedCount} / ${c.usageLimit ?? 'no limit'}`;

/**
 * Coupons (T-11.11, FR-ADM-12): every coupon with code, discount, validity, uses against
 * the limit and status (active, scheduled, expired, used up or inactive); search, status
 * filter, sortable code and uses, pages. Each row can be deactivated or activated (BR-10:
 * coupons are never deleted); the code opens the edit form.
 */
export function AdminCouponsPage() {
  const location = useLocation();
  const { filters, update } = useCouponFilters();
  const hasFilters = Boolean(filters.search || filters.status);
  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_COUPONS_QUERY, {
    variables: {
      filter: {
        search: filters.search || undefined,
        status: filters.status ? filters.status.toUpperCase() : undefined,
      },
      sort: filters.sort.toUpperCase(),
      page: { page: filters.page, pageSize: filters.pageSize },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const result = (data ?? previousData)?.adminCoupons;
  const rows = result?.items.map(toAdminCoupon);

  const lastPage = result?.pageInfo.totalPages ?? 0;
  const pastEnd = lastPage > 0 && filters.page > lastPage;
  useEffect(() => {
    if (pastEnd) update({ page: lastPage > 1 ? String(lastPage) : '' });
  }, [pastEnd, lastPage]); // `update` is re-created each render; these two decide

  const columns: Column<AdminCoupon>[] = [
    {
      key: 'code',
      header: 'Code',
      sortable: true,
      rowHeader: true,
      className: 'min-w-48',
      cell: (c) => (
        <span className="flex flex-col items-start">
          <Link
            to={routes.adminCoupon(c.id)}
            state={{ listSearch: location.search }}
            className="font-mono font-semibold text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          >
            {c.code}
          </Link>
          {c.description && <span className="text-label text-fg-secondary">{c.description}</span>}
        </span>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      className: 'min-w-40',
      cell: (c) => (
        <span className="flex flex-col">
          <span>{discountLabel(c)}</span>
          {c.minOrderAmount > 0 && (
            <span className="text-label text-fg-secondary">
              On orders of {formatPrice(c.minOrderAmount)} or more
            </span>
          )}
        </span>
      ),
    },
    { key: 'valid', header: 'Valid', className: 'min-w-44', cell: (c) => validityLabel(c) },
    {
      key: 'used',
      header: 'Used / limit',
      sortable: true,
      align: 'end',
      cell: (c) => (
        <span className="flex flex-col items-end">
          <span className="tabular-nums">{usageLabel(c)}</span>
          <span className="text-label whitespace-nowrap text-fg-secondary">
            {c.perUserLimit} per customer
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (c) => (
        <StatusBadge label={couponStatusLabel[c.status]} tone={couponStatusTone[c.status]} />
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (c) => <CouponActiveButton coupon={c} />,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Coupons"
        description="Every coupon, also inactive and expired ones, newest first. Open a code to edit it. Coupons are deactivated, never deleted, so past orders keep them."
        actions={
          <Link
            to={routes.adminNewCoupon}
            className="inline-flex min-h-12 items-center justify-between gap-8 bg-primary px-4 text-body text-fg-on-primary hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Add coupon
            <AddIcon size={16} />
          </Link>
        }
      />

      <section
        aria-label="Filter coupons"
        className="grid gap-4 bg-layer p-4 md:grid-cols-[minmax(0,1fr)_16rem]"
      >
        <div className="flex flex-col gap-2">
          <span className="text-label text-fg-secondary" aria-hidden="true">
            Search
          </span>
          <SearchBox
            label="Code or description"
            value={filters.search}
            onSearch={(q) => update({ q })}
          />
        </div>
        <Select
          label="Status"
          placeholder="All coupons"
          options={STATUSES.map((s) => ({ value: s, label: couponStatusLabel[s] }))}
          value={filters.status}
          onChange={(e) => update({ status: e.target.value })}
        />
        {hasFilters && (
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => update({ q: '', status: '' })}
              className="text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            >
              Clear all filters
            </button>
          </div>
        )}
      </section>

      <DataTable
        caption="Coupons"
        columns={columns}
        rows={error ? undefined : rows}
        rowKey={(c) => c.id}
        sort={filters.sort === 'newest' ? undefined : SORTS[filters.sort]}
        onSortChange={(s) => {
          const next = stateToSort(s);
          update({ sort: next === 'newest' ? '' : next });
        }}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={hasFilters ? 'No coupons match these filters.' : 'There are no coupons yet.'}
        pagination={
          result
            ? {
                page: filters.page,
                pageSize: filters.pageSize,
                total: result.pageInfo.totalCount,
                onPageChange: (p) => update({ page: p > 1 ? String(p) : '' }),
                onPageSizeChange: (s) => update({ size: s === DEFAULT_PAGE_SIZE ? '' : String(s) }),
                pageSizes: PAGE_SIZES,
                itemLabel: 'coupons',
              }
            : undefined
        }
      />
    </div>
  );
}
