// Admin Console: customers (T-11.13, FR-ADM-13).
// - listAdminCustomers: accounts with search (name, e-mail, phone), role, active and joined
//   filters (days in the store's time zone), sort and page, plus each account's numbers.
// - customerStats: orders placed, amount spent and gift points of some accounts, one query.
// - setUserActive: deactivate or reactivate an account. An inactive user cannot log in
//   (authService.login) and their token stops working (graphql/context.ts), so nothing
//   else has to change. An admin cannot deactivate their own account.
// - adjustPoints: an admin adds or removes gift points with a reason (T-11.15, FR-ADM-15);
//   the balance never goes below 0 and every adjustment is a ledger entry.

import { QueryTypes } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type { AdminCustomerSort } from '../graphql/validation.js';
import { models } from '../models/index.js';
import type { User } from '../models/User.js';
import { likeEscape, toPage, type PageArgs } from './bookService.js';

export interface AdminCustomerFilter {
  search?: string;
  role?: 'customer' | 'admin';
  status?: 'active' | 'inactive';
  /** `YYYY-MM-DD`, store time zone, inclusive. */
  joinedFrom?: string;
  joinedTo?: string;
}

export interface CustomerStats {
  /** Orders placed, any status. */
  orderCount: number;
  /** Paid orders minus what was refunded on them (₹, 2 decimals). */
  amountSpent: string;
  pointsBalance: number;
}

const NO_STATS: CustomerStats = { orderCount: 0, amountSpent: '0.00', pointsBalance: 0 };

/**
 * Per account: orders placed, and the money kept from paid orders (total minus refunds, so a
 * cancelled or returned order adds 0; the same rule as the dashboard's revenue).
 */
const STATS_SQL = `
  stats AS (
    SELECT o.user_id,
           COUNT(*)::int AS order_count,
           COALESCE(SUM(o.total_amount - COALESCE(r.refunded, 0))
                      FILTER (WHERE o.confirmed_at IS NOT NULL), 0) AS spent
      FROM orders o
      LEFT JOIN (SELECT order_id, SUM(refund_amount) AS refunded
                   FROM payments
                  WHERE refund_amount IS NOT NULL
                  GROUP BY order_id) r ON r.order_id = o.id
     GROUP BY o.user_id)`;

const STATS_COLUMNS = `
  COALESCE(s.order_count, 0) AS "orderCount",
  ROUND(COALESCE(s.spent, 0), 2)::text AS "amountSpent",
  COALESCE(w.points_balance, 0)::int AS "pointsBalance"`;

const NAME_SQL = `lower(concat_ws(' ', u.first_name, u.last_name))`;
const SORT_SQL: Record<AdminCustomerSort, string> = {
  newest: 'u.created_at DESC',
  oldest: 'u.created_at ASC',
  name: `${NAME_SQL} ASC`,
  name_desc: `${NAME_SQL} DESC`,
  orders_high: '"orderCount" DESC, u.created_at DESC',
  orders_low: '"orderCount" ASC, u.created_at DESC',
  spent_high: 'COALESCE(s.spent, 0) DESC, u.created_at DESC',
  spent_low: 'COALESCE(s.spent, 0) ASC, u.created_at DESC',
  points_high: '"pointsBalance" DESC, u.created_at DESC',
  points_low: '"pointsBalance" ASC, u.created_at DESC',
};

function filterSql(filter: AdminCustomerFilter) {
  const where = [`r.code IN ('customer', 'admin')`];
  const replacements: Record<string, unknown> = { tz: storeConfig.timezone };
  if (filter.role) {
    where.push('r.code = :role');
    replacements.role = filter.role;
  }
  if (filter.status) where.push(filter.status === 'active' ? 'u.is_active' : 'NOT u.is_active');
  const joinedOn = `(u.created_at AT TIME ZONE :tz)::date`;
  if (filter.joinedFrom) {
    where.push(`${joinedOn} >= :joinedFrom`);
    replacements.joinedFrom = filter.joinedFrom;
  }
  if (filter.joinedTo) {
    where.push(`${joinedOn} <= :joinedTo`);
    replacements.joinedTo = filter.joinedTo;
  }
  if (filter.search) {
    where.push(`(concat_ws(' ', u.first_name, u.last_name) ILIKE :like
                 OR u.email ILIKE :like
                 OR concat_ws('', u.phone_code, u.phone) ILIKE :like
                 OR u.phone ILIKE :like)`);
    replacements.like = `%${likeEscape(filter.search)}%`;
  }
  return { where: where.join('\n AND '), replacements };
}

