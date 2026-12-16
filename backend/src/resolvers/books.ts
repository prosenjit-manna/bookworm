// Catalogue queries (T-5.3, FR-CAT-02..08): books with search, filters, sort and
// pagination; book by id or slug; writers and publishers with their books.
// Home sections Bestsellers this Month and New Launches (T-5.4, FR-CAT-09).
// Book detail fields incl. the tentative delivery date (T-5.5, FR-PDP-01..07, BR-02).
// Every list follows the user's entitlement (FR-CAT-05) through bookService.

import { z } from 'zod';
import { cached, type GraphQLContext } from '../graphql/context.js';
import {
  bookFilterInput,
  bookSort,
  lookupArgs,
  pageInput,
  searchText,
  sectionLimit,
  validate,
} from '../graphql/validation.js';
import type { Author } from '../models/Author.js';
import type { Book } from '../models/Book.js';
import type { BookFormat } from '../models/BookFormat.js';
import type { Category } from '../models/Category.js';
import type { Language } from '../models/Language.js';
import type { Publisher } from '../models/Publisher.js';
import { models } from '../models/index.js';
import { uploadUrl } from '../utils/uploads.js';
import {
  bestsellersThisMonth,
  findAuthor,
  findBook,
  findPublisher,
  listAuthors,
  listPublishers,
  newLaunches,
  searchBooks,
  type BookFilter,
} from '../services/bookService.js';
import {
  categoryIdsWithDescendants,
  listBookFormats,
  listLanguages,
} from '../services/catalogService.js';
import { estimatedDeliveryDate } from '../services/deliveryService.js';
import { allCategories } from './catalogue.js';

/** One object, so field errors read "filter.minPrice", "page.pageSize", ... */
const listArgs = z.object({ filter: bookFilterInput, sort: bookSort, page: pageInput });
const brandListArgs = z.object({ search: searchText, page: pageInput });
const sectionArgs = z.object({ limit: sectionLimit });

interface ListArgs {
  filter?: unknown;
  sort?: unknown;
  page?: unknown;
}

/** Turns validated BookFilter input into service filters (slugs → ids). */
async function toServiceFilter(
  ctx: GraphQLContext,
  input: z.infer<typeof bookFilterInput>,
): Promise<BookFilter | null> {
  const filter: BookFilter = {
    search: input.search,
    authorId: input.authorId,
    publisherId: input.publisherId,
    languageCodes: input.languageCodes,
    formatCodes: input.formatCodes,
    minPrice: input.minPrice,
    maxPrice: input.maxPrice,
    inStockOnly: input.inStockOnly,
  };
  if (input.categorySlug) {
    filter.categoryIds = categoryIdsWithDescendants(await allCategories(ctx), input.categorySlug);
  }
  // A slug that matches no visible writer/publisher gives an empty list, like an unknown id.
  if (input.authorSlug) {
    const author = await findAuthor(ctx.roleCode, { slug: input.authorSlug });
    if (!author || (filter.authorId && filter.authorId !== author.id)) return null;
    filter.authorId = author.id;
  }
  if (input.publisherSlug) {
    const publisher = await findPublisher(ctx.roleCode, { slug: input.publisherSlug });
    if (!publisher || (filter.publisherId && filter.publisherId !== publisher.id)) return null;
    filter.publisherId = publisher.id;
  }
  return filter;
}

async function listBooks(ctx: GraphQLContext, args: ListArgs, fixed: BookFilter = {}) {
  const { filter: input, sort, page } = validate(listArgs, args);
  const filter = await toServiceFilter(ctx, input);
  if (!filter) return emptyPage(page);
  return searchBooks(ctx.roleCode, { ...filter, ...fixed }, sort, page);
}

const emptyPage = (page: { page: number; pageSize: number }) => ({
  items: [],
  pageInfo: { ...page, totalCount: 0, totalPages: 0, hasNextPage: false },
});

/** Loaded with the book in list queries; looked up (once per request) otherwise. */
function included<T>(book: Book, association: string): T | undefined {
  return book.get(association) as T | undefined;
}

const formats = (ctx: GraphQLContext) => cached(ctx, 'formats', listBookFormats);
const languages = (ctx: GraphQLContext) => cached(ctx, 'languages', listLanguages);

async function formatOf(book: Book, ctx: GraphQLContext) {
  return (
    included<BookFormat>(book, 'format') ?? (await formats(ctx)).find((f) => f.id === book.formatId)
  );
}

/** Parents before sub-categories, e.g. [Fiction, Thriller] (card tags). */
function sortTags(categories: Category[]) {
  return [...categories].sort(
    (a, b) =>
      Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)) ||
      a.sortOrder - b.sortOrder ||
      a.name.localeCompare(b.name),
  );
}

