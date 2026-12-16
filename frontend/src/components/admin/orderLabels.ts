// Words and badge colours for payments, shipments and the order timeline in the Admin
// Console (T-11.3, FR-ADM-04; fulfilment steps T-11.4, FR-ADM-05). Order statuses use
// `orderStatusLabel` in utils/orders.ts.

import type {
  AdminPayment,
  OrderEventType,
  PaymentMethod,
  PaymentStatus,
  ShipmentStatus,
} from '../../graphql/operations/adminOrders';
import type { BadgeTone } from './StatusBadge';

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  upi: 'UPI',
  paypal: 'PayPal',
  skipped: 'Payment skipped',
};

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  initiated: 'Started',
  succeeded: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded',
};

export const paymentStatusTone: Record<PaymentStatus, BadgeTone> = {
  initiated: 'warning',
  succeeded: 'success',
  failed: 'danger',
  refunded: 'neutral',
};

/** One line for the order list, e.g. "Paid · UPI", "Not taken (payment skipped)". */
export function paymentSummary(payment: AdminPayment | null): string {
  if (!payment) return 'Not paid';
  if (payment.method === 'skipped') return 'Skipped, no money taken';
  return `${paymentStatusLabel[payment.status]} · ${paymentMethodLabel[payment.method]}`;
}

export const shipmentStatusLabel: Record<ShipmentStatus, string> = {
  pending: 'Not packed yet',
  packed: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const shipmentStatusTone: Record<ShipmentStatus, BadgeTone> = {
  pending: 'warning',
  packed: 'info',
  shipped: 'info',
  out_for_delivery: 'info',
  delivered: 'success',
  cancelled: 'neutral',
};

export const orderEventLabel: Record<OrderEventType, string> = {
  placed: 'Order placed',
  payment_failed: 'Payment failed',
  paid: 'Payment received',
  payment_skipped: 'Payment skipped',
  confirmed: 'Order confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  return_requested: 'Return requested',
  refunded: 'Refunded',
};

export const orderEventTone: Record<OrderEventType, BadgeTone> = {
  placed: 'neutral',
  payment_failed: 'danger',
  paid: 'success',
  payment_skipped: 'neutral',
  confirmed: 'info',
  packed: 'info',
  shipped: 'info',
  out_for_delivery: 'info',
  delivered: 'success',
  cancelled: 'danger',
  return_requested: 'warning',
  refunded: 'neutral',
};

/**
 * The fulfilment button for each next step (BR-09): its label, the dialog text and what
 * the toast says afterwards. Only the shipment's `nextStatus` is ever offered.
 */
export const shipmentStepAction: Partial<
  Record<ShipmentStatus, { button: string; done: string; explain: string }>
> = {
  packed: {
    button: 'Mark as packed',
    done: 'packed',
    explain: 'The order stays Confirmed. The customer can still cancel it until it is shipped.',
  },
  shipped: {
    button: 'Mark as shipped',
    done: 'shipped',
    explain:
      'The order becomes Shipped and the customer can no longer cancel it. My Orders shows the carrier and tracking number.',
  },
  out_for_delivery: {
    button: 'Mark out for delivery',
    done: 'out for delivery',
    explain: 'The order stays Shipped. My Orders shows that the parcel is out for delivery.',
  },
  delivered: {
    button: 'Mark as delivered',
    done: 'delivered',
    explain: 'The order becomes Delivered. This is the last step and cannot be undone.',
  },
};
