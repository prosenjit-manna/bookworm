// Books, writers and publishers for the catalogue (T-5.3, FR-CAT-02..08).
// Lists run in two steps: one SQL query finds the ids of the requested page (search,
// filters, entitlement, sort, pagination), then one Sequelize query loads those books
// with their author, publisher, format, language and categories. No N+1 queries.

import { QueryTypes } from 'sequelize';
import { storeConfig } from '../config/storeConfig.js';
import { sequelize } from '../db/sequelize.js';
import type { RoleCode } from '../graphql/context.js';
import { models } from '../models/index.js';
import type { Book } from '../models/Book.js';
import { VISIBLE_BOOK_SQL } from './entitlementService.js';

export type BookSort =
  'relevance' | 'price_asc' | 'price_desc' | 'newest' | 'bestselling' | 'rating';

export interface BookFilter {
  search?: string;
  /** The category and its sub-categories (see categoryIdsWithDescendants). */
  categoryIds?: string[];
  authorId?: string;
  publisherId?: string;
  languageCodes?: string[];
  formatCodes?: string[];
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
}

export interface PageArgs {
  page: number;
  pageSize: number;
}

export interface PageResult<T> {
  items: T[];
  pageInfo: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}

export function toPage<T>(items: T[], { page, pageSize }: PageArgs, totalCount: number) {
  const totalPages = Math.ceil(totalCount / pageSize);
  return {
    items,
    pageInfo: { page, pageSize, totalCount, totalPages, hasNextPage: page < totalPages },
  };
}

/** Escapes LIKE wildcards so a search for "100%" matches the text "100%". */
export const likeEscape = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** Searches shorter than this use substring matching only (fuzzy matching is too loose). */
const FUZZY_MIN_LENGTH = 4;

// Every order ends with title and id, so pages never overlap or skip books.
export const TIE_BREAK = 'b.title ASC, b.id ASC';
const SORT_SQL: Record<Exclude<BookSort, 'relevance'>, string> = {
  price_asc: `b.price ASC, ${TIE_BREAK}`,
  price_desc: `b.price DESC, ${TIE_BREAK}`,
  newest: `b.published_at DESC NULLS LAST, ${TIE_BREAK}`,
  bestselling: `b.copies_sold DESC, ${TIE_BREAK}`,
  rating: `b.rating_avg DESC, b.rating_count DESC, ${TIE_BREAK}`,
};
/** Relevance with a search: exact title, title prefix, title, writer, publisher, then fuzzy. */
const RELEVANCE_SEARCH_SQL = `CASE
    WHEN lower(b.title) = lower(:term) THEN 0
    WHEN b.title ILIKE :prefix THEN 1
    WHEN b.title ILIKE :pattern THEN 2
    WHEN a.name ILIKE :pattern THEN 3
    WHEN p.name ILIKE :pattern THEN 4
    ELSE 5 END,
  similarity(b.title, :term) DESC, b.copies_sold DESC, ${TIE_BREAK}`;
/** Relevance without a search (browsing): popular first, then newest. */
const RELEVANCE_BROWSE_SQL = `b.copies_sold DESC, b.published_at DESC NULLS LAST, ${TIE_BREAK}`;

const BOOK_FROM = `FROM books b
  JOIN authors a ON a.id = b.author_id
  LEFT JOIN publishers p ON p.id = b.publisher_id
  JOIN book_formats f ON f.id = b.format_id
  JOIN languages l ON l.id = b.language_id`;

