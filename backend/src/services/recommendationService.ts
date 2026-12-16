// Related Reads and recommendations (T-5.6, FR-PDP-09, FR-CAT-11, FR-CRT-04, BR-05).
// One scoring rule for all three lists. Given some "seed" books, every other visible book
// scores:
//   3 points per seed by the same writer
//   2 points per seed sharing a sub-category (e.g. Thriller), 1 per seed sharing a top-level
//     category (e.g. Fiction), since a broad category says less about taste
// Ties go to the more popular book (copies sold), then title.
//   Related Reads        seeds = the book; only books that share a writer or category
//   Recommended for You  seeds = books the user bought (paid orders); bought books are left
//                        out; free places are filled with popular books. Guests and users
//                        without orders get popular books.
//   Cart recommendations cross-sells and up-sells of the cart books first (T-5.7), then
//                        seeds = bought books + cart books; both are left out.
//
// Up-sell and cross-sell (T-5.7, FR-CAT-12; BRD glossary: "higher-value or complementary"):
//   Up-sell     a pricier alternative: the same title in another format, or a book sharing a
//               sub-category that costs more but at most UPSELL_MAX_PRICE_RATIO times as
//               much (a step up, not a jump). Same title first, then rating, copies sold.
//   Cross-sell  "frequently bought together": books in the same paid orders, ranked by the
//               number of such orders, then copies sold. No guesswork when there is no
//               order data: the list is then empty and the cart falls back to history.

import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import type { RoleCode } from '../graphql/context.js';
import { models } from '../models/index.js';
import { loadBooks, SOLD_STATUSES, TIE_BREAK } from './bookService.js';
import { VISIBLE_BOOK_SQL } from './entitlementService.js';

const SCORE_SQL = `(
    3 * (SELECT COUNT(*) FROM books s WHERE s.id IN (:seedIds) AND s.author_id = b.author_id)
  + COALESCE((
      SELECT SUM(CASE WHEN c.parent_id IS NULL THEN 1 ELSE 2 END)
        FROM book_categories bc
        JOIN book_categories sbc ON sbc.category_id = bc.category_id AND sbc.book_id IN (:seedIds)
        JOIN categories c ON c.id = bc.category_id
       WHERE bc.book_id = b.id), 0)
  )`;

interface RankOptions {
  seedIds: readonly string[];
  excludeIds: readonly string[];
  limit: number;
  /** Only books with a score above 0 (Related Reads); otherwise popular books fill up. */
  relatedOnly?: boolean;
}

/** At most 50% more expensive than the book it is offered for. */
export const UPSELL_MAX_PRICE_RATIO = 1.5;

async function rankBookIds(roleCode: RoleCode, options: RankOptions): Promise<string[]> {
  const seedIds = [...new Set(options.seedIds)];
  const excludeIds = [...new Set(options.excludeIds)];
  if (options.limit <= 0 || (options.relatedOnly && seedIds.length === 0)) return [];

  // `IN ()` with an empty list is not valid SQL, so optional parts are left out instead.
  // Without seeds every score is 0 and the order is simply popularity.
  const conditions = [VISIBLE_BOOK_SQL];
  if (excludeIds.length) conditions.push('b.id NOT IN (:excludeIds)');
  if (options.relatedOnly) conditions.push(`${SCORE_SQL} > 0`);
  const order = [`b.copies_sold DESC`, TIE_BREAK];
  if (seedIds.length) order.unshift(`${SCORE_SQL} DESC`);

  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id
       FROM books b
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${order.join(', ')}
      LIMIT :limit`,
    {
      replacements: { roleCode, seedIds, excludeIds, limit: options.limit },
      type: QueryTypes.SELECT,
    },
  );
  return rows.map((r) => r.id);
}

/** Up-sell ids for the source books (see the rules at the top of this file). */
async function upsellIds(
  roleCode: RoleCode,
  sourceIds: readonly string[],
  excludeIds: readonly string[],
  limit: number,
): Promise<string[]> {
  if (sourceIds.length === 0 || limit <= 0) return [];
  const exclude = [...new Set([...sourceIds, ...excludeIds])];
  const sameTitle = 'lower(b.title) = lower(x.title) AND b.author_id = x.author_id';
  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id
       FROM books b
       JOIN books x ON x.id IN (:sourceIds)
      WHERE ${VISIBLE_BOOK_SQL}
        AND b.id NOT IN (:exclude)
        AND b.price > x.price
        AND b.price <= x.price * :maxRatio
        AND ((${sameTitle}) OR EXISTS (
              SELECT 1
                FROM book_categories bc
                JOIN book_categories xc ON xc.category_id = bc.category_id AND xc.book_id = x.id
                JOIN categories c ON c.id = bc.category_id AND c.parent_id IS NOT NULL
               WHERE bc.book_id = b.id))
      GROUP BY b.id
      ORDER BY MAX(CASE WHEN ${sameTitle} THEN 1 ELSE 0 END) DESC,
               b.rating_avg DESC, b.copies_sold DESC, ${TIE_BREAK}
      LIMIT :limit`,
    {
      replacements: { roleCode, sourceIds, exclude, limit, maxRatio: UPSELL_MAX_PRICE_RATIO },
      type: QueryTypes.SELECT,
    },
  );
  return rows.map((r) => r.id);
}

