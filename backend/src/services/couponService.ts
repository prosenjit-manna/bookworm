// Coupons (T-5.12, FR-ORD-08). A coupon can be used when it is active, today is inside
// its validity dates, it is under its overall usage limit, the user has used it fewer than
// perUserLimit times (in paid orders) and the cart subtotal reaches minOrderAmount.
// Failures give COUPON_INVALID with a message the checkout can show as is (same messages as
// the frontend mock). usedCount goes up when an order using the coupon is confirmed.

import { QueryTypes, type Transaction } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type { Coupon } from '../models/Coupon.js';
import { models } from '../models/index.js';
import { SOLD_STATUSES } from './bookService.js';
import { fromPaise, toPaise } from './pricingService.js';

const invalid = (message: string) => appError('COUPON_INVALID', message);

/** Codes are stored upper-case; users may type them in any case. */
export const normaliseCode = (code: string) => code.trim().toUpperCase();

async function timesUsedBy(userId: string, couponId: string, transaction?: Transaction) {
  const [row] = await sequelize.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM orders
      WHERE user_id = :userId AND coupon_id = :couponId AND status IN (:soldStatuses)`,
    {
      replacements: { userId, couponId, soldStatuses: SOLD_STATUSES },
      type: QueryTypes.SELECT,
      transaction,
    },
  );
  return row.count;
}

/** Throws COUPON_INVALID when the coupon cannot be used by this user now. */
async function assertUsable(coupon: Coupon | null, userId: string, transaction?: Transaction) {
  if (!coupon?.isActive) throw invalid('This coupon code is not valid.');
  const now = new Date();
  if (coupon.validFrom > now) throw invalid('This coupon is not valid yet.');
  if (coupon.validTo && coupon.validTo < now) throw invalid('This coupon has expired.');
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit)
    throw invalid('This coupon is no longer available.');
  if ((await timesUsedBy(userId, coupon.id, transaction)) >= coupon.perUserLimit)
    throw invalid('You have already used this coupon.');
  return coupon;
}

/** For validateCoupon / applyCoupon: every rule, including the minimum order. */
export async function checkCoupon(code: string, userId: string, subtotal: string) {
  const coupon = await models.Coupon.findOne({ where: { code: normaliseCode(code) } });
  await assertUsable(coupon, userId);
  if (toPaise(subtotal) < toPaise(coupon!.minOrderAmount))
    throw invalid(`Add items worth ₹${Number(coupon!.minOrderAmount)} or more to use this coupon.`);
  return coupon!;
}

/**
 * The cart's coupon if it can still be used, else null (no error): a coupon that expired
 * or ran out after it was applied simply stops giving a discount. The minimum order is
 * checked by calculatePricing.
 */
export async function usableCartCoupon(
  couponId: string | null,
  userId: string,
  transaction?: Transaction,
): Promise<Coupon | null> {
  if (!couponId) return null;
  const coupon = await models.Coupon.findByPk(couponId, { transaction });
  try {
    return await assertUsable(coupon, userId, transaction);
  } catch {
    return null;
  }
}

/**
 * Counts one use when an order is confirmed. Fails with COUPON_INVALID if the overall or the
 * per-user limit was reached meanwhile (e.g. two unpaid orders with the same coupon). The
 * UPDATE locks the coupon row first, so parallel confirmations are counted one at a time.
 */
export async function recordCouponUse(couponId: string, userId: string, transaction: Transaction) {
  const [, affected] = await sequelize.query(
    `UPDATE coupons SET used_count = used_count + 1, updated_at = now()
      WHERE id = :couponId AND (usage_limit IS NULL OR used_count < usage_limit)`,
    { replacements: { couponId }, type: QueryTypes.UPDATE, transaction },
  );
  if (!affected) throw invalid('This coupon is no longer available.');
  const coupon = await models.Coupon.findByPk(couponId, { transaction });
  if ((await timesUsedBy(userId, couponId, transaction)) >= coupon!.perUserLimit)
    throw invalid('You have already used this coupon.');
}

/** Public view for the Coupon GraphQL type. */
export const couponView = (c: Coupon) => ({
  code: c.code,
  description: c.description,
  discountType: c.discountType,
  discountValue: c.discountValue,
  minOrderAmount: fromPaise(toPaise(c.minOrderAmount)),
});
