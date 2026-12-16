import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column, type SortState } from '../../components/admin/DataTable';
import { Select } from '../../components/admin/FormFields';
import { SearchBox } from '../../components/admin/SearchBox';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { BookCover } from '../../components/book/BookCover';
import { StarIcon } from '../../components/ui/icons';
import { evictShopCatalogue } from '../../graphql/operations/adminBooks';
import {
  ADMIN_REVIEWS_QUERY,
  ADMIN_SET_REVIEW_HIDDEN_MUTATION,
  type AdminReview,
  type AdminReviewSort,
} from '../../graphql/operations/adminReviews';
import { useToast } from '../../hooks/useToast';
import { apiErrorMessage } from '../../utils/apiError';
import { formatDateTime, pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

// Column headers map to the API's sort options (newest first is the default).
const sortToState: Record<AdminReviewSort, SortState> = {
  newest: { key: 'date', direction: 'desc' },
  oldest: { key: 'date', direction: 'asc' },
  rating_high: { key: 'rating', direction: 'desc' },
  rating_low: { key: 'rating', direction: 'asc' },
};
const stateToSort = ({ key, direction }: SortState): AdminReviewSort =>
  (Object.entries(sortToState).find(([, s]) => s.key === key && s.direction === direction)?.[0] as
    AdminReviewSort | undefined) ?? 'newest';

const ratingOptions = [5, 4, 3, 2, 1].map((n) => ({
  value: String(n),
  label: pluralize(n, 'star'),
}));
const statusOptions = [
  { value: 'visible', label: 'Visible in the shop' },
  { value: 'hidden', label: 'Hidden' },
];

/** Filters live in the URL, so the back button and shared links keep them. */
function useReviewFilters() {
  const [params, setParams] = useSearchParams();
  const rating = Number(params.get('rating'));
  const status = params.get('status');
  const sort = params.get('sort');
  const pageSize = Number(params.get('size'));
  const filters = {
    search: params.get('q') ?? '',
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 0,
    status: status === 'visible' || status === 'hidden' ? status : '',
    sort: (sort && sort in sortToState ? sort : 'newest') as AdminReviewSort,
    page: Math.max(1, Math.floor(Number(params.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };

  /** Changes some filters; any change other than the page goes back to page 1. */
  const update = (
    changes: Partial<Record<'q' | 'rating' | 'status' | 'sort' | 'page' | 'size', string>>,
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

/** "4.0 from 3 reviews", or "no rating yet". */
const ratingSummary = (book: AdminReview['book']) =>
  book.ratingCount > 0
    ? `${book.ratingAvg.toFixed(1)} from ${pluralize(book.ratingCount, 'review')}`
    : 'no rating yet';

/** Hide or show one review; the toast gives the book's new rating. */
function HideButton({ review }: Readonly<{ review: AdminReview }>) {
  const { showToast } = useToast();
  const [setHidden, { loading }] = useMutation(ADMIN_SET_REVIEW_HIDDEN_MUTATION, {
    // The row updates in place (same review id) and stays in the list until it reloads, even
    // when the status filter no longer matches; the shop's book pages and lists load again.
    update: evictShopCatalogue,
  });
  const hide = !review.isHidden;

  const change = async () => {
    try {
      const { data } = await setHidden({ variables: { id: review.id, hidden: hide } });
      const book = data?.adminSetReviewHidden.book ?? review.book;
      showToast({
        message: `${hide ? 'Review hidden: it is no longer on the product page' : 'Review shown on the product page again'}. “${book.title}” now has ${ratingSummary(book)}.`,
      });
    } catch (e) {
      showToast({
        tone: 'error',
        message: apiErrorMessage(e, 'The review could not be changed. Please try again.'),
      });
    }
  };

  return (
    <button
      type="button"
      onClick={() => void change()}
      disabled={loading}
      className={`text-body whitespace-nowrap disabled:opacity-50 ${linkClass}`}
    >
      {hide ? 'Hide' : 'Show'}
      <span className="sr-only"> the review of {review.book.title}</span>
    </button>
  );
}

/**
 * Review moderation (T-11.16, FR-ADM-16, BR-06): every review with its book, customer,
 * rating, text and date; search, rating and status filters, sortable date and rating, pages;
 * hide and show. A hidden review leaves the product page and the book's rating.
 */
export function AdminReviewsPage() {
  const { filters, update } = useReviewFilters();
  const hasFilters = Boolean(filters.search || filters.rating || filters.status);

  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_REVIEWS_QUERY, {
    variables: {
      filter: {
        search: filters.search || undefined,
        rating: filters.rating || undefined,
        status: filters.status ? filters.status.toUpperCase() : undefined,
      },
      sort: filters.sort.toUpperCase(),
      page: { page: filters.page, pageSize: filters.pageSize },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const result = (data ?? previousData)?.adminReviews;
  // A page past the end (an old link, or reviews changed meanwhile) moves to the last page.
  const lastPage = result?.pageInfo.totalPages ?? 0;
  const pastEnd = lastPage > 0 && filters.page > lastPage;
  useEffect(() => {
    if (pastEnd) update({ page: lastPage > 1 ? String(lastPage) : '' });
  }, [pastEnd, lastPage]); // `update` is re-created each render; these two decide

  const columns: Column<AdminReview>[] = [
    {
      key: 'cover',
      header: <span className="sr-only">Cover</span>,
      className: 'w-14',
      cell: (r) => <BookCover book={r.book} className="w-10" />,
    },
    {
      key: 'book',
      header: 'Book',
      rowHeader: true,
      className: 'min-w-48',
      cell: (r) => (
        <span className="flex flex-col items-start gap-1">
          <Link to={routes.adminBook(r.book.id)} className={`font-semibold ${linkClass}`}>
            {r.book.title}
          </Link>
          <span className="text-label text-fg-secondary">{r.book.author.name}</span>
          <span className="text-label text-fg-secondary">Rating {ratingSummary(r.book)}</span>
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      className: 'min-w-44',
      cell: (r) =>
        r.customer ? (
          <span className="flex flex-col items-start gap-1">
            <Link to={routes.adminCustomer(r.customer.id)} className={linkClass}>
              {[r.customer.firstName, r.customer.lastName].filter(Boolean).join(' ')}
            </Link>
            <span className="text-label break-all text-fg-secondary">{r.customer.email}</span>
          </span>
        ) : (
          <span className="text-fg-secondary">{r.reviewerName}</span>
        ),
    },
    {
      key: 'rating',
      header: 'Rating',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (r) => (
        <span className="inline-flex items-center gap-1">
          <StarIcon size={16} className="text-fg" aria-hidden="true" />
          {r.rating}
          <span className="sr-only"> out of 5</span>
        </span>
      ),
    },
    {
      key: 'text',
      header: 'Review',
      className: 'min-w-56',
      cell: (r) =>
        r.comment ? (
          <span className="break-words">{r.comment}</span>
        ) : (
          <span className="text-fg-secondary">No comment, rating only</span>
        ),
    },
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (r) => formatDateTime(r.createdAt),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) =>
        r.isHidden ? (
          <StatusBadge label="Hidden" tone="neutral" />
        ) : (
          <StatusBadge label="Visible" tone="success" />
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (r) => <HideButton review={r} />,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Reviews"
        description="Customer reviews, newest first. Hide a review to take it off the product page; the book’s rating is then counted without it. Show it to put it back."
      />

      <section
        aria-label="Filter reviews"
        className="grid gap-4 bg-layer p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_12rem_14rem]"
      >
        <div className="flex flex-col gap-2 md:col-span-2 xl:col-span-1">
          <span className="text-label text-fg-secondary" aria-hidden="true">
            Search
          </span>
          <SearchBox
            label="Book, customer or review text"
            value={filters.search}
            onSearch={(q) => update({ q })}
          />
        </div>
        <Select
          label="Rating"
          options={ratingOptions}
          placeholder="Any rating"
          value={filters.rating ? String(filters.rating) : ''}
          onChange={(e) => update({ rating: e.target.value })}
        />
        <Select
          label="Status"
          options={statusOptions}
          placeholder="Visible and hidden"
          value={filters.status}
          onChange={(e) => update({ status: e.target.value })}
        />
        {hasFilters && (
          <div className="md:col-span-2 xl:col-span-3">
            <button
              type="button"
              onClick={() => update({ q: '', rating: '', status: '' })}
              className={`text-body ${linkClass}`}
            >
              Clear all filters
            </button>
          </div>
        )}
      </section>

      <DataTable
        caption="Reviews"
        columns={columns}
        rows={error ? undefined : result?.items}
        rowKey={(r) => r.id}
        sort={sortToState[filters.sort]}
        onSortChange={(s) => {
          const next = stateToSort(s);
          update({ sort: next === 'newest' ? '' : next });
        }}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={
          hasFilters ? 'No reviews match these filters.' : 'No customer has written a review yet.'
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
                itemLabel: 'reviews',
              }
            : undefined
        }
      />
    </div>
  );
}