export const bookResolvers = {
  Query: {
    books: (_: unknown, args: ListArgs, ctx: GraphQLContext) => listBooks(ctx, args),
    book: (_: unknown, args: { id?: string; slug?: string }, ctx: GraphQLContext) =>
      findBook(ctx.roleCode, validate(lookupArgs, args)),
    /** Home sections (T-5.4, FR-CAT-09). */
    bestsellersThisMonth: (_: unknown, args: { limit?: number }, ctx: GraphQLContext) =>
      bestsellersThisMonth(ctx.roleCode, validate(sectionArgs, args).limit),
    newLaunches: (_: unknown, args: { limit?: number }, ctx: GraphQLContext) =>
      newLaunches(ctx.roleCode, validate(sectionArgs, args).limit),
    authors: (_: unknown, args: { search?: string; page?: unknown }, ctx: GraphQLContext) => {
      const { search, page } = validate(brandListArgs, args);
      return listAuthors(ctx.roleCode, search, page);
    },
    author: (_: unknown, args: { id?: string; slug?: string }, ctx: GraphQLContext) =>
      findAuthor(ctx.roleCode, validate(lookupArgs, args)),
    publishers: (_: unknown, args: { search?: string; page?: unknown }, ctx: GraphQLContext) => {
      const { search, page } = validate(brandListArgs, args);
      return listPublishers(ctx.roleCode, search, page);
    },
    publisher: (_: unknown, args: { id?: string; slug?: string }, ctx: GraphQLContext) =>
      findPublisher(ctx.roleCode, validate(lookupArgs, args)),
  },

  Author: {
    photoUrl: (author: Author) => uploadUrl(author.photoUrl),
    books: (author: Author, args: ListArgs, ctx: GraphQLContext) =>
      listBooks(ctx, { sort: args.sort, page: args.page }, { authorId: author.id }),
  },

  Publisher: {
    books: (publisher: Publisher, args: ListArgs, ctx: GraphQLContext) =>
      listBooks(ctx, { sort: args.sort, page: args.page }, { publisherId: publisher.id }),
  },

  Book: {
    coverFrontUrl: (book: Book) => uploadUrl(book.coverFrontUrl),
    coverBackUrl: (book: Book) => uploadUrl(book.coverBackUrl),
    author: (book: Book, _: unknown, ctx: GraphQLContext) =>
      included<Author>(book, 'author') ??
      cached(ctx, `author:${book.authorId}`, () => models.Author.findByPk(book.authorId)),
    publisher: (book: Book, _: unknown, ctx: GraphQLContext) => {
      if (!book.publisherId) return null;
      const id = book.publisherId;
      return (
        included<Publisher>(book, 'publisher') ??
        cached(ctx, `publisher:${id}`, () => models.Publisher.findByPk(id))
      );
    },
    format: (book: Book, _: unknown, ctx: GraphQLContext) => formatOf(book, ctx),
    language: async (book: Book, _: unknown, ctx: GraphQLContext) =>
      included<Language>(book, 'language') ??
      (await languages(ctx)).find((l) => l.id === book.languageId),
    categories: async (book: Book, _: unknown, ctx: GraphQLContext) => {
      const loaded = included<Category[]>(book, 'categories');
      if (loaded) return sortTags(loaded);
      const links = await models.BookCategory.findAll({ where: { bookId: book.id } });
      const ids = new Set(links.map((l) => l.categoryId));
      return sortTags((await allCategories(ctx)).filter((c) => ids.has(c.id)));
    },
    primaryCategory: async (book: Book, _: unknown, ctx: GraphQLContext) =>
      (await allCategories(ctx)).find((c) => c.id === book.primaryCategoryId) ?? null,
    /** Root-to-leaf path of the primary category, e.g. [Non-Fiction, Self Help]. FR-PDP-02 */
    breadcrumb: async (book: Book, _: unknown, ctx: GraphQLContext) => {
      const all = await allCategories(ctx);
      const path: Category[] = [];
      let current = all.find((c) => c.id === book.primaryCategoryId);
      while (current && path.length < 10) {
        path.unshift(current);
        const parentId: string | null = current.parentId;
        current = parentId ? all.find((c) => c.id === parentId) : undefined;
      }
      return path;
    },
    /** eBooks have no stock count and are always available. */
    inStock: async (book: Book, _: unknown, ctx: GraphQLContext) =>
      Boolean((await formatOf(book, ctx))?.isDigital) || book.stockQty > 0,
    ratingAvg: (book: Book) => Number(book.ratingAvg),
    /** "Delivery by" date: today + delivery.estimateDays (store time zone); today for eBooks. */
    estimatedDeliveryDate: async (book: Book, _: unknown, ctx: GraphQLContext) =>
      estimatedDeliveryDate(Boolean((await formatOf(book, ctx))?.isDigital)),
  },
};
