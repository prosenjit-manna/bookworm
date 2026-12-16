// Admin Console: writers and publishers (T-11.9, FR-ADM-10, BR-10).
//
// - The lists show every writer or publisher, also those with no book in the shop (the
//   shop's lists hide them), with the number of books that use each one (any status).
// - The slug is made from the name when none is given (create only), with -2, -3, ... when
//   taken; a given slug that is taken is a field error. Publisher names are unique (case
//   ignored); writer names need not be (two writers can share a name).
// - Delete only works for one that no book uses, inactive books included: books are never
//   deleted (BR-10), so a hidden book still needs its writer. Otherwise IN_USE, with the
//   count. Orders copy the writer's name (BR-11), so they never block a delete.
// - The shop reads writers and publishers live, so My Writers shows a change at once.

import {
  ForeignKeyConstraintError,
  Op,
  QueryTypes,
  UniqueConstraintError,
  type Transaction,
} from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { appError } from '../graphql/errors.js';
import type {
  AdminAuthorInput,
  AdminBrandSort,
  AdminPublisherInput,
} from '../graphql/validation.js';
import type { Author } from '../models/Author.js';
import { models } from '../models/index.js';
import type { Publisher } from '../models/Publisher.js';
import { uploadExists } from '../utils/uploads.js';
import { slugify, uniqueSlug } from './adminBookService.js';
import { likeEscape, toPage, type PageArgs } from './bookService.js';

export type Brand = 'author' | 'publisher';

const TABLE: Record<Brand, string> = { author: 'authors', publisher: 'publishers' };
const MODEL = { author: models.Author, publisher: models.Publisher } as const;
/** Words for messages. */
const NOUN: Record<Brand, string> = { author: 'writer', publisher: 'publisher' };

const SORT_SQL: Record<AdminBrandSort, string> = {
  name: 'x.name ASC, x.id ASC',
  name_desc: 'x.name DESC, x.id DESC',
  books_high: 'book_count DESC, x.name ASC, x.id ASC',
  books_low: 'book_count ASC, x.name ASC, x.id ASC',
};

const BOOK_COUNT = (brand: Brand) =>
  `(SELECT COUNT(*) FROM books b WHERE b.${brand}_id = x.id)::int`;