function bookWhere(roleCode: RoleCode, filter: BookFilter) {
  const conditions = [VISIBLE_BOOK_SQL];
  const replacements: Record<string, unknown> = { roleCode };
  const add = (sql: string, values: Record<string, unknown> = {}) => {
    conditions.push(sql);
    Object.assign(replacements, values);
  };

  if (filter.categoryIds) {
    if (filter.categoryIds.length === 0) add('FALSE');
    else
      add(
        `EXISTS (SELECT 1 FROM book_categories bc
                  WHERE bc.book_id = b.id AND bc.category_id IN (:categoryIds))`,
        { categoryIds: filter.categoryIds },
      );
  }
  if (filter.authorId) add('b.author_id = :authorId', { authorId: filter.authorId });
  if (filter.publisherId) add('b.publisher_id = :publisherId', { publisherId: filter.publisherId });
  if (filter.languageCodes)
    add('l.code IN (:languageCodes)', { languageCodes: filter.languageCodes });
  if (filter.formatCodes) add('f.code IN (:formatCodes)', { formatCodes: filter.formatCodes });
  if (filter.minPrice !== undefined) add('b.price >= :minPrice', { minPrice: filter.minPrice });
  if (filter.maxPrice !== undefined) add('b.price <= :maxPrice', { maxPrice: filter.maxPrice });
  // eBooks have no stock count; they are always available.
  if (filter.inStockOnly) add('(f.is_digital OR b.stock_qty > 0)');
  if (filter.search) {
    const term = filter.search;
    const fuzzy = term.length >= FUZZY_MIN_LENGTH ? ' OR b.title % :term' : '';
    add(`(b.title ILIKE :pattern OR a.name ILIKE :pattern OR p.name ILIKE :pattern${fuzzy})`, {
      term,
      pattern: `%${likeEscape(term)}%`,
      prefix: `${likeEscape(term)}%`,
    });
  }
  return { where: conditions.join('\n  AND '), replacements };
}

/** Loads books by id with everything a book card needs, in the order of `ids`. */
export async function loadBooks(ids: readonly string[]): Promise<Book[]> {
  if (ids.length === 0) return [];
  const rows = await models.Book.findAll({
    where: { id: [...ids] },
    include: [
      { association: 'author' },
      { association: 'publisher' },
      { association: 'format' },
      { association: 'language' },
      { association: 'categories', through: { attributes: [] } },
    ],
  });
  const byId = new Map(rows.map((b) => [b.id, b]));
  return ids.map((id) => byId.get(id)).filter((b): b is Book => b !== undefined);
}

/** Catalogue listing: search, filters, entitlement, sort and pagination. */
export async function searchBooks(
  roleCode: RoleCode,
  filter: BookFilter,
  sort: BookSort,
  page: PageArgs,
): Promise<PageResult<Book>> {
  const { where, replacements } = bookWhere(roleCode, filter);
  const [{ count }] = await sequelize.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count ${BOOK_FROM} WHERE ${where}`,
    { replacements, type: QueryTypes.SELECT },
  );
  const offset = (page.page - 1) * page.pageSize;
  if (count === 0 || offset >= count) return toPage([], page, count);

  const order =
    sort === 'relevance'
      ? filter.search
        ? RELEVANCE_SEARCH_SQL
        : RELEVANCE_BROWSE_SQL
      : SORT_SQL[sort];
  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id ${BOOK_FROM} WHERE ${where} ORDER BY ${order} LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit: page.pageSize, offset }, type: QueryTypes.SELECT },
  );
  return toPage(await loadBooks(rows.map((r) => r.id)), page, count);
}

/** One visible book by id or slug, or null (hidden and missing books look the same). */
export async function findBook(
  roleCode: RoleCode,
  key: { id?: string; slug?: string },
): Promise<Book | null> {
  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id FROM books b
      WHERE ${key.id ? 'b.id = :id' : 'b.slug = :slug'} AND ${VISIBLE_BOOK_SQL}`,
    { replacements: { ...key, roleCode }, type: QueryTypes.SELECT },
  );
  return rows.length ? ((await loadBooks([rows[0].id]))[0] ?? null) : null;
}

// ---- Home sections (T-5.4, FR-CAT-09) ---------------------------------------------------

/** Orders whose copies count as sold: paid and not cancelled, refunded or returned. */
export const SOLD_STATUSES = ['confirmed', 'shipped', 'delivered'];

/**
 * Bestsellers this Month: most copies sold in orders confirmed since the 1st of the current
 * month (store time zone). Books with the same or no sales this month follow by all-time
 * copies sold, so the section stays full early in the month.
 */
export async function bestsellersThisMonth(roleCode: RoleCode, limit: number): Promise<Book[]> {
  const rows = await sequelize.query<{ id: string }>(
    `WITH month_sales AS (
       SELECT oi.book_id, SUM(oi.quantity) AS sold
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
        WHERE o.status IN (:soldStatuses)
          AND o.confirmed_at >= date_trunc('month', now() AT TIME ZONE :tz) AT TIME ZONE :tz
          AND oi.book_id IS NOT NULL
        GROUP BY oi.book_id)
     SELECT b.id
       FROM books b
       LEFT JOIN month_sales ms ON ms.book_id = b.id
      WHERE ${VISIBLE_BOOK_SQL}
      ORDER BY COALESCE(ms.sold, 0) DESC, b.copies_sold DESC, ${TIE_BREAK}
      LIMIT :limit`,
    {
      replacements: { roleCode, limit, tz: storeConfig.timezone, soldStatuses: SOLD_STATUSES },
      type: QueryTypes.SELECT,
    },
  );
  return loadBooks(rows.map((r) => r.id));
}

