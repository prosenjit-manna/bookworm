// Price estimate for a guest cart (kept in the browser). Logged-in users get the
// server's pricing (`cart.pricing`, BR-03); coupons and gift points need a login (BR-04).

import type { CartLine, PriceSummary, StoreConfig } from '../types';

/** The store settings the estimate needs (from the `storeConfig` query). */
export type PricingConfig = Pick<StoreConfig, 'taxRatePercent' | 'delivery' | 'giftPoints'>;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** subtotal + tax + delivery, with the same rates and thresholds as the API (T-3.6). */
export const estimateGuestPricing = (lines: CartLine[], config: PricingConfig): PriceSummary => {
  const { taxRatePercent, delivery, giftPoints } = config;
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
  const subtotal = round2(lines.reduce((sum, l) => sum + l.book.price * l.quantity, 0));
  const taxAmount = round2((subtotal * taxRatePercent) / 100);
  const deliveryCharge = subtotal === 0 || subtotal > delivery.freeAbove ? 0 : delivery.charge;
  const totalAmount = round2(subtotal + taxAmount + deliveryCharge);

  return {
    itemCount,
    subtotal,
    taxRatePercent,
    taxAmount,
    deliveryCharge,
    couponCode: null,
    discountAmount: 0,
    pointsRedeemed: 0,
    pointsValue: 0,
    totalAmount,
    pointsToEarn: Math.floor(totalAmount / giftPoints.earnPer),
  };
};
