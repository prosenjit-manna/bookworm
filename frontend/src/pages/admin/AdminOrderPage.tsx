import { useQuery } from '@apollo/client/react';
import type { ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { AdminCancelOrderButton } from '../../components/admin/AdminCancelOrderButton';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import {
  orderEventLabel,
  orderEventTone,
  paymentMethodLabel,
  paymentStatusLabel,
  paymentStatusTone,
  shipmentStatusLabel,
  shipmentStatusTone,
} from '../../components/admin/orderLabels';
import { badgeDotClass, OrderStatusBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { ShipmentStepButton } from '../../components/admin/ShipmentStepButton';
import { BookCover } from '../../components/book/BookCover';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { QueryFallback } from '../../components/ui/QueryFallback';
import { TextLink } from '../../components/ui/TextLink';
import {
  ADMIN_ORDER_QUERY,
  toAdminOrderDetail,
  type AdminOrderDetail,
} from '../../graphql/operations/adminOrders';
import { apiErrorCode } from '../../utils/apiError';
import { formatDateTime, formatPrice, pluralize } from '../../utils/format';
import { routes } from '../../utils/routes';

const money = (value: number) => formatPrice(value, true);
const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { dateStyle: 'medium' });

function Panel({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const id = `order-${title.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 bg-layer p-4 md:p-6">
      <h2 id={id} className="text-heading text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Label / value rows (<dl>), e.g. a payment's details. */
function Details({ rows }: Readonly<{ rows: [string, ReactNode][] }>) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-body">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-fg-secondary">{label}</dt>
          <dd className="break-words text-fg">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Items({ order }: Readonly<{ order: AdminOrderDetail }>) {
  return (
    <Panel title="Items">
      <p className="text-label text-fg-secondary">
        Title, writer, cover and price as they were when the order was placed.
      </p>
      <ul className="flex flex-col divide-y divide-line">
        {order.items.map((item) => (
          <li key={item.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
            <BookCover
              book={{
                slug: item.bookSlug ?? item.id,
                title: item.title,
                coverFrontUrl: item.coverUrl ?? '',
                author: { name: item.authorName },
              }}
              className="w-14 shrink-0"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1 text-body">
              <p className="font-semibold text-fg">
                {item.bookSlug ? (
                  <TextLink to={routes.book(item.bookSlug)} className="text-fg">
                    {item.title}
                  </TextLink>
                ) : (
                  item.title
                )}
              </p>
              <p className="text-fg-secondary">
                by {item.authorName} · {item.formatName}
              </p>
              <p className="text-fg-secondary">
                {money(item.unitPrice)} × {item.quantity}
                {item.estimatedDeliveryDate &&
                  ` · delivery by ${formatDate(item.estimatedDeliveryDate)}`}
              </p>
            </div>
            <p className="shrink-0 text-body font-semibold text-fg">{money(item.lineTotal)}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function PriceBreakdown({ order }: Readonly<{ order: AdminOrderDetail }>) {
  const p = order.pricing;
  const rows: [string, string][] = [
    [`Subtotal (${pluralize(p.itemCount, 'item')})`, money(p.subtotal)],
    [`Tax (${p.taxRatePercent}%)`, money(p.taxAmount)],
    ['Delivery', p.deliveryCharge > 0 ? money(p.deliveryCharge) : 'Free'],
  ];
  if (p.couponCode) rows.push([`Coupon ${p.couponCode}`, `−${money(p.discountAmount)}`]);
  if (p.pointsRedeemed > 0) {
    rows.push([`Gift points (${p.pointsRedeemed})`, `−${money(p.pointsValue)}`]);
  }
  return (
    <Panel title="Price breakdown">
      <dl className="flex flex-col gap-2 text-body">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-fg-secondary">{label}</dt>
            <dd className="text-fg">{value}</dd>
          </div>
        ))}
        <div className="mt-2 flex justify-between gap-4 border-t border-line pt-3 text-heading-sm font-semibold">
          <dt className="text-fg">Grand total</dt>
          <dd className="text-fg">{money(p.totalAmount)}</dd>
        </div>
      </dl>
      {p.pointsToEarn > 0 && (
        <p className="text-label text-fg-secondary">
          Earns {pluralize(p.pointsToEarn, 'gift point')} once paid.
        </p>
      )}
    </Panel>
  );
}

function Timeline({ order }: Readonly<{ order: AdminOrderDetail }>) {
  return (
    <Panel title="Status timeline">
      <ol className="flex flex-col">
        {order.timeline.map((e, i) => (
          <li key={`${e.type}-${e.at}`} className="relative flex gap-4 pb-5 last:pb-0">
            {i < order.timeline.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute top-4 bottom-0 left-[5px] w-px bg-line"
              />
            )}
            <span
              aria-hidden="true"
              className={`mt-1 h-3 w-3 shrink-0 rounded-full ${badgeDotClass[orderEventTone[e.type]]}`}
            />
            <div className="flex flex-col gap-1 text-body">
              <p className="font-semibold text-fg">{orderEventLabel[e.type]}</p>
              <p className="text-label text-fg-secondary">
                <time dateTime={e.at}>{formatDateTime(e.at)}</time>
              </p>
              {e.note && <p className="text-fg-secondary">{e.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Customer({ order }: Readonly<{ order: AdminOrderDetail }>) {
  const c = order.customer;
  return (
    <Panel title="Customer">
      {c ? (
        <Details
          rows={[
            ['Name', [c.firstName, c.lastName].filter(Boolean).join(' ')],
            [
              'E-mail',
              <a key="mail" href={`mailto:${c.email}`} className="text-link underline">
                {c.email}
              </a>,
            ],
            ['Phone', c.phone ? `${c.phoneCode ?? ''} ${c.phone}`.trim() : 'Not given'],
          ]}
        />
      ) : (
        <p className="text-body text-fg-secondary">The customer account no longer exists.</p>
      )}
    </Panel>
  );
}

function DeliveryAddress({ order }: Readonly<{ order: AdminOrderDetail }>) {
  const a = order.shippingAddress;
  return (
    <Panel title="Delivery address">
      <address className="flex flex-col gap-1 text-body text-fg not-italic">
        <span className="font-semibold">{[a.firstName, a.lastName].filter(Boolean).join(' ')}</span>
        <span>{a.line1}</span>
        {a.line2 && <span>{a.line2}</span>}
        <span>
          {a.city}, {a.state} {a.pin}
        </span>
        <span>{a.country}</span>
        <span className="text-fg-secondary">
          {a.phoneCode} {a.phone} · {a.email}
        </span>
      </address>
      <p className="text-label text-fg-secondary">As entered at checkout.</p>
    </Panel>
  );
}

function Payments({ order }: Readonly<{ order: AdminOrderDetail }>) {
  return (
    <Panel title="Payments">
      {order.payments.length === 0 ? (
        <p className="text-body text-fg-secondary">No payment yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {order.payments.map((p) => {
            const rows: [string, ReactNode][] = [['Amount', money(p.amount)]];
            if (p.cardLast4) rows.push(['Card', `${p.cardBrand ?? 'Card'} ending ${p.cardLast4}`]);
            if (p.upiId) rows.push(['UPI ID', p.upiId]);
            if (p.paidAt)
              rows.push([p.method === 'skipped' ? 'Confirmed' : 'Paid', formatDateTime(p.paidAt)]);
            if (p.failureReason) rows.push(['Reason', p.failureReason]);
            if (p.refundedAt) {
              rows.push([
                'Refunded',
                `${p.refundAmount === null ? '' : `${money(p.refundAmount)}, `}${formatDateTime(p.refundedAt)}`,
              ]);
            }
            return (
              <li key={p.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body font-semibold text-fg">
                    {paymentMethodLabel[p.method]}
                  </span>
                  {p.method === 'skipped' ? (
                    <StatusBadge label="No money taken" />
                  ) : (
                    <StatusBadge
                      label={paymentStatusLabel[p.status]}
                      tone={paymentStatusTone[p.status]}
                    />
                  )}
                </div>
                <Details rows={rows} />
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function Shipments({ order }: Readonly<{ order: AdminOrderDetail }>) {
  return (
    <Panel title="Shipments">
      {order.shipments.length === 0 ? (
        <p className="text-body text-fg-secondary">
          {order.confirmedAt
            ? 'Nothing to ship: this order has only eBooks, delivered at confirmation.'
            : 'No shipment yet.'}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {order.shipments.map((s) => {
            const rows: [string, ReactNode][] = [
              ['Carrier', s.carrier ?? 'Not set'],
              ['Tracking number', s.trackingNumber ?? 'Not set'],
            ];
            if (s.estimatedDeliveryDate)
              rows.push(['Expected by', formatDate(s.estimatedDeliveryDate)]);
            if (s.packedAt) rows.push(['Packed', formatDateTime(s.packedAt)]);
            if (s.shippedAt) rows.push(['Shipped', formatDateTime(s.shippedAt)]);
            if (s.outForDeliveryAt)
              rows.push(['Out for delivery', formatDateTime(s.outForDeliveryAt)]);
            if (s.deliveredAt) rows.push(['Delivered', formatDateTime(s.deliveredAt)]);
            return (
              <li key={s.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body font-semibold text-fg">
                    {s.direction === 'return' ? 'Return' : 'Delivery'}
                  </span>
                  <StatusBadge
                    label={shipmentStatusLabel[s.status]}
                    tone={shipmentStatusTone[s.status]}
                  />
                </div>
                <Details rows={rows} />
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/**
 * Admin order detail (T-11.3, FR-ADM-04): customer, delivery address, items as bought,
 * price breakdown, payments, shipments and the status timeline. The header offers the
 * shipment's next fulfilment step only (T-11.4, FR-ADM-05, BR-09) and, until the order
 * ships, Cancel order with a reason (T-11.5, FR-ADM-06, BR-08).
 */
export function AdminOrderPage() {
  const { orderId = '' } = useParams();
  const location = useLocation();
  const listSearch = (location.state as { listSearch?: string } | null)?.listSearch ?? '';
  const backTo = `${routes.adminSection('orders')}${listSearch}`;
  const { data, error, refetch } = useQuery(ADMIN_ORDER_QUERY, {
    variables: { id: orderId },
    fetchPolicy: 'cache-and-network',
  });

  const backLink = (
    <Link
      to={backTo}
      className="inline-flex items-center gap-1 self-start text-body text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
    >
      <ChevronLeftIcon size={16} />
      All orders
    </Link>
  );

  // A malformed ID is answered with BAD_USER_INPUT: the same as "no such order" here.
  const notFound = data?.adminOrder === null || apiErrorCode(error) === 'BAD_USER_INPUT';
  if (notFound) {
    return (
      <div className="flex flex-col gap-4">
        {backLink}
        <h1 className="text-heading-lg font-light text-fg">We couldn’t find that order.</h1>
        <p className="text-body text-fg-secondary">
          It may have been typed wrongly. Search for it in the order list.
        </p>
      </div>
    );
  }
  if (!data?.adminOrder) {
    return (
      <div className="flex flex-col gap-4">
        {backLink}
        <QueryFallback label="the order" error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const order = toAdminOrderDetail(data.adminOrder);
  const delivery = order.shipments.find((s) => s.direction === 'forward');
  return (
    <div className="flex flex-col gap-6">
      {backLink}
      <AdminPageHeader
        title={`Order ${order.orderNumber}`}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <OrderStatusBadge status={order.status} />
            <span>
              Placed <time dateTime={order.placedAt}>{formatDateTime(order.placedAt)}</time>
            </span>
            {order.cancelledAt && (
              <span>
                Cancelled{' '}
                <time dateTime={order.cancelledAt}>{formatDateTime(order.cancelledAt)}</time>
                {order.cancelledBy === 'store' ? ' by the store' : ' by the customer'}
                {order.cancelReason && `: “${order.cancelReason}”`}
              </span>
            )}
          </span>
        }
        actions={
          <>
            {delivery && (
              <ShipmentStepButton
                order={order}
                shipment={delivery}
                onStale={() => void refetch()}
              />
            )}
            <AdminCancelOrderButton order={order} onStale={() => void refetch()} />
          </>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Items order={order} />
          <PriceBreakdown order={order} />
          <Timeline order={order} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Customer order={order} />
          <DeliveryAddress order={order} />
          <Payments order={order} />
          <Shipments order={order} />
        </div>
      </div>
    </div>
  );
}
