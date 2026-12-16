// Admin Console dashboard (T-11.12, FR-ADM-03): the figures on the admin home page.
// Days and months are in the store's time zone (storeConfig.timezone). The counts that a
// card links to (orders today, orders to ship, low stock, new customers) come from the same
// list functions as those lists, so a card and the list it opens always agree.

import { QueryTypes } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { ORDER_STATUSES, type OrderStatus } from '../models/enums.js';
import { models } from '../models/index.js';
import type { Order } from '../models/Order.js';
import { startOfStoreDay, storeDate } from '../utils/storeTime.js';
import { listAdminBooks } from './adminBookService.js';
import { listAdminCustomers } from './adminCustomerService.js';
import { listAdminOrders } from './adminOrderService.js';
import { SOLD_STATUSES, loadBooks } from './bookService.js';
import { orderParts } from './orderService.js';

/** Only the total is needed from a list. */
const ONE = { page: 1, pageSize: 1 };
const LATEST_ORDERS = 5;
const TOP_BOOKS = 5;

export interface BookSales {
  bookId: string;
  title: string;
  copies: number;
  revenue: string;
}

export interface AdminDashboard {
  today: string;
  monthStart: string;
  ordersToday: number;
  revenueThisMonth: string;
  ordersToShip: number;
  lowStockCount: number;
  lowStockThreshold: number;
  newCustomersThisMonth: number;
  ordersByStatus: { status: OrderStatus; count: number }[];
  latestOrders: Order[];
  topBooksThisMonth: BookSales[];
}

/**
 * Revenue: orders confirmed (paid) since the start of the month, whatever happened to them
 * later (shipped, delivered, returned, cancelled), minus the money refunded on them. So a
 * cancelled or returned order counts 0 and the figure only holds money the store keeps.
 */
async function revenueSince(since: Date): Promise<string> {
  const [{ revenue }] = await sequelize.query<{ revenue: string }>(
    `SELECT ROUND(COALESCE(SUM(o.total_amount - COALESCE(r.refunded, 0)), 0), 2)::text AS revenue
       FROM orders o
       LEFT JOIN (SELECT order_id, SUM(refund_amount) AS refunded
                    FROM payments
                   WHERE refund_amount IS NOT NULL
                   GROUP BY order_id) r ON r.order_id = o.id
      WHERE o.confirmed_at IS NOT NULL AND o.confirmed_at >= :since`,
    { replacements: { since }, type: QueryTypes.SELECT },
  );
  return revenue;
}

/** Every status with its count, in the status order of the enum (zeros included). */
async function ordersByStatus() {
  const rows = await sequelize.query<{ status: OrderStatus; count: number }>(
    `SELECT status, COUNT(*)::int AS count FROM orders GROUP BY status`,
    { type: QueryTypes.SELECT },
  );
  const counts = new Map(rows.map((r) => [r.status, r.count]));
  return ORDER_STATUSES.map((status) => ({ status, count: counts.get(status) ?? 0 }));
}

/**
 * Top sellers this month: copies in orders confirmed since the start of the month that are
 * still sold (not cancelled, returned or refunded; the same rule as the shop's Bestsellers
 * this Month). Only books with sales; ties go to the higher revenue, then the title.
 */
async function topBooksSince(since: Date): Promise<BookSales[]> {
  return sequelize.query<BookSales>(
    `SELECT oi.book_id AS "bookId", MAX(oi.title) AS title, SUM(oi.quantity)::int AS copies,
            SUM(oi.line_total)::text AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
      WHERE o.status IN (:sold) AND o.confirmed_at >= :since AND oi.book_id IS NOT NULL
      GROUP BY oi.book_id
      ORDER BY copies DESC, SUM(oi.line_total) DESC, MAX(oi.title) ASC
      LIMIT :limit`,
    { replacements: { since, sold: SOLD_STATUSES, limit: TOP_BOOKS }, type: QueryTypes.SELECT },
  );
}

/** The figures for the dashboard. FR-ADM-03 */
export async function adminDashboard(now = new Date()): Promise<AdminDashboard> {
  const today = storeDate(now);
  const monthStart = `${today.slice(0, 8)}01`;
  const since = startOfStoreDay(monthStart);
  const [
    ordersToday,
    toShip,
    lowStock,
    newCustomers,
    revenueThisMonth,
    byStatus,
    latestOrders,
    topBooks,
  ] = await Promise.all([
    listAdminOrders({ from: today, to: today }, 'newest', ONE),
    listAdminOrders({ status: 'confirmed' }, 'newest', ONE),
    listAdminBooks({ stock: 'low' }, 'stock_low', ONE),
    listAdminCustomers({ role: 'customer', joinedFrom: monthStart }, 'newest', ONE),
    revenueSince(since),
    ordersByStatus(),
    models.Order.findAll({
      include: [{ model: models.User, as: 'user' }, ...orderParts()],
      order: [
        ['placedAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: LATEST_ORDERS,
    }),
    topBooksSince(since),
  ]);
  return {
    today,
    monthStart,
    ordersToday: ordersToday.pageInfo.totalCount,
    revenueThisMonth,
    ordersToShip: toShip.pageInfo.totalCount,
    lowStockCount: lowStock.pageInfo.totalCount,
    lowStockThreshold: storeConfig.inventory.lowStockThreshold,
    newCustomersThisMonth: newCustomers.page.pageInfo.totalCount,
    ordersByStatus: byStatus,
    latestOrders,
    topBooksThisMonth: topBooks,
  };
}

/** Books of the top sellers, any status (one query; a removed book gives null). */
export async function booksOfSales(sales: readonly BookSales[]) {
  const books = await loadBooks(sales.map((s) => s.bookId));
  const byId = new Map(books.map((b) => [b.id, b]));
  return sales.map((s) => byId.get(s.bookId) ?? null);
}