/** Loads users with their role, in the order of `ids`. */
async function loadUsers(ids: readonly string[]): Promise<User[]> {
  if (ids.length === 0) return [];
  const rows = await models.User.findAll({
    where: { id: [...ids] },
    include: [{ association: 'role' }],
  });
  const byId = new Map(rows.map((u) => [u.id, u]));
  return ids.map((id) => byId.get(id)).filter((u): u is User => u !== undefined);
}

/** Accounts with their numbers; `stats` is keyed by user id for the field resolvers. */
export async function listAdminCustomers(
  filter: AdminCustomerFilter,
  sort: AdminCustomerSort,
  page: PageArgs,
) {
  const { where, replacements } = filterSql(filter);
  const from = `FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN stats s ON s.user_id = u.id
     LEFT JOIN wallets w ON w.user_id = u.id
    WHERE ${where}`;
  const [rows, [{ total }]] = await Promise.all([
    sequelize.query<CustomerStats & { id: string }>(
      `WITH ${STATS_SQL}
       SELECT u.id, ${STATS_COLUMNS}
         ${from}
        ORDER BY ${SORT_SQL[sort]}, u.id ASC
        LIMIT :limit OFFSET :offset`,
      {
        replacements: {
          ...replacements,
          limit: page.pageSize,
          offset: (page.page - 1) * page.pageSize,
        },
        type: QueryTypes.SELECT,
      },
    ),
    sequelize.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total
         FROM users u JOIN roles r ON r.id = u.role_id
        WHERE ${where}`,
      { replacements, type: QueryTypes.SELECT },
    ),
  ]);
  const users = await loadUsers(rows.map((r) => r.id));
  const stats = new Map(rows.map(({ id, ...s }) => [id, s]));
  return { page: toPage(users, page, total), stats };
}

/** Orders, amount spent and points of one account (the detail page). */
export async function customerStats(userId: string): Promise<CustomerStats> {
  const [row] = await sequelize.query<CustomerStats>(
    `WITH ${STATS_SQL}
     SELECT ${STATS_COLUMNS}
       FROM users u
       LEFT JOIN stats s ON s.user_id = u.id
       LEFT JOIN wallets w ON w.user_id = u.id
      WHERE u.id = :userId`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );
  return row ?? NO_STATS;
}

/** A customer or admin account by id, with its role; null if none (guests have no account). */
export async function getAdminCustomer(id: string): Promise<User | null> {
  return (await loadUsers([id]))[0] ?? null;
}

/** Deactivate or reactivate an account. FR-ADM-13 */
export async function setUserActive(adminId: string, userId: string, active: boolean) {
  if (!active && userId === adminId)
    throw appError('BAD_USER_INPUT', 'You cannot deactivate your own account.');
  const user = await getAdminCustomer(userId);
  if (!user) throw appError('NOT_FOUND', 'Customer not found.');
  if (user.isActive !== active) await user.update({ isActive: active });
  return user;
}

/**
 * Adds (points > 0) or removes (points < 0) gift points by hand and writes an `adjustment`
 * ledger entry with the reason as its note. Removing more than the balance is refused
 * (BAD_USER_INPUT on `points`), so the balance never goes below 0. FR-ADM-15
 */
export async function adjustPoints(userId: string, points: number, reason: string) {
  const user = await getAdminCustomer(userId);
  if (!user) throw appError('NOT_FOUND', 'Customer not found.');
  await sequelize.transaction(async (transaction) => {
    const [wallet] = await models.Wallet.findOrCreate({ where: { userId }, transaction });
    const [row] = await sequelize.query<{ pointsBalance: number }>(
      `UPDATE wallets SET points_balance = points_balance + :points, updated_at = now()
        WHERE id = :walletId AND points_balance + :points >= 0
        RETURNING points_balance AS "pointsBalance"`,
      { replacements: { walletId: wallet.id, points }, type: QueryTypes.SELECT, transaction },
    );
    if (!row) {
      const { pointsBalance } = await wallet.reload({ transaction });
      throw appError('BAD_USER_INPUT', 'Some fields are not valid.', {
        fieldErrors: {
          points:
            pointsBalance === 0
              ? 'The balance is 0 points, so there are none to remove.'
              : `The balance is ${pointsBalance} points, so at most ${pointsBalance} can be removed.`,
        },
      });
    }
    await models.GiftPointTransaction.create(
      {
        walletId: wallet.id,
        orderId: null,
        type: 'adjustment',
        points,
        balanceAfter: row.pointsBalance,
        note: reason,
      },
      { transaction },
    );
  });
  return user;
}
