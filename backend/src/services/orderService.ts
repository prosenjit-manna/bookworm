// Orders (T-5.13, FR-ORD-01..05, FR-CHK-01, FR-CNF-01).
//
// Life cycle
// 1. checkout: the cart becomes a PENDING_PAYMENT order. Prices, the delivery address, the
//    Grand Total (pricing service, BR-03) and each item's delivery date are copied onto the
//    order, so later price or address changes never alter it. Stock is checked but not taken
//    yet, and the cart is left as it is, so an unpaid order does not empty the cart.
// 2. confirmOrder (for the payment step once PayPal / Razorpay are added), in one transaction:
//    take stock and count copies sold, count the coupon use, spend the redeemed gift points,
//    add the points earned, set CONFIRMED with the cancel deadline (BR-01), create the
//    delivery shipment when the order has printed books, and remove the bought books from
//    the cart. If stock, coupon or points ran out meanwhile, nothing is changed.
// 3. orders / order: the user's own orders, newest first; buyAgain re-adds the books.
//
// Order numbers are BW-YYYYMMDD-NNNN (date in the store time zone, NNNN counts up per day),
// handed out under a transaction-level advisory lock so two checkouts never get the same one.

import { type Includeable, QueryTypes, type Transaction, type WhereOptions } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import type { RoleCode } from '../graphql/context.js';
import { appError } from '../graphql/errors.js';
import type { Order, ShippingAddressSnapshot } from '../models/Order.js';
import type { GiftPointTransactionType, OrderStatus } from '../models/enums.js';
import { models } from '../models/index.js';
import { createAddress, ownAddress, type AddressData } from './addressService.js';
import { toPage, type PageArgs } from './bookService.js';
import {
  cartPricing,
  cartView,
  isDigital,
  mergeGuestCart,
  pointsBalance,
  withLockedCart,
} from './cartService.js';
import { recordCouponUse } from './couponService.js';
import { estimatedDeliveryDate, storeToday } from './deliveryService.js';
import { fromPaise, toPaise } from './pricingService.js';

/** Statuses payOrder may confirm from. */
export const PAYABLE_STATUSES: readonly OrderStatus[] = ['pending_payment', 'payment_failed'];

const HOUR_MS = 60 * 60 * 1000;

export interface CheckoutData {
  addressId?: string;
  address?: AddressData;
  saveAddress: boolean;
}

const snapshot = (a: Omit<AddressData, 'isDefault'> | ShippingAddressSnapshot) => ({
  firstName: a.firstName,
  lastName: a.lastName ?? null,
  email: a.email,
  phoneCode: a.phoneCode,
  phone: a.phone,
  line1: a.line1,
  line2: a.line2 ?? null,
  city: a.city,
  state: a.state,
  pin: a.pin,
  country: a.country,
});

