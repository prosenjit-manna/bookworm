// Admin Console: books (T-11.7, FR-ADM-07, FR-ADM-08, BR-10). Enum values arrive in upper
// case from the API and are lower-cased here, like the other admin mappers.

import { gql, type ApolloCache, type TypedDocumentNode } from '@apollo/client';
import type { ImageValue } from '../../components/admin/ImageUpload';

export type AdminBookSort =
  | 'newest'
  | 'title'
  | 'title_desc'
  | 'price_low'
  | 'price_high'
  | 'stock_low'
  | 'stock_high'
  | 'sold_high'
  | 'sold_low';
export type AdminBookStatus = 'active' | 'inactive';
/** Stock filter: printed books at or below the low-stock threshold, or at 0 (T-11.8). */
export type AdminBookStock = 'low' | 'out';
type RoleCode = 'guest' | 'customer' | 'admin';

export interface AdminCatalog {
  id: string;
  name: string;
  isActive: boolean;
  visibleTo: RoleCode[];
}

interface RawCatalog {
  id: string;
  name: string;
  isActive: boolean;
  visibleTo: { code: string }[];
}

const toCatalog = (c: RawCatalog): AdminCatalog => ({
  id: c.id,
  name: c.name,
  isActive: c.isActive,
  visibleTo: c.visibleTo.map((r) => r.code.toLowerCase() as RoleCode),
});

export type BookAudience = 'everyone' | 'members' | 'nobody';

/** Who sees a book in the shop: the roles of its active catalogs (FR-CAT-05). */
export function bookAudience(catalogs: readonly AdminCatalog[]): BookAudience {
  const roles = new Set(catalogs.filter((c) => c.isActive).flatMap((c) => c.visibleTo));
  if (roles.has('guest')) return 'everyone';
  if (roles.has('customer')) return 'members';
  return 'nobody';
}

export const audienceLabel: Record<BookAudience, string> = {
  everyone: 'Everyone',
  members: 'Members only',
  nobody: 'Not in the shop',
};

// ---- List --------------------------------------------------------------------

const CATALOG_FIELDS = `id name isActive visibleTo { code }`;

const ROW_FIELDS = gql`
  fragment AdminBookRowFields on Book {
    id
    slug
    title
    price
    stockQty
    copiesSold
    isActive
    coverFrontUrl
    author {
      id
      name
    }
    format {
      code
      name
      isDigital
    }
    catalogs {
      ${CATALOG_FIELDS}
    }
  }
`;

interface RawRow {
  id: string;
  slug: string;
  title: string;
  price: string;
  stockQty: number;
  copiesSold: number;
  isActive: boolean;
  coverFrontUrl: string;
  author: { id: string; name: string };
  format: { code: string; name: string; isDigital: boolean };
  catalogs: RawCatalog[];
}

export interface AdminBookRow {
  id: string;
  slug: string;
  title: string;
  price: number;
  stockQty: number;
  copiesSold: number;
  isActive: boolean;
  coverFrontUrl: string;
  authorName: string;
  formatName: string;
  isDigital: boolean;
  audience: BookAudience;
}

export const toAdminBookRow = (b: RawRow): AdminBookRow => ({
  id: b.id,
  slug: b.slug,
  title: b.title,
  price: Number(b.price),
  stockQty: b.stockQty,
  copiesSold: b.copiesSold,
  isActive: b.isActive,
  coverFrontUrl: b.coverFrontUrl,
  authorName: b.author.name,
  formatName: b.format.name,
  isDigital: b.format.isDigital,
  audience: bookAudience(b.catalogs.map(toCatalog)),
});

export interface AdminBooksVariables {
  filter: { search?: string; status?: string; formatCode?: string; stock?: string };
  sort: string;
  page: { page: number; pageSize: number };
}

export const ADMIN_BOOKS_QUERY: TypedDocumentNode<
  {
    adminBooks: { items: RawRow[]; pageInfo: { totalCount: number; totalPages: number } };
    bookFormats: { code: string; name: string }[];
  },
  AdminBooksVariables
> = gql`
  ${ROW_FIELDS}
  query AdminBooks($filter: AdminBookFilter, $sort: AdminBookSort, $page: PageInput) {
    adminBooks(filter: $filter, sort: $sort, page: $page) {
      items {
        ...AdminBookRowFields
      }
      pageInfo {
        totalCount
        totalPages
      }
    }
    bookFormats {
      code
      name
    }
  }
`;

