// Admin Console: books (T-11.7, FR-ADM-07, FR-ADM-08, BR-10, BR-11).
//
// - adminBooks lists every book, also inactive ones and books only members can see
//   (no entitlement filter), with search, status and format filters, sort and pages.
// - Create and update check every field: zod in graphql/validation.ts (lengths, price > 0,
//   stock ≥ 0, ISBN check digit, primary category among the tags, image paths), then here
//   the references (writer, publisher, format, language, categories, catalogs), a unique
//   slug and ISBN, and that the uploaded cover files exist.
// - The slug is made from the title when none is given (create only), with -2, -3, ... when
//   it is taken. A given slug that is taken is a field error.
// - The catalogs decide who sees the book in the shop (FR-CAT-05). A new active book in a
//   catalog shown to guests is in the shop catalogue at once (every query checks live).
// - Inventory (T-11.8, FR-ADM-09): the stock filter lists printed books at or below
//   inventory.lowStockThreshold (store.config.json) or at 0; setBookStock edits only the stock.
// - Nothing here touches orders: order items keep their copied title, price and cover
//   (BR-10, BR-11). Books are never deleted, only deactivated (adminSetBookActive).

import { Op, QueryTypes, UniqueConstraintError, type Transaction } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import {
  isbnKey,
  type AdminBookFilter,
  type AdminBookInput,
  type AdminBookSort,
} from '../graphql/validation.js';
import type { Book } from '../models/Book.js';
import type { Catalog } from '../models/Catalog.js';
import { models } from '../models/index.js';
import { uploadExists } from '../utils/uploads.js';
import { likeEscape, loadBooks, TIE_BREAK, toPage, type PageArgs } from './bookService.js';

const SORT_SQL: Record<AdminBookSort, string> = {
  newest: 'b.created_at DESC, b.id DESC',
  title: TIE_BREAK,
  title_desc: 'b.title DESC, b.id DESC',
  price_low: `b.price ASC, ${TIE_BREAK}`,
  price_high: `b.price DESC, ${TIE_BREAK}`,
  stock_low: `b.stock_qty ASC, ${TIE_BREAK}`,
  stock_high: `b.stock_qty DESC, ${TIE_BREAK}`,
  sold_high: `b.copies_sold DESC, ${TIE_BREAK}`,
  sold_low: `b.copies_sold ASC, ${TIE_BREAK}`,
};

const BOOK_FROM = `FROM books b
  JOIN authors a ON a.id = b.author_id
  LEFT JOIN publishers p ON p.id = b.publisher_id
  JOIN book_formats f ON f.id = b.format_id`;

