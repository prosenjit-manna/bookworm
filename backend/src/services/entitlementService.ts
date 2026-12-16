// Catalogue entitlement (T-5.2, FR-CAT-05, FR-MEM-05). A book is visible to a role when the
// book is active and sits in at least one active catalog of an active store, linked to that
// role in catalog_roles (store active since T-11.17). Guests use the `guest` role. Every book read goes through this file:
// lists filter with visibleBooksWhere() / VISIBLE_BOOK_SQL, single-book actions call
// assertBookVisible(). A hidden book answers NOT_FOUND, as if it did not exist.

import { literal, Op, QueryTypes, type WhereOptions } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { cached, type GraphQLContext, type RoleCode } from '../graphql/context.js';
import { appError } from '../graphql/errors.js';
import type { Book } from '../models/Book.js';

const catalogMatch = (bookIdColumn: string, roleSql: string) => `EXISTS (
  SELECT 1 FROM catalog_books cb
    JOIN catalogs c ON c.id = cb.catalog_id AND c.is_active
    JOIN stores s ON s.id = c.store_id AND s.is_active
    JOIN catalog_roles cr ON cr.catalog_id = c.id
    JOIN roles r ON r.id = cr.role_id
   WHERE cb.book_id = ${bookIdColumn} AND r.code = ${roleSql})`;

/** Raw SQL condition for a query that aliases books as `b`; needs the `:roleCode` replacement. */
export const VISIBLE_BOOK_SQL = `b.is_active AND ${catalogMatch('b.id', ':roleCode')}`;

/**
 * Sequelize `where` for `Book.findAll` / `findAndCountAll`.
 * `alias` is the books alias in the generated SQL: `Book` at the top level, or the
 * association name when books are included from another model.
 */
export function visibleBooksWhere(roleCode: RoleCode, alias = 'Book'): WhereOptions<Book> {
  return {
    isActive: true,
    [Op.and]: [literal(catalogMatch(`"${alias}"."id"`, sequelize.escape(roleCode)))],
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The subset of `bookIds` the role can see, in one query. Unknown or malformed ids are left out. */
export async function filterVisibleBookIds(
  roleCode: RoleCode,
  bookIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(bookIds)].filter((id) => UUID.test(id));
  if (ids.length === 0) return new Set();
  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id FROM books b WHERE b.id IN (:ids) AND ${VISIBLE_BOOK_SQL}`,
    { replacements: { ids, roleCode }, type: QueryTypes.SELECT },
  );
  return new Set(rows.map((r) => r.id));
}

/** True when the current user's role can see the book (memoised for the request). */
export function isBookVisible(ctx: GraphQLContext, bookId: string): Promise<boolean> {
  return cached(ctx, `bookVisible:${ctx.roleCode}:${bookId}`, async () =>
    (await filterVisibleBookIds(ctx.roleCode, [bookId])).has(bookId),
  );
}

/** For book detail, cart, wishlist and reviews: NOT_FOUND when the book is hidden or missing. */
export async function assertBookVisible(ctx: GraphQLContext, bookId: string): Promise<void> {
  if (!(await isBookVisible(ctx, bookId))) throw appError('NOT_FOUND', 'Book not found.');
}

/** Same check without a request context (services): NOT_FOUND when hidden or missing. */
export async function assertVisibleBookId(roleCode: RoleCode, bookId: string): Promise<void> {
  if (!(await filterVisibleBookIds(roleCode, [bookId])).has(bookId))
    throw appError('NOT_FOUND', 'Book not found.');
}
