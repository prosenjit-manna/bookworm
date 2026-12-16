// Catalogue operations: books, categories, filter options, writers, publishers, reviews.
// Raw types are what the API sends (Decimal as string, enums in upper case); the
// to* mappers turn them into the UI types in ../../types. FR-CAT-*, FR-PDP-*

import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  Book,
  BookFormat,
  BrandSummary,
  Category,
  Language,
  Review,
  SortOption,
} from '../../types';

// ---- Book fragment ------------------------------------------------------------

/** Fields every book card needs. IDs are fetched so Apollo can normalise the cache. */
export const BOOK_FIELDS = gql`
  fragment BookFields on Book {
    id
    slug
    title
    shortDescription
    price
    coverFrontUrl
    coverBackUrl
    ratingAvg
    ratingCount
    copiesSold
    author {
      id
      slug
      name
      bio
      photoUrl
    }
    publisher {
      id
      slug
      name
    }
    format {
      id
      code
      name
      isDigital
    }
    language {
      id
      code
      name
    }
    categories {
      id
      slug
      name
      parent {
        id
        slug
      }
    }
  }
`;

interface RawCategory {
  id: string;
  slug: string;
  name: string;
  parent: { id: string; slug: string } | null;
}

export interface RawBook extends Omit<Book, 'price' | 'tags'> {
  price: string;
  categories: RawCategory[];
}

export const toCategory = (c: RawCategory): Category => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  parent: c.parent?.slug ?? null,
});

/** Parses the price and orders the genre tags with parents first ("Fiction, Romance"). */
export const toBook = ({ categories, ...b }: RawBook): Book => ({
  ...b,
  price: Number(b.price),
  tags: categories
    .map(toCategory)
    .sort((x, y) => Number(x.parent !== null) - Number(y.parent !== null)),
});

// ---- Sidebar and filter bar ---------------------------------------------------

/** Sidebar categories in display order. FR-CAT-02 */
export const CATEGORIES_QUERY: TypedDocumentNode<{ categories: RawCategory[] }> = gql`
  query Categories {
    categories {
      id
      slug
      name
      parent {
        id
        slug
      }
    }
  }
`;

/** Options for the Language and Format filters. FR-CAT-07 */
export const FILTER_OPTIONS_QUERY: TypedDocumentNode<{
  languages: (Language & { id: string })[];
  bookFormats: (BookFormat & { id: string })[];
}> = gql`
  query FilterOptions {
    languages {
      id
      code
      name
    }
    bookFormats {
      id
      code
      name
      isDigital
    }
  }
`;

/** Price Range filter values, sent to the API as minPrice / maxPrice. FR-CAT-07 */
export const priceRanges = [
  { value: 'under-200', label: 'Under ₹200', minPrice: undefined, maxPrice: '199.99' },
  { value: '200-400', label: '₹200 – ₹400', minPrice: '200.00', maxPrice: '400.00' },
  { value: 'over-400', label: 'Over ₹400', minPrice: '400.01', maxPrice: undefined },
] as const;

// ---- Listing ------------------------------------------------------------------

/** Most books one request returns (the API's page size limit). */
export const MAX_PAGE_SIZE = 50;

export interface BookFilterInput {
  search?: string;
  categorySlug?: string;
  authorSlug?: string;
  publisherSlug?: string;
  languageCodes?: string[];
  formatCodes?: string[];
  minPrice?: string;
  maxPrice?: string;
}

interface BooksVariables {
  filter: BookFilterInput;
  sort: string;
  page: { page: number; pageSize: number };
}

interface BooksQuery {
  books: { items: RawBook[]; pageInfo: { totalCount: number; hasNextPage: boolean } };
}

/** Catalogue search, filters and sort. FR-CAT-03, FR-CAT-06..08 */
export const BOOKS_QUERY: TypedDocumentNode<BooksQuery, BooksVariables> = gql`
  ${BOOK_FIELDS}
  query Books($filter: BookFilter, $sort: BookSort, $page: PageInput) {
    books(filter: $filter, sort: $sort, page: $page) {
      items {
        ...BookFields
      }
      pageInfo {
        totalCount
        hasNextPage
      }
    }
  }
`;

/** Filter bar values → `books` variables (empty values are left out). */
export function booksVariables(input: {
  search: string;
  categorySlug: string;
  authorSlug: string;
  publisherSlug: string;
  language: string;
  format: string;
  priceRange: string;
  sort: SortOption;
}): BooksVariables {
  const range = priceRanges.find((r) => r.value === input.priceRange);
  const filter: BookFilterInput = {
    search: input.search.trim() || undefined,
    categorySlug: input.categorySlug || undefined,
    authorSlug: input.authorSlug || undefined,
    publisherSlug: input.publisherSlug || undefined,
    languageCodes: input.language ? [input.language] : undefined,
    formatCodes: input.format ? [input.format] : undefined,
    minPrice: range?.minPrice,
    maxPrice: range?.maxPrice,
  };
  return { filter, sort: input.sort.toUpperCase(), page: { page: 1, pageSize: MAX_PAGE_SIZE } };
}

