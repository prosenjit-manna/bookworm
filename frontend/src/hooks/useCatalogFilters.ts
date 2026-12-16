import { useParams, useSearchParams } from 'react-router';
import type { CatalogFilters, SortOption } from '../types';

const sortValues: SortOption[] = [
  'relevance',
  'price_asc',
  'price_desc',
  'newest',
  'bestselling',
  'rating',
];

const toSort = (value: string | null): SortOption =>
  sortValues.find((s) => s === value) ?? 'relevance';

/**
 * Catalogue filters read from and written to the URL
 * (`/category/:slug?q=&lang=&format=&price=&sort=&author=&publisher=`),
 * so results can be shared and survive reloads. FR-CAT-03, FR-CAT-06..08
 */
export function useCatalogFilters() {
  const { slug: categorySlug = '' } = useParams();
  const [params, setParams] = useSearchParams();

  const filters: CatalogFilters = {
    search: params.get('q') ?? '',
    language: params.get('lang') ?? '',
    format: params.get('format') ?? '',
    priceRange: params.get('price') ?? '',
    sort: toSort(params.get('sort')),
  };
  // Brand filters come from links (book page, My Writers), not from the filter bar.
  const authorSlug = params.get('author') ?? '';
  const publisherSlug = params.get('publisher') ?? '';

  const setFilters = (patch: Partial<CatalogFilters>) => {
    const next = { ...filters, ...patch };
    const query = new URLSearchParams();
    if (next.search) query.set('q', next.search);
    if (next.language) query.set('lang', next.language);
    if (next.format) query.set('format', next.format);
    if (next.priceRange) query.set('price', next.priceRange);
    if (next.sort !== 'relevance') query.set('sort', next.sort);
    if (authorSlug) query.set('author', authorSlug);
    if (publisherSlug) query.set('publisher', publisherSlug);
    setParams(query);
  };

  const { search, language, format, priceRange, sort } = filters;
  const isFiltered =
    Boolean(categorySlug || authorSlug || publisherSlug || search) ||
    Boolean(language || format || priceRange) ||
    sort !== 'relevance';

  return { categorySlug, authorSlug, publisherSlug, filters, setFilters, isFiltered };
}
