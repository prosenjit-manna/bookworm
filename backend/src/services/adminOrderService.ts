// Admin Console: every customer's orders (T-11.3, FR-ADM-04).
// - adminOrders: filter (status, order date range in the store's time zone, search on the
//   order number or the customer's name, e-mail or phone), sort and page.
// - adminOrder: any order by ID.
// - orderTimeline: the order's history, built from its dates, payments and shipments
//   (there is no separate history table).

import {
  Op,
  fn,
  col,
  where as sqlWhere,
  type Order as SqlOrder,
  type WhereOptions,
} from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import type { AdminOrderSort } from '../graphql/validation.js';
import type { OrderStatus } from '../models/enums.js';
import { models } from '../models/index.js';
import type { Order } from '../models/Order.js';
import type { Payment } from '../models/Payment.js';
import type { Shipment } from '../models/Shipment.js';
import { likeEscape, toPage, type PageArgs } from './bookService.js';
import { orderParts } from './orderService.js';

export interface AdminOrderFilter {
  status?: OrderStatus;
  /** `YYYY-MM-DD`, store time zone, inclusive. */
  from?: string;
  to?: string;
  search?: string;
}

const sortOrder: Record<AdminOrderSort, SqlOrder> = {
  newest: [
    ['placedAt', 'DESC'],
    ['id', 'DESC'],
  ],
  oldest: [
    ['placedAt', 'ASC'],
    ['id', 'ASC'],
  ],
  total_high: [
    ['totalAmount', 'DESC'],
    ['placedAt', 'DESC'],
  ],
  total_low: [
    ['totalAmount', 'ASC'],
    ['placedAt', 'DESC'],
  ],
};

/** The order's date in the store's time zone (the day the shop and the admin see). */
const placedOn = () => fn('date', fn('timezone', storeConfig.timezone, col('Order.placed_at')));

function filterWhere({ status, from, to, search }: AdminOrderFilter): WhereOptions {
  const and: WhereOptions[] = [];
  if (status) and.push({ status });
  if (from) and.push(sqlWhere(placedOn(), Op.gte, from));
  if (to) and.push(sqlWhere(placedOn(), Op.lte, to));
  if (search) {
    const like = { [Op.iLike]: `%${likeEscape(search)}%` };
    and.push({
      [Op.or]: [
        { orderNumber: like },
        { '$user.email$': like },
        { '$user.phone$': like },
        sqlWhere(fn('concat_ws', ' ', col('user.first_name'), col('user.last_name')), like),
      ],
    });
  }
  return { [Op.and]: and };
}

/** Every customer's orders, newest first by default. FR-ADM-04 */
export async function listAdminOrders(
  filter: AdminOrderFilter,
  sort: AdminOrderSort,
  page: PageArgs,
) {
  const { rows, count } = await models.Order.findAndCountAll({
    where: filterWhere(filter),
    include: [{ model: models.User, as: 'user', required: true }, ...orderParts()],
    order: sortOrder[sort],
    limit: page.pageSize,
    offset: (page.page - 1) * page.pageSize,
    distinct: true,
  });
  return toPage(rows, page, count);
}

/** Any order with its customer, items, payments and shipments; null if there is none. */
export function getAdminOrder(id: string) {
  return models.Order.findByPk(id, {
    include: [{ model: models.User, as: 'user' }, ...orderParts()],
  });
}

/** Who cancelled the order: the customer, or the store (an admin). T-11.5 */
export function cancelledBy(order: Order): 'customer' | 'store' | null {
  if (!order.cancelledAt) return null;
  // Rows cancelled before T-11.5 (or by a since-deleted user) count as the customer's.
  return order.cancelledByUserId && order.cancelledByUserId !== order.userId ? 'store' : 'customer';
}

/** Statuses an eBook-only order can have after its delivery at confirmation. */
const DELIVERED_STATUSES: readonly OrderStatus[] = ['delivered', 'returned', 'refunded'];

export type OrderEventType =
  | 'placed'
  | 'payment_failed'
  | 'paid'
  | 'payment_skipped'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'refunded';

export interface OrderEvent {
  type: OrderEventType;
  at: Date;
  note: string | null;
}

const money = (amount: string) => `₹${Number(amount).toFixed(2)}`;
const methodName: Record<Payment['method'], string> = {
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  upi: 'UPI',
  paypal: 'PayPal',
  skipped: 'No payment',
};

/**
 * The order's history, oldest first. Steps saved in the same second (paying and confirming
 * happen in one request, a few milliseconds apart) keep the order a shopper lives them.
 */
export function orderTimeline(
  order: Order,
  payments: Payment[],
  shipments: Shipment[],
): OrderEvent[] {
  const events: OrderEvent[] = [{ type: 'placed', at: order.placedAt, note: null }];

  for (const p of payments) {
    if (p.method === 'skipped' && p.paidAt) {
      events.push({ type: 'payment_skipped', at: p.paidAt, note: 'No money taken' });
    } else if (p.status === 'failed') {
      events.push({ type: 'payment_failed', at: p.createdAt, note: p.failureReason });
    } else if (p.paidAt) {
      const card = p.cardLast4 ? ` ending ${p.cardLast4}` : '';
      events.push({
        type: 'paid',
        at: p.paidAt,
        note: `${methodName[p.method]}${card}, ${money(p.amount)}`,
      });
    }
    // A skipped payment took no money, so cancelling it refunds nothing worth showing.
    if (p.refundedAt && p.method !== 'skipped') {
      events.push({
        type: 'refunded',
        at: p.refundedAt,
        note: p.refundAmount ? money(p.refundAmount) : null,
      });
    }
  }
  if (order.confirmedAt) events.push({ type: 'confirmed', at: order.confirmedAt, note: null });

  for (const s of shipments) {
    if (s.direction === 'return') {
      events.push({ type: 'return_requested', at: s.createdAt, note: order.cancelReason });
      continue;
    }
    if (s.packedAt) events.push({ type: 'packed', at: s.packedAt, note: null });
    if (s.shippedAt) {
      const note = [s.carrier, s.trackingNumber].filter(Boolean).join(' · ') || null;
      events.push({ type: 'shipped', at: s.shippedAt, note });
    }
    if (s.outForDeliveryAt)
      events.push({ type: 'out_for_delivery', at: s.outForDeliveryAt, note: null });
    if (s.deliveredAt) events.push({ type: 'delivered', at: s.deliveredAt, note: null });
  }
  // Only eBooks: delivered at confirmation, without a shipment (BR-09).
  const shipsNothing = !shipments.some((s) => s.direction === 'forward');
  if (shipsNothing && order.confirmedAt && DELIVERED_STATUSES.includes(order.status)) {
    events.push({ type: 'delivered', at: order.confirmedAt, note: 'eBooks only, nothing to ship' });
  }
  if (order.cancelledAt) {
    const who = cancelledBy(order) === 'store' ? 'By the store' : 'By the customer';
    const note = order.cancelReason ? `${who}: ${order.cancelReason}` : who;
    events.push({ type: 'cancelled', at: order.cancelledAt, note });
  }

  const rank = (t: OrderEventType) =>
    [
      'placed',
      'payment_failed',
      'paid',
      'payment_skipped',
      'confirmed',
      'packed',
      'shipped',
      'out_for_delivery',
      'delivered',
      'cancelled',
      'return_requested',
      'refunded',
    ].indexOf(t);
  const second = (d: Date) => Math.floor(d.getTime() / 1000);
  return events.sort((a, b) => second(a.at) - second(b.at) || rank(a.type) - rank(b.type));
}
