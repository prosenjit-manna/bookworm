import { useQuery } from '@apollo/client/react';
import { BookGrid } from '../components/book/BookGrid';
import { FilterBar } from '../components/catalog/FilterBar';
import { CategorySidebar } from '../components/layout/CategorySidebar';
import { EmptyState } from '../components/ui/EmptyState';
import { QueryFallback } from '../components/ui/QueryFallback';
import {
  BOOKS_QUERY,
  booksVariables,
  CATALOG_HEADING_QUERY,
  HOME_SECTIONS_QUERY,
  MAX_PAGE_SIZE,
  toBook,
} from '../graphql/operations/catalog';
import { useCatalogFilters } from '../hooks/useCatalogFilters';
import { pluralize } from '../utils/format';
import { routes } from '../utils/routes';

/** Books per home row (wireframe: three cards). FR-CAT-09 */
const SECTION_SIZE = 3;

/**
 * Landing / catalogue page (wireframe: book-list-page.png).
 * `/` shows the three home sections; a category, author, search or filter shows results.
 * FR-CAT-01..03, FR-CAT-06..09
 */
export function HomePage() {
  const { categorySlug, authorSlug, publisherSlug, filters, setFilters, isFiltered } =
    useCatalogFilters();

  return (
    <div className="mx-auto flex max-w-content">
      <CategorySidebar />

      <div className="flex min-w-0 flex-1 flex-col gap-8 px-4 py-4 lg:pr-6">
        <FilterBar value={filters} onChange={setFilters} />
        {isFiltered ? (
          <SearchResults
            variables={booksVariables({ ...filters, categorySlug, authorSlug, publisherSlug })}
            heading={{ authorSlug, publisherSlug, categorySlug, search: filters.search }}
          />
        ) : (
          <HomeSections />
        )}
      </div>
    </div>
  );
}

/** Recommended for You (order history when logged in, BR-05), Bestsellers, New Launches. */
function HomeSections() {
  const { data, error, refetch } = useQuery(HOME_SECTIONS_QUERY, {
    variables: { limit: SECTION_SIZE },
  });
  if (!data) return <QueryFallback label="books" error={error} onRetry={() => void refetch()} />;

  const sections = [
    { title: 'Recommended for You', books: data.recommendedBooks },
    { title: 'Bestsellers this Month', books: data.bestsellersThisMonth },
    { title: 'New Launches', books: data.newLaunches },
  ];
  return (
    <>
      <h1 className="sr-only">Book Worm – all books</h1>
      {sections
        .filter((s) => s.books.length > 0)
        .map((s) => (
          <BookGrid key={s.title} title={s.title} books={s.books.map(toBook)} />
        ))}
    </>
  );
}

interface HeadingInput {
  authorSlug: string;
  publisherSlug: string;
  categorySlug: string;
  search: string;
}

interface SearchResultsProps {
  variables: ReturnType<typeof booksVariables>;
  heading: HeadingInput;
}

/** Filtered list with its heading and count. */
function SearchResults({ variables, heading }: Readonly<SearchResultsProps>) {
  const { data, previousData, error, refetch } = useQuery(BOOKS_QUERY, { variables });
  // Keep the old list on screen while the next filter loads.
  const page = (data ?? previousData)?.books;
  const title = useResultsHeading(heading);

  if (!page) return <QueryFallback label="books" error={error} onRetry={() => void refetch()} />;

  const { totalCount, hasNextPage } = page.pageInfo;
  return (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-heading text-fg">{title}</h1>
        <p className="text-label text-fg-secondary" aria-live="polite">
          {pluralize(totalCount, 'book')}
        </p>
      </div>
      {page.items.length > 0 ? (
        <BookGrid books={page.items.map(toBook)} />
      ) : (
        <EmptyState
          message="No books match these filters."
          actionLabel="Clear filters"
          actionTo={routes.home}
        />
      )}
      {hasNextPage && (
        <p className="text-label text-fg-secondary">
          Showing the first {MAX_PAGE_SIZE}. Narrow the search to see the others.
        </p>
      )}
    </>
  );
}

/** Heading for the results list: writer, publisher, category, then search term. */
function useResultsHeading({ authorSlug, publisherSlug, categorySlug, search }: HeadingInput) {
  const { data } = useQuery(CATALOG_HEADING_QUERY, {
    variables: {
      author: authorSlug,
      publisher: publisherSlug,
      category: categorySlug,
      withAuthor: Boolean(authorSlug),
      withPublisher: Boolean(publisherSlug),
      withCategory: Boolean(categorySlug),
    },
    skip: !authorSlug && !publisherSlug && !categorySlug,
  });
  if (data?.author) return `Books by ${data.author.name}`;
  if (data?.publisher) return `Books from ${data.publisher.name}`;
  if (data?.category) return data.category.name;
  if (search) return `Results for “${search}”`;
  return 'All books';
}