/** Every writer or publisher: name or slug search, sort, page; with each one's book count. */
export async function listAdminBrands(
  brand: Brand,
  search: string | undefined,
  sort: AdminBrandSort,
  page: PageArgs,
) {
  const where = search ? '(x.name ILIKE :pattern OR x.slug ILIKE :pattern)' : 'TRUE';
  const replacements = { pattern: search ? `%${likeEscape(search)}%` : undefined };
  const [{ count }] = await sequelize.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM ${TABLE[brand]} x WHERE ${where}`,
    { replacements, type: QueryTypes.SELECT },
  );
  const offset = (page.page - 1) * page.pageSize;
  const bookCounts = new Map<string, number>();
  if (count === 0 || offset >= count) return { page: toPage([], page, count), bookCounts };
  const rows = await sequelize.query<{ id: string; book_count: number }>(
    `SELECT x.id, ${BOOK_COUNT(brand)} AS book_count FROM ${TABLE[brand]} x
      WHERE ${where} ORDER BY ${SORT_SQL[sort]} LIMIT :limit OFFSET :offset`,
    {
      replacements: { ...replacements, limit: page.pageSize, offset },
      type: QueryTypes.SELECT,
    },
  );
  for (const row of rows) bookCounts.set(row.id, row.book_count);
  const found = await (MODEL[brand] as typeof models.Author).findAll({
    where: { id: rows.map((r) => r.id) },
  });
  const items = rows.flatMap((r) => found.filter((x) => x.id === r.id));
  return { page: toPage(items, page, count), bookCounts };
}

/** Books (any status) that use this writer or publisher. */
export async function bookCountOf(brand: Brand, id: string): Promise<number> {
  return models.Book.count({ where: { [`${brand}Id`]: id } });
}

// ---- Create, update, delete ---------------------------------------------------------

type FieldErrors = Record<string, string>;
const invalid = (fieldErrors: FieldErrors) =>
  appError('BAD_USER_INPUT', 'Some fields are not valid.', { fieldErrors });

/** Slug clash of a given slug (and for publishers, the name); all problems at once. */
async function checkBrand(
  brand: Brand,
  input: { name: string; slug?: string },
  id: string | null,
  errors: FieldErrors,
) {
  const notSelf = id ? { id: { [Op.ne]: id } } : {};
  const model = MODEL[brand] as typeof models.Author;
  if (input.slug && (await model.findOne({ where: { slug: input.slug, ...notSelf } })))
    errors['input.slug'] = `Another ${NOUN[brand]} already uses this slug`;
  if (
    brand === 'publisher' &&
    (await models.Publisher.findOne({
      where: { name: { [Op.iLike]: likeEscape(input.name) }, ...notSelf },
    }))
  )
    errors['input.name'] = 'Another publisher already has this name';
  if (Object.keys(errors).length) throw invalid(errors);
}

/** Two saves at once can both pass the checks; the unique indexes then decide. */
async function withUniqueErrors<T>(brand: Brand, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    const field = Object.keys(error.fields).includes('name') ? 'name' : 'slug';
    throw invalid({
      [`input.${field}`]:
        field === 'name'
          ? `Another ${NOUN[brand]} already has this name`
          : `Another ${NOUN[brand]} already uses this slug`,
    });
  }
}

/** Slug for a new row: the given one, or one made from the name (made unique, ≤ 150). */
async function newSlug(brand: Brand, input: { name: string; slug?: string }) {
  if (input.slug) return input.slug;
  return uniqueSlug(slugify(input.name, { fallback: NOUN[brand], max: 140 }), MODEL[brand]);
}

function authorErrors(input: AdminAuthorInput): FieldErrors {
  return input.photo && !uploadExists(input.photo)
    ? { 'input.photo': 'The photo file was not found. Upload it again.' }
    : {};
}

export async function createAuthor(input: AdminAuthorInput): Promise<Author> {
  await checkBrand('author', input, null, authorErrors(input));
  return withUniqueErrors('author', async () =>
    models.Author.create({
      name: input.name,
      slug: await newSlug('author', input),
      bio: input.bio,
      photoUrl: input.photo,
    }),
  );
}

export async function updateAuthor(id: string, input: AdminAuthorInput): Promise<Author> {
  const author = await models.Author.findByPk(id);
  if (!author) throw appError('NOT_FOUND', 'Writer not found.');
  await checkBrand('author', input, id, authorErrors(input));
  // An empty slug keeps the current one, so shared links keep working.
  return withUniqueErrors('author', () =>
    author.update({
      name: input.name,
      slug: input.slug ?? author.slug,
      bio: input.bio,
      photoUrl: input.photo,
    }),
  );
}

export async function createPublisher(input: AdminPublisherInput): Promise<Publisher> {
  await checkBrand('publisher', input, null, {});
  return withUniqueErrors('publisher', async () =>
    models.Publisher.create({
      name: input.name,
      slug: await newSlug('publisher', input),
      website: input.website,
    }),
  );
}

export async function updatePublisher(id: string, input: AdminPublisherInput): Promise<Publisher> {
  const publisher = await models.Publisher.findByPk(id);
  if (!publisher) throw appError('NOT_FOUND', 'Publisher not found.');
  await checkBrand('publisher', input, id, {});
  return withUniqueErrors('publisher', () =>
    publisher.update({
      name: input.name,
      slug: input.slug ?? publisher.slug,
      website: input.website,
    }),
  );
}

/** IN_USE: how many books use it (and how many of those are hidden), and what to do. */
async function inUse(brand: Brand, id: string, transaction?: Transaction) {
  const where = { [`${brand}Id`]: id };
  const bookCount = await models.Book.count({ where, transaction });
  const hidden = await models.Book.count({ where: { ...where, isActive: false }, transaction });
  const books = bookCount === 1 ? '1 book uses' : `${bookCount} books use`;
  const hiddenNote =
    hidden === 0 ? '' : hidden === bookCount ? ' (hidden from the shop)' : ` (${hidden} hidden)`;
  return appError(
    'IN_USE',
    `${books} this ${NOUN[brand]}${hiddenNote}. Move ${bookCount === 1 ? 'it' : 'them'} to` +
      ` another ${NOUN[brand]} first; then you can delete this one.`,
    { bookCount },
  );
}

/**
 * Deletes a writer or publisher that no book uses (BR-10). The row is locked first, so a
 * book saved at the same moment either is counted here or fails its own reference check.
 */
export async function deleteBrand(brand: Brand, id: string): Promise<string> {
  try {
    await sequelize.transaction(async (transaction) => {
      const row = await (MODEL[brand] as typeof models.Author).findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!row)
        throw appError('NOT_FOUND', `${brand === 'author' ? 'Writer' : 'Publisher'} not found.`);
      if (await models.Book.count({ where: { [`${brand}Id`]: id }, transaction }))
        throw await inUse(brand, id, transaction);
      await row.destroy({ transaction });
    });
  } catch (error) {
    // books.author_id is ON DELETE RESTRICT: a book saved in between still stops it.
    if (error instanceof ForeignKeyConstraintError) throw await inUse(brand, id);
    throw error;
  }
  return id;
}
