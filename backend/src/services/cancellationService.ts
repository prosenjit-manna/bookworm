// Cancel (T-5.15, FR-ORD-06, FR-CNF-04, BR-01), refund (T-5.16, FR-PAY-06, BR-08) and
// return (T-5.18, FR-ORD-07, FR-SHP-03; only with features.returns).
//
// Cancel
// - Unpaid orders (PENDING_PAYMENT, PAYMENT_FAILED) can always be cancelled: nothing was
//   taken or charged, so the order is only marked CANCELLED.
// - A CONFIRMED order can be cancelled while now < cancellableUntil (confirmation + the cancel
//   window from config, stored on the order so a config change does not move old deadlines).
//   Later, or once shipped, delivered, cancelled or returned: CANCEL_WINDOW_EXPIRED.
// - Cancelling a paid order undoes the purchase in one transaction (see `undoPurchase`)
//   and cancels the forward shipment if it has not left yet (pending or packed).
// - Once the admin marks the shipment shipped the order is SHIPPED and cannot be cancelled
//   (BR-09, T-11.4).
//
// Admin cancel (T-11.5, FR-ADM-06): an admin can cancel any order that has not shipped
// (unpaid or CONFIRMED, also after the customer's window), with a reason. Same undo.
// Both record who cancelled (`cancelledByUserId`).
//
// Return (P2): a DELIVERED order with printed books can be returned. It is undone the same
// way, gets a pending RETURN shipment and the status RETURNED. Stock is put back when the
// return is requested (the mock has no warehouse step that receives the parcel).
//
// Undoing a purchase (BR-08):
// - stock back for printed books, copies sold down
// - the coupon use is given back (it can be used again)
// - redeemed points come back, earned points are taken back (only as many as the user
//   still has, so a cancel never fails on points); each move is a REVERSAL ledger entry
// - every captured payment is marked refunded in full (the gateway call comes with PayPal / Razorpay)

import { QueryTypes, type Transaction } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type { OrderStatus } from '../models/enums.js';
import type { Order } from '../models/Order.js';
import { models } from '../models/index.js';
import { pointsBalance } from './cartService.js';
import { addDays, storeToday } from './deliveryService.js';
import { movePoints, PAYABLE_STATUSES } from './orderService.js';
import { refundOrderPayments } from './paymentService.js';

