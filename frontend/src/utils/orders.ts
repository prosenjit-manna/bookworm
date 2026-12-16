// Order rules shared by the order pages.

import type { Order, OrderDelivery, OrderStatus, ShipmentStatus } from '../types';

/** Order status as shown to people (My Orders, Admin Console). */
export const orderStatusLabel: Record<OrderStatus, string> = {
  pending_payment: 'Awaiting payment',
  payment_failed: 'Payment failed',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
  refunded: 'Refunded',
};

/** Delivery step as the customer sees it on My Orders (FR-ADM-05). */
export const deliveryStatusLabel: Record<ShipmentStatus, string> = {
  pending: 'Being prepared',
  packed: 'Packed',
  shipped: 'On its way',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Carrier and tracking number, e.g. "BlueDart, tracking number BD100000001", or null. */
export const trackingText = (d: OrderDelivery) =>
  d.trackingNumber
    ? `${d.carrier ? `${d.carrier}, ` : ''}tracking number ${d.trackingNumber}`
    : null;

/** Cancel is allowed only for confirmed orders inside the cancel window. FR-ORD-06, BR-01 */
export const canCancel = (order: Order, now = new Date()) =>
  order.status === 'confirmed' &&
  order.cancellableUntil !== null &&
  now < new Date(order.cancellableUntil);

/** Orders that can still be paid (same rule as the API's PAYABLE_STATUSES). FR-PAY-04 */
export const isPayable = (order: Order) =>
  order.status === 'pending_payment' || order.status === 'payment_failed';
