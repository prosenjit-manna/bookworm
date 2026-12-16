// Cart of a logged-in user (T-5.8, FR-CRT-01..03). Guests keep their cart in the browser
// and send it with mergeGuestCart after login (BR-04).
//
// Rules
// - Only books the user can see may be added (entitlement; hidden or unknown → NOT_FOUND).
//   Items whose book was later hidden or deactivated are left out of the cart view.
// - One line per book; adding the same book again raises its quantity.
// - Printed books: quantity ≤ stock (OUT_OF_STOCK otherwise) and ≤ MAX_LINE_QUANTITY (99).
// - eBooks: one copy. Adding one that is already in the cart changes nothing.
// - Quantity 0 in updateCartItem removes the item.
// - Every change locks the user's cart row, so parallel requests cannot overshoot stock.

import { QueryTypes, type Transaction } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import type { RoleCode } from '../graphql/context.js';
import { appError } from '../graphql/errors.js';
import { MAX_LINE_QUANTITY } from '../graphql/validation.js';
import type { Book } from '../models/Book.js';
import type { Cart } from '../models/Cart.js';
import type { CartItem } from '../models/CartItem.js';
import { models } from '../models/index.js';
import { loadBooks } from './bookService.js';
import { checkCoupon, usableCartCoupon } from './couponService.js';
import { calculatePricing, type PriceSummary } from './pricingService.js';
import { filterVisibleBookIds, VISIBLE_BOOK_SQL } from './entitlementService.js';

export interface CartLine {
  id: string;
  book: Book;
  quantity: number;
  /** Current price × quantity, as a 2-decimal string. */
  lineTotal: string;
}

export interface CartView {
  id: string;
  cart: Cart;
  items: CartLine[];
  /** Sum of quantities (header badge). */
  itemCount: number;
}

/** Price × quantity in whole paise, so no floating-point rounding errors. */
export function lineTotal(price: string, quantity: number): string {
  return ((Math.round(Number(price) * 100) * quantity) / 100).toFixed(2);
}

async function getOrCreateCart(userId: string, transaction?: Transaction): Promise<Cart> {
  const [cart] = await models.Cart.findOrCreate({ where: { userId }, transaction });
  return cart;
}

