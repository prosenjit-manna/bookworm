import { useMutation, useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { BookCard } from '../components/book/BookCard';
import { IllustratedBackdrop } from '../components/layout/IllustratedBackdrop';
import { Button } from '../components/ui/Button';
import { CatalogIcon, CheckmarkIcon } from '../components/ui/icons';
import { Modal } from '../components/ui/Modal';
import { QueryFallback } from '../components/ui/QueryFallback';
import {
  CANCEL_ORDER_MUTATION,
  evictOrderLists,
  ORDER_QUERY,
  toOrder,
} from '../graphql/operations/orders';
import { apiErrorMessage } from '../utils/apiError';
import { formatDateTime, formatPrice } from '../utils/format';
import { canCancel, isPayable } from '../utils/orders';
import { routes } from '../utils/routes';

/**
 * Purchase confirmation (wireframe: payment-confirmed.png), with Cancel Order
 * while the 48-hour window is open.
 * FR-CNF-01..04, FR-ORD-06, BR-01
 */
export function ConfirmationPage() {
  const { orderId = '' } = useParams();
  const { data, error, refetch } = useQuery(ORDER_QUERY, { variables: { id: orderId } });
  const [cancelOrder, { loading: cancelling }] = useMutation(CANCEL_ORDER_MUTATION, {
    update: evictOrderLists,
  });
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  if (!data) {
    return (
      <IllustratedBackdrop>
        <QueryFallback label="your order" error={error} onRetry={() => void refetch()} />
      </IllustratedBackdrop>
    );
  }
  if (!data.order) return <Navigate to={routes.home} replace />;
  const order = toOrder(data.order);

  const confirmCancel = async () => {
    setConfirmingCancel(false);
    try {
      await cancelOrder({ variables: { orderId: order.id } });
      setCancelError(null);
    } catch (err) {
      setCancelError(apiErrorMessage(err, 'The order could not be cancelled.'));
    }
  };
  if (isPayable(order)) return <Navigate to={routes.payment(order.id)} replace />;

  const cancelled = order.status === 'cancelled';

  return (
    <IllustratedBackdrop>
      <section
        aria-labelledby="confirm-heading"
        className="mx-auto flex flex-col items-center gap-6 bg-layer p-6 text-center shadow-2xl sm:p-10"
      >
        <span
          className={`flex h-14 w-14 items-center justify-center rounded-full text-background ${cancelled ? 'bg-fg-secondary' : 'bg-success'}`}
          aria-hidden="true"
        >
          <CheckmarkIcon size={32} />
        </span>
        <h1 id="confirm-heading" className="max-w-xs text-body-lg text-fg">
          {cancelled
            ? 'Your order has been cancelled. A full refund is on its way.'
            : 'Your purchase of the following reads is successful'}
        </h1>
        <p className="text-label text-fg-secondary">
          Order {order.orderNumber} · Paid {formatPrice(order.pricing.totalAmount, true)}
        </p>

        <ul className="grid w-full gap-8 text-left md:grid-cols-2">
          {order.items.map((item) => {
            const book = item.book;
            return book ? (
              <li key={item.id}>
                <BookCard book={book} price={item.unitPrice} />
                {item.quantity > 1 && (
                  <p className="mt-2 text-label text-fg-secondary">Quantity: {item.quantity}</p>
                )}
              </li>
            ) : null;
          })}
        </ul>

        <div className="flex flex-col items-center gap-3">
          <Link
            to={routes.home}
            className="inline-flex min-h-12 w-64 items-center justify-between bg-primary px-4 text-body text-fg-on-primary hover:bg-primary-hover"
          >
            Continue your Shopping
            <CatalogIcon size={16} />
          </Link>

          {cancelError && (
            <p role="alert" className="text-label text-error">
              {cancelError}
            </p>
          )}
          {canCancel(order) && (
            <button
              type="button"
              disabled={cancelling}
              onClick={() => setConfirmingCancel(true)}
              className="text-body text-link underline hover:text-link-hover"
            >
              Cancel order (until {formatDateTime(order.cancellableUntil!)})
            </button>
          )}
        </div>
      </section>

      <Modal
        open={confirmingCancel}
        onClose={() => setConfirmingCancel(false)}
        title="Cancel this order?"
        actions={
          <>
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setConfirmingCancel(false)}
            >
              Keep order
            </Button>
            <Button variant="danger" className="flex-1" onClick={() => void confirmCancel()}>
              Cancel order
            </Button>
          </>
        }
      >
        Order {order.orderNumber} will be cancelled and{' '}
        {formatPrice(order.pricing.totalAmount, true)} refunded to your original payment method.
      </Modal>
    </IllustratedBackdrop>
  );
}