/** Next free BW-YYYYMMDD-NNNN for today (store time zone). Call inside a transaction. */
async function nextOrderNumber(transaction: Transaction): Promise<string> {
  await sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('bookworm.order_number'))`, {
    transaction,
  });
  const prefix = `BW-${storeToday().replaceAll('-', '')}-`;
  const [last] = await sequelize.query<{ orderNumber: string }>(
    `SELECT order_number AS "orderNumber" FROM orders
      WHERE order_number LIKE :pattern ORDER BY order_number DESC LIMIT 1`,
    { replacements: { pattern: `${prefix}%` }, type: QueryTypes.SELECT, transaction },
  );
  const next = last ? Number(last.orderNumber.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}

/** Creates a PENDING_PAYMENT order from the cart. FR-ORD-01, FR-CHK-01, FR-CHK-04 */
export function checkout(roleCode: RoleCode, userId: string, data: CheckoutData): Promise<Order> {
  return sequelize.transaction((transaction) =>
    // The cart lock keeps the cart (and its coupon and points) unchanged until the order exists.
    withLockedCart(
      userId,
      async () => {
        const view = await cartView(roleCode, userId);
        if (view.items.length === 0) throw appError('CART_EMPTY', 'Your cart is empty.');
        for (const { book, quantity } of view.items) {
          if (isDigital(book) || quantity <= book.stockQty) continue;
          throw appError(
            'OUT_OF_STOCK',
            book.stockQty > 0
              ? `Only ${book.stockQty} left of "${book.title}". Please update your cart.`
              : `"${book.title}" is out of stock. Please remove it from your cart.`,
            { bookId: book.id, available: Math.max(book.stockQty, 0) },
          );
        }

        let address: ShippingAddressSnapshot;
        if (data.addressId) address = snapshot(await ownAddress(userId, data.addressId));
        else {
          address = snapshot(data.address!);
          if (data.saveAddress) await createAddress(userId, data.address!, transaction);
        }

        const pricing = await cartPricing(view, userId);
        const order = await models.Order.create(
          {
            orderNumber: await nextOrderNumber(transaction),
            userId,
            status: 'pending_payment',
            shippingAddress: address,
            subtotal: pricing.subtotal,
            taxRate: pricing.taxRatePercent,
            taxAmount: pricing.taxAmount,
            deliveryCharge: pricing.deliveryCharge,
            couponId: pricing.couponCode ? view.cart.couponId : null,
            couponCode: pricing.couponCode,
            discountAmount: pricing.discountAmount,
            pointsRedeemed: pricing.pointsRedeemed,
            pointsValue: pricing.pointsValue,
            totalAmount: pricing.totalAmount,
            pointsEarned: pricing.pointsToEarn,
            placedAt: new Date(),
          },
          { transaction },
        );
        await models.OrderItem.bulkCreate(
          view.items.map(({ book, quantity, lineTotal }) => ({
            orderId: order.id,
            bookId: book.id,
            title: book.title,
            authorName: (book.get('author') as { name?: string } | undefined)?.name ?? '',
            formatName: (book.get('format') as { name?: string } | undefined)?.name ?? '',
            coverUrl: book.coverFrontUrl,
            unitPrice: fromPaise(toPaise(book.price)),
            quantity,
            lineTotal,
            estimatedDeliveryDate: estimatedDeliveryDate(isDigital(book)),
          })),
          { transaction },
        );
        return order;
      },
      transaction,
    ),
  );
}

/** Takes stock and counts copies sold; returns whether the book needs shipping. */
async function takeStock(bookId: string, quantity: number, transaction: Transaction) {
  const rows = await sequelize.query<{ isDigital: boolean }>(
    `UPDATE books b
        SET stock_qty = CASE WHEN f.is_digital THEN b.stock_qty ELSE b.stock_qty - :quantity END,
            copies_sold = b.copies_sold + :quantity,
            updated_at = now()
       FROM book_formats f
      WHERE f.id = b.format_id AND b.id = :bookId AND (f.is_digital OR b.stock_qty >= :quantity)
      RETURNING f.is_digital AS "isDigital"`,
    { replacements: { bookId, quantity }, type: QueryTypes.SELECT, transaction },
  );
  return rows[0];
}

/**
 * Adds (or with a negative amount, spends) gift points and writes the ledger entry.
 * POINTS_LIMIT_EXCEEDED when the balance would go below 0.
 */
export async function movePoints(
  userId: string,
  order: Order,
  type: GiftPointTransactionType,
  points: number,
  note: string,
  transaction: Transaction,
) {
  const [wallet] = await models.Wallet.findOrCreate({ where: { userId }, transaction });
  const [row] = await sequelize.query<{ pointsBalance: number }>(
    `UPDATE wallets SET points_balance = points_balance + :points, updated_at = now()
      WHERE id = :walletId AND points_balance + :points >= 0
      RETURNING points_balance AS "pointsBalance"`,
    { replacements: { walletId: wallet.id, points }, type: QueryTypes.SELECT, transaction },
  );
  if (!row)
    throw appError(
      'POINTS_LIMIT_EXCEEDED',
      'You no longer have enough gift points for this order. Please check out again.',
      { maxPoints: await pointsBalance(userId, transaction) },
    );
  await models.GiftPointTransaction.create(
    { walletId: wallet.id, orderId: order.id, type, points, balanceAfter: row.pointsBalance, note },
    { transaction },
  );
}

/**
 * Confirms a paid order (FR-ORD-05). Pass `outer` to run inside the payment's transaction,
 * so a failure here also undoes the payment record. Errors: NOT_FOUND, ORDER_NOT_PAYABLE,
 * OUT_OF_STOCK, COUPON_INVALID, POINTS_LIMIT_EXCEEDED.
 */
export async function confirmOrder(orderId: string, outer?: Transaction): Promise<Order> {
  const run = async (transaction: Transaction) => {
    const order = await models.Order.findByPk(orderId, {
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!order) throw appError('NOT_FOUND', 'Order not found.');
    if (!PAYABLE_STATUSES.includes(order.status))
      throw appError('ORDER_NOT_PAYABLE', `Order ${order.orderNumber} cannot be paid now.`);

    const items = await models.OrderItem.findAll({
      where: { orderId },
      order: [['bookId', 'ASC']], // same lock order in every transaction
      transaction,
    });
    let needsShipping = false;
    for (const item of items) {
      if (!item.bookId) {
        needsShipping = true; // book deleted since checkout: treat as printed
        continue;
      }
      const taken = await takeStock(item.bookId, item.quantity, transaction);
      if (!taken)
        throw appError(
          'OUT_OF_STOCK',
          `"${item.title}" sold out before your payment went through.`,
          {
            bookId: item.bookId,
          },
        );
      needsShipping ||= !taken.isDigital;
    }

    if (order.couponId) await recordCouponUse(order.couponId, order.userId, transaction);
    if (order.pointsRedeemed > 0)
      await movePoints(
        order.userId,
        order,
        'redeem',
        -order.pointsRedeemed,
        `Used on order ${order.orderNumber}`,
        transaction,
      );
    if (order.pointsEarned > 0)
      await movePoints(
        order.userId,
        order,
        'earn',
        order.pointsEarned,
        'Order reward',
        transaction,
      );

    // Orders with only eBooks have nothing to ship: delivered at once (BR-09), so they
    // have no cancel window either.
    const now = new Date();
    await order.update(
      needsShipping
        ? {
            status: 'confirmed',
            confirmedAt: now,
            cancellableUntil: new Date(
              now.getTime() + storeConfig.order.cancelWindowHours * HOUR_MS,
            ),
          }
        : { status: 'delivered', confirmedAt: now, cancellableUntil: null },
      { transaction },
    );

    if (needsShipping) {
      const dates = items
        .map((i) => i.estimatedDeliveryDate)
        .filter((d): d is string => Boolean(d))
        .sort();
      await models.Shipment.create(
        { orderId, direction: 'forward', status: 'pending', estimatedDeliveryDate: dates.at(-1) },
        { transaction },
      );
    }

    // Take the bought books out of the cart; drop the coupon and points that were used.
    await withLockedCart(
      order.userId,
      async (cart, t) => {
        const lines = await models.CartItem.findAll({ where: { cartId: cart.id }, transaction: t });
        for (const item of items) {
          const line = lines.find((l) => l.bookId === item.bookId);
          if (!line) continue;
          if (line.quantity > item.quantity)
            await line.update({ quantity: line.quantity - item.quantity }, { transaction: t });
          else await line.destroy({ transaction: t });
        }
        await cart.update(
          {
            couponId: order.couponId && cart.couponId === order.couponId ? null : cart.couponId,
            pointsToRedeem: order.pointsRedeemed > 0 ? 0 : cart.pointsToRedeem,
          },
          { transaction: t },
        );
      },
      transaction,
    );
    return order;
  };
  return outer ? run(outer) : sequelize.transaction(run);
}

/** Items, payments and shipments in one query each (not one per order). */
export const orderParts = (): Includeable[] => [
  {
    model: models.OrderItem,
    as: 'items',
    separate: true,
    order: [
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
  },
  { model: models.Payment, as: 'payments', separate: true, order: [['createdAt', 'ASC']] },
  { model: models.Shipment, as: 'shipments', separate: true, order: [['createdAt', 'ASC']] },
];

/** My Orders, newest first, optionally one status only. FR-ORD-03 */
export async function listOrders(userId: string, status: OrderStatus | undefined, page: PageArgs) {
  const where: WhereOptions<Order> = status ? { userId, status } : { userId };
  const { rows, count } = await models.Order.findAndCountAll({
    where,
    order: [
      ['placedAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: page.pageSize,
    offset: (page.page - 1) * page.pageSize,
    include: orderParts(),
    distinct: true,
  });
  return toPage(rows, page, count);
}

/** One of the user's orders, or null (also for someone else's order). */
export function getOrder(userId: string, id: string) {
  return models.Order.findOne({ where: { id, userId }, include: orderParts() });
}

/**
 * Buy It Again (FR-ORD-04): adds the order's books to the cart. Like the guest-cart merge,
 * quantities are capped at what can be bought, and books that are hidden, removed or sold
 * out are skipped, so the action never fails part-way.
 */
export async function buyAgain(roleCode: RoleCode, userId: string, orderId: string) {
  const order = await models.Order.findOne({ where: { id: orderId, userId }, attributes: ['id'] });
  if (!order) throw appError('NOT_FOUND', 'Order not found.');
  const items = await models.OrderItem.findAll({
    where: { orderId },
    attributes: ['bookId', 'quantity'],
  });
  await mergeGuestCart(
    roleCode,
    userId,
    items.flatMap((i) => (i.bookId ? [{ bookId: i.bookId, quantity: i.quantity }] : [])),
  );
}
