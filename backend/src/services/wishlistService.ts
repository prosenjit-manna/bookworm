// My Wishlist (T-5.9, FR-WSH-01, FR-PDP-06). One row per user and book.
// Adding is idempotent; only books the user can see may be added, and books hidden later
// are left out of the list.

import type { RoleCode } from '../graphql/context.js';
import { appError } from '../graphql/errors.js';
import type { Book } from '../models/Book.js';
import { models } from '../models/index.js';
import { sequelize } from '../db/sequelize.js';
import { loadBooks } from './bookService.js';
import { addToCart } from './cartService.js';
import { assertVisibleBookId, filterVisibleBookIds } from './entitlementService.js';

export interface WishlistEntry {
  id: string;
  book: Book;
  addedAt: Date;
}

/** Newest first; visible books only. */
export async function wishlist(roleCode: RoleCode, userId: string): Promise<WishlistEntry[]> {
  const rows = await models.WishlistItem.findAll({
    where: { userId },
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
  });
  const visible = await filterVisibleBookIds(
    roleCode,
    rows.map((r) => r.bookId),
  );
  const books = new Map((await loadBooks([...visible])).map((b) => [b.id, b]));
  return rows.flatMap((r) => {
    const book = books.get(r.bookId);
    return book ? [{ id: r.id, book, addedAt: r.createdAt }] : [];
  });
}

/** Ids of the user's wishlist books, for Book.isInWishlist (one query per request). */
export async function wishlistBookIds(userId: string): Promise<Set<string>> {
  const rows = await models.WishlistItem.findAll({ where: { userId }, attributes: ['bookId'] });
  return new Set(rows.map((r) => r.bookId));
}

/** Adds the book; adding it again returns the existing entry. */
export async function addToWishlist(
  roleCode: RoleCode,
  userId: string,
  bookId: string,
): Promise<WishlistEntry> {
  await assertVisibleBookId(roleCode, bookId);
  const [row] = await models.WishlistItem.findOrCreate({ where: { userId, bookId } });
  const [book] = await loadBooks([bookId]);
  return { id: row.id, book, addedAt: row.createdAt };
}

/** True when the book was removed, false when it was not in the wishlist. */
export async function removeFromWishlist(userId: string, bookId: string): Promise<boolean> {
  return (await models.WishlistItem.destroy({ where: { userId, bookId } })) > 0;
}

/**
 * Moves one copy to the cart and removes the wishlist entry, in one transaction: if the
 * book cannot be added (e.g. out of stock), it stays in the wishlist.
 */
export function moveWishlistItemToCart(roleCode: RoleCode, userId: string, bookId: string) {
  return sequelize.transaction(async (transaction) => {
    const row = await models.WishlistItem.findOne({ where: { userId, bookId }, transaction });
    if (!row) throw appError('NOT_FOUND', 'This book is not in your wishlist.');
    await addToCart(roleCode, userId, bookId, 1, transaction);
    await row.destroy({ transaction });
  });
}