/** The cart as the user sees it: visible books only, in the order they were added. */
export async function cartView(roleCode: RoleCode, userId: string): Promise<CartView> {
  const cart = await getOrCreateCart(userId);
  const rows = await models.CartItem.findAll({
    where: { cartId: cart.id },
    order: [
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  const visible = await filterVisibleBookIds(
    roleCode,
    rows.map((r) => r.bookId),
  );
  const shown = rows.filter((r) => visible.has(r.bookId));
  const books = new Map((await loadBooks(shown.map((r) => r.bookId))).map((b) => [b.id, b]));
  const items = shown.flatMap((r) => {
    const book = books.get(r.bookId);
    return book
      ? [{ id: r.id, book, quantity: r.quantity, lineTotal: lineTotal(book.price, r.quantity) }]
      : [];
  });
  return { id: cart.id, cart, items, itemCount: items.reduce((n, i) => n + i.quantity, 0) };
}

/** Header badge count without loading the books (visible books only). */
export async function cartItemCount(roleCode: RoleCode, userId: string): Promise<number> {
  const [row] = await sequelize.query<{ count: number }>(
    `SELECT COALESCE(SUM(ci.quantity), 0)::int AS count
       FROM carts c
       JOIN cart_items ci ON ci.cart_id = c.id
       JOIN books b ON b.id = ci.book_id
      WHERE c.user_id = :userId AND ${VISIBLE_BOOK_SQL}`,
    { replacements: { userId, roleCode }, type: QueryTypes.SELECT },
  );
  return row?.count ?? 0;
}

/**
 * Runs `change` holding a lock on the user's cart row: in `outer` when given (so another
 * service can combine it with its own writes), else in a new transaction.
 */
export async function withLockedCart<T>(
  userId: string,
  change: (cart: Cart, transaction: Transaction) => Promise<T>,
  outer?: Transaction,
): Promise<T> {
  const run = async (transaction: Transaction) => {
    await getOrCreateCart(userId, transaction);
    const cart = await models.Cart.findOne({
      where: { userId },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    return change(cart!, transaction);
  };
  return outer ? run(outer) : sequelize.transaction(run);
}

/** The visible book with its format, or NOT_FOUND. */
async function visibleBook(roleCode: RoleCode, bookId: string): Promise<Book> {
  const [book] = (await filterVisibleBookIds(roleCode, [bookId])).has(bookId)
    ? await loadBooks([bookId])
    : [];
  if (!book) throw appError('NOT_FOUND', 'Book not found.');
  return book;
}

export const isDigital = (book: Book) =>
  Boolean((book.get('format') as { isDigital?: boolean })?.isDigital);

/** Highest allowed quantity for a book: 1 for eBooks, else stock (max 99). */
function maxQuantity(book: Book): number {
  return isDigital(book) ? 1 : Math.min(book.stockQty, MAX_LINE_QUANTITY);
}

/** Throws a clear error when `quantity` of `book` cannot be in the cart. */
function checkQuantity(book: Book, quantity: number) {
  if (isDigital(book)) {
    if (quantity > 1)
      throw appError('BAD_USER_INPUT', 'Some fields are not valid.', {
        fieldErrors: { quantity: 'eBooks are sold one copy at a time' },
      });
    return;
  }
  if (book.stockQty <= 0) throw appError('OUT_OF_STOCK', `"${book.title}" is out of stock.`);
  if (quantity > book.stockQty)
    throw appError('OUT_OF_STOCK', `Only ${book.stockQty} left of "${book.title}".`, {
      available: book.stockQty,
    });
  if (quantity > MAX_LINE_QUANTITY)
    throw appError('BAD_USER_INPUT', 'Some fields are not valid.', {
      fieldErrors: { quantity: `At most ${MAX_LINE_QUANTITY}` },
    });
}

/** Adds a book (or more copies of it). FR-CRT-01 */
export async function addToCart(
  roleCode: RoleCode,
  userId: string,
  bookId: string,
  quantity: number,
  transaction?: Transaction,
): Promise<void> {
  const book = await visibleBook(roleCode, bookId);
  return withLockedCart(
    userId,
    async (cart, t) => {
      const line = await models.CartItem.findOne({
        where: { cartId: cart.id, bookId },
        transaction: t,
      });
      if (line && isDigital(book)) {
        if (quantity > 1) checkQuantity(book, quantity);
        return; // already in the cart
      }
      const next = (line?.quantity ?? 0) + quantity;
      checkQuantity(book, next);
      if (line) await line.update({ quantity: next }, { transaction: t });
      else
        await models.CartItem.create(
          { cartId: cart.id, bookId, quantity: next },
          { transaction: t },
        );
    },
    transaction,
  );
}

/** The user's cart item, or NOT_FOUND (also for another user's item). */
async function ownItem(cart: Cart, itemId: string, transaction: Transaction): Promise<CartItem> {
  const item = await models.CartItem.findOne({
    where: { id: itemId, cartId: cart.id },
    transaction,
  });
  if (!item) throw appError('NOT_FOUND', 'Cart item not found.');
  return item;
}

/** Sets an item's quantity; 0 removes it. FR-CRT-03 */
export function updateCartItem(
  roleCode: RoleCode,
  userId: string,
  itemId: string,
  quantity: number,
) {
  return withLockedCart(userId, async (cart, transaction) => {
    const item = await ownItem(cart, itemId, transaction);
    if (quantity === 0) return item.destroy({ transaction });
    const book = await visibleBook(roleCode, item.bookId);
    checkQuantity(book, quantity);
    await item.update({ quantity }, { transaction });
  });
}

export function removeCartItem(userId: string, itemId: string) {
  return withLockedCart(userId, async (cart, transaction) => {
    await (await ownItem(cart, itemId, transaction)).destroy({ transaction });
  });
}

/** Empties the cart and drops its coupon and gift-point choice. */
export function clearCart(userId: string) {
  return withLockedCart(userId, async (cart, transaction) => {
    await models.CartItem.destroy({ where: { cartId: cart.id }, transaction });
    await cart.update({ couponId: null, pointsToRedeem: 0 }, { transaction });
  });
}

/**
 * Adds the guest cart from the browser after login (BR-04). Quantities are added to what is
 * already in the cart and capped at what can be bought; books that are unknown, hidden or
 * out of stock are skipped, so the login flow never fails on an old browser cart.
 */
export function mergeGuestCart(
  roleCode: RoleCode,
  userId: string,
  items: readonly { bookId: string; quantity: number }[],
) {
  return withLockedCart(userId, async (cart, transaction) => {
    const wanted = new Map<string, number>();
    for (const i of items) wanted.set(i.bookId, (wanted.get(i.bookId) ?? 0) + i.quantity);
    const visible = await filterVisibleBookIds(roleCode, [...wanted.keys()]);
    const books = await loadBooks([...visible]);
    const lines = await models.CartItem.findAll({ where: { cartId: cart.id }, transaction });
    for (const book of books) {
      const line = lines.find((l) => l.bookId === book.id);
      const next = Math.min((line?.quantity ?? 0) + wanted.get(book.id)!, maxQuantity(book));
      if (next <= 0 || next === line?.quantity) continue;
      if (line) await line.update({ quantity: next }, { transaction });
      else
        await models.CartItem.create(
          { cartId: cart.id, bookId: book.id, quantity: next },
          { transaction },
        );
    }
  });
}

// ---- Coupon, gift points and the Grand Total (T-5.12) -----------------------------------

export async function pointsBalance(userId: string, transaction?: Transaction): Promise<number> {
  const wallet = await models.Wallet.findOne({ where: { userId }, transaction });
  return wallet?.pointsBalance ?? 0;
}

/**
 * Grand Total of the cart (FR-CHK-03). The coupon and points are re-checked every time:
 * an expired coupon or a smaller cart lowers or removes them without an error.
 */
export async function cartPricing(
  view: CartView,
  userId: string,
  pointsRequested = view.cart.pointsToRedeem,
): Promise<PriceSummary> {
  const [coupon, balance] = await Promise.all([
    usableCartCoupon(view.cart.couponId, userId),
    pointsBalance(userId),
  ]);
  return calculatePricing({
    lines: view.items.map((i) => ({ unitPrice: i.book.price, quantity: i.quantity })),
    coupon,
    pointsRequested,
    pointsBalance: balance,
  });
}

/** Checks the coupon against the current cart and keeps it on the cart. FR-ORD-08 */
export async function applyCoupon(roleCode: RoleCode, userId: string, code: string) {
  const view = await cartView(roleCode, userId);
  if (view.items.length === 0) throw appError('CART_EMPTY', 'Your cart is empty.');
  const subtotal = (await cartPricing(view, userId)).subtotal;
  const coupon = await checkCoupon(code, userId, subtotal);
  await withLockedCart(userId, (cart, transaction) =>
    cart.update({ couponId: coupon.id }, { transaction }),
  );
}

export function removeCoupon(userId: string) {
  return withLockedCart(userId, (cart, transaction) =>
    cart.update({ couponId: null }, { transaction }),
  );
}

/**
 * Sets how many gift points to use (0 = none). More than the balance or the
 * giftPoints.maxRedeemPercent cap gives POINTS_LIMIT_EXCEEDED with `maxPoints`. FR-ORD-09
 */
export async function setPointsToRedeem(roleCode: RoleCode, userId: string, points: number) {
  if (points > 0) {
    const view = await cartView(roleCode, userId);
    if (view.items.length === 0) throw appError('CART_EMPTY', 'Your cart is empty.');
    const { maxPointsRedeemable } = await cartPricing(view, userId, 0);
    if (points > maxPointsRedeemable)
      throw appError(
        'POINTS_LIMIT_EXCEEDED',
        maxPointsRedeemable === 0
          ? 'You have no gift points to use on this order.'
          : `You can use up to ${maxPointsRedeemable} points on this order.`,
        { maxPoints: maxPointsRedeemable },
      );
  }
  await withLockedCart(userId, (cart, transaction) =>
    cart.update({ pointsToRedeem: points }, { transaction }),
  );
}