/** Every book (any status, any catalog): search, status, format and stock filters, sort, page. */
export async function listAdminBooks(filter: AdminBookFilter, sort: AdminBookSort, page: PageArgs) {
  const conditions = ['TRUE'];
  const replacements: Record<string, unknown> = {};
  if (filter.search) {
    // Title, slug, writer, publisher, or (with 3+ digits) the ISBN with or without hyphens.
    const digits = isbnKey(filter.search);
    const isbn = /\d{3}/.test(digits)
      ? ` OR upper(regexp_replace(coalesce(b.isbn, ''), '[^0-9Xx]', '', 'g')) LIKE :isbn`
      : '';
    conditions.push(`(b.title ILIKE :pattern OR b.slug ILIKE :pattern OR a.name ILIKE :pattern
      OR p.name ILIKE :pattern${isbn})`);
    replacements.pattern = `%${likeEscape(filter.search)}%`;
    replacements.isbn = `%${digits}%`;
  }
  if (filter.status) {
    conditions.push('b.is_active = :active');
    replacements.active = filter.status === 'active';
  }
  if (filter.formatCode) {
    conditions.push('f.code = :formatCode');
    replacements.formatCode = filter.formatCode;
  }
  if (filter.stock) {
    // eBooks have no stock to run out of, so they are never low or out.
    conditions.push(
      filter.stock === 'out'
        ? 'NOT f.is_digital AND b.stock_qty = 0'
        : 'NOT f.is_digital AND b.stock_qty <= :threshold',
    );
    replacements.threshold = storeConfig.inventory.lowStockThreshold;
  }
  const where = conditions.join(' AND ');

  const [{ count }] = await sequelize.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count ${BOOK_FROM} WHERE ${where}`,
    { replacements, type: QueryTypes.SELECT },
  );
  const offset = (page.page - 1) * page.pageSize;
  if (count === 0 || offset >= count) return toPage([], page, count);
  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id ${BOOK_FROM} WHERE ${where} ORDER BY ${SORT_SQL[sort]} LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit: page.pageSize, offset }, type: QueryTypes.SELECT },
  );
  return toPage(await loadBooks(rows.map((r) => r.id)), page, count);
}

/** Any book by id, also inactive or members-only (null if none). */
export async function getAdminBook(id: string): Promise<Book | null> {
  return (await loadBooks([id]))[0] ?? null;
}

/** Catalogs per book, in one query (Book.catalogs in the admin list). */
export async function catalogsOfBooks(bookIds: readonly string[]): Promise<Map<string, Catalog[]>> {
  const result = new Map<string, Catalog[]>(bookIds.map((id) => [id, []]));
  if (bookIds.length === 0) return result;
  const links = await models.CatalogBook.findAll({ where: { bookId: [...bookIds] } });
  const catalogs = await models.Catalog.findAll({
    where: { id: [...new Set(links.map((l) => l.catalogId))] },
    order: [['name', 'ASC']],
  });
  for (const link of links) {
    const catalog = catalogs.find((c) => c.id === link.catalogId);
    if (catalog) result.get(link.bookId)?.push(catalog);
  }
  for (const list of result.values()) list.sort((x, y) => x.name.localeCompare(y.name));
  return result;
}

/** Catalogs of the active store, for the book form's "Shown in" choice, by name. */
export function listCatalogs() {
  return models.Catalog.findAll({
    include: [{ association: 'store', where: { isActive: true }, attributes: [] }],
    order: [
      ['name', 'ASC'],
      ['id', 'ASC'],
    ],
  });
}

// ---- Create and update ---------------------------------------------------------------

/**
 * Lower-case words joined by dashes: "Café Society!" → "cafe-society". Text with no Latin
 * letters or digits (e.g. Hindi) gives the fallback. At most `max` characters, cut at a
 * dash, which leaves room for a "-123" suffix within the column.
 */
export function slugify(text: string, { fallback = 'book', max = 240 } = {}): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const short = slug.length > max ? slug.slice(0, max).replace(/-[^-]*$/, '') : slug;
  return short || fallback;
}

type SlugModel =
  typeof models.Book | typeof models.Author | typeof models.Publisher | typeof models.Category;

/** The base slug, or base-2, base-3, ... (the first one no other row of the table uses). */
export async function uniqueSlug(
  base: string,
  model: SlugModel = models.Book,
  transaction?: Transaction,
): Promise<string> {
  const rows = await (model as typeof models.Book).findAll({
    attributes: ['slug'],
    where: { slug: { [Op.or]: [base, { [Op.like]: `${likeEscape(base)}-%` }] } },
    transaction,
  });
  const used = new Set(rows.map((r) => r.slug));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
}

type FieldErrors = Record<string, string>;
const invalid = (fieldErrors: FieldErrors) =>
  appError('BAD_USER_INPUT', 'Some fields are not valid.', { fieldErrors });

/** Checks references, uniqueness and cover files; all problems at once, as field errors. */
async function checkBook(input: AdminBookInput, bookId: string | null, transaction: Transaction) {
  const errors: FieldErrors = {};
  // One after another: a transaction uses a single connection.
  const author = await models.Author.findByPk(input.authorId, { transaction });
  const publisher = input.publisherId
    ? await models.Publisher.findByPk(input.publisherId, { transaction })
    : null;
  const format = await models.BookFormat.findOne({
    where: { code: input.formatCode },
    transaction,
  });
  const language = await models.Language.findOne({
    where: { code: input.languageCode },
    transaction,
  });
  const categoryCount = await models.Category.count({
    where: { id: input.categoryIds },
    transaction,
  });
  const catalogCount = await models.Catalog.count({ where: { id: input.catalogIds }, transaction });
  if (!author) errors['input.authorId'] = 'This writer no longer exists. Choose another.';
  if (input.publisherId && !publisher)
    errors['input.publisherId'] = 'This publisher no longer exists. Choose another.';
  if (!format) errors['input.formatCode'] = 'Choose a format';
  if (!language) errors['input.languageCode'] = 'Choose a language';
  if (categoryCount !== input.categoryIds.length)
    errors['input.categoryIds'] = 'A chosen category no longer exists. Choose again.';
  if (catalogCount !== input.catalogIds.length)
    errors['input.catalogIds'] = 'A chosen catalog no longer exists. Choose again.';

  const notSelf = bookId ? { id: { [Op.ne]: bookId } } : {};
  if (
    input.slug &&
    (await models.Book.findOne({ where: { slug: input.slug, ...notSelf }, transaction }))
  )
    errors['input.slug'] = 'Another book already uses this slug';
  if (input.isbn) {
    const [clash] = await sequelize.query<{ title: string }>(
      `SELECT title FROM books
        WHERE upper(regexp_replace(isbn, '[^0-9Xx]', '', 'g')) = :key
          ${bookId ? 'AND id <> :bookId' : ''} LIMIT 1`,
      { replacements: { key: isbnKey(input.isbn), bookId }, type: QueryTypes.SELECT, transaction },
    );
    if (clash) errors['input.isbn'] = `“${clash.title}” already has this ISBN`;
  }

  if (!uploadExists(input.coverFront))
    errors['input.coverFront'] = 'The front cover file was not found. Upload it again.';
  if (input.coverBack && !uploadExists(input.coverBack))
    errors['input.coverBack'] = 'The back cover file was not found. Upload it again.';

  if (Object.keys(errors).length) throw invalid(errors);
  return { formatId: format!.id, languageId: language!.id };
}

/** Book columns from the form (slug and active status are handled by the callers). */
function bookValues(input: AdminBookInput, ids: { formatId: number; languageId: number }) {
  return {
    title: input.title,
    shortDescription: input.shortDescription,
    description: input.description,
    isbn: input.isbn,
    authorId: input.authorId,
    publisherId: input.publisherId,
    formatId: ids.formatId,
    languageId: ids.languageId,
    primaryCategoryId: input.primaryCategoryId,
    price: input.price,
    stockQty: input.stockQty,
    publishedAt: input.publishedAt,
    coverFrontUrl: input.coverFront,
    coverBackUrl: input.coverBack,
  };
}

/** Replaces the book's category tags and catalogs. */
async function setLinks(bookId: string, input: AdminBookInput, transaction: Transaction) {
  await models.BookCategory.destroy({ where: { bookId }, transaction });
  await models.BookCategory.bulkCreate(
    input.categoryIds.map((categoryId) => ({ bookId, categoryId })),
    { transaction },
  );
  await models.CatalogBook.destroy({ where: { bookId }, transaction });
  await models.CatalogBook.bulkCreate(
    input.catalogIds.map((catalogId) => ({ bookId, catalogId })),
    { transaction },
  );
}

/** Two saves at once can both pass the checks; the unique indexes then decide. */
async function withUniqueErrors<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    const field = Object.keys(error.fields).includes('isbn') ? 'isbn' : 'slug';
    throw invalid({
      [`input.${field}`]:
        field === 'isbn'
          ? 'Another book already has this ISBN'
          : 'Another book already uses this slug',
    });
  }
}

export async function createBook(input: AdminBookInput): Promise<Book> {
  const id = await withUniqueErrors(() =>
    sequelize.transaction(async (transaction) => {
      const ids = await checkBook(input, null, transaction);
      const slug = input.slug ?? (await uniqueSlug(slugify(input.title), models.Book, transaction));
      const book = await models.Book.create(
        { ...bookValues(input, ids), slug, isActive: true },
        { transaction },
      );
      await setLinks(book.id, input, transaction);
      return book.id;
    }),
  );
  return (await getAdminBook(id))!;
}

export async function updateBook(bookId: string, input: AdminBookInput): Promise<Book> {
  await withUniqueErrors(() =>
    sequelize.transaction(async (transaction) => {
      const book = await models.Book.findByPk(bookId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!book) throw appError('NOT_FOUND', 'Book not found.');
      const ids = await checkBook(input, bookId, transaction);
      // An empty slug keeps the current one, so shared links keep working.
      await book.update(
        { ...bookValues(input, ids), slug: input.slug ?? book.slug },
        { transaction },
      );
      await setLinks(bookId, input, transaction);
    }),
  );
  return (await getAdminBook(bookId))!;
}

/**
 * Shows or hides a book in the shop (BR-10). Hidden books leave the catalogue, search,
 * carts and wishlists at once; past orders keep their own copy and do not change.
 */
export async function setBookActive(bookId: string, active: boolean): Promise<Book> {
  const [count] = await models.Book.update({ isActive: active }, { where: { id: bookId } });
  if (count === 0) throw appError('NOT_FOUND', 'Book not found.');
  return (await getAdminBook(bookId))!;
}

/**
 * Sets the copies in stock (FR-ADM-09), from the book list. A plain set, not an add: the
 * admin types the count they see on the shelf. Orders placed meanwhile take from the new count.
 */
export async function setBookStock(bookId: string, stockQty: number): Promise<Book> {
  const [count] = await models.Book.update({ stockQty }, { where: { id: bookId } });
  if (count === 0) throw appError('NOT_FOUND', 'Book not found.');
  return (await getAdminBook(bookId))!;
}
