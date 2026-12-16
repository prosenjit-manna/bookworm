// Admin Console sales report (T-11.18, FR-ADM-18): orders and revenue per day or month for a
// range of whole days in the store's time zone, and the range's bestsellers. Same rules as
// the dashboard (adminDashboardService): an order counts on the day it was paid, whatever
// happened to it later, and the money refunded on it is taken off, so revenue holds only the
// money the store keeps. Every day or month of the range gets a row, also without orders.

import { QueryTypes } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import type { ReportGroup } from '../graphql/validation.js';
import { startOfStoreDay } from '../utils/storeTime.js';
import { SOLD_STATUSES } from './bookService.js';
import type { BookSales } from './adminDashboardService.js';

export interface SalesPeriod {
  start: string;
  orders: number;
  sales: string;
  refunds: string;
  revenue: string;
}

export interface SalesReport {
  from: string;
  to: string;
  groupBy: ReportGroup;
  timezone: string;
  periods: SalesPeriod[];
  totals: Omit<SalesPeriod, 'start'>;
  bestsellers: BookSales[];
}

/** The day after a YYYY-MM-DD day. */
const nextDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

/**
 * One row per day or month: the series runs over calendar days, and the paid orders are
 * bucketed by their paid day in the store's time zone.
 */
async function salesPeriods(
  from: string,
  to: string,
  groupBy: ReportGroup,
  since: Date,
  until: Date,
) {
  const unit = groupBy === 'month' ? 'month' : 'day';
  return sequelize.query<SalesPeriod>(
    `WITH periods AS (
       SELECT p::date AS start
         FROM generate_series(date_trunc('${unit}', CAST(:from AS date)),
                              CAST(:to AS date), INTERVAL '1 ${unit}') AS p
     ),
     paid AS (
       SELECT date_trunc('${unit}', (o.confirmed_at AT TIME ZONE :tz)::date)::date AS start,
              o.total_amount AS sales, COALESCE(r.refunded, 0) AS refunds
         FROM orders o
         LEFT JOIN (SELECT order_id, SUM(refund_amount) AS refunded
                      FROM payments
                     WHERE refund_amount IS NOT NULL
                     GROUP BY order_id) r ON r.order_id = o.id
        WHERE o.confirmed_at >= :since AND o.confirmed_at < :until
     )
     SELECT to_char(p.start, 'YYYY-MM-DD') AS start,
            COUNT(paid.start)::int AS orders,
            ROUND(COALESCE(SUM(paid.sales), 0), 2)::text AS sales,
            ROUND(COALESCE(SUM(paid.refunds), 0), 2)::text AS refunds,
            ROUND(COALESCE(SUM(paid.sales - paid.refunds), 0), 2)::text AS revenue
       FROM periods p
       LEFT JOIN paid ON paid.start = p.start
      GROUP BY p.start
      ORDER BY p.start`,
    {
      replacements: { from, to, tz: storeConfig.timezone, since, until },
      type: QueryTypes.SELECT,
    },
  );
}

/** Copies in the range's paid orders that are still sold; ties: revenue, then title. */
async function bestsellers(since: Date, until: Date, limit: number) {
  return sequelize.query<BookSales>(
    `SELECT oi.book_id AS "bookId", MAX(oi.title) AS title, SUM(oi.quantity)::int AS copies,
            SUM(oi.line_total)::text AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
      WHERE o.status IN (:sold) AND o.confirmed_at >= :since AND o.confirmed_at < :until
        AND oi.book_id IS NOT NULL
      GROUP BY oi.book_id
      ORDER BY copies DESC, SUM(oi.line_total) DESC, MAX(oi.title) ASC
      LIMIT :limit`,
    { replacements: { since, until, sold: SOLD_STATUSES, limit }, type: QueryTypes.SELECT },
  );
}

/** Sums in paise, so the totals equal the rows on screen to the last paisa. */
function totalsOf(periods: readonly SalesPeriod[]) {
  const paise = (v: string) => Math.round(Number(v) * 100);
  const sum = (key: 'sales' | 'refunds' | 'revenue') =>
    (periods.reduce((n, p) => n + paise(p[key]), 0) / 100).toFixed(2);
  return {
    orders: periods.reduce((n, p) => n + p.orders, 0),
    sales: sum('sales'),
    refunds: sum('refunds'),
    revenue: sum('revenue'),
  };
}

/** The report for whole days `from`–`to` (checked in validation). FR-ADM-18 */
export async function salesReport(args: {
  from: string;
  to: string;
  groupBy: ReportGroup;
  bestsellers: number;
}): Promise<SalesReport> {
  const since = startOfStoreDay(args.from);
  const until = startOfStoreDay(nextDay(args.to));
  const [periods, top] = await Promise.all([
    salesPeriods(args.from, args.to, args.groupBy, since, until),
    bestsellers(since, until, args.bestsellers),
  ]);
  return {
    from: args.from,
    to: args.to,
    groupBy: args.groupBy,
    timezone: storeConfig.timezone,
    periods,
    totals: totalsOf(periods),
    bestsellers: top,
  };
}