/** Cross-sell ids: bought together with the source books in paid orders. */
async function crossSellIds(
  roleCode: RoleCode,
  sourceIds: readonly string[],
  excludeIds: readonly string[],
  limit: number,
): Promise<string[]> {
  if (sourceIds.length === 0 || limit <= 0) return [];
  const exclude = [...new Set([...sourceIds, ...excludeIds])];
  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id
       FROM order_items src
       JOIN orders o ON o.id = src.order_id AND o.status IN (:soldStatuses)
       JOIN order_items oi ON oi.order_id = src.order_id
       JOIN books b ON b.id = oi.book_id
      WHERE src.book_id IN (:sourceIds)
        AND b.id NOT IN (:exclude)
        AND ${VISIBLE_BOOK_SQL}
      GROUP BY b.id
      ORDER BY COUNT(DISTINCT o.id) DESC, b.copies_sold DESC, ${TIE_BREAK}
      LIMIT :limit`,
    {
      replacements: { roleCode, sourceIds, exclude, limit, soldStatuses: SOLD_STATUSES },
      type: QueryTypes.SELECT,
    },
  );
  return rows.map((r) => r.id);
}

/** Alternates two lists (a0, b0, a1, b1, ...), so neither crowds out the other. */
function interleave(a: readonly string[], b: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

/** Distinct books in the user's paid orders (confirmed, shipped, delivered). */
export async function purchasedBookIds(userId: string): Promise<string[]> {
  const rows = await sequelize.query<{ book_id: string }>(
    `SELECT DISTINCT oi.book_id
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
      WHERE o.user_id = :userId AND o.status IN (:soldStatuses) AND oi.book_id IS NOT NULL`,
    { replacements: { userId, soldStatuses: SOLD_STATUSES }, type: QueryTypes.SELECT },
  );
  return rows.map((r) => r.book_id);
}

async function cartBookIds(userId: string): Promise<string[]> {
  const items = await models.CartItem.findAll({
    attributes: ['bookId'],
    include: [{ association: 'cart', attributes: [], where: { userId }, required: true }],
  });
  return items.map((i) => i.bookId);
}

/** Related Reads for a book page: same writer or category. FR-PDP-09 */
export async function relatedBooks(roleCode: RoleCode, bookId: string, limit: number) {
  return loadBooks(
    await rankBookIds(roleCode, {
      seedIds: [bookId],
      excludeIds: [bookId],
      limit,
      relatedOnly: true,
    }),
  );
}

/** Up-sells for a book page: pricier format or a step-up in the same sub-category. FR-CAT-12 */
export async function upsellBooks(roleCode: RoleCode, bookId: string, limit: number) {
  return loadBooks(await upsellIds(roleCode, [bookId], [], limit));
}

/** Cross-sells for a book page: frequently bought together. FR-CAT-12 */
export async function crossSellBooks(roleCode: RoleCode, bookId: string, limit: number) {
  return loadBooks(await crossSellIds(roleCode, [bookId], [], limit));
}

/** Recommended for You (landing page): order history, or popular books for guests. FR-CAT-11 */
export async function recommendedBooks(roleCode: RoleCode, userId: string | null, limit: number) {
  const bought = userId ? await purchasedBookIds(userId) : [];
  return loadBooks(await rankBookIds(roleCode, { seedIds: bought, excludeIds: bought, limit }));
}

/**
 * Cart page suggestions: cross-sells and up-sells of the cart books (alternating), then
 * order-history picks to fill up. Bought and cart books are never suggested.
 * FR-CRT-04, FR-CAT-12
 */
export async function cartRecommendations(roleCode: RoleCode, userId: string, limit: number) {
  const [bought, inCart] = await Promise.all([purchasedBookIds(userId), cartBookIds(userId)]);
  const seen = [...bought, ...inCart];
  const [cross, up] = await Promise.all([
    crossSellIds(roleCode, inCart, seen, limit),
    upsellIds(roleCode, inCart, seen, limit),
  ]);
  const picks = [...new Set(interleave(cross, up))].slice(0, limit);
  const history = await rankBookIds(roleCode, {
    seedIds: seen,
    excludeIds: [...seen, ...picks],
    limit: limit - picks.length,
  });
  return loadBooks([...picks, ...history]);
}
