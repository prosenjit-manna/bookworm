import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { AccountActiveButton } from '../../components/admin/AccountActiveButton';
import { AdjustPointsDialog } from '../../components/admin/AdjustPointsDialog';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { DataTable, type Column } from '../../components/admin/DataTable';
import { ActiveBadge, OrderStatusBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { Button } from '../../components/ui/Button';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import {
  ADMIN_CUSTOMER_QUERY,
  accountName,
  accountPhone,
  pointMoveLabel,
  toAdminAccountDetail,
  type AccountOrder,
  type PointMove,
} from '../../graphql/operations/adminCustomers';
import { apiErrorCode } from '../../utils/apiError';
import { formatDateOf, formatDateTime, formatPrice, pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';

const PAGE_SIZE = 10;
const linkClass =
  'text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus';

/** Back to the list with the filters it had (passed in the link's state). */
function BackLink() {
  const location = useLocation();
  const listSearch = (location.state as { listSearch?: string } | null)?.listSearch ?? '';
  return (
    <Link
      to={`${routes.adminSection('customers')}${listSearch}`}
      className={`inline-flex items-center gap-1 self-start text-body ${linkClass}`}
    >
      <ChevronLeftIcon size={16} />
      All customers
    </Link>
  );
}

/**
 * One account (T-11.13, FR-ADM-13): profile, numbers, addresses, orders and gift points
 * history, with Deactivate / Reactivate; Adjust points adds or removes gift points with a reason
 * (T-11.15, FR-ADM-15).
 */
export function AdminCustomerPage() {
  const { customerId = '' } = useParams();
  const [ordersPage, setOrdersPage] = useState(1);
  const [pointsPage, setPointsPage] = useState(1);
  // The key gives each opening of the dialog an empty form.
  const [adjusting, setAdjusting] = useState({ open: false, key: 0 });
  const { data, previousData, loading, error, refetch } = useQuery(ADMIN_CUSTOMER_QUERY, {
    variables: {
      id: customerId,
      ordersPage: { page: ordersPage, pageSize: PAGE_SIZE },
      pointsPage: { page: pointsPage, pageSize: PAGE_SIZE },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const raw = (data ?? previousData)?.adminCustomer;

  // A malformed ID is answered with BAD_USER_INPUT: the same as "no such customer" here.
  if (data?.adminCustomer === null || apiErrorCode(error) === 'BAD_USER_INPUT') {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <h1 className="text-heading-lg font-light text-fg">We couldn’t find that customer.</h1>
        <p className="text-body text-fg-secondary">
          It may have been typed wrongly. Search for the customer in the list.
        </p>
      </div>
    );
  }
  if (!raw) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <QueryFallback label="the customer" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const c = toAdminAccountDetail(raw);
  const phone = accountPhone(c);
  const facts: [string, string][] = [
    ['E-mail', c.email],
    ['Phone', phone ?? 'Not given'],
    ['Joined', formatDateOf(c.createdAt)],
    ['Last login', c.lastLoginAt ? formatDateTime(c.lastLoginAt) : 'Never'],
    ['Orders', String(c.orderCount)],
    ['Spent', formatPrice(c.amountSpent, true)],
    ['Gift points', `${c.pointsBalance} (worth ${formatPrice(c.pointsValue, true)})`],
  ];

  const orderColumns: Column<AccountOrder>[] = [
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
      key: 'items',
      header: 'Items',
      align: 'end',
      className: 'whitespace-nowrap',
      cell: (o) => pluralize(o.itemCount, 'item'),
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

  const pointColumns: Column<PointMove>[] = [
    {
      key: 'date',
      header: 'Date',
      rowHeader: true,
      className: 'whitespace-nowrap',
      cell: (t) => formatDateTime(t.createdAt),
    },
    {
      key: 'type',
      header: 'Change',
      cell: (t) => (
        <span className="flex flex-col">
          <span className={t.points < 0 ? 'text-fg' : 'text-success'}>
            {t.points > 0 ? `+${t.points}` : t.points}
          </span>
          <span className="text-label text-fg-secondary">{pointMoveLabel[t.type]}</span>
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'end',
      cell: (t) => t.balanceAfter,
    },
    {
      key: 'reason',
      header: 'Reason',
      className: 'min-w-48',
      cell: (t) => (
        <span className="flex flex-col">
          {t.order && (
            <Link to={routes.adminOrder(t.order.id)} className={linkClass}>
              Order {t.order.orderNumber}
            </Link>
          )}
          {t.note && <span className="text-label text-fg-secondary">{t.note}</span>}
          {!t.order && !t.note && <span className="text-fg-secondary">—</span>}
        </span>
      ),
    },
  ];

  const pagination = (
    info: { totalCount: number },
    page: number,
    setPage: (p: number) => void,
    itemLabel: string,
  ) =>
    info.totalCount > PAGE_SIZE
      ? {
          page,
          pageSize: PAGE_SIZE,
          total: info.totalCount,
          onPageChange: setPage,
          itemLabel,
        }
      : undefined;

  return (
    <div className="flex flex-col gap-6">
      <BackLink />
      <AdminPageHeader
        title={accountName(c)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ActiveBadge active={c.isActive} />
            {c.role === 'admin' && <StatusBadge label="Admin" tone="info" />}
            <span className="break-all">{c.email}</span>
          </span>
        }
        actions={<AccountActiveButton account={c} look="button" />}
      />
      {!c.isActive && (
        <p className="border-l-4 border-interactive bg-layer px-4 py-3 text-body text-fg">
          This account is deactivated: they cannot log in, and they were signed out. Their orders,
          addresses and gift points stay.
        </p>
      )}

      <section aria-labelledby="customer-profile" className="flex flex-col gap-4 bg-layer p-4">
        <h2 id="customer-profile" className="text-heading text-fg">
          Profile
        </h2>
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label} className="flex min-w-0 flex-col gap-1">
              <dt className="text-label text-fg-secondary">{label}</dt>
              <dd className="text-body break-words text-fg">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-label text-fg-secondary">
          Spent: paid orders minus refunds, so cancelled and returned orders add nothing.
        </p>
      </section>

      <section aria-labelledby="customer-addresses" className="flex flex-col gap-4 bg-layer p-4">
        <h2 id="customer-addresses" className="text-heading text-fg">
          Addresses
        </h2>
        {c.addresses.length === 0 ? (
          <p className="text-body text-fg-secondary">No saved addresses.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {c.addresses.map((a) => (
              <li
                key={a.id}
                className="flex flex-col gap-1 border border-line p-4 text-body text-fg"
              >
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {[a.firstName, a.lastName].filter(Boolean).join(' ')}
                  {a.isDefault && <StatusBadge label="Default" tone="neutral" />}
                </span>
                <span>{a.line1}</span>
                {a.line2 && <span>{a.line2}</span>}
                <span>
                  {a.city}, {a.state} {a.pin}
                </span>
                <span>{a.country}</span>
                <span className="text-label text-fg-secondary">
                  {a.phoneCode} {a.phone} · <span className="break-all">{a.email}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DataTable
        caption={`Orders (${c.orders.pageInfo.totalCount})`}
        showCaption
        columns={orderColumns}
        rows={c.orders.items}
        rowKey={(o) => o.id}
        loading={loading}
        emptyMessage="No orders yet."
        pagination={pagination(c.orders.pageInfo, ordersPage, setOrdersPage, 'orders')}
      />

      <DataTable
        caption="Gift points history"
        showCaption
        toolbar={
          <>
            <span className="self-center text-body text-fg-secondary">
              Balance: {c.pointsBalance} points (worth {formatPrice(c.pointsValue, true)})
            </span>
            <Button
              variant="secondary"
              onClick={() => setAdjusting((d) => ({ open: true, key: d.key + 1 }))}
            >
              Adjust points
            </Button>
          </>
        }
        columns={pointColumns}
        rows={c.points.items}
        rowKey={(t) => t.id}
        loading={loading}
        emptyMessage="No gift points earned or spent yet."
        pagination={pagination(c.points.pageInfo, pointsPage, setPointsPage, 'entries')}
      />
      <AdjustPointsDialog
        key={adjusting.key}
        open={adjusting.open}
        account={c}
        onClose={() => setAdjusting((d) => ({ ...d, open: false }))}
      />
    </div>
  );
}