/** The user's order, locked for the rest of the transaction; NOT_FOUND for anyone else's. */
async function lockOwnOrder(userId: string, orderId: string, transaction: Transaction) {
  const order = await models.Order.findOne({
    where: { id: orderId, userId },
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
  if (!order) throw appError('NOT_FOUND', 'Order not found.');
  return order;
}

/** Puts stock, coupon, points and money back. Returns whether the order had printed books. */
async function undoPurchase(order: Order, what: string, transaction: Transaction) {
  const items = await models.OrderItem.findAll({
    where: { orderId: order.id },
    order: [['bookId', 'ASC']],
    transaction,
  });
  let hasPrinted = false;
  for (const item of items) {
    if (!item.bookId) {
      hasPrinted = true;
      continue;
    }
    const [row] = await sequelize.query<{ isDigital: boolean }>(
      `UPDATE books b
          SET stock_qty = CASE WHEN f.is_digital THEN b.stock_qty ELSE b.stock_qty + :quantity END,
              copies_sold = GREATEST(b.copies_sold - :quantity, 0),
              updated_at = now()
         FROM book_formats f
        WHERE f.id = b.format_id AND b.id = :bookId
        RETURNING f.is_digital AS "isDigital"`,
      {
        replacements: { bookId: item.bookId, quantity: item.quantity },
        type: QueryTypes.SELECT,
        transaction,
      },
    );
    hasPrinted ||= !row || !row.isDigital;
  }

  if (order.couponId)
    await sequelize.query(
      `UPDATE coupons SET used_count = GREATEST(used_count - 1, 0), updated_at = now()
        WHERE id = :couponId`,
      { replacements: { couponId: order.couponId }, transaction },
    );

  if (order.pointsRedeemed > 0)
    await movePoints(
      order.userId,
      order,
      'reversal',
      order.pointsRedeemed,
      `Points returned: order ${order.orderNumber} ${what}`,
      transaction,
    );
  const takeBack = Math.min(order.pointsEarned, await pointsBalance(order.userId, transaction));
  if (takeBack > 0)
    await movePoints(
      order.userId,
      order,
      'reversal',
      -takeBack,
      `Reward taken back: order ${order.orderNumber} ${what}`,
      transaction,
    );

  await refundOrderPayments(order.id, transaction);
  return hasPrinted;
}

/**
 * Cancels a locked order (shared by the customer and the admin cancel). A paid (CONFIRMED)
 * order is undone in full (BR-08) and its shipment cancelled if it has not left yet;
 * an unpaid order is only marked cancelled. The caller checks who may cancel what.
 */
async function cancelLockedOrder(
  order: Order,
  cancelledByUserId: string,
  reason: string | null,
  transaction: Transaction,
) {
  if (order.status === 'confirmed') {
    await undoPurchase(order, 'cancelled', transaction);
    await models.Shipment.update(
      { status: 'cancelled' },
      {
        where: { orderId: order.id, direction: 'forward', status: ['pending', 'packed'] },
        transaction,
      },
    );
  }
  return order.update(
    { status: 'cancelled', cancelledAt: new Date(), cancelReason: reason, cancelledByUserId },
    { transaction },
  );
}

/** Cancels the user's own order (see the rules at the top). FR-ORD-06, BR-01, BR-08 */
export function cancelOrder(userId: string, orderId: string, reason: string | null) {
  return sequelize.transaction(async (transaction) => {
    const order = await lockOwnOrder(userId, orderId, transaction);
    if (order.status === 'confirmed') {
      if (!order.cancellableUntil || new Date() >= order.cancellableUntil)
        throw appError(
          'CANCEL_WINDOW_EXPIRED',
          `Orders can only be cancelled within ${storeConfig.order.cancelWindowHours} hours of purchase.`,
        );
    } else if (!PAYABLE_STATUSES.includes(order.status)) {
      throw appError(
        'CANCEL_WINDOW_EXPIRED',
        order.status === 'cancelled'
          ? 'This order is already cancelled.'
          : 'This order can no longer be cancelled.',
      );
    }
    return cancelLockedOrder(order, userId, reason, transaction);
  });
}

/** Orders an admin may cancel: anything that has not shipped (BR-09). */
export const ADMIN_CANCELLABLE: readonly OrderStatus[] = [...PAYABLE_STATUSES, 'confirmed'];

/**
 * Admin cancel (T-11.5, FR-ADM-06, BR-08): any order that has not shipped, also after the
 * customer's cancel window, with a required reason. Same undo as the customer cancel
 * (refund, stock, coupon, gift points). Shipped, delivered or already closed orders:
 * ORDER_STATUS_INVALID. Returns the order's id.
 */
export function adminCancelOrder(adminId: string, orderId: string, reason: string) {
  return sequelize.transaction(async (transaction) => {
    const order = await models.Order.findByPk(orderId, {
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!order) throw appError('NOT_FOUND', 'Order not found.');
    if (!ADMIN_CANCELLABLE.includes(order.status))
      throw appError(
        'ORDER_STATUS_INVALID',
        order.status === 'cancelled'
          ? `Order ${order.orderNumber} is already cancelled.`
          : `Order ${order.orderNumber} is ${order.status.replace('_', ' ')} and can no longer be cancelled.`,
      );
    await cancelLockedOrder(order, adminId, reason, transaction);
    return order.id;
  });
}

/** Returns a delivered order (P2, features.returns). FR-ORD-07, FR-SHP-03, BR-08 */
export function requestReturn(userId: string, orderId: string, reason: string) {
  if (!storeConfig.features.returns)
    throw appError('FEATURE_DISABLED', 'Returns are not available in this store.');
  return sequelize.transaction(async (transaction) => {
    const order = await lockOwnOrder(userId, orderId, transaction);
    if (order.status !== 'delivered')
      throw appError('BAD_USER_INPUT', 'Only delivered orders can be returned.');
    const [{ printed }] = await sequelize.query<{ printed: number }>(
      `SELECT COUNT(*)::int AS printed FROM order_items oi
         LEFT JOIN books b ON b.id = oi.book_id
         LEFT JOIN book_formats f ON f.id = b.format_id
        WHERE oi.order_id = :orderId AND NOT COALESCE(f.is_digital, false)`,
      { replacements: { orderId: order.id }, type: QueryTypes.SELECT, transaction },
    );
    if (printed === 0) throw appError('BAD_USER_INPUT', 'eBooks cannot be returned.');
    await undoPurchase(order, 'returned', transaction);
    await models.Shipment.create(
      {
        orderId: order.id,
        direction: 'return',
        status: 'pending',
        estimatedDeliveryDate: addDays(storeToday(), storeConfig.delivery.estimateDays),
      },
      { transaction },
    );
    return order.update({ status: 'returned', cancelReason: reason }, { transaction });
  });
}
