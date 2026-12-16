import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import {
  ADMIN_UPDATE_SHIPMENT_MUTATION,
  type AdminOrderDetail,
  type ShipmentStatus,
} from '../../graphql/operations/adminOrders';
import { useToast } from '../../hooks/useToast';
import { apiErrorCode, apiErrorDetail, apiErrorMessage } from '../../utils/apiError';
import { Button } from '../ui/Button';
import { ArrowRightIcon } from '../ui/icons';
import { ConfirmDialog } from './ConfirmDialog';
import { TextInput } from './FormFields';
import { shipmentStepAction } from './orderLabels';

type AdminShipment = AdminOrderDetail['shipments'][number];

interface ShipmentStepButtonProps {
  order: Pick<AdminOrderDetail, 'orderNumber' | 'status'>;
  shipment: AdminShipment;
  /** Reloads the order, e.g. after someone else moved the shipment first. */
  onStale: () => void;
}

/** Orders whose shipment can still move (same rule as the API). */
const FULFILLABLE = ['confirmed', 'shipped'];

/**
 * The one fulfilment button for a delivery shipment (T-11.4, FR-ADM-05, BR-09): it offers
 * only the step the API accepts next (`nextStatus`), asks first, and for "shipped" asks
 * for the carrier and tracking number. Nothing shows when there is no next step.
 */
export function ShipmentStepButton({
  order,
  shipment,
  onStale,
}: Readonly<ShipmentStepButtonProps>) {
  const { showToast } = useToast();
  // The step the dialog was opened for; it stays while the dialog is open, even if the
  // order reloads underneath (e.g. after "someone else already shipped it").
  const [step, setStep] = useState<ShipmentStatus | null>(null);
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [update, { loading }] = useMutation(ADMIN_UPDATE_SHIPMENT_MUTATION);

  const offered =
    shipment.direction === 'forward' && FULFILLABLE.includes(order.status)
      ? shipment.nextStatus
      : null;
  const next = step ?? offered;
  const action = next ? shipmentStepAction[next] : undefined;
  if (!next || !action) return null;
  const asksTracking = next === 'shipped';

  const start = () => {
    setCarrier(shipment.carrier ?? '');
    setTracking(shipment.trackingNumber ?? '');
    setFieldErrors({});
    setError(undefined);
    setStep(next);
  };

  const confirm = async () => {
    if (asksTracking) {
      const missing: Record<string, string> = {};
      if (!carrier.trim()) missing.carrier = 'Enter the carrier';
      if (!tracking.trim()) missing.trackingNumber = 'Enter the tracking number';
      setFieldErrors(missing);
      if (Object.keys(missing).length) return;
    }
    setError(undefined);
    try {
      await update({
        variables: {
          shipmentId: shipment.id,
          status: next.toUpperCase(),
          ...(asksTracking && { carrier: carrier.trim(), trackingNumber: tracking.trim() }),
        },
      });
      setStep(null);
      showToast({ message: `Order ${order.orderNumber} marked as ${action.done}.` });
    } catch (e) {
      const code = apiErrorCode(e);
      if (code === 'BAD_USER_INPUT') {
        setFieldErrors((apiErrorDetail(e, 'fieldErrors') as Record<string, string>) ?? {});
        return;
      }
      // Someone else moved it first (or the order was cancelled): show why and reload.
      setError(apiErrorMessage(e, 'The shipment could not be updated. Please try again.'));
      if (code === 'ORDER_STATUS_INVALID') onStale();
    }
  };

  return (
    <>
      {offered && (
        <Button icon={<ArrowRightIcon size={16} />} onClick={start}>
          {shipmentStepAction[offered]?.button}
        </Button>
      )}
      <ConfirmDialog
        open={step !== null}
        noValidate
        title={`${action.button}?`}
        message={
          <>
            <span className="block font-semibold text-fg">Order {order.orderNumber}</span>
            {action.explain}
          </>
        }
        confirmLabel={action.button}
        busy={loading}
        error={error}
        onConfirm={() => void confirm()}
        onCancel={() => setStep(null)}
      >
        {asksTracking && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Carrier"
              required
              maxLength={100}
              autoComplete="off"
              value={carrier}
              error={fieldErrors.carrier}
              onChange={(e) => setCarrier(e.target.value)}
              placeholder="e.g. BlueDart"
            />
            <TextInput
              label="Tracking number"
              required
              maxLength={100}
              autoComplete="off"
              value={tracking}
              error={fieldErrors.trackingNumber}
              onChange={(e) => setTracking(e.target.value)}
            />
          </div>
        )}
      </ConfirmDialog>
    </>
  );
}
