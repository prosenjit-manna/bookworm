// Pricing (T-5.12): the Grand Total panel (FR-CHK-03) and the BR-03 formula
//   totalAmount = subtotal + tax + delivery − coupon discount − gift-point value
// Every rate and threshold comes from store config (T-4.9); `calculatePricing` takes them as
// an argument so it can be tested with any values. Same rules as the frontend's mock
// (frontend/src/utils/pricing.ts), so the numbers do not change when it switches to the API:
//   subtotal  Σ unit price × quantity
//   tax       subtotal × tax.ratePercent (on the subtotal, before any discount)
//   delivery  0 when the subtotal is 0 or above delivery.freeAbove, else delivery.charge
//   discount  coupon, only when subtotal ≥ its minOrderAmount:
//               flat     min(value, subtotal)
//               percent  subtotal × value %, at most maxDiscount
//   points    at most the balance and maxRedeemPercent of (subtotal + tax + delivery − discount),
//             in whole points; value = points × pointValue
//   total     never below 0; pointsToEarn = floor(total / earnPer)
// All maths is done in whole paise, so there are no floating-point rounding errors.

import { storeConfig } from '../config/storeConfig.js';
import type { DiscountType } from '../models/enums.js';

export interface PricingRules {
  taxRatePercent: number;
  delivery: { freeAbove: number; charge: number };
  giftPoints: { earnPer: number; pointValue: number; maxRedeemPercent: number };
}

export const storeRules = (): PricingRules => ({
  taxRatePercent: storeConfig.tax.ratePercent,
  delivery: storeConfig.delivery,
  giftPoints: storeConfig.giftPoints,
});

export interface PricingLine {
  unitPrice: string | number;
  quantity: number;
}

export interface PricingCoupon {
  code: string;
  discountType: DiscountType;
  discountValue: string | number;
  maxDiscount?: string | number | null;
  minOrderAmount?: string | number | null;
}

export interface PricingInput {
  lines: readonly PricingLine[];
  /** A coupon that passed its checks (active, dates, usage limits); null for none. */
  coupon?: PricingCoupon | null;
  /** Points the user asked to use (cart.pointsToRedeem). */
  pointsRequested?: number;
  pointsBalance?: number;
}

/** The PriceSummary GraphQL type, plus the points cap for error messages. */
export interface PriceSummary {
  itemCount: number;
  subtotal: string;
  taxRatePercent: string;
  taxAmount: string;
  deliveryCharge: string;
  couponCode: string | null;
  discountAmount: string;
  pointsRedeemed: number;
  pointsValue: string;
  totalAmount: string;
  pointsToEarn: number;
  /** Most points this order could use (balance and percentage cap). Not in the schema. */
  maxPointsRedeemable: number;
}

/** Rupees (number or "149.00") to whole paise. */
export const toPaise = (rupees: string | number) => Math.round(Number(rupees) * 100);
/** Whole paise to a 2-decimal rupee string. */
export const fromPaise = (paise: number) => (paise / 100).toFixed(2);

function couponDiscountPaise(coupon: PricingCoupon | null | undefined, subtotal: number) {
  if (!coupon || subtotal <= 0 || subtotal < toPaise(coupon.minOrderAmount ?? 0)) return 0;
  if (coupon.discountType === 'flat') return Math.min(toPaise(coupon.discountValue), subtotal);
  const percent = Math.round((subtotal * Number(coupon.discountValue)) / 100);
  return coupon.maxDiscount == null ? percent : Math.min(percent, toPaise(coupon.maxDiscount));
}

export function calculatePricing(input: PricingInput, rules = storeRules()): PriceSummary {
  const { taxRatePercent, delivery, giftPoints } = rules;
  let itemCount = 0;
  let subtotal = 0;
  for (const line of input.lines) {
    itemCount += line.quantity;
    subtotal += toPaise(line.unitPrice) * line.quantity;
  }
  const taxAmount = Math.round((subtotal * taxRatePercent) / 100);
  const deliveryCharge =
    subtotal === 0 || subtotal > toPaise(delivery.freeAbove) ? 0 : toPaise(delivery.charge);
  const discountAmount = couponDiscountPaise(input.coupon, subtotal);
  const due = subtotal + taxAmount + deliveryCharge - discountAmount;

  const pointValue = toPaise(giftPoints.pointValue);
  const capPoints = Math.floor((due * giftPoints.maxRedeemPercent) / 100 / pointValue);
  const maxPointsRedeemable = Math.max(0, Math.min(input.pointsBalance ?? 0, capPoints));
  const pointsRedeemed = Math.max(0, Math.min(input.pointsRequested ?? 0, maxPointsRedeemable));
  const pointsValue = pointsRedeemed * pointValue;
  const totalAmount = Math.max(0, due - pointsValue);

  return {
    itemCount,
    subtotal: fromPaise(subtotal),
    taxRatePercent: taxRatePercent.toFixed(2),
    taxAmount: fromPaise(taxAmount),
    deliveryCharge: fromPaise(deliveryCharge),
    couponCode: input.coupon && discountAmount > 0 ? input.coupon.code : null,
    discountAmount: fromPaise(discountAmount),
    pointsRedeemed,
    pointsValue: fromPaise(pointsValue),
    totalAmount: fromPaise(totalAmount),
    pointsToEarn: Math.floor(totalAmount / toPaise(giftPoints.earnPer)),
    maxPointsRedeemable,
  };
}
