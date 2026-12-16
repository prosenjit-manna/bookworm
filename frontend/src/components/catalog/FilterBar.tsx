import { useQuery } from '@apollo/client/react';
import { useEffect, useState, type SubmitEvent } from 'react';
import { FILTER_OPTIONS_QUERY, priceRanges } from '../../graphql/operations/catalog';
import type { CatalogFilters, SortOption } from '../../types';
import { SearchIcon } from '../ui/icons';
import { SelectField } from '../ui/SelectField';
import { TextField } from '../ui/TextField';

interface FilterBarProps {
  value: CatalogFilters;
  onChange: (patch: Partial<CatalogFilters>) => void;
}

const all = { value: '', label: 'All' };

const sortOptions: { value: SortOption; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest' },
  { value: 'bestselling', label: 'Bestselling' },
  { value: 'rating', label: 'Rating' },
];

/** Search + Language / Format / Price Range / Sort by. FR-CAT-06, FR-CAT-07, FR-CAT-08 */
export function FilterBar({ value, onChange }: Readonly<FilterBarProps>) {
  const [search, setSearch] = useState(value.search);
  const options = useQuery(FILTER_OPTIONS_QUERY).data;
  const languages = options?.languages ?? [];
  const bookFormats = options?.bookFormats ?? [];

  // Keep the input in sync when the URL changes (e.g. back button).
  useEffect(() => setSearch(value.search), [value.search]);

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    onChange({ search });
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]">
      <form role="search" onSubmit={submit} className="sm:col-span-2 lg:col-span-1">
        <TextField
          label="Search you want to read here"
          placeholder="Search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onBlur={() => search !== value.search && onChange({ search })}
          fluid
          trailing={<SearchIcon size={16} />}
        />
      </form>
      <SelectField
        label="Language"
        fluid
        value={value.language}
        onChange={(e) => onChange({ language: e.target.value })}
        options={[all, ...languages.map((l) => ({ value: l.code, label: l.name }))]}
      />
      <SelectField
        label="Format (Paperback, eBook etc)"
        fluid
        value={value.format}
        onChange={(e) => onChange({ format: e.target.value })}
        options={[all, ...bookFormats.map((f) => ({ value: f.code, label: f.name }))]}
      />
      <SelectField
        label="Price Range"
        fluid
        value={value.priceRange}
        onChange={(e) => onChange({ priceRange: e.target.value })}
        options={[all, ...priceRanges.map((r) => ({ value: r.value, label: r.label }))]}
      />
      <SelectField
        label="Sort by"
        fluid
        value={value.sort}
        onChange={(e) => onChange({ sort: e.target.value as SortOption })}
        options={sortOptions}
      />
    </div>
  );
}