/** New Launches: most recently published, up to today (store time zone); no future dates. */
export async function newLaunches(roleCode: RoleCode, limit: number): Promise<Book[]> {
  const rows = await sequelize.query<{ id: string }>(
    `SELECT b.id
       FROM books b
      WHERE ${VISIBLE_BOOK_SQL}
        AND b.published_at <= (now() AT TIME ZONE :tz)::date
      ORDER BY b.published_at DESC, ${TIE_BREAK}
      LIMIT :limit`,
    { replacements: { roleCode, limit, tz: storeConfig.timezone }, type: QueryTypes.SELECT },
  );
  return loadBooks(rows.map((r) => r.id));
}

// ---- Writers and publishers ("brands", FR-CAT-04) ----------------------------------------
// Only writers and publishers with at least one book the user can see are listed or found,
// so a members-only writer does not show up as an empty page for guests.

type Brand = 'author' | 'publisher';
const BRAND_TABLE = { author: 'authors', publisher: 'publishers' } as const;

function brandWhere(brand: Brand) {
  return `EXISTS (SELECT 1 FROM books b WHERE b.${brand}_id = x.id AND ${VISIBLE_BOOK_SQL})`;
}

async function listBrands(
  brand: Brand,
  roleCode: RoleCode,
  search: string | undefined,
  page: PageArgs,
) {
  const where = brandWhere(brand) + (search ? ' AND x.name ILIKE :pattern' : '');
  const replacements = { roleCode, pattern: search ? `%${likeEscape(search)}%` : undefined };
  const from = `FROM ${BRAND_TABLE[brand]} x WHERE ${where}`;
  const [{ count }] = await sequelize.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count ${from}`,
    { replacements, type: QueryTypes.SELECT },
  );
  const offset = (page.page - 1) * page.pageSize;
  if (count === 0 || offset >= count) return { ids: [], count };
  const rows = await sequelize.query<{ id: string }>(
    `SELECT x.id ${from} ORDER BY x.name ASC, x.id ASC LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit: page.pageSize, offset }, type: QueryTypes.SELECT },
  );
  return { ids: rows.map((r) => r.id), count };
}

async function findBrandId(brand: Brand, roleCode: RoleCode, key: { id?: string; slug?: string }) {
  const rows = await sequelize.query<{ id: string }>(
    `SELECT x.id FROM ${BRAND_TABLE[brand]} x
      WHERE ${key.id ? 'x.id = :id' : 'x.slug = :slug'} AND ${brandWhere(brand)}`,
    { replacements: { ...key, roleCode }, type: QueryTypes.SELECT },
  );
  return rows[0]?.id ?? null;
}

const byName = {
  order: [
    ['name', 'ASC'],
    ['id', 'ASC'],
  ] as [string, string][],
};

export async function listAuthors(roleCode: RoleCode, search: string | undefined, page: PageArgs) {
  const { ids, count } = await listBrands('author', roleCode, search, page);
  const items = ids.length ? await models.Author.findAll({ where: { id: ids }, ...byName }) : [];
  return toPage(items, page, count);
}

export async function listPublishers(
  roleCode: RoleCode,
  search: string | undefined,
  page: PageArgs,
) {
  const { ids, count } = await listBrands('publisher', roleCode, search, page);
  const items = ids.length ? await models.Publisher.findAll({ where: { id: ids }, ...byName }) : [];
  return toPage(items, page, count);
}

export async function findAuthor(roleCode: RoleCode, key: { id?: string; slug?: string }) {
  const id = await findBrandId('author', roleCode, key);
  return id ? models.Author.findByPk(id) : null;
}

export async function findPublisher(roleCode: RoleCode, key: { id?: string; slug?: string }) {
  const id = await findBrandId('publisher', roleCode, key);
  return id ? models.Publisher.findByPk(id) : null;
}
