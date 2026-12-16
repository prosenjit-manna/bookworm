import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { IllustratedBackdrop } from '../components/layout/IllustratedBackdrop';
import { Button } from '../components/ui/Button';
import { PaymentIcon } from '../components/ui/icons';
import { QueryFallback } from '../components/ui/QueryFallback';
import { ORDER_QUERY, toOrder } from '../graphql/operations/orders';
import { usePayOrder } from '../hooks/usePayOrder';
import { useStoreConfig } from '../hooks/useStoreConfig';
import { apiErrorMessage } from '../utils/apiError';
import { isPayable } from '../utils/orders';
import { formatPrice } from '../utils/format';
import { routes } from '../utils/routes';

/**
 * "Complete Payment" modal (wireframe: payment-screen.png) with the Payable Amount (FR-PAY-01).
 * No gateway yet (PayPal / Razorpay are optional, FR-PAY-04). With storeConfig.skipPayment
 * (T-5.21) Pay Now confirms the order and opens the confirmation; otherwise it stays disabled
 * and the order waits in My Orders as "Awaiting payment".
 */
export function PaymentPage() {
  const { orderId = '' } = useParams();
  const { data, error, refetch } = useQuery(ORDER_QUERY, { variables: { id: orderId } });
  const navigate = useNavigate();
  const { skipPayment } = useStoreConfig();
  const [payOrder, { loading: paying }] = usePayOrder();
  const [payError, setPayError] = useState<string | null>(null);

  if (!data) {
    return (
      <IllustratedBackdrop>
        <QueryFallback label="your order" error={error} onRetry={() => void refetch()} />
      </IllustratedBackdrop>
    );
  }
  if (!data.order) return <Navigate to={routes.checkout} replace />;
  const order = toOrder(data.order);
  if (!isPayable(order)) return <Navigate to={routes.confirmation(order.id)} replace />;

  const pay = async () => {
    try {
      await payOrder({ variables: { orderId: order.id } });
      void navigate(routes.confirmation(order.id));
    } catch (err) {
      setPayError(apiErrorMessage(err, 'The order could not be completed.'));
    }
  };

  return (
    <IllustratedBackdrop>
      <section aria-labelledby="payment-heading" className="mx-auto max-w-2xl bg-layer shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <h1 id="payment-heading" className="text-heading text-fg">
            Complete Payment
          </h1>
          <p className="text-heading font-semibold text-fg">
            Payable Amount: {formatPrice(order.pricing.totalAmount, true)}
          </p>
        </div>

        <div className="flex flex-col gap-6 p-4">
          <p role="status" className="text-body text-fg">
            {skipPayment
              ? 'Online payment is skipped for now: Pay Now completes your order.'
              : 'Online payment is not available yet. PayPal and Razorpay are coming soon.'}
          </p>
          <p className="text-body text-fg-secondary">
            Your order {order.orderNumber} is saved and waiting for payment. You can find it in My
            Orders.
          </p>
          {payError && (
            <p role="alert" className="text-body text-error">
              {payError}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-4">
            <Button variant="secondary" onClick={() => void navigate(routes.orders)}>
              Go to My Orders
            </Button>
            <Button
              disabled={!skipPayment || paying}
              onClick={() => void pay()}
              icon={<PaymentIcon size={16} />}
              className="w-40"
            >
              Pay Now
            </Button>
          </div>
        </div>
      </section>
    </IllustratedBackdrop>
  );
}