/** Home page rows. Recommended for You uses the order history when logged in. FR-CAT-09, BR-05 */
export const HOME_SECTIONS_QUERY: TypedDocumentNode<
  { recommendedBooks: RawBook[]; bestsellersThisMonth: RawBook[]; newLaunches: RawBook[] },
  { limit: number }
> = gql`
  ${BOOK_FIELDS}
  query HomeSections($limit: Int!) {
    recommendedBooks(limit: $limit) {
      ...BookFields
    }
    bestsellersThisMonth(limit: $limit) {
      ...BookFields
    }
    newLaunches(limit: $limit) {
      ...BookFields
    }
  }
`;

/** Names for the results heading ("Books by …"); each part is fetched only when needed. */
export const CATALOG_HEADING_QUERY: TypedDocumentNode<
  {
    author?: { id: string; name: string } | null;
    publisher?: { id: string; name: string } | null;
    category?: { id: string; name: string } | null;
  },
  {
    author: string;
    publisher: string;
    category: string;
    withAuthor: boolean;
    withPublisher: boolean;
    withCategory: boolean;
  }
> = gql`
  query CatalogHeading(
    $author: String!
    $publisher: String!
    $category: String!
    $withAuthor: Boolean!
    $withPublisher: Boolean!
    $withCategory: Boolean!
  ) {
    author(slug: $author) @include(if: $withAuthor) {
      id
      name
    }
    publisher(slug: $publisher) @include(if: $withPublisher) {
      id
      name
    }
    category(slug: $category) @include(if: $withCategory) {
      id
      name
    }
  }
`;

// ---- Book detail ----------------------------------------------------------------

export interface RawBookDetail extends RawBook {
  breadcrumb: { id: string; slug: string; name: string }[];
  relatedBooks: RawBook[];
  reviews: { items: (Review & { createdAt: string })[] };
  myReview: { id: string } | null;
}

/** Book detail page with breadcrumb, reviews and Related Reads. FR-PDP-01..09 */
export const BOOK_DETAIL_QUERY: TypedDocumentNode<
  { book: RawBookDetail | null },
  { slug: string }
> = gql`
  ${BOOK_FIELDS}
  query BookDetail($slug: String!) {
    book(slug: $slug) {
      ...BookFields
      breadcrumb {
        id
        slug
        name
      }
      relatedBooks(limit: 3) {
        ...BookFields
      }
      reviews(page: { pageSize: 50 }) {
        items {
          id
          reviewerName
          rating
          comment
          createdAt
        }
      }
      myReview {
        id
      }
    }
  }
`;

/** Leave a review (1–5 stars, comment up to storeConfig.reviewMaxLength). FR-PDP-08, BR-06 */
export const ADD_REVIEW_MUTATION: TypedDocumentNode<
  { addReview: { id: string } },
  { input: { bookId: string; rating: number; comment?: string } }
> = gql`
  mutation AddReview($input: ReviewInput!) {
    addReview(input: $input) {
      id
    }
  }
`;

// ---- Writers and publishers ---------------------------------------------------------

interface RawBrand {
  id: string;
  slug: string;
  name: string;
  photoUrl?: string | null;
  books: { pageInfo: { totalCount: number } };
}

/** Every writer and publisher with their number of books. FR-CAT-04 */
export const WRITERS_QUERY: TypedDocumentNode<{
  authors: { items: RawBrand[] };
  publishers: { items: RawBrand[] };
}> = gql`
  query Writers {
    authors(page: { pageSize: 50 }) {
      items {
        id
        slug
        name
        photoUrl
        books(page: { pageSize: 1 }) {
          pageInfo {
            totalCount
          }
        }
      }
    }
    publishers(page: { pageSize: 50 }) {
      items {
        id
        slug
        name
        books(page: { pageSize: 1 }) {
          pageInfo {
            totalCount
          }
        }
      }
    }
  }
`;

/** Writers or publishers with at least one book, A–Z. */
export const toBrands = (rows: RawBrand[]): BrandSummary[] =>
  rows
    .map((r) => ({
      slug: r.slug,
      name: r.name,
      photoUrl: r.photoUrl ?? null,
      bookCount: r.books.pageInfo.totalCount,
    }))
    .filter((r) => r.bookCount > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
