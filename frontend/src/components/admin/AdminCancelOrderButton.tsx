import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import {
  ADMIN_CANCEL_ORDER_MUTATION,
  type AdminOrderDetail,
} from '../../graphql/operations/adminOrders';
import { useToast } from '../../hooks/useToast';
import { apiErrorCode, apiErrorDetail, apiErrorMessage } from '../../utils/apiError';
import { formatPrice } from '../../utils/format';
import { Button } from '../ui/Button';
import { CloseIcon } from '../ui/icons';
import { ConfirmDialog } from './ConfirmDialog';
import { TextArea } from './FormFields';

interface AdminCancelOrderButtonProps {
  order: Pick<AdminOrderDetail, 'id' | 'orderNumber' | 'status' | 'pricing' | 'payment'>;
  /** Reloads the order, e.g. after it shipped or was cancelled elsewhere. */
  onStale: () => void;
}

/** Orders the store can still cancel: unpaid, or confirmed and not shipped (same as the API). */
const ADMIN_CANCELLABLE = ['pending_payment', 'payment_failed', 'confirmed'];
const REASON_MAX = 255;

/** What the cancel undoes, in the dialog: refund (unless no money was taken), stock and more. */
function whatHappens(order: AdminCancelOrderButtonProps['order']) {
  if (order.status !== 'confirmed')
    return 'The order is unpaid: nothing was charged or taken from stock, so it is only marked cancelled.';
  const money =
    order.payment?.method === 'skipped'
      ? 'No money was taken (payment skipped), so there is nothing to refund.'
      : `The customer gets a full refund of ${formatPrice(order.pricing.totalAmount, true)}.`;
  return `${money} Stock, the coupon and gift points are put back, and the shipment is stopped.`;
}

/**
 * Cancel order with a reason (T-11.5, FR-ADM-06, BR-08). Offered until the order ships,
 * also after the customer's cancel window. A confirm dialog says what will be undone and
 * asks for the reason, which is stored and shown on the order.
 */
export function AdminCancelOrderButton({ order, onStale }: Readonly<AdminCancelOrderButtonProps>) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [error, setError] = useState<string>();
  const [cancelOrder, { loading }] = useMutation(ADMIN_CANCEL_ORDER_MUTATION);

  const offered = ADMIN_CANCELLABLE.includes(order.status);
  if (!offered && !open) return null;

  const start = () => {
    setReason('');
    setReasonError(undefined);
    setError(undefined);
    setOpen(true);
  };

  const confirm = async () => {
    const text = reason.trim();
    if (!text) {
      setReasonError('Enter a reason');
      return;
    }
    setReasonError(undefined);
    setError(undefined);
    try {
      await cancelOrder({ variables: { orderId: order.id, reason: text } });
      setOpen(false);
      showToast({ message: `Order ${order.orderNumber} cancelled.` });
    } catch (e) {
      const code = apiErrorCode(e);
      if (code === 'BAD_USER_INPUT') {
        const fields = apiErrorDetail(e, 'fieldErrors') as Record<string, string> | undefined;
        if (fields?.reason) {
          setReasonError(fields.reason);
          return;
        }
      }
      // It shipped or was cancelled meanwhile: show why and reload.
      setError(apiErrorMessage(e, 'The order could not be cancelled. Please try again.'));
      if (code === 'ORDER_STATUS_INVALID') onStale();
    }
  };

  return (
    <>
      {offered && (
        <Button variant="danger" icon={<CloseIcon size={16} />} onClick={start}>
          Cancel order
        </Button>
      )}
      <ConfirmDialog
        open={open}
        noValidate
        tone="danger"
        title="Cancel this order?"
        message={
          <>
            <span className="block font-semibold text-fg">Order {order.orderNumber}</span>
            {whatHappens(order)} The customer’s cancel window does not apply here. This cannot be
            undone.
          </>
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        busy={loading}
        error={error}
        onConfirm={() => void confirm()}
        onCancel={() => setOpen(false)}
      >
        <TextArea
          label="Reason"
          required
          rows={3}
          maxLength={REASON_MAX}
          hint="Shown on the order to the customer and in the timeline."
          value={reason}
          error={reasonError}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </>
  );
}
