import { useQuery } from '@apollo/client/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column } from '../../components/admin/DataTable';
import { OrderStatusBadge } from '../../components/admin/StatusBadge';
import { BookCover } from '../../components/book/BookCover';
import { ChevronRightIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  ADMIN_DASHBOARD_QUERY,
  toAdminDashboard,
  type DashboardBook,
  type DashboardOrder,
} from '../../graphql/operations/adminDashboard';
import { formatDateTime, formatDay, formatPrice, pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';

const linkClass =
  'text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

/** An Admin Console list with filters in its URL. */
const listUrl = (section: string, params: Record<string, string> = {}) => {
  const search = new URLSearchParams(params).toString();
  return `${routes.adminSection(section)}${search ? `?${search}` : ''}`;
};

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint: string;
  to: string;
  /** What the link opens, e.g. "Show these orders". */
  action: string;
}

/** One figure; the whole card links to the list it counts. */
function StatCard({ label, value, hint, to, action }: Readonly<StatCardProps>) {
  return (
    <li className="flex sm:last:col-span-2 xl:last:col-span-1">
      <Link
        to={to}
        className="group flex flex-1 flex-col gap-2 bg-layer p-4 hover:bg-layer-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
      >
        <span className="text-body text-fg-secondary">{label}</span>
        <span className="text-display font-light text-fg">{value}</span>
        <span className="text-label text-fg-secondary">{hint}</span>
        <span className="mt-auto inline-flex items-center gap-1 pt-2 text-body text-link group-hover:underline">
          {action}
          <ChevronRightIcon size={16} />
        </span>
      </Link>
    </li>
  );
}

/**
 * Admin home page (T-11.12, FR-ADM-03): today's and this month's figures, orders by status,
 * the latest orders and this month's bestsellers. Every figure links to its filtered list.
 */
export function AdminDashboardPage() {
  const { data, error, refetch } = useQuery(ADMIN_DASHBOARD_QUERY, {
    fetchPolicy: 'cache-and-network',
  });

  const header = (
    <AdminPageHeader
      title="Dashboard"
      description={
        data
          ? `Today is ${formatDay(data.adminDashboard.today)} in the store’s time zone. Open a figure to see its list.`
          : 'Today’s orders, this month’s revenue, what to ship and what to restock.'
      }
    />
  );
  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <QueryFallback label="the dashboard" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const d = toAdminDashboard(data.adminDashboard);
  const month = formatDay(d.monthStart);
  const totalOrders = d.ordersByStatus.reduce((n, s) => n + s.count, 0);

  const orderColumns: Column<DashboardOrder>[] = [
    {
      key: 'number',
      header: 'Order',
      rowHeader: true,
      className: 'whitespace-nowrap',
      cell: (o) => (
        <Link to={routes.adminOrder(o.id)} className={`font-semibold ${linkClass}`}>
          {o.orderNumber}
        </Link>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      className: 'whitespace-nowrap',
      cell: (o) => formatDateTime(o.placedAt),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (o) =>
        o.customer ? (
          <Link to={routes.adminCustomer(o.customer.id)} className={linkClass}>
            {[o.customer.firstName, o.customer.lastName].filter(Boolean).join(' ')}
          </Link>
        ) : (
          <span className="text-fg-secondary">Unknown customer</span>
        ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (o) => formatPrice(o.totalAmount, true),
    },
    { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge status={o.status} /> },
  ];

  const bookColumns: Column<DashboardBook>[] = [
    {
      key: 'rank',
      header: <span className="sr-only">Rank</span>,
      className: 'w-8 text-fg-secondary',
      cell: (b) => d.topBooksThisMonth.indexOf(b) + 1,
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
    {
      key: 'copies',
      header: 'Copies',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (b) => b.copies,
    },
    {
      key: 'revenue',
      header: 'Sales',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (b) => formatPrice(b.revenue, true),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {header}

      <section aria-labelledby="dashboard-figures">
        <h2 id="dashboard-figures" className="sr-only">
          Key figures
        </h2>
        <ul className="grid grid-cols-1 gap-px sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            label="Orders today"
            value={d.ordersToday}
            hint="Placed today, any status."
            to={listUrl('orders', { from: d.today, to: d.today })}
            action="Show today’s orders"
          />
          <StatCard
            label="Revenue this month"
            value={formatPrice(d.revenueThisMonth, true)}
            hint={`Orders paid since ${month}, minus refunds.`}
            to={listUrl('orders', { from: d.monthStart, to: d.today })}
            action="Show this month’s orders"
          />
          <StatCard
            label="Orders to ship"
            value={d.ordersToShip}
            hint="Paid and not shipped yet."
            to={listUrl('orders', { status: 'confirmed' })}
            action="Show orders to ship"
          />
          <StatCard
            label="Low-stock books"
            value={d.lowStockCount}
            hint={`Printed books with ${d.lowStockThreshold} or fewer copies.`}
            to={listUrl('inventory')}
            action="Open Inventory"
          />
          <StatCard
            label="New customers this month"
            value={d.newCustomersThisMonth}
            hint={`Accounts made since ${month}.`}
            to={listUrl('customers', { from: d.monthStart })}
            action="Show new customers"
          />
        </ul>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <DataTable
          caption="Latest orders"
          showCaption
          toolbar={
            <Link to={routes.adminSection('orders')} className={linkClass}>
              All orders
            </Link>
          }
          columns={orderColumns}
          rows={d.latestOrders}
          rowKey={(o) => o.id}
          emptyMessage="There are no orders yet."
        />

        <section aria-labelledby="orders-by-status" className="flex flex-col bg-layer">
          <div className="flex flex-col gap-1 p-4">
            <h2 id="orders-by-status" className="text-heading text-fg">
              Orders by status
            </h2>
            <p className="text-label text-fg-secondary">
              All {pluralize(totalOrders, 'order')} so far.
            </p>
          </div>
          <ul className="flex flex-col">
            {d.ordersByStatus.map((s) => (
              <li key={s.status}>
                <Link
                  to={listUrl('orders', { status: s.status })}
                  className="flex min-h-12 items-center justify-between gap-4 border-t border-line px-4 py-2 hover:bg-layer-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                >
                  <OrderStatusBadge status={s.status} />
                  <span className={s.count ? 'text-body text-fg' : 'text-body text-fg-secondary'}>
                    {s.count}
                    <span className="sr-only"> {s.count === 1 ? 'order' : 'orders'}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <DataTable
        caption="Bestsellers this month"
        showCaption
        toolbar={
          <Link to={listUrl('books', { sort: 'sold_high' })} className={linkClass}>
            All books by copies sold
          </Link>
        }
        columns={bookColumns}
        rows={d.topBooksThisMonth}
        rowKey={(b) => b.book?.id ?? b.title}
        emptyMessage={`No copies sold since ${month} yet. Cancelled, returned and refunded orders do not count.`}
      />
      <p className="-mt-4 text-label text-fg-secondary">
        Bestsellers: copies in orders paid since {month} that were not cancelled, returned or
        refunded.
      </p>
    </div>
  );
}
