// Admin Console: review moderation (T-11.16, FR-ADM-16, BR-06).
// - listAdminReviews: every review (visible and hidden) with search (book title, customer
//   name or e-mail, review text), rating and status filters, sort and page.
// - setReviewHidden: hide or show a review. A hidden review leaves the product page and the
//   book's rating average and count are recounted from the visible reviews, in the same
//   transaction with the book row locked (the same lock as adding a review).

import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type { AdminReviewSort } from '../graphql/validation.js';
import { models } from '../models/index.js';
import type { Review } from '../models/Review.js';
import { likeEscape, toPage, type PageArgs } from './bookService.js';
import { lockBookRow, refreshBookRating } from './reviewService.js';

export interface AdminReviewFilter {
  search?: string;
  rating?: number;
  status?: 'visible' | 'hidden';
}

const SORT_SQL: Record<AdminReviewSort, string> = {
  newest: 'r.created_at DESC',
  oldest: 'r.created_at ASC',
  rating_high: 'r.rating DESC, r.created_at DESC',
  rating_low: 'r.rating ASC, r.created_at DESC',
};

function filterSql(filter: AdminReviewFilter) {
  const where = ['TRUE'];
  const replacements: Record<string, unknown> = {};
  if (filter.rating) {
    where.push('r.rating = :rating');
    replacements.rating = filter.rating;
  }
  if (filter.status) where.push(filter.status === 'hidden' ? 'r.is_hidden' : 'NOT r.is_hidden');
  if (filter.search) {
    where.push(`(b.title ILIKE :like
                 OR concat_ws(' ', u.first_name, u.last_name) ILIKE :like
                 OR u.email ILIKE :like
                 OR r.comment ILIKE :like)`);
    replacements.like = `%${likeEscape(filter.search)}%`;
  }
  return { where: where.join(' AND '), replacements };
}

/** The whole reviewer row (with role), so Review.customer needs no further query. */
const withUser = [{ association: 'user', include: [{ association: 'role' }] }];

/** Loads reviews with their reviewer, in the order of `ids`. */
async function loadReviews(ids: readonly string[]): Promise<Review[]> {
  if (ids.length === 0) return [];
  const rows = await models.Review.findAll({ where: { id: [...ids] }, include: withUser });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is Review => r !== undefined);
}

/** Every review, newest first by default. FR-ADM-16 */
export async function listAdminReviews(
  filter: AdminReviewFilter,
  sort: AdminReviewSort,
  page: PageArgs,
) {
  const { where, replacements } = filterSql(filter);
  const from = `FROM reviews r
     JOIN books b ON b.id = r.book_id
     JOIN users u ON u.id = r.user_id
    WHERE ${where}`;
  const [rows, [{ total }]] = await Promise.all([
    sequelize.query<{ id: string }>(
      `SELECT r.id ${from} ORDER BY ${SORT_SQL[sort]}, r.id ASC LIMIT :limit OFFSET :offset`,
      {
        replacements: {
          ...replacements,
          limit: page.pageSize,
          offset: (page.page - 1) * page.pageSize,
        },
        type: QueryTypes.SELECT,
      },
    ),
    sequelize.query<{ total: number }>(`SELECT COUNT(*)::int AS total ${from}`, {
      replacements,
      type: QueryTypes.SELECT,
    }),
  ]);
  return toPage(await loadReviews(rows.map((r) => r.id)), page, total);
}

/** Hide or show a review; the book's rating follows (BR-06). Unknown id: NOT_FOUND. */
export async function setReviewHidden(id: string, hidden: boolean): Promise<Review> {
  await sequelize.transaction(async (transaction) => {
    const found = await models.Review.findByPk(id, { attributes: ['bookId'], transaction });
    if (!found) throw appError('NOT_FOUND', 'Review not found.');
    // Book first, then the review: the same order as adding a review, so no deadlock.
    await lockBookRow(found.bookId, transaction);
    const review = await models.Review.findByPk(id, {
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!review) throw appError('NOT_FOUND', 'Review not found.');
    if (review.isHidden === hidden) return;
    await review.update({ isHidden: hidden }, { transaction });
    await refreshBookRating(review.bookId, transaction);
  });
  return (await loadReviews([id]))[0];
}
