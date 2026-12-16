import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column } from '../../components/admin/DataTable';
import {
  DateRangeField,
  isRangeInvalid,
  type DateRange,
} from '../../components/admin/DateRangeField';
import { Select } from '../../components/admin/FormFields';
import { BookCover } from '../../components/book/BookCover';
import { Button } from '../../components/ui/Button';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  ADMIN_SALES_REPORT_QUERY,
  toSalesReport,
  type ReportBook,
  type ReportGroup,
  type SalesReport,
  type SalesRow,
} from '../../graphql/operations/adminReports';
import { apiErrorCode } from '../../utils/apiError';
import { downloadCsv, toCsv } from '../../utils/csv';
import { formatDay, formatPrice } from '../../utils/format';
import { routes } from '../../utils/routes';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const BESTSELLERS = 10;
/** The API's limits per grouping. */
const MAX_DAYS = 366;
const MAX_MONTHS = 120;

const groupOptions = [
  { value: 'day', label: 'By day' },
  { value: 'month', label: 'By month' },
];

const linkClass =
  'text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

const formatMonth = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** The same checks as the API, so a range it would refuse is not sent. */
function rangeError({ from, to }: DateRange, group: ReportGroup): string | undefined {
  if (!from || !to) return undefined;
  if (to < from) return 'Use a day on or after the start';
  if (group === 'day') {
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
    if (days + 1 > MAX_DAYS) return `By day, choose at most ${MAX_DAYS} days, or group by month`;
  } else {
    const months =
      (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
      Number(to.slice(5, 7)) -
      Number(from.slice(5, 7)) +
      1;
    if (months > MAX_MONTHS) return `By month, choose at most ${MAX_MONTHS} months`;
  }
  return undefined;
}

/** Range and grouping live in the URL, so a report can be shared and reloaded. */
function useReportFilters() {
  const [params, setParams] = useSearchParams();
  const date = (key: string) => {
    const v = params.get(key) ?? '';
    return ISO_DATE.test(v) ? v : '';
  };
  const filters = {
    from: date('from'),
    to: date('to'),
    group: (params.get('group') === 'month' ? 'month' : 'day') as ReportGroup,
  };
  const update = (changes: Partial<Record<'from' | 'to' | 'group', string>>) =>
    setParams(
      () => {
        const next = new URLSearchParams(globalThis.location.search);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  return { filters, update };
}

function Figure({ label, value, hint }: Readonly<{ label: string; value: string; hint: string }>) {
  return (
    <li className="flex flex-col gap-2 bg-layer p-4">
      <span className="text-body text-fg-secondary">{label}</span>
      <span className="text-heading-lg font-light text-fg">{value}</span>
      <span className="text-label text-fg-secondary">{hint}</span>
    </li>
  );
}

const money = (n: number) => n.toFixed(2);

/** The sales table's CSV: one row per period and a total, as on screen. */
function salesCsv(r: SalesReport) {
  const monthly = r.groupBy === 'month';
  return toCsv(
    [monthly ? 'Month' : 'Day', 'Paid orders', 'Sales (INR)', 'Refunds (INR)', 'Revenue (INR)'],
    [
      ...r.periods.map((p) => [
        monthly ? p.start.slice(0, 7) : p.start,
        p.orders,
        money(p.sales),
        money(p.refunds),
        money(p.revenue),
      ]),
      [
        'Total',
        r.totals.orders,
        money(r.totals.sales),
        money(r.totals.refunds),
        money(r.totals.revenue),
      ],
    ],
  );
}

function bestsellersCsv(r: SalesReport) {
  return toCsv(
    ['Rank', 'Book', 'Writer', 'Copies', 'Sales (INR)'],
    r.bestsellers.map((b) => [
      b.rank,
      b.title,
      b.book?.author.name ?? '',
      b.copies,
      money(b.revenue),
    ]),
  );
}

type SalesTableRow = SalesRow & { total?: boolean };

/**
 * Sales report (T-11.18, FR-ADM-18): orders and revenue per day or month for a range of store
 * days, the range's bestsellers, and a CSV of each table with the same rows.
 */
export function AdminReportsPage() {
  const { filters, update } = useReportFilters();
  const [range, setRange] = useState<DateRange>({ from: filters.from, to: filters.to });
  const [urlRange, setUrlRange] = useState({ from: filters.from, to: filters.to });
  if (urlRange.from !== filters.from || urlRange.to !== filters.to) {
    setUrlRange({ from: filters.from, to: filters.to });
    setRange({ from: filters.from, to: filters.to });
  }
  const urlError = rangeError(filters, filters.group);

  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_SALES_REPORT_QUERY, {
    variables: {
      from: filters.from || undefined,
      to: filters.to || undefined,
      groupBy: filters.group.toUpperCase(),
      bestsellers: BESTSELLERS,
    },
    skip: Boolean(urlError),
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const raw = (data ?? previousData)?.adminSalesReport;
  const report = raw && !urlError ? toSalesReport(raw) : undefined;

  // An empty field shows the day the report used (the 1st of the month, today).
  const shownRange: DateRange = {
    from: range.from || (!range.to && report ? report.from : ''),
    to: range.to || (!range.from && report ? report.to : ''),
  };
  const fieldError =
    rangeError(range, filters.group) ??
    urlError ??
    (apiErrorCode(error) === 'BAD_USER_INPUT' ? 'Choose another range' : undefined);

  const changeRange = (next: DateRange) => {
    setRange(next);
    if (!isRangeInvalid(next) && !rangeError(next, filters.group))
      update({ from: next.from, to: next.to });
  };

  const header = (
    <AdminPageHeader
      title="Reports"
      description="Orders and revenue per day or month, and the bestsellers, for the days you choose (store time zone). Download each table as CSV."
    />
  );

  const controls = (
    <section
      aria-label="Report range"
      className="grid gap-4 bg-layer p-4 md:grid-cols-[minmax(0,1fr)_12rem]"
    >
      <DateRangeField
        label="Paid between"
        value={shownRange}
        onChange={changeRange}
        presets
        error={fieldError}
      />
      <Select
        label="Rows"
        options={groupOptions}
        value={filters.group}
        onChange={(e) => {
          const group: ReportGroup = e.target.value === 'month' ? 'month' : 'day';
          // A range too long by day may fit by month: apply it with the new grouping.
          const fits = !isRangeInvalid(range) && !rangeError(range, group);
          update({
            group: group === 'month' ? 'month' : '',
            ...(fits ? { from: range.from, to: range.to } : {}),
          });
        }}
      />
    </section>
  );

  if (!report) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        {controls}
        {!urlError && (
          <QueryFallback label="the report" error={error} onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  const monthly = report.groupBy === 'month';
  const rangeSlug = `${report.from}-to-${report.to}`;
  const periodLabel = (start: string) => (monthly ? formatMonth(start) : formatDay(start));

  const salesColumns: Column<SalesTableRow>[] = [
    {
      key: 'period',
      header: monthly ? 'Month' : 'Day',
      rowHeader: true,
      className: 'whitespace-nowrap',
      cell: (p) => (p.total ? <span className="font-semibold">Total</span> : periodLabel(p.start)),
    },
    {
      key: 'orders',
      header: 'Paid orders',
      align: 'end',
      cell: (p) => <span className={p.total ? 'font-semibold' : ''}>{p.orders}</span>,
    },
    {
      key: 'sales',
      header: 'Sales',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (p) => (
        <span className={p.total ? 'font-semibold' : ''}>{formatPrice(p.sales, true)}</span>
      ),
    },
    {
      key: 'refunds',
      header: 'Refunds',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (p) => (
        <span className={p.total ? 'font-semibold' : ''}>{formatPrice(p.refunds, true)}</span>
      ),
    },
    {
      key: 'revenue',
      header: 'Revenue',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (p) => (
        <span className={p.total ? 'font-semibold' : ''}>{formatPrice(p.revenue, true)}</span>
      ),
    },
  ];

  const bookColumns: Column<ReportBook>[] = [
    {
      key: 'rank',
      header: <span className="sr-only">Rank</span>,
      className: 'w-8 text-fg-secondary',
      cell: (b) => b.rank,
    },
    {
      key: 'cover',
      header: <span className="sr-only">Cover</span>,
      className: 'w-14',
      cell: (b) =>
        b.book ? (
          <BookCover
            book={{
              slug: b.book.slug,
              title: b.title,
              coverFrontUrl: b.book.coverFrontUrl,
              author: b.book.author,
            }}
            className="w-10"
          />
        ) : null,
    },
    {
      key: 'title',
      header: 'Book',
      rowHeader: true,
      className: 'min-w-48',
      cell: (b) => (
        <span className="flex flex-col">
          {b.book ? (
            <Link to={routes.adminBook(b.book.id)} className={`font-semibold ${linkClass}`}>
              {b.title}
            </Link>
          ) : (
            <span className="font-semibold">{b.title}</span>
          )}
          {b.book && <span className="text-label text-fg-secondary">{b.book.author.name}</span>}
        </span>
      ),
    },
    { key: 'copies', header: 'Copies', align: 'end', cell: (b) => b.copies },
    {
      key: 'revenue',
      header: 'Sales',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (b) => formatPrice(b.revenue, true),
    },
  ];

  const rows: SalesTableRow[] = [
    ...report.periods,
    { start: 'total', ...report.totals, total: true },
  ];
  const span = `${formatDay(report.from)} to ${formatDay(report.to)}`;

  return (
    <div className="flex flex-col gap-6">
      {header}
      {controls}

      <section aria-labelledby="report-totals">
        <h2 id="report-totals" className="sr-only">
          Totals for {span}
        </h2>
        <ul className="grid grid-cols-1 gap-px sm:grid-cols-2 xl:grid-cols-4">
          <Figure label="Paid orders" value={String(report.totals.orders)} hint={span} />
          <Figure
            label="Sales"
            value={formatPrice(report.totals.sales, true)}
            hint="What those orders were paid."
          />
          <Figure
            label="Refunds"
            value={formatPrice(report.totals.refunds, true)}
            hint="Refunded on those orders so far."
          />
          <Figure
            label="Revenue"
            value={formatPrice(report.totals.revenue, true)}
            hint="Sales minus refunds: what the store keeps."
          />
        </ul>
      </section>

      <DataTable
        caption={monthly ? 'Sales by month' : 'Sales by day'}
        showCaption
        toolbar={
          <Button
            variant="secondary"
            onClick={() =>
              downloadCsv(`sales-by-${report.groupBy}-${rangeSlug}.csv`, salesCsv(report))
            }
          >
            Download CSV
            <span className="sr-only"> of sales by {report.groupBy}</span>
          </Button>
        }
        columns={salesColumns}
        rows={rows}
        rowKey={(p) => p.start}
        loading={loading}
      />
      <p className="-mt-4 text-label text-fg-secondary">
        An order counts on the day it was paid ({report.timezone}); a refund counts on its order’s
        paid day. {monthly && 'The first and last months cover only the days in the range. '}
        The CSV has the same rows, with dates as YYYY-MM-DD and amounts in rupees without the ₹
        sign.
      </p>

      <DataTable
        caption="Bestsellers"
        showCaption
        toolbar={
          report.bestsellers.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => downloadCsv(`bestsellers-${rangeSlug}.csv`, bestsellersCsv(report))}
            >
              Download CSV
              <span className="sr-only"> of bestsellers</span>
            </Button>
          )
        }
        columns={bookColumns}
        rows={report.bestsellers}
        rowKey={(b) => String(b.rank)}
        loading={loading}
        emptyMessage={`No copies sold from ${span}.`}
      />
      <p className="-mt-4 text-label text-fg-secondary">
        The top {BESTSELLERS} books by copies in orders paid in the range and still sold (not
        cancelled, returned or refunded), as in the shop’s Bestsellers.
      </p>
    </div>
  );
}
