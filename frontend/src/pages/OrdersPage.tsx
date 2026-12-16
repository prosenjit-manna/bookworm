import { useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { OrderCard } from '../components/orders/OrderCard';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { QueryFallback } from '../components/ui/QueryFallback';
import { CART_QUERY } from '../graphql/operations/cart';
import {
  BUY_AGAIN_MUTATION,
  CANCEL_ORDER_MUTATION,
  evictOrderLists,
  ORDERS_QUERY,
  toOrder,
} from '../graphql/operations/orders';
import type { Order } from '../types';
import { apiErrorMessage } from '../utils/apiError';
import { formatPrice } from '../utils/format';
import { routes } from '../utils/routes';

/** Refresh the "time left to cancel" countdown once a minute. */
function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * My Orders: order history with Buy It Again and Cancel (within the cancel window).
 * FR-ORD-03..06, BR-01
 */
export function OrdersPage() {
  const { data, error, refetch } = useQuery(ORDERS_QUERY);
  const [buyAgain] = useMutation(BUY_AGAIN_MUTATION, { refetchQueries: [CART_QUERY] });
  const [cancelOrder] = useMutation(CANCEL_ORDER_MUTATION, { update: evictOrderLists });
  const navigate = useNavigate();
  const now = useNow();
  const [toCancel, setToCancel] = useState<Order | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (order: Order, action: () => Promise<unknown>, failure: string) => {
    setBusyId(order.id);
    setMessage(null);
    try {
      await action();
      return true;
    } catch (err) {
      setMessage(apiErrorMessage(err, failure));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  // Buy It Again puts the same books back in the cart and opens checkout. FR-ORD-04
  const onBuyAgain = async (order: Order) => {
    const done = await run(
      order,
      () => buyAgain({ variables: { orderId: order.id }, awaitRefetchQueries: true }),
      'The books could not be added to your cart.',
    );
    if (done) void navigate(routes.checkout);
  };

  const onCancel = (order: Order) => {
    setToCancel(null);
    void run(
      order,
      () => cancelOrder({ variables: { orderId: order.id } }),
      'The order could not be cancelled.',
    );
  };

  const orders = data?.orders.items.map(toOrder);

  let content;
  if (!orders) {
    content = <QueryFallback label="your orders" error={error} onRetry={() => void refetch()} />;
  } else if (orders.length === 0) {
    content = (
      <EmptyState
        message="You haven’t placed any orders yet."
        actionLabel="Browse books"
        actionTo={routes.home}
      />
    );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        {orders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            now={now}
            busy={busyId === order.id}
            onBuyAgain={(o) => void onBuyAgain(o)}
            onCancel={setToCancel}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-content flex-col gap-6 px-4 py-6 lg:px-6">
      <Breadcrumb items={[{ label: 'Home', to: routes.home }, { label: 'My Orders' }]} />
      <h1 className="text-heading text-fg">My Orders</h1>
      <p role="alert" className="text-body text-error empty:hidden">
        {message}
      </p>
      {content}

      <Modal
        open={toCancel !== null}
        onClose={() => setToCancel(null)}
        title="Cancel this order?"
        actions={
          <>
            <Button variant="secondary" className="flex-1" onClick={() => setToCancel(null)}>
              Keep order
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => toCancel && onCancel(toCancel)}
            >
              Cancel order
            </Button>
          </>
        }
      >
        {toCancel && (
          <>
            Order {toCancel.orderNumber} will be cancelled and{' '}
            {formatPrice(toCancel.pricing.totalAmount, true)} refunded to your original payment
            method.
          </>
        )}
      </Modal>
    </div>
  );
}