// ---- Form ----------------------------------------------------------------------

const FORM_FIELDS = gql`
  ${ROW_FIELDS}
  fragment AdminBookFormFields on Book {
    ...AdminBookRowFields
    shortDescription
    description
    isbn
    publishedAt
    coverBackUrl
    publisher {
      id
    }
    language {
      code
    }
    categories {
      id
    }
    primaryCategory {
      id
    }
  }
`;

interface RawFormBook extends RawRow {
  shortDescription: string;
  description: string | null;
  isbn: string | null;
  publishedAt: string | null;
  coverBackUrl: string | null;
  publisher: { id: string } | null;
  language: { code: string };
  categories: { id: string }[];
  primaryCategory: { id: string } | null;
}

/** The book form's fields, as the inputs hold them (numbers as text). */
export interface BookFormValues {
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  isbn: string;
  authorId: string;
  publisherId: string;
  formatCode: string;
  languageCode: string;
  categoryIds: string[];
  primaryCategoryId: string;
  price: string;
  stockQty: string;
  publishedAt: string;
  coverFront: ImageValue | null;
  coverBack: ImageValue | null;
  catalogIds: string[];
}

/** A saved book in the form. Current images use their URL as the path (the API accepts it). */
export interface AdminBookDetail {
  id: string;
  slug: string;
  title: string;
  isActive: boolean;
  copiesSold: number;
  audience: BookAudience;
  values: BookFormValues;
}

const image = (url: string | null): ImageValue | null => (url ? { path: url, url } : null);

export const toAdminBookDetail = (b: RawFormBook): AdminBookDetail => ({
  id: b.id,
  slug: b.slug,
  title: b.title,
  isActive: b.isActive,
  copiesSold: b.copiesSold,
  audience: bookAudience(b.catalogs.map(toCatalog)),
  values: {
    title: b.title,
    slug: b.slug,
    shortDescription: b.shortDescription,
    description: b.description ?? '',
    isbn: b.isbn ?? '',
    authorId: b.author.id,
    publisherId: b.publisher?.id ?? '',
    formatCode: b.format.code,
    languageCode: b.language.code,
    categoryIds: b.categories.map((c) => c.id),
    primaryCategoryId: b.primaryCategory?.id ?? '',
    price: Number(b.price).toFixed(2),
    stockQty: String(b.stockQty),
    publishedAt: b.publishedAt ?? '',
    coverFront: image(b.coverFrontUrl),
    coverBack: image(b.coverBackUrl),
    catalogIds: b.catalogs.map((c) => c.id),
  },
});

export const ADMIN_BOOK_QUERY: TypedDocumentNode<
  { adminBook: RawFormBook | null },
  { id: string }
> = gql`
  ${FORM_FIELDS}
  query AdminBook($id: ID!) {
    adminBook(id: $id) {
      ...AdminBookFormFields
    }
  }
`;

interface RawOptionCategory {
  id: string;
  name: string;
  parent: { id: string } | null;
}

export interface BookFormOptions {
  authors: { id: string; name: string }[];
  publishers: { id: string; name: string }[];
  catalogs: AdminCatalog[];
  /** Parents first, each followed by its sub-categories, e.g. "Fiction › Thriller". */
  categories: { id: string; label: string }[];
  formats: { code: string; name: string; isDigital: boolean }[];
  languages: { code: string; name: string }[];
}

interface RawOptions {
  adminBookOptions: {
    authors: { id: string; name: string }[];
    publishers: { id: string; name: string }[];
    catalogs: RawCatalog[];
  };
  categories: RawOptionCategory[];
  bookFormats: { code: string; name: string; isDigital: boolean }[];
  languages: { code: string; name: string }[];
}

/** Category tree as a flat list: each parent, then its children (the API's sort order). */
function categoryOptions(categories: RawOptionCategory[]) {
  const out: { id: string; label: string }[] = [];
  const add = (parent: RawOptionCategory | null, prefix: string) => {
    for (const c of categories.filter((x) => (x.parent?.id ?? null) === (parent?.id ?? null))) {
      const label = prefix ? `${prefix} › ${c.name}` : c.name;
      out.push({ id: c.id, label });
      add(c, label);
    }
  };
  add(null, '');
  return out;
}

