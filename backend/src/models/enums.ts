// Fixed value lists stored as PostgreSQL ENUM types (docs/data-model.md §1).
// Keep in step with the migrations and the GraphQL enums (upper-case there).

export const ORDER_STATUSES = [
  'pending_payment',
  'payment_failed',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** How a stored payment was made. The selectable methods come with PayPal / Razorpay (planned). */
/** `skipped`: order confirmed without a gateway (store config payment.skipPayment, T-5.21). */
export const PAYMENT_METHODS = ['credit_card', 'debit_card', 'upi', 'paypal', 'skipped'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['initiated', 'succeeded', 'failed', 'refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SHIPMENT_DIRECTIONS = ['forward', 'return'] as const;
export type ShipmentDirection = (typeof SHIPMENT_DIRECTIONS)[number];

export const SHIPMENT_STATUSES = [
  'pending',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const DISCOUNT_TYPES = ['flat', 'percent'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** `adjustment`: added or removed by an admin, with the reason in the note (T-11.15). */
export const GIFT_POINT_TRANSACTION_TYPES = ['earn', 'redeem', 'reversal', 'adjustment'] as const;
export type GiftPointTransactionType = (typeof GIFT_POINT_TRANSACTION_TYPES)[number];

export const POLICY_TYPES = ['cancellation', 'returns', 'shipping', 'privacy', 'terms'] as const;
export type PolicyType = (typeof POLICY_TYPES)[number];
