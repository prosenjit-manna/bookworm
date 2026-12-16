// Orders (T-5.13, FR-ORD-01..05, FR-CNF-01..02), payment (not available yet: PayPal and
// Razorpay are planned), cancel and refund (T-5.15, T-5.16) and returns (T-5.18). Rules: services/orderService.ts, paymentService.ts,
// cancellationService.ts. Every root field is @auth.

import { cached, type GraphQLContext } from '../graphql/context.js';
import { requireUser } from '../graphql/guards.js';
import {
  cancelOrderArgs,
  checkoutArgs,
  orderArgs,
  orderIdArgs,
  ordersArgs,
  paymentArgs,
  returnOrderArgs,
  validate,
} from '../graphql/validation.js';
import type { Order } from '../models/Order.js';
import type { OrderItem } from '../models/OrderItem.js';
import type { Payment } from '../models/Payment.js';
import type { Shipment } from '../models/Shipment.js';
import type { User } from '../models/User.js';
import { cancelledBy, orderTimeline } from '../services/adminOrderService.js';
import { nextShipmentStatus } from '../services/fulfilmentService.js';
import { uploadUrl } from '../utils/uploads.js';
import { models } from '../models/index.js';
import { loadBooks } from '../services/bookService.js';
import { cancelOrder, requestReturn } from '../services/cancellationService.js';
import { cartView } from '../services/cartService.js';
import { isBookVisible } from '../services/entitlementService.js';
import { buyAgain, checkout, getOrder, listOrders } from '../services/orderService.js';
import { payOrder } from '../services/paymentService.js';

/** Associations loaded with the order, or fetched when missing (e.g. right after checkout). */
const itemsOf = (o: Order) =>
  (o.get('items') as OrderItem[] | undefined) ??
  models.OrderItem.findAll({
    where: { orderId: o.id },
    order: [
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
  });

const paymentsOf = (o: Order) =>
  (o.get('payments') as Payment[] | undefined) ??
  models.Payment.findAll({ where: { orderId: o.id }, order: [['createdAt', 'ASC']] });

const shipmentsOf = (o: Order) =>
  (o.get('shipments') as Shipment[] | undefined) ??
  models.Shipment.findAll({ where: { orderId: o.id }, order: [['createdAt', 'ASC']] });

export const orderResolvers = {
  Query: {
    orders: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { status, page } = validate(ordersArgs, args);
      return listOrders(requireUser(ctx).id, status, page);
    },
    order: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { id } = validate(orderArgs, args);
      return getOrder(requireUser(ctx).id, id);
    },
  },
  Mutation: {
    checkout: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { input } = validate(checkoutArgs, args);
      return checkout(ctx.roleCode, requireUser(ctx).id, input);
    },
    buyAgain: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { orderId } = validate(orderIdArgs, args);
      const user = requireUser(ctx);
      await buyAgain(ctx.roleCode, user.id, orderId);
      return cartView(ctx.roleCode, user.id);
    },
    /** Skip mode (T-5.21) confirms at once; otherwise FEATURE_DISABLED until a gateway is added. */
    payOrder: (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { input } = validate(paymentArgs, args);
      return payOrder(requireUser(ctx).id, input.orderId);
    },
    cancelOrder: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { orderId, reason } = validate(cancelOrderArgs, args);
      const user = requireUser(ctx);
      await cancelOrder(user.id, orderId, reason);
      return getOrder(user.id, orderId);
    },
    requestReturn: async (_: unknown, args: unknown, ctx: GraphQLContext) => {
      const { orderId, reason } = validate(returnOrderArgs, args);
      const user = requireUser(ctx);
      await requestReturn(user.id, orderId, reason);
      return getOrder(user.id, orderId);
    },
  },
  Order: {
    items: itemsOf,
    /** Amounts copied at checkout (BR-03); pointsToEarn is what the order earns once paid. */
    pricing: async (o: Order) => ({
      itemCount: (await itemsOf(o)).reduce((n, i) => n + i.quantity, 0),
      subtotal: o.subtotal,
      taxRatePercent: o.taxRate,
      taxAmount: o.taxAmount,
      deliveryCharge: o.deliveryCharge,
      couponCode: o.couponCode,
      discountAmount: o.discountAmount,
      pointsRedeemed: o.pointsRedeemed,
      pointsValue: o.pointsValue,
      totalAmount: o.totalAmount,
      pointsToEarn: o.pointsEarned,
    }),
    payments: paymentsOf,
    shipments: shipmentsOf,
    /** Admin only (schema @auth). Loaded with admin lists; fetched for a single order. */
    customer: (o: Order) => (o.get('user') as User | undefined) ?? models.User.findByPk(o.userId),
    timeline: async (o: Order) => orderTimeline(o, await paymentsOf(o), await shipmentsOf(o)),
    /** STORE when someone other than the customer (an admin) cancelled. T-11.5 */
    cancelledBy: (o: Order) => cancelledBy(o),
    canCancel: (o: Order) =>
      o.status === 'confirmed' &&
      o.cancellableUntil != null &&
      Date.now() < o.cancellableUntil.getTime(),
  },
  Shipment: {
    nextStatus: (s: Shipment) => nextShipmentStatus(s),
  },
  OrderItem: {
    coverUrl: (item: OrderItem) => uploadUrl(item.coverUrl),
    /** Null when the book was removed or is no longer in the user's catalogue. */
    book: async (item: OrderItem, _: unknown, ctx: GraphQLContext) => {
      if (!item.bookId || !(await isBookVisible(ctx, item.bookId))) return null;
      const [book] = await cached(ctx, `bookFull:${item.bookId}`, () => loadBooks([item.bookId!]));
      return book ?? null;
    },
  },
};