export const toBookFormOptions = (r: RawOptions): BookFormOptions => ({
  authors: r.adminBookOptions.authors,
  publishers: r.adminBookOptions.publishers,
  catalogs: r.adminBookOptions.catalogs.map(toCatalog),
  categories: categoryOptions(r.categories),
  formats: r.bookFormats,
  languages: r.languages,
});

export const ADMIN_BOOK_OPTIONS_QUERY: TypedDocumentNode<RawOptions> = gql`
  query AdminBookOptions {
    adminBookOptions {
      authors {
        id
        name
      }
      publishers {
        id
        name
      }
      catalogs {
        ${CATALOG_FIELDS}
      }
    }
    categories(sidebarOnly: false) {
      id
      name
      parent {
        id
      }
    }
    bookFormats {
      code
      name
      isDigital
    }
    languages {
      code
      name
    }
  }
`;

/** AdminBookInput from the form (after the form's own checks). */
export function toBookInput(v: BookFormValues, sendSlug: boolean) {
  const blank = (s: string) => s.trim() || null;
  return {
    title: v.title.trim(),
    slug: sendSlug ? blank(v.slug) : null,
    shortDescription: v.shortDescription.trim(),
    description: blank(v.description),
    isbn: blank(v.isbn),
    authorId: v.authorId,
    publisherId: v.publisherId || null,
    formatCode: v.formatCode,
    languageCode: v.languageCode,
    categoryIds: v.categoryIds,
    primaryCategoryId: v.primaryCategoryId,
    price: v.price.trim(),
    stockQty: Number(v.stockQty),
    publishedAt: v.publishedAt || null,
    coverFront: v.coverFront?.path ?? '',
    coverBack: v.coverBack?.path ?? null,
    catalogIds: v.catalogIds,
  };
}
export type AdminBookInput = ReturnType<typeof toBookInput>;

export const ADMIN_CREATE_BOOK_MUTATION: TypedDocumentNode<
  { adminCreateBook: RawFormBook },
  { input: AdminBookInput }
> = gql`
  ${FORM_FIELDS}
  mutation AdminCreateBook($input: AdminBookInput!) {
    adminCreateBook(input: $input) {
      ...AdminBookFormFields
    }
  }
`;

export const ADMIN_UPDATE_BOOK_MUTATION: TypedDocumentNode<
  { adminUpdateBook: RawFormBook },
  { id: string; input: AdminBookInput }
> = gql`
  ${FORM_FIELDS}
  mutation AdminUpdateBook($id: ID!, $input: AdminBookInput!) {
    adminUpdateBook(id: $id, input: $input) {
      ...AdminBookFormFields
    }
  }
`;

export const ADMIN_SET_BOOK_ACTIVE_MUTATION: TypedDocumentNode<
  { adminSetBookActive: { id: string; isActive: boolean } },
  { id: string; active: boolean }
> = gql`
  mutation AdminSetBookActive($id: ID!, $active: Boolean!) {
    adminSetBookActive(id: $id, active: $active) {
      id
      isActive
    }
  }
`;

/**
 * After a book changes, drop the cached shop lists (catalogue, home sections, writers,
 * category counts) and admin lists, so the next visit asks the API again and a new or
 * hidden book shows correctly at once.
 */
export function evictCatalogue(cache: ApolloCache) {
  for (const fieldName of ['adminBooks', 'adminAuthors', 'adminPublishers'])
    cache.evict({ id: 'ROOT_QUERY', fieldName });
  evictShopCatalogue(cache);
}

/**
 * Drops the shop's cached book lists and pages, but keeps the admin lists, so a row edited
 * in place (stock) stays where it is until the admin reloads or changes a filter.
 */
export function evictShopCatalogue(cache: ApolloCache) {
  for (const fieldName of [
    'books',
    'book',
    'bestsellersThisMonth',
    'newLaunches',
    'authors',
    'author',
    'publishers',
    'publisher',
    'categories',
    'category',
  ])
    cache.evict({ id: 'ROOT_QUERY', fieldName });
  cache.gc();
}

/** Copies in stock, edited in the book list (T-11.8, FR-ADM-09). */
export const ADMIN_SET_BOOK_STOCK_MUTATION: TypedDocumentNode<
  { adminSetBookStock: { id: string; stockQty: number } },
  { id: string; stockQty: number }
> = gql`
  mutation AdminSetBookStock($id: ID!, $stockQty: Int!) {
    adminSetBookStock(id: $id, stockQty: $stockQty) {
      id
      stockQty
    }
  }
`;
