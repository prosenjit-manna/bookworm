// Payments (FR-PAY-04, FR-PAY-05; refunds FR-PAY-06, BR-08).
//
// No payment gateway yet (PayPal / Razorpay are optional, T-5.14 / T-5.20). With store
// config `payment.skipPayment` on (T-5.21), payOrder confirms the order at once with
// `confirmOrder` (services/orderService.ts) and saves a succeeded payment with method
// `skipped` in the same transaction; otherwise it answers FEATURE_DISABLED. A gateway will
// replace the skip step and `refundOrderPayments` will ask it for the refund.
// Card numbers, CVV and expiry dates are never stored (NFR-06).

import type { Transaction } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import { models } from '../models/index.js';
import { confirmOrder, getOrder } from './orderService.js';

/**
 * Pays an order (owner only). Skip mode: confirms it and records a `skipped` payment for the
 * order total. Paying twice fails with ORDER_NOT_PAYABLE, so only one payment is saved.
 */
export async function payOrder(userId: string, orderId: string) {
  if (!storeConfig.payment.skipPayment) {
    throw appError(
      'FEATURE_DISABLED',
      'Online payment is not available yet. PayPal and Razorpay are coming soon.',
    );
  }
  const owned = await models.Order.findOne({ where: { id: orderId, userId }, attributes: ['id'] });
  if (!owned) throw appError('NOT_FOUND', 'Order not found.');

  const payment = await sequelize.transaction(async (transaction) => {
    const order = await confirmOrder(orderId, transaction);
    return models.Payment.create(
      {
        orderId,
        method: 'skipped',
        status: 'succeeded',
        amount: order.totalAmount,
        currency: order.currency,
        paidAt: new Date(),
      },
      { transaction },
    );
  });
  return { success: true, payment, order: await getOrder(userId, orderId), message: null };
}

/**
 * Marks every captured payment of the order as refunded in full (FR-PAY-06, BR-08), in the
 * cancel or return transaction. The gateway refund call is added with PayPal / Razorpay.
 * Returns the ₹ total.
 */
export async function refundOrderPayments(orderId: string, transaction: Transaction) {
  const payments = await models.Payment.findAll({
    where: { orderId, status: 'succeeded' },
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
  let refunded = 0;
  for (const payment of payments) {
    await payment.update(
      { status: 'refunded', refundAmount: payment.amount, refundedAt: new Date() },
      { transaction },
    );
    refunded += Math.round(Number(payment.amount) * 100);
  }
  return (refunded / 100).toFixed(2);
}
