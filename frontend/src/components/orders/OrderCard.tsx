import { Link } from 'react-router';
import type { Order } from '../../types';
import { formatDateTime, formatPrice, formatTimeLeft, pluralize } from '../../utils/format';
import {
  canCancel,
  deliveryStatusLabel,
  orderStatusLabel as statusLabel,
  trackingText,
} from '../../utils/orders';
import { routes } from '../../utils/routes';
import { BookCover } from '../book/BookCover';
import { Button } from '../ui/Button';

interface OrderCardProps {
  order: Order;
  /** Current time, passed in so the countdown refreshes with the page clock. */
  now: Date;
  onBuyAgain: (order: Order) => void;
  onCancel: (order: Order) => void;
  /** An action on this order is running: its buttons are disabled. */
  busy?: boolean;
}

/** Why Cancel is unavailable, shown next to the disabled button. FR-ORD-06, BR-01 */
function cancelHint(order: Order, now: Date): string {
  if (canCancel(order, now)) {
    const left = new Date(order.cancellableUntil!).getTime() - now.getTime();
    return formatTimeLeft(left);
  }
  if (order.status === 'cancelled') return 'Order cancelled';
  if (order.status === 'pending_payment' || order.status === 'payment_failed')
    return 'Not paid yet';
  if (order.status === 'confirmed') return 'Cancel window closed';
  return `Already ${statusLabel[order.status].toLowerCase()}`;
}

const formatDay = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Where the parcel is: step, carrier and tracking number, expected or delivered date. */
function DeliveryLine({ order }: Readonly<{ order: Order }>) {
  const d = order.delivery;
  if (!d || d.status === 'cancelled' || order.status === 'cancelled') return null;
  const tracking = trackingText(d);
  let when: string | null = null;
  if (d.deliveredAt) when = ` on ${formatDateTime(d.deliveredAt)}`;
  else if (d.estimatedDeliveryDate) when = `, expected by ${formatDay(d.estimatedDeliveryDate)}`;
  return (
    <p className="text-body text-fg-secondary">
      Delivery: <span className="text-fg">{deliveryStatusLabel[d.status]}</span>
      {when}
      {tracking && (
        <>
          {' · '}
          <span className="text-fg">{tracking}</span>
        </>
      )}
    </p>
  );
}

/** When and why the order was cancelled, and by whom (the store or the customer). T-11.5 */
function CancelledLine({ order }: Readonly<{ order: Order }>) {
  if (order.status !== 'cancelled' || !order.cancelledAt) return null;
  const by = order.cancelledBy === 'store' ? 'by the store' : 'by you';
  return (
    <p className="text-body text-fg-secondary">
      Cancelled {by} on{' '}
      <time dateTime={order.cancelledAt} className="text-fg">
        {formatDateTime(order.cancelledAt)}
      </time>
      {order.cancelReason && (
        <>
          {'. Reason: '}
          <span className="text-fg">{order.cancelReason}</span>
        </>
      )}
    </p>
  );
}

/**
 * One order on My Orders: number, date, status, delivery and tracking (FR-ADM-05), items,
 * total, Buy It Again and Cancel.
 */
export function OrderCard({
  order,
  now,
  onBuyAgain,
  onCancel,
  busy = false,
}: Readonly<OrderCardProps>) {
  const cancellable = canCancel(order, now);
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);
  const hintId = `cancel-hint-${order.id}`;

  return (
    <article aria-labelledby={`order-${order.id}`} className="flex flex-col gap-4 bg-layer p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 id={`order-${order.id}`} className="text-heading-sm text-fg">
            Order {order.orderNumber}
          </h2>
          <p className="text-label text-fg-secondary">
            Placed {formatDateTime(order.placedAt)} · {pluralize(itemCount, 'item')} ·{' '}
            {formatPrice(order.pricing.totalAmount, true)}
          </p>
        </div>
        <span className="border border-line-strong px-2 py-1 text-label text-fg">
          {statusLabel[order.status]}
        </span>
      </header>

      <DeliveryLine order={order} />
      <CancelledLine order={order} />

      <ul className="flex flex-wrap gap-4">
        {order.items.map((item) => {
          // Title, author and cover were copied at checkout; the book may have left the catalogue.
          const cover = (
            <BookCover
              book={{
                slug: item.book?.slug ?? item.id,
                title: item.title,
                coverFrontUrl: item.coverUrl ?? '',
                author: { name: item.authorName },
              }}
              className="w-16"
            />
          );
          return (
            <li key={item.id} className="flex w-64 gap-3">
              {item.book ? (
                <Link to={routes.book(item.book.slug)} aria-hidden="true" tabIndex={-1}>
                  {cover}
                </Link>
              ) : (
                cover
              )}
              <div className="flex min-w-0 flex-col gap-1">
                {item.book ? (
                  <Link
                    to={routes.book(item.book.slug)}
                    className="text-body text-fg hover:underline"
                  >
                    {item.title}
                  </Link>
                ) : (
                  <span className="text-body text-fg">{item.title}</span>
                )}
                <span className="text-label text-fg-secondary">
                  {item.quantity} × {formatPrice(item.unitPrice)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-4">
        <Button disabled={busy} onClick={() => onBuyAgain(order)}>
          Buy It Again
        </Button>
        <Button
          variant="danger"
          disabled={!cancellable || busy}
          aria-describedby={hintId}
          onClick={() => onCancel(order)}
        >
          Cancel order
        </Button>
        <span id={hintId} className="text-label text-fg-secondary">
          {cancelHint(order, now)}
        </span>
      </div>
    </article>
  );
}
