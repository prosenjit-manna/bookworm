// Reviews (T-5.10, FR-PDP-08, BR-06): 1–5 stars, optional comment up to review.maxLength
// (config, 100), one review per user per book. books.rating_avg / rating_count are kept in
// step in the same transaction, with the book row locked so parallel reviews cannot leave
// a stale average. Reviews an admin hid (T-11.16) are left out of both the product page
// and the rating.

import { QueryTypes, UniqueConstraintError, type Transaction } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import type { RoleCode } from '../graphql/context.js';
import { appError } from '../graphql/errors.js';
import type { Review } from '../models/Review.js';
import { models } from '../models/index.js';
import { toPage, type PageArgs } from './bookService.js';
import { assertVisibleBookId } from './entitlementService.js';

const duplicate = () =>
  appError('BAD_USER_INPUT', 'Some fields are not valid.', {
    fieldErrors: { bookId: 'You have already reviewed this book.' },
  });

const withReviewer = { association: 'user', attributes: ['id', 'firstName', 'lastName'] };

/** Locks the book row, so rating updates for one book run one at a time. */
export async function lockBookRow(bookId: string, transaction: Transaction) {
  await sequelize.query('SELECT id FROM books WHERE id = :bookId FOR UPDATE', {
    replacements: { bookId },
    type: QueryTypes.SELECT,
    transaction,
  });
}

/** Recounts books.rating_avg / rating_count from the visible reviews (call with the row locked). */
export async function refreshBookRating(bookId: string, transaction: Transaction) {
  await sequelize.query(
    `UPDATE books
        SET rating_avg = COALESCE((SELECT ROUND(AVG(rating), 1) FROM reviews
                                    WHERE book_id = :bookId AND NOT is_hidden), 0),
            rating_count = (SELECT COUNT(*) FROM reviews WHERE book_id = :bookId AND NOT is_hidden),
            updated_at = now()
      WHERE id = :bookId`,
    { replacements: { bookId }, transaction },
  );
}

/** Visible reviews, newest first, paged. */
export async function reviewsForBook(bookId: string, page: PageArgs) {
  const { rows, count } = await models.Review.findAndCountAll({
    where: { bookId, isHidden: false },
    include: [withReviewer],
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: page.pageSize,
    offset: (page.page - 1) * page.pageSize,
  });
  return toPage(rows, page, count);
}

/** The user's own review, also when hidden (so they cannot write a second one). */
export function myReview(userId: string, bookId: string) {
  return models.Review.findOne({ where: { userId, bookId }, include: [withReviewer] });
}

export async function addReview(
  roleCode: RoleCode,
  userId: string,
  input: { bookId: string; rating: number; comment: string | null },
): Promise<Review> {
  await assertVisibleBookId(roleCode, input.bookId);
  try {
    const id = await sequelize.transaction(async (transaction) => {
      await lockBookRow(input.bookId, transaction);
      if (await models.Review.findOne({ where: { userId, bookId: input.bookId }, transaction }))
        throw duplicate();
      const review = await models.Review.create({ ...input, userId }, { transaction });
      await refreshBookRating(input.bookId, transaction);
      return review.id;
    });
    return (await models.Review.findByPk(id, { include: [withReviewer] }))!;
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw duplicate();
    throw error;
  }
}

/** "John Smith"; first name only when there is no last name. */
export function reviewerName(review: Review): string {
  const user = review.get('user') as { firstName: string; lastName: string | null } | undefined;
  return user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : 'Reader';
}
